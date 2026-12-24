import * as E from '../.tmp_sim_bundle.mjs';
import fs from 'node:fs';

const { BALANCE, SERIES_MAP, SERIES_ORDER } = E;

function applyP(p) {
  for (const k of Object.keys(p)) {
    if (k === 'channel') for (const c of Object.keys(p.channel)) Object.assign(BALANCE.channel[c], p.channel[c]);
    else if (k === 'unlockLevels') Object.assign(BALANCE.unlockLevels, p.unlockLevels);
    else BALANCE[k] = Array.isArray(p[k]) ? [...p[k]] : p[k];
  }
  if (p.xpNewBootleg !== undefined) BALANCE.xpNewBootleg = p.xpNewBootleg;
  if (p.xpImprovedQuality !== undefined) BALANCE.xpImprovedQuality = p.xpImprovedQuality;
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function starter(talents) {
  const s = E.createInitialState(talents);
  s.toys = { ft_01: { copies: 1 }, ft_02: { copies: 1 } };
  s.bestQuality = { ft_01: 2, ft_02: 2 };
  s.unlockedDex = { ft_01: true, ft_02: true };
  s.shelfIds = ['ft_01', 'ft_02'];
  return s;
}

function runOne(policy, seed, minutes = 60, initTalents = null, stopOnFirstPrestige = false) {
  const rng = mulberry32(seed);
  const origR = Math.random;
  Math.random = rng;
  try {
    let s = initTalents ? starter(initTalents) : starter({});
    let now = 1_000_000;
    const end = now + minutes * 60000;
    const ul = BALANCE.unlockLevels;
    let manCd = 0, autoCd1 = 1, autoCd2 = 1;
    let lowSec = 0, stalls = 0, earlyGps = null;
    let prestigeStopMin = null;
    const un = {};

    while (now < end) {
      now += 1000; // 1s step
      const tSec = (now - 1000000) / 1000;
      s = E.tickTimers(s, 1, now);
      const gps = E.shelfGps(s);
      if (earlyGps === null && tSec >= 180) earlyGps = gps;
      if (s.gold < 50 && gps < 3 && s.shopLevel < 4) {
        lowSec += 1;
        if (lowSec >= 25) { stalls += 1; lowSec = 0; }
      } else lowSec = 0;

      // Auto machine 1 & 2 (exact cooldown accumulation)
      const aInt = E.autoIntervalSec(s.upgrades.auto) / (1 + (s.talents.autoSpeed ?? 0) * 0.18);
      if (s.upgrades.auto > 0) {
        autoCd1 -= 1;
        let guard = 0;
        while (autoCd1 <= 0 && guard < 20) {
          guard++;
          autoCd1 += aInt;
          const out = E.autoPullOne(s, s.autoSeries);
          if (!out) { autoCd1 = aInt; break; }
          s = out.state;
        }
        if (s.upgrades.auto > 0 && (s.talents.secondMachine ?? 0) > 0) {
          autoCd2 -= 1;
          let g2 = 0;
          while (autoCd2 <= 0 && g2 < 20) {
            g2++;
            autoCd2 += aInt;
            const out = E.autoPullOne(s, s.autoSeries2);
            if (!out) { autoCd2 = aInt; break; }
            s = out.state;
          }
        }
      }

      // Manual (active bursts per policy)
      manCd -= 1;
      if (manCd <= 0) {
        const active = policy === 'active_grinder' ? true : (tSec / 60 < 3 || (s.upgrades.auto >= 3 ? (tSec / 60 % 6) < 1.6 : (tSec / 60 % 3.5) < 2.2));
        manCd = E.handInterval(s);
        if (active) {
          const sid = chooseSid(s);
          s.channel = policy === 'shady_gambler' ? 'shady' : 'official';
          if (E.isSeriesUnlocked(s, sid)) {
            const offer = E.makeOffer(s, sid, s.channel, s.freeBoxes[sid] > 0);
            try {
              const out = E.openManualSingle(s, offer);
              s = out.state;
              // respect cooldown precisely (carry leftover)
              manCd -= Math.max(0, (E.handInterval(s) - 1)) * 0.5;
            } catch {}
          }
        }
      }

      // Shop upgrades every 2s
      if (Math.round(tSec) % 2 === 0) s = shopUpgrades(s);

      if (!un.chain && s.shopLevel >= ul.chain) un.chain = tSec / 60;
      if (!un.magma && s.shopLevel >= ul.magma) un.magma = tSec / 60;
      if (!un.astral && s.shopLevel >= ul.astral) un.astral = tSec / 60;
      if (!un.prestige && s.shopLevel >= ul.prestige) un.prestige = tSec / 60;
      if (stopOnFirstPrestige && un.prestige) { prestigeStopMin = tSec / 60; break; }
    }

    return {
      lv: s.shopLevel, boxes: s.runBoxes, se: s.runSe,
      sePer100: s.runBoxes ? (s.runSe / s.runBoxes) * 100 : 0,
      chainMin: un.chain ?? 99, magmaMin: un.magma ?? 99, astralMin: un.astral ?? 99, prestigeMin: un.prestige ?? 99,
      stalls, gpsEnd: E.shelfGps(s), earlyGps: earlyGps ?? 1.5, state: s, stopMin: prestigeStopMin ?? minutes,
    };
  } finally {
    Math.random = origR;
  }
}

function costOf(id, lv) {
  if (id === 'hand') return Math.floor(180 * Math.pow(1.72, lv));
  if (id === 'auto') return lv === 0 ? BALANCE.autoUnlockCost : Math.floor(260 * Math.pow(1.62, lv - 1));
  if (id === 'recycle') return Math.floor(160 * Math.pow(1.55, lv));
  if (id === 'luck') return Math.floor(210 * Math.pow(1.6, lv));
  return 350;
}

function shopUpgrades(s) {
  let cur = s;
  const buy = (id, f) => {
    const lv = cur.upgrades[id];
    const maxLv = { hand: 8, auto: 14, recycle: 10, luck: 10, shelf: 4 }[id];
    if (lv >= maxLv || cur.gold < costOf(id, lv) * f) return false;
    const ns = E.buyUpgrade(cur, id);
    if (ns !== cur) { cur = ns; return true; }
    return false;
  };
  if (cur.shopLevel < 6 && buy('hand', 1.5)) return cur;
  if (cur.shopLevel >= 3 && buy('auto', 1.35)) return cur;
  if (buy('shelf', 1)) return cur;
  if (buy('recycle', 2)) return cur;
  if (buy('luck', 2)) return cur;
  return cur;
}

function chooseSid(s) {
  const u = SERIES_ORDER.filter((sid) => E.isSeriesUnlocked(s, sid));
  const hot = s.hotSeries;
  if (u.includes(hot) && s.gold >= SERIES_MAP[hot].price * 3) return hot;
  const af = u.filter((sid) => s.gold >= SERIES_MAP[sid].price * 2.5);
  return af.length ? af[af.length - 1] : 'forest';
}

function evalAll(p, policies = ['active_grinder', 'idle_balanced', 'shady_gambler'], seeds = 4, mins = 60) {
  applyP(p);
  const out = {};
  for (const pol of policies) {
    const rs = [];
    for (let i = 0; i < seeds; i++) rs.push(runOne(pol, 777 + i * 131, mins));
    const agg = {};
    for (const k of Object.keys(rs[0])) {
      if (k === 'state') continue;
      agg[k] = rs.reduce((a, b) => a + b[k], 0) / rs.length;
    }
    out[pol] = agg;
  }
  return out;
}

const base = {
  qWeights: [16, 38, 26, 17, 3],
  qCashMult: [-0.30, 0.20, 0.60, 1.60, 4.50],
  seBase: [0.006, 0.008, 0.010, 0.013],
  seSoftStart: 80,
  seSoftStep: 0.006,
  seHardCap: 135,
  seJackpotMult: 12.0,
  shelfYieldRate: 0.006,
  caseToyYieldGold: 3.0,
  handBaseInterval: 0.65,
  handStepFactor: 0.87,
  autoUnlockCost: 450,
  autoBaseInterval: 1.8,
  autoStepFactor: 0.86,
  newToyDiscoverMult: 0.5,
  unlockLevels: { chain: 5, ocean: 3, magma: 8, showcase: 4, astral: 15, prestige: 22 },
  xpPerLevelBase: 260.0,
  xpLevelGrowth: 1.13,
  xpNewToy: 22.0,
  xpBoxSoftCapPerMin: 160.0,
  xpUpgradeDone: 35.0,
  xpNewBootleg: 45.0,
  xpImprovedQuality: 12.0,
  channel: {
    official: { priceMult: 1.0, fakeProb: 0.0, seMult: 1.0, qShift: 0 },
    wholesale: { priceMult: 0.8, fakeProb: 0.04, seMult: 1.0, qShift: 0 },
    shady: { priceMult: 0.5, fakeProb: 0.24, seMult: 0.5, qShift: 9 },
  },
};

function pb(v, lo, hi, w = 8) {
  if (v > 90) return 60;
  return v < lo ? (lo - v) * w : v > hi ? (v - hi) * w : 0;
}
function scoreA(p, s) {
  const g = s.active_grinder;
  return pb(g.chainMin, 5, 11, 8) + pb(g.magmaMin, 10, 20, 6) + pb(g.astralMin, 22, 38, 6) + pb(g.prestigeMin, 32, 54, 5) +
    (s.idle_balanced.stalls + s.shady_gambler.stalls + g.stalls) * 100;
}

const t0 = Date.now();
let p = structuredClone(base);
let sA = evalAll(p, undefined, 4, 60);
let bA = scoreA(p, sA);
console.log(`Start A=${bA.toFixed(1)} chain=${sA.active_grinder.chainMin.toFixed(1)} magma=${sA.active_grinder.magmaMin.toFixed(1)} astral=${sA.active_grinder.astralMin.toFixed(1)} prestige=${sA.active_grinder.prestigeMin.toFixed(1)}`);

const rng = mulberry32(42);
for (let it = 0; it < 260 && bA > 0.4; it++) {
  const q = structuredClone(p);
  const m = it % 7;
  if (m === 0) q.xpPerLevelBase *= rng() < 0.5 ? 1.1 : 0.91;
  else if (m === 1) q.xpNewToy = Math.max(4, q.xpNewToy + (rng() < 0.5 ? 3 : -3));
  else if (m === 2) q.xpBoxSoftCapPerMin = Math.max(40, q.xpBoxSoftCapPerMin + (rng() < 0.5 ? 25 : -25));
  else if (m === 3) q.xpLevelGrowth = Math.max(1.06, q.xpLevelGrowth + (rng() < 0.5 ? 0.012 : -0.012));
  else if (m === 4) q.unlockLevels[['chain', 'magma', 'astral', 'prestige'][it % 4]] += (rng() < 0.5 ? 1 : -1);
  else if (m === 5) q.unlockLevels[['ocean', 'magma', 'prestige'][it % 3]] += (rng() < 0.5 ? 1 : -1);
  else q.xpImprovedQuality = Math.max(4, q.xpImprovedQuality + (rng() < 0.5 ? 3 : -3));
  q.unlockLevels.chain = Math.max(3, Math.min(15, Math.round(q.unlockLevels.chain)));
  q.unlockLevels.magma = Math.max(4, Math.min(20, Math.round(q.unlockLevels.magma)));
  q.unlockLevels.astral = Math.max(8, Math.min(28, Math.round(q.unlockLevels.astral)));
  q.unlockLevels.prestige = Math.max(14, Math.min(34, Math.round(q.unlockLevels.prestige)));
  const s = evalAll(q, undefined, 3, 60);
  const sc = scoreA(q, s);
  if (sc < bA) { p = q; bA = sc; sA = s; }
}
console.log(`Stage A final=${bA.toFixed(2)} chain=${sA.active_grinder.chainMin.toFixed(1)} magma=${sA.active_grinder.magmaMin.toFixed(1)} astral=${sA.active_grinder.astralMin.toFixed(1)} prestige=${sA.active_grinder.prestigeMin.toFixed(1)} unlockLevels=${JSON.stringify(p.unlockLevels)}`);

// Stage B SE
function scoreB(q, s) {
  let pen = scoreA(q, s) * 0.5;
  for (const pol of ['active_grinder', 'idle_balanced']) {
    const v = s[pol].sePer100;
    if (v < 0.85) pen += (0.85 - v) * 150;
    else if (v > 1.5) pen += (v - 1.5) * 150;
  }
  return pen;
}
let bP = p, bS = evalAll(bP, undefined, 3, 60), bSc = scoreB(bP, bS);
for (let it = 0; it < 120 && bSc > 1; it++) {
  const q = structuredClone(bP);
  const m = it % 3;
  if (m === 0) q.seBase = q.seBase.map((x) => x * (rng() < 0.5 ? 1.08 : 0.93));
  else if (m === 1) q.seSoftStep = Math.max(0.003, q.seSoftStep + (rng() < 0.5 ? 0.0005 : -0.0005));
  else q.seSoftStart = Math.max(60, Math.min(120, q.seSoftStart + (rng() < 0.5 ? 4 : -4)));
  const s = evalAll(q, undefined, 3, 60);
  const sc = scoreB(q, s);
  if (sc < bSc) { bP = q; bS = s; bSc = sc; }
}
p = bP;
console.log(`Stage B score=${bSc.toFixed(2)} SE/100 grinder=${bS.active_grinder.sePer100.toFixed(2)} idle=${bS.idle_balanced.sePer100.toFixed(2)} shady=${bS.shady_gambler.sePer100.toFixed(2)}`);

// Stage C economy & channel
function scoreC(q, s) {
  let pen = scoreB(q, s) * 0.6;
  const r = s.idle_balanced.gpsEnd / Math.max(1, s.idle_balanced.earlyGps);
  if (r < 4) pen += (4 - r) * 25;
  if (r > 70) pen += (r - 70);
  if (s.shady_gambler.se > s.active_grinder.se * 1.1) pen += (s.shady_gambler.se - s.active_grinder.se) * 2;
  for (const k of Object.keys(s)) pen += s[k].stalls * 200;
  return pen;
}
let cSc = scoreC(p, evalAll(p, undefined, 3, 60));
for (let it = 0; it < 140 && cSc > 1; it++) {
  const q = structuredClone(p);
  const m = it % 5;
  if (m === 0) q.shelfYieldRate *= rng() < 0.5 ? 1.12 : 0.9;
  else if (m === 1) q.caseToyYieldGold *= rng() < 0.5 ? 1.15 : 0.88;
  else if (m === 2) q.channel.shady.fakeProb = Math.max(0.1, Math.min(0.36, q.channel.shady.fakeProb + (rng() < 0.5 ? 0.015 : -0.015)));
  else if (m === 3) q.channel.shady.priceMult = Math.max(0.42, Math.min(0.6, +(q.channel.shady.priceMult + (rng() < 0.5 ? 0.02 : -0.02)).toFixed(2)));
  else q.qCashMult[2] = Math.max(0.4, Math.min(0.9, +(q.qCashMult[2] + (rng() < 0.5 ? 0.03 : -0.03)).toFixed(3)));
  const s = evalAll(q, undefined, 3, 60);
  const sc = scoreC(q, s);
  if (sc < cSc) { p = q; cSc = sc; }
}

const clean = structuredClone(p);
for (const k of ['seSoftStep', 'shelfYieldRate', 'caseToyYieldGold', 'xpPerLevelBase', 'xpLevelGrowth', 'xpNewToy', 'xpBoxSoftCapPerMin', 'xpUpgradeDone', 'xpNewBootleg', 'xpImprovedQuality']) {
  clean[k] = +Number(clean[k]).toFixed(5);
}
clean.seBase = clean.seBase.map((x) => +x.toFixed(5));
clean.channel.shady.priceMult = +clean.channel.shady.priceMult.toFixed(2);
clean.channel.shady.fakeProb = +clean.channel.shady.fakeProb.toFixed(3);

applyP(clean);
fs.writeFileSync('src/game/balance.json', JSON.stringify(clean, null, 2), 'utf-8');

// Verify Round 2 Prestige speedup!
const r1 = runOne('idle_balanced', 2024, 90, null, true);
let s2 = E.doPrestige(r1.state);
// Spend half of star points on speed/luck nodes in round 2
for (const id of ['chainStart', 'handStart', 'seBoost', 'startMachine', 'startSlots']) {
  const t = E.buyTalent(s2, id);
  s2 = t;
}
const r2 = runOne('idle_balanced', 2024, 45, s2.talents, false);
// For accurate Round 2 level speed comparison, also run r2 stopping on shopLv of round1 prestige? Already run 45m check shop level
console.log(`=== SIM FINISHED in ${((Date.now() - t0) / 1000).toFixed(2)}s, final C score=${cSc.toFixed(2)} ===`);
console.log('balance.json:', JSON.stringify(clean));
const finalStats = evalAll(clean, undefined, 6, 60);
for (const [k, v] of Object.entries(finalStats)) {
  console.log(k, JSON.stringify({
    lv: +v.lv.toFixed(1), boxes: Math.round(v.boxes), se: +v.se.toFixed(1), sePer100: +v.sePer100.toFixed(2),
    chainMin: +v.chainMin.toFixed(1), magmaMin: +v.magmaMin.toFixed(1), astralMin: +v.astralMin.toFixed(1), prestigeMin: +v.prestigeMin.toFixed(1),
    stalls: Math.round(v.stalls), gpsEnd: +v.gpsEnd.toFixed(1), gpsEarly: +v.earlyGps.toFixed(1),
  }));
}
console.log(`Prestige check: Round 1 idle reached prestige(Lv.${clean.unlockLevels.prestige}) in ${r1.stopMin.toFixed(1)}min (stars gained +${s2.prestige - r1.state.prestige}); Round 2 with starter talents ran 45min to shop Lv.${r2.lv} with ${r2.boxes} boxes.`);
