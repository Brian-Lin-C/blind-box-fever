import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html';
  let fp = path.join(process.cwd(), 'dist', rel);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(process.cwd(), 'dist', 'index.html');
  res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => server.listen(5196, '127.0.0.1', r));

const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9360', '--window-size=1440,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore', shell: false });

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

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9360/json/list')).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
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
  await send('Page.navigate', { url: 'http://127.0.0.1:5196/' });
  await sleep(3200);

  // ShowcaseModal 白字修复检查
  await clickBtn('展柜');
  await sleep(700);
  const spanColor = await ev(`(() => { const s=[...document.querySelectorAll('.fixed div span')].find(x=>x.textContent.includes('墙上橱窗 C 位')); return getComputedStyle(s).color; })()`);
  await shot('v3c_showcase_fixed.png');
  await ev(`(() => { const b=[...document.querySelectorAll('.fixed button')].find(x=>x.textContent.trim()==='关闭' || x.textContent.includes('关闭')); if(b) b.click(); })()`);
  await sleep(300);
  console.log('SHOWCASE HEADER COLOR NOW:', spanColor);

  // 注入 prestige 测试存档并导航到新页面（新文档脚本在 React 前执行）
  const prestigeSave = {
    version: 3, claimedMilestones: [], gold: 50000, shards: 120, prestige: 200, prestigeCount: 0,
    runBoxes: 1400, runSe: 7, lifetimeBoxes: 1400, shopLevel: 25, shopXp: 0, boxXpWindow: 0, boxXpTimer: 0,
    channel: 'official', autoSeries: 'forest', autoEnabled: false, autoSeries2: 'forest', autoEnabled2: false, sinceSe: 0,
    toys: { ft_01: { copies: 1 } }, unlockedDex: { ft_01: true, ft_02: true, ft_05: true }, bestQuality: { ft_01: 2 },
    shelfIds: ['ft_01'], bigCaseIds: [], lockedIds: [], bootlegs: {}, bootShowcaseIds: [], autoFillEmpty: true,
    wishTargetId: null, hotSeries: 'forest', upgrades: { hand: 0, auto: 0, recycle: 0, luck: 0, shelf: 0 }, talents: {},
    freeBoxes: { forest: 2, ocean: 0, magma: 0, astral: 0 },
    hotUntil: Date.now() + 180000, lastSavedAt: Date.now(), supplyClaimAt: 0,
    stats: { sePulled: 0, srPulled: 0, fakeOpened: 0, refundsDone: 0, q1PenaltyCount: 0 },
  };
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (!sessionStorage.getItem('pDone')) { localStorage.setItem('blind-box-fever-save-v3', ${JSON.stringify(JSON.stringify(prestigeSave))}); sessionStorage.setItem('pDone', '1'); }` });
  await send('Page.navigate', { url: 'http://127.0.0.1:5196/?prestigeTest=1' });
  await sleep(3200);

  const opened = await clickBtn('开启巡展 / 点声望树');
  if (!opened) await clickBtn('查看声望天赋树');
  await sleep(500);
  const buyOk = await clickBtn('肌肉记忆');
  await sleep(300);
  const starsSpan = await ev(`(() => { const el = [...document.querySelectorAll('span')].find(x => x.textContent.includes('可用星章：')); return el ? el.textContent : null; })()`);
  await clickBtn('开启城市巡展');
  await sleep(250);
  const confirmOk = await clickBtn('确认开启新巡展');
  await sleep(900);
  const afterP = await ev(`({
    run1: document.body.textContent.replace(/\\s+/g, '').includes('巡展1次'),
    chainReady: document.body.textContent.includes('按住空格可连拆'),
    dexText: [...document.querySelectorAll('header div')].map(d => d.textContent.replace(/\\s+/g,'')).find(t => t && t.startsWith('图鉴')),
    modalClosed: !document.body.textContent.includes('本轮巡展结算预览'),
  })`);
  console.log('PRESTIGE E2E:', JSON.stringify({ opened, buyOk, starsSpan, confirmOk, ...afterP }));

  // 已解锁链式连拆（天赋 chainStart）：按住空格 autoRepeat 多次，应能拆出多盒
  for (let i = 0; i < 12; i++) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, autoRepeat: i > 0 });
    await sleep(170);
  }
  await sleep(300);
  const popsCount = await ev(`[...document.querySelectorAll('button[title="点击放大鉴赏"]')].length`);
  console.log('CHAIN HOLD AFTER TALENT pops (expect >1):', popsCount);
  await shot('v3c_after_prestige_chain.png');

  console.log('FINAL ERRORS:', JSON.stringify(errors), 'BAD HTTP:', JSON.stringify(bad.filter((u) => !u.includes('favicon'))));
} catch (e) {
  console.error('TEST ERROR:', e);
} finally {
  try { ws?.close(); } catch {}
  try {
    execSync('powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -like \'*chrome*\' -and $_.CommandLine -like \'*--headless*\' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"', { stdio: 'ignore' });
  } catch {}
  server.close();
  process.exit(0);
}
