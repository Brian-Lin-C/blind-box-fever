import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execSync } from 'node:child_process';

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html';
  let fp = path.join(process.cwd(), 'dist', rel);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(process.cwd(), 'dist', 'index.html');
  res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => server.listen(5193, '127.0.0.1', r));

const prof = path.join(os.tmpdir(), 'cp-v3b-' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9357', '--user-data-dir=' + prof,
  '--window-size=1440,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 1;
const pending = new Map();
const errors = [], bad = [];
const send = (method, params = {}) => new Promise((r) => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) console.log('EVAL ERR:', r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join('screenshots', name), Buffer.from(r.data, 'base64'));
};
const clickBtn = async (text) => ev(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes(${JSON.stringify(text)}) && !x.disabled);
  if (!b) return false; b.click(); return true;
})()`);
const clickMain = async () => ev(`(() => {
  const b = document.querySelector('section button.sticker-btn-coral');
  if (!b || b.disabled) return false; b.click(); return true;
})()`);
const mainX = async () => ev(`(() => { const r = document.querySelector('section button.sticker-btn-coral').getBoundingClientRect(); return r.left + r.width / 2; })()`);
const goldInt = async () => ev(`(() => { const t = document.getElementById('coin-counter-anchor').textContent.replace(/,/g,''); if (t.includes('K')) return Math.round(parseFloat(t)*1000); return Math.floor(parseFloat(t)); })()`);

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9357/json/list')).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
    await sleep(200);
  }
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + JSON.stringify(m.params.args.map(a => a.value ?? a.description)));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:5193/' });
  await sleep(3500);

  // 1. 初始清爽界面截图
  await shot('v3b_initial_polished.png');

  // 2. 注入测试存档（gold=950 便于精确看手续费），通过 addScriptToEvaluateOnNewDocument 避免 beforeunload 覆盖
  const testSave = {
    version: 3, claimedMilestones: [], gold: 950, shards: 120, prestige: 0, prestigeCount: 0,
    runBoxes: 0, runSe: 0, lifetimeBoxes: 0, shopLevel: 2, shopXp: 0, boxXpWindow: 0, boxXpTimer: 0,
    channel: 'official', autoSeries: 'forest', autoEnabled: false, autoSeries2: 'forest', autoEnabled2: false, sinceSe: 0,
    toys: { ft_01: { copies: 1 }, ft_02: { copies: 1 } },
    unlockedDex: { ft_01: true, ft_02: true, ft_03: true, ft_04: true },
    bestQuality: { ft_01: 2, ft_02: 2 }, shelfIds: ['ft_01'], bigCaseIds: ['ft_03', 'ft_04'], lockedIds: [],
    bootlegs: {}, bootShowcaseIds: [], autoFillEmpty: true, wishTargetId: null, hotSeries: 'ocean',
    upgrades: { hand: 0, auto: 0, recycle: 0, luck: 0, shelf: 0 }, talents: {},
    freeBoxes: { forest: 0, ocean: 0, magma: 0, astral: 0 },
    hotUntil: Date.now() + 180000, lastSavedAt: Date.now(), supplyClaimAt: 0,
    stats: { sePulled: 0, srPulled: 0, fakeOpened: 0, refundsDone: 0, q1PenaltyCount: 0 },
  };
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (!sessionStorage.getItem('injectedOnce')) { localStorage.setItem('blind-box-fever-save-v3', ${JSON.stringify(JSON.stringify(testSave))}); sessionStorage.setItem('injectedOnce', '1'); }` });
  await send('Page.reload');
  await sleep(3000);

  const x0 = await mainX();
  await clickBtn('5折高假');
  await sleep(300);
  const x1 = await mainX();
  const feeLog = [];
  for (let i = 0; i < 3; i++) {
    const g0 = await goldInt();
    await clickBtn('退货止损');
    await sleep(150);
    const g1 = await goldInt();
    feeLog.push({ g0, g1, diff: g1 - g0 });
  }
  const x2 = await mainX();
  console.log('REFUND & MAIN BTN X:', JSON.stringify({ x0, x1, x2, feeLog }));

  // 开奸商盒直到开出盗版邪神（最多 50 次，间隔 680ms）
  let bootSeen = false;
  for (let i = 0; i < 50; i++) {
    const ok = await clickMain();
    if (!ok) {
      // 金币不足就领免费补给
      await clickBtn('免费领取现金');
      await sleep(300);
      continue;
    }
    await sleep(680);
    bootSeen = await ev(`document.body.textContent.includes('盗版踩雷') || document.body.textContent.includes('邪神爆款')`);
    if (bootSeen) {
      await sleep(120);
      await shot('v3b_shady_bootleg_result.png');
      break;
    }
  }
  console.log('BOOTLEG OPENED:', bootSeen);

  // 切回官方渠道，测试五连揭晓弹窗
  await clickBtn('原价0%假');
  await sleep(200);
  await clickBtn('五连 9折');
  await sleep(200);
  await clickMain();
  await sleep(700);
  const ceremonyOpen = await ev(`document.body.textContent.includes('全部翻开')`);
  await clickBtn('全部翻开');
  await sleep(1200);
  await shot('v3b_ceremony_five.png');
  await clickBtn('收下回桌面');
  await sleep(400);
  const ceremonyClosed = await ev(`!document.body.textContent.includes('全部翻开')`);
  console.log('CEREMONY five open/close:', ceremonyOpen, ceremonyClosed);

  // 大展柜换位测试
  await clickBtn('展柜');
  await sleep(500);
  await shot('v3b_showcase.png');
  const swapRes = await ev(`(() => {
    const imgs = [...document.querySelectorAll('.fixed img')].filter(i => i.src.includes('ft_'));
    if (imgs.length < 2) return { ok: false, count: imgs.length };
    const firstSrcBefore = imgs[0].src, secondSrcBefore = imgs[1].src;
    imgs[0].click();
    return new Promise(res => setTimeout(() => {
      const imgs2 = [...document.querySelectorAll('.fixed img')].filter(i => i.src.includes('ft_'));
      // click second original (ft_04)
      const target = imgs2.find(i => i.src.includes('ft_04'));
      if (target) target.click();
      setTimeout(() => {
        const after = [...document.querySelectorAll('.fixed img')].filter(i => i.src.includes('ft_')).map(i => i.src.split('/').pop());
        res({ ok: true, after });
      }, 300);
    }, 200));
  })()`);
  console.log('BIG CASE SWAP:', JSON.stringify(swapRes));
  await clickBtn('关上');
  await ev(`(() => { const b=[...document.querySelectorAll('.fixed button')].find(x=>x.textContent.includes('关闭')); if(b) b.click(); })()`);
  await sleep(300);

  // 巡展天赋 + 转生测试（注入高等级存档）
  const prestigeSave = {
    ...testSave, gold: 50000, prestige: 200, shopLevel: 25, runBoxes: 1400, runSe: 7,
    unlockedDex: { ft_01: true, ft_02: true, ft_05: true }, bigCaseIds: [],
    lastSavedAt: Date.now(),
  };
  await ev(`localStorage.setItem('blind-box-fever-save-v3', ${JSON.stringify(JSON.stringify(prestigeSave))})`);
  // 去掉本页 beforeunload 覆盖：直接跳到一个空白页再回游戏，并在导航前注入
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('blind-box-fever-save-v3', ${JSON.stringify(JSON.stringify(prestigeSave))});` });
  await send('Page.navigate', { url: 'http://127.0.0.1:5193/?round=2' });
  await sleep(3200);
  await clickBtn('查看声望天赋树');
  await sleep(400);
  await clickBtn('肌肉记忆');
  await sleep(250);
  const starsAfterTalent = await ev(`(() => { const el = [...document.querySelectorAll('span')].find(x => x.textContent.includes('可用星章：')); return el ? el.textContent : null; })()`);
  await clickBtn('开启城市巡展');
  await sleep(200);
  await clickBtn('确认开启新巡展');
  await sleep(800);
  const afterP = await ev(`({
    run1: document.body.textContent.includes('巡展 1 次'),
    chainReady: document.body.textContent.includes('按住空格可连拆'),
    dexText: [...document.querySelectorAll('header div')].map(d => d.textContent).find(t => t && t.startsWith('图鉴')),
    modalStillOpen: document.body.textContent.includes('本轮巡展结算预览'),
  })`);
  console.log('PRESTIGE RESULT:', { starsAfterTalent, ...afterP });
  await shot('v3b_after_prestige.png');

  console.log('FINAL ERRORS:', JSON.stringify(errors), 'BAD HTTP:', JSON.stringify(bad.filter((u) => !u.includes('favicon'))));
} catch (e) {
  console.error('TEST SCRIPT ERROR:', e);
} finally {
  try { ws?.close(); } catch {}
  try { execSync(`taskkill /PID ${chrome.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  server.close();
  process.exit(0);
}
