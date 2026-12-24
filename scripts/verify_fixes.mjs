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
await new Promise((r) => server.listen(5188, '127.0.0.1', r));

const prof = path.join(os.tmpdir(), 'cp-fix-' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9344', '--user-data-dir=' + prof,
  '--window-size=1440,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 1;
const pending = new Map();
const errors = [], bad = [];
const send = (method, params = {}) => new Promise((r) => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.value;
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join('screenshots', name), Buffer.from(r.data, 'base64'));
};

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9344/json/list')).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
    await sleep(200);
  }
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.removeItem('blind-box-fever-save-v1'); } catch(e){}` });
  await send('Page.navigate', { url: 'http://127.0.0.1:5188/' });
  await sleep(4000);

  // 1. 左栏 4 个盲盒包装图全部加载成功无破图
  const leftImgsOk = await ev(`[...document.querySelectorAll('aside button img')].every(i => i.complete && i.naturalWidth > 0)`);
  console.log('1. All left sidebar pack images load OK:', leftImgsOk);
  await shot('fix_final_01_sidebar.png');

  // 2. 当前徽标完整可见且不被其他卡片遮挡
  const badgeClear = await ev(`(() => {
    const b = [...document.querySelectorAll('aside span')].find(s => s.innerText.trim() === '当前');
    if (!b) return 'no badge';
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
    return hit === b || b.contains(hit);
  })()`);
  console.log('2. 当前 badge unclipped & unoccluded:', badgeClear);

  // 3. 无锯齿撕拉条、四叶草命名正确
  console.log('3. No tear strip in DOM:', await ev(`!document.querySelector('.tear-strip')`), '| 四叶草小龙 text:', await ev(`document.body.innerText.includes('四叶草小龙')`), '| 三叶草 absent:', await ev(`!document.body.innerText.includes('三叶草')`));

  // 4. 点击盲盒摇一摇 + 宝可梦星闪光效截图
  await ev(`(() => { const b = [...document.querySelectorAll('main div[title*="摇一摇"]')][0]; b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 780, clientY: 500 })); b?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 780, clientY: 500 })); })()`);
  await sleep(300);
  await shot('fix_final_02_shake_stars.png');
  await sleep(300);
  await shot('fig_check_captured_figure.png');

  // 连点主按钮 5 次看星闪爆发
  for (let i = 0; i < 5; i++) {
    await ev(`[...document.querySelectorAll('main button')].find(b => b.innerText.includes('拆盲盒'))?.click()`);
    await sleep(90);
  }
  await shot('fix_final_03_rapid_stars.png');

  // 5. 大图鉴赏模式检查图片边缘无水印（截图人工复核 + 角落像素检测 alpha 为 0）
  const cornerAlphaZero = await ev(`(() => {
    const img = [...document.querySelectorAll('main .group img')][0];
    if (!img) return false;
    const c = document.createElement('canvas');
    c.width = 440; c.height = 440;
    const ctx = c.getContext('2d');
    try { ctx.drawImage(img, 0, 0, 440, 440); } catch(e) { return 'draw fail'; }
    const d = ctx.getImageData(0, 370, 135, 70).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return false;
    return true;
  })()`);
  console.log('4. Showcase figure bottom-left watermark area fully transparent:', cornerAlphaZero);

  // 打开大图鉴赏并截图
  await ev(`(() => { const g = document.querySelector('main .group'); g?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
  await sleep(900);
  await shot('fix_final_04_showcase_clean.png');

  console.log('ERRORS:', JSON.stringify(errors), 'HTTP>=400:', JSON.stringify(bad.filter((u) => !u.includes('favicon'))));
  ws.close();
} finally {
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { server.close(); } catch {}
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
}
process.exit(0);
