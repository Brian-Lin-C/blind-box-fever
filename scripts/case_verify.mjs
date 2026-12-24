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
await new Promise((r) => server.listen(5186, '127.0.0.1', r));

const prof = path.join(os.tmpdir(), 'cp-case-' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9342', '--user-data-dir=' + prof,
  '--window-size=1440,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 1;
const pending = new Map();
const errors = [];
const send = (method, params = {}) => new Promise((r) => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.value;
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join('screenshots', name), Buffer.from(r.data, 'base64'));
};

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9342/json/list')).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
    await sleep(200);
  }
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.text);
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.removeItem('blind-box-fever-save-v1'); } catch(e){}` });
  await send('Page.navigate', { url: 'http://127.0.0.1:5186/' });
  await sleep(4000);
  await shot('final_clean_label.png');

  // 切到端盒模式（当前就在选盲盒标签）
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('端盒 12连'))?.click()`);
  await sleep(250);
  console.log('Button text after selecting case12:', await ev(`[...document.querySelectorAll('main button')].map(b => b.innerText).find(t => t.includes('端盒盛宴'))`));
  await ev(`[...document.querySelectorAll('main button')].find(b => b.innerText.includes('端盒盛宴'))?.click()`);
  await sleep(1000);
  await shot('final_case_facedown.png');

  // 固定主按钮逐张翻 4 张
  for (let i = 0; i < 4; i++) {
    await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('翻开下一只'))?.click()`);
    await sleep(180);
  }
  await shot('final_case_partial.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('全部翻开'))?.click()`);
  await sleep(2600);
  await shot('final_case_all.png');
  console.log('Case modal open & errors:', errors.length === 0, JSON.stringify(errors));
  ws.close();
} finally {
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { server.close(); } catch {}
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
}
process.exit(0);
