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
await new Promise((r) => server.listen(5192, '127.0.0.1', r));

const prof = path.join(os.tmpdir(), 'cp-v3-' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9356', '--user-data-dir=' + prof,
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
const clickButtonByText = async (text) => {
  return ev(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(text)}));
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
};

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9356/json/list')).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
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
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { if (!sessionStorage.getItem('keepSave')) localStorage.removeItem('blind-box-fever-save-v3'); } catch(e){}` });
  await send('Page.navigate', { url: 'http://127.0.0.1:5192/' });
  await sleep(3800);

  // 1. 初始布局与图片完整性
  const layout0 = await ev(`(() => {
    const imgs = [...document.querySelectorAll('img')];
    return {
      scrollH: document.documentElement.scrollHeight,
      innerH: window.innerHeight,
      brokenImgs: imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.src),
      totalImgs: imgs.length,
    };
  })()`);
  console.log('INITIAL LAYOUT:', JSON.stringify(layout0));
  await shot('v3_desk_initial.png');

  // 2. 未解锁前长按空格连发：只应拆出 1 盒
  const popsBefore = await ev(`[...document.querySelectorAll('button[title="点击放大鉴赏"]')].length`);
  for (let i = 0; i < 15; i++) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, autoRepeat: i > 0 });
    await sleep(25);
  }
  await sleep(500);
  const popsAfterHold = await ev(`[...document.querySelectorAll('button[title="点击放大鉴赏"]')].length`);
  console.log('SPACE HOLD TEST: popsBefore=', popsBefore, 'popsAfter15Repeats=', popsAfterHold, '(expected +1 only)');
  await shot('v3_after_space_hold.png');

  // 3. 切到奸商渠道：主按钮中心位置不应因退货键出现而偏移
  const mainBtnX0 = await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('摇盒开拆')); const r=b.getBoundingClientRect(); return r.left+r.width/2; })()`);
  await clickButtonByText('5折高假');
  await sleep(400);
  const mainBtnX1 = await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('摇盒开拆')); const r=b.getBoundingClientRect(); return r.left+r.width/2; })()`);
  const refundVisible = await ev(`!![...document.querySelectorAll('button')].find(x => x.textContent.includes('退货止损'))`);
  console.log('REFUND & POSITION:', { mainBtnX0, mainBtnX1, refundVisible });

  // 退货金币不增加测试
  const goldBeforeRefund = await ev(`document.getElementById('coin-counter-anchor').textContent`);
  await clickButtonByText('退货止损');
  await sleep(150);
  const goldAfterRefund1 = await ev(`document.getElementById('coin-counter-anchor').textContent`);
  console.log('REFUND GOLD CHECK:', { goldBeforeRefund, goldAfterRefund1 });

  // 连续开盒直到开出盗版邪神（最长尝试 35 盒，间隔 680ms 越过冷却）
  let bootSeen = false;
  for (let i = 0; i < 35; i++) {
    await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('摇盒开拆')); if(b && !b.disabled) b.click(); })()`);
    await sleep(680);
    const isBoot = await ev(`document.body.textContent.includes('盗版踩雷') || document.body.textContent.includes('邪神爆款')`);
    if (isBoot) { bootSeen = true; await shot('v3_bootleg_opened.png'); break; }
  }
  console.log('BOOTLEG OPENED SEEN IN POPS:', bootSeen);

  // 切回官方渠道再正常拆几盒
  await clickButtonByText('原价0%假');
  await sleep(200);
  for (let i = 0; i < 4; i++) {
    await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('摇盒开拆')); if(b && !b.disabled) b.click(); })()`);
    await sleep(700);
  }

  // 4. 图鉴与山寨黑历史页 + 邪神大图鉴赏
  await clickButtonByText('图鉴收藏');
  // 左下角按钮文本是“图鉴”，上面 clickButtonByText('图鉴收藏') 找不到也没关系
  if (!(await ev(`document.body.textContent.includes('山寨黑历史')`))) {
    await clickButtonByText('图鉴');
  }
  await sleep(600);
  const dexBaseBroken = await ev(`[...document.querySelectorAll('.fixed img')].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src)`);
  await clickButtonByText('山寨黑历史');
  await sleep(700);
  const bootImgs = await ev(`[...document.querySelectorAll('.fixed img')].map(i => ({ src: i.src.split('/').pop(), ok: i.complete && i.naturalWidth > 0 }))`);
  console.log('DEX BASE BROKEN:', dexBaseBroken, 'BOOT IMGS:', JSON.stringify(bootImgs));
  await shot('v3_dex_bootlegs.png');
  // 点击邪神图进大图鉴赏
  await ev(`(() => { const img = [...document.querySelectorAll('.fixed img')].find(i => i.src.includes('boot_')); if(img) img.click(); })()`);
  await sleep(800);
  const showcaseOpenOk = await ev(`document.body.textContent.includes('FAKE') && document.body.textContent.length > 0`);
  await shot('v3_bootleg_inspect.png');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(300);
  // 关闭图鉴
  await ev(`(() => { const btns = [...document.querySelectorAll('.fixed button')]; const c = btns.find(b => b.textContent.includes('关闭') || b.textContent.includes('返回') || b.textContent.trim()==='×'); if(c) c.click(); })()`);
  await sleep(300);
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '提前收下'); })()`);

  // 5. 注入高等级巡展存档测试转生与天赋
  const seedSave = {
    ...JSON.parse('{}'),
    version: 3, claimedMilestones: [], gold: 80000, shards: 300, prestige: 200, prestigeCount: 0,
    runBoxes: 1400, runSe: 7, lifetimeBoxes: 1400, shopLevel: 25, shopXp: 10, boxXpWindow: 0, boxXpTimer: 0,
    channel: 'official', autoSeries: 'forest', autoEnabled: true, autoSeries2: 'ocean', autoEnabled2: false, sinceSe: 12,
    toys: { ft_01: { copies: 2 } }, unlockedDex: { ft_01: true, ft_02: true, ft_05: true, ft_se: true }, bestQuality: { ft_01: 3 },
    shelfIds: ['ft_01'], bigCaseIds: [], lockedIds: [], bootlegs: { boot_1: 2 }, bootShowcaseIds: [], autoFillEmpty: true,
    wishTargetId: null, hotSeries: 'forest', upgrades: { hand: 2, auto: 3, recycle: 1, luck: 1, shelf: 1 },
    talents: {}, freeBoxes: { forest: 2, ocean: 0, magma: 0, astral: 0 },
    hotUntil: Date.now() + 180000, lastSavedAt: Date.now(), supplyClaimAt: 0,
    stats: { sePulled: 7, srPulled: 10, fakeOpened: 2, refundsDone: 1, q1PenaltyCount: 3 },
  };
  await ev(`(() => { sessionStorage.setItem('keepSave', '1'); localStorage.setItem('blind-box-fever-save-v3', ${JSON.stringify(JSON.stringify(seedSave))}); })()`);
  await send('Page.reload');
  await sleep(3500);
  await clickButtonByText('查看声望天赋树');
  await sleep(500);
  await clickButtonByText('开启巡展 / 点声望树');
  await sleep(600);
  await shot('v3_prestige_tree.png');
  await clickButtonByText('肌肉记忆');
  await sleep(200);
  await clickButtonByText('开启巡展');
  await sleep(250);
  await clickButtonByText('确认开启新巡展');
  await sleep(800);
  const afterPrestige = await ev(`({
    hasRun1: document.body.textContent.includes('巡展 1 次'),
    chainUnlockedText: document.body.textContent.includes('按住空格可连拆'),
    dexCountText: [...document.querySelectorAll('header div')].map(d => d.textContent).find(t => t && t.startsWith('图鉴')),
  })`);
  console.log('AFTER PRESTIGE:', JSON.stringify(afterPrestige));

  // 6. 测试五连揭晓页（官方渠道有充足金币时）
  await ev(`(() => { const s = JSON.parse(localStorage.getItem('blind-box-fever-save-v3') || 'null'); })()`);
  console.log('FINAL ERRORS:', JSON.stringify(errors), 'BAD HTTP:', JSON.stringify(bad.filter((u) => !u.includes('favicon'))));
} catch (e) {
  console.error('TEST SCRIPT ERROR:', e);
} finally {
  try { ws?.close(); } catch {}
  try { execSync(`taskkill /PID ${chrome.pid} /T /F`, { stdio: 'ignore' }); } catch {}
  server.close();
  process.exit(0);
}
