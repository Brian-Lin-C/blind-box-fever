import * as E from '../.tmp_sim_bundle.mjs';
import fs from 'node:fs';

const { BALANCE, SERIES_MAP, SERIES_ORDER } = E;

function applyP(p) {
  for (const k of Object.keys(p)) {
    if (k === 'channel') for (const c of Object.keys(p.channel)) Object.assign(BALANCE.channel[c], p.channel[c]);
    else if (k === 'unlockLevels') Object.assign(BALANCE.unlockLevels, p.unlockLevels);
    else BALANCE[k] = Array.isArray(p[k]) ? [...p[k]] : p[k];
  }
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

function runOne(policy, seed, minutes = 50) {
  const rng = mulberry32(seed);
  const origR = Math.random;
  Math.random = rng;
  try {
    let s = starter({});
    let now = 1_000_000;
    const end = now + minutes * 60000;
    const ul = BALANCE.unlockLevels;
    let manCd = 0, autoCd1 = 1, autoCd2 = 1;
    let lowSec = 0, stalls = 0;
    const un = {};
    while (now < end) {
      now += 1000;
      const tSec = (now - 1000000) / 1000;
      s = E.tickTimers(s, 1, now);
      const gps = E.shelfGps(s);
      if (s.gold < 50 && gps < 3 && s.shopLevel < 4) {
        lowSec += 1;
        if (lowSec >= 25) { stalls += 1; lowSec = 0; }
      } else lowSec = 0;

      const aInt = E.autoIntervalSec(s.upgrades.auto) / (1 + (s.talents.autoSpeed ?? 0) * 0.18);
      if (s.upgrades.auto > 0) {
        autoCd1 -= 1;
        let guard = 0;
        while (autoCd1 <= 0 && guard < 20) {
          guard++; autoCd1 += aInt;
          const out = E.autoPullOne(s, s.autoSeries);
          if (!out) { autoCd1 = aInt; break; }
          s = out.state;
        }
      }
      manCd -= 1;
      if (manCd <= 0) {
        const active = policy === 'active' ? true : (tSec / 60 < 3 || (s.upgrades.auto >= 3 ? (tSec / 60 % 6) < 1.6 : (tSec / 60 % 3.5) < 2.2));
        manCd = E.handInterval(s);
        if (active) {
          const sid = chooseSid(s);
          s.channel = policy === 'shady' ? 'shady' : 'official';
          if (E.isSeriesUnlocked(s, sid)) {
            const offer = E.makeOffer(s, sid, s.channel, s.freeBoxes[sid] > 0);
            try {
              const out = E.openManualSingle(s, offer);
              s = out.state;
            } catch {}
          }
        }
      }
      if (Math.round(tSec) % 2 === 0) s = shopUpgrades(s);
      if (!un.ocean && s.shopLevel >= ul.ocean) un.ocean = tSec / 60;
      if (!un.chain && s.shopLevel >= ul.chain) un.chain = tSec / 60;
      if (!un.magma && s.shopLevel >= ul.magma) un.magma = tSec / 60;
      if (!un.astral && s.shopLevel >= ul.astral) un.astral = tSec / 60;
      if (!un.prestige && s.shopLevel >= ul.prestige) { un.prestige = tSec / 60; break; }
    }
    return {
      chain: un.chain ?? 99, ocean: un.ocean ?? 99, magma: un.magma ?? 99, astral: un.astral ?? 99, prestige: un.prestige ?? 99,
      sePer100: s.runBoxes ? (s.runSe / s.runBoxes) * 100 : 0, stalls, boxes: s.runBoxes, lv: s.shopLevel,
      stars: E.previewPrestigeStars(s).total,
    };
  } finally { Math.random = origR; }
}

// 1) Channel ROI check (100k boxes per channel on fixed series forest)
function channelEv() {
  const res = {};
  for (const ch of ['official', 'wholesale', 'shady']) {
    let s = starter({});
    s.gold = 1e9;
    let spend = 0, delta = 0, se = 0, fake = 0, q1 = 0;
    for (let i = 0; i < 40000; i++) {
      const offer = E.makeOffer(s, 'forest', ch, false);
      const feeRefundTest = false;
      void feeRefundTest;
      s.gold -= offer.cost;
      spend += offer.cost;
      const g0 = s.gold;
      const { state, results } = E.openManualSingle(s, offer);
      s = state;
      // subtract cost already deducted twice? openManualSingle deducts boxUnitCost itself.
      delta += (s.gold - (g0 - offer.cost));
      s.gold = 1e9;
      for (const r of results) {
        if (r.toy?.rarity === 'SE') se++;
        if (r.isFake) fake++;
        if (r.qualityIndex === 0) q1++;
      }
    }
    res[ch] = { netReturnRatio: +(delta / spend).toFixed(3), sePer100: +(se / 400).toFixed(2), fakePct: +(fake / 400).toFixed(2), q1Pct: +(q1 / 400).toFixed(1) };
  }
  return res;
}

const candidates = [
  { tag: 'C1', xpPerLevelBase: 175, xpLevelGrowth: 1.11, xpBoxSoftCapPerMin: 150, xpNewToy: 30, ul: { chain: 5, ocean: 3, magma: 8, showcase: 4, astral: 13, prestige: 19 } },
  { tag: 'C2', xpPerLevelBase: 195, xpLevelGrowth: 1.115, xpBoxSoftCapPerMin: 165, xpNewToy: 32, ul: { chain: 5, ocean: 3, magma: 8, showcase: 4, astral: 13, prestige: 20 } },
  { tag: 'C3', xpPerLevelBase: 160, xpLevelGrowth: 1.11, xpBoxSoftCapPerMin: 170, xpNewToy: 34, ul: { chain: 5, ocean: 3, magma: 8, showcase: 4, astral: 14, prestige: 20 } },
  { tag: 'C4', xpPerLevelBase: 150, xpLevelGrowth: 1.105, xpBoxSoftCapPerMin: 155, xpNewToy: 32, ul: { chain: 5, ocean: 3, magma: 7, showcase: 4, astral: 13, prestige: 19 } },
];

const summary = [];
for (const c of candidates) {
  applyP({
    xpPerLevelBase: c.xpPerLevelBase, xpLevelGrowth: c.xpLevelGrowth,
    xpBoxSoftCapPerMin: c.xpBoxSoftCapPerMin, xpNewToy: c.xpNewToy,
    unlockLevels: c.ul,
    seBase: [0.006, 0.008, 0.01, 0.013], seSoftStart: 80, seSoftStep: 0.006, seHardCap: 135,
  });
  const act = [0, 1, 2].map((i) => runOne('active', 1000 + i * 77, 60));
  const idle = [0, 1, 2].map((i) => runOne('idle', 2000 + i * 77, 60));
  const sh = [0, 1, 2].map((i) => runOne('shady', 3000 + i * 77, 60));
  const avg = (arr, k) => +(arr.reduce((a, b) => a + b[k], 0) / arr.length).toFixed(1);
  const row = {
    tag: c.tag,
    active: { ocean: avg(act, 'ocean'), chain: avg(act, 'chain'), magma: avg(act, 'magma'), astral: avg(act, 'astral'), prestige: avg(act, 'prestige'), sePer100: avg(act, 'sePer100'), stars: avg(act, 'stars'), stalls: act.reduce((a, b) => a + b.stalls, 0) },
    idle: { prestige: avg(idle, 'prestige'), sePer100: avg(idle, 'sePer100'), stalls: idle.reduce((a, b) => a + b.stalls, 0) },
    shady: { prestige: avg(sh, 'prestige'), sePer100: avg(sh, 'sePer100'), stalls: sh.reduce((a, b) => a + b.stalls, 0) },
  };
  summary.push({ c, row });
  console.log(JSON.stringify(row));
}
console.log('CHANNEL EV:', JSON.stringify(channelEv(), null, 1));
