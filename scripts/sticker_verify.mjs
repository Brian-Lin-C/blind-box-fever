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
await new Promise((r) => server.listen(5187, '127.0.0.1', r));

const prof = path.join(os.tmpdir(), 'cp-stk-' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9343', '--user-data-dir=' + prof,
  '--window-size=1440,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 1;
const pending = new Map();
const errors = [], bad = [];
const send = (method, params = {}) => new Promise((r) => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) console.log('EX:', r.exceptionDetails.exception?.description);
  return r.result?.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join('screenshots', name), Buffer.from(r.data, 'base64'));
};

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9343/json/list')).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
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
  await send('Page.navigate', { url: 'http://127.0.0.1:5187/' });
  await sleep(4000);

  await shot('stk_01_clean_shelf.png');
  console.log('scrollHeight:', await ev(`document.documentElement.scrollHeight`));

  // 1. 点击墙上展示架的第一只公仔 -> 大图鉴赏弹窗
  const clickedShelf = await ev(`(() => {
    const img = [...document.querySelectorAll('main img[title], main .group img')].find(i => i.closest('.group'));
    if (img) { img.closest('.group').dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; }
    return false;
  })()`);
  await sleep(800);
  console.log('Clicked shelf figure:', clickedShelf, 'Showcase modal open:', await ev(`document.body.innerText.includes('按住左右拖动旋转视角')`));
  // 点放大按钮测试缩放
  await ev(`[...document.querySelectorAll('button[title="放大"]')][0]?.click()`);
  await ev(`[...document.querySelectorAll('button[title="放大"]')][0]?.click()`);
  await sleep(500);
  await shot('stk_02_showcase_zoom.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('关闭'))?.click()`);
  await sleep(600);
  console.log('Showcase closed:', await ev(`!document.body.innerText.includes('按住左右拖动旋转视角')`));

  // 2. 撕拉条横向拖拽测试
  const stripPos = await ev(`(() => { const s = document.querySelector('main .tear-strip'); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.left + 15, y: r.top + r.height/2 }; })()`);
  console.log('Tear strip found:', stripPos);
  if (stripPos) {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: stripPos.x, y: stripPos.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: stripPos.x + 30, y: stripPos.y, button: 'left' });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: stripPos.x + 65, y: stripPos.y, button: 'left' });
    await sleep(120);
    await shot('stk_03_strip_dragging.png');
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: stripPos.x + 65, y: stripPos.y, button: 'left', clickCount: 1 });
    await sleep(120);
    await shot('stk_04_tearing_burst.png');
    await sleep(500);
  }

  // 3. 领补给 -> 解锁自动机 -> 启动 -> 桌面实拍
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('领免费补给'))?.click()`);
  await sleep(300);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('强化')) && false`);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '强化')?.click()`);
  await sleep(300);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('升级 · 450 金'))?.click()`);
  await sleep(500);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '启动')?.click()`);
  await sleep(2500);
  await shot('stk_05_main_with_machine.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '暂停')?.click()`);
  await sleep(200);

  // 4. 图鉴内点击图片直接弹出大图鉴赏（叠在图鉴上方）
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('图鉴收藏'))?.click()`);
  await sleep(800);
  await shot('stk_06_binder_sticker.png');
  await ev(`(() => {
    const imgs = [...document.querySelectorAll('img[src*="art/toys/ft_03"]')];
    imgs[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await sleep(800);
  console.log('Showcase opened from Binder image:', await ev(`document.body.innerText.includes('按住左右拖动旋转视角')`));
  await shot('stk_07_showcase_over_binder.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('关闭'))?.click()`);
  await sleep(400);
  console.log('Binder still open after closing showcase:', await ev(`document.body.innerText.includes('潮玩图鉴')`));

  console.log('ERRORS:', JSON.stringify(errors), 'HTTP>=400:', JSON.stringify(bad.filter((u) => !u.includes('favicon'))));
  ws.close();
} finally {
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { server.close(); } catch {}
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
}
process.exit(0);
