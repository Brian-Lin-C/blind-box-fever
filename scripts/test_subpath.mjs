import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (!u.startsWith('/critter-packs/')) { res.writeHead(404); res.end(); return; }
  let rel = u.slice('/critter-packs/'.length) || 'index.html';
  const fp = path.join(process.cwd(), 'dist', rel);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
    const fallback = path.join(process.cwd(), 'dist', 'index.html');
    res.writeHead(200, { 'Content-Type': 'text/html' });
    fs.createReadStream(fallback).pipe(res);
    return;
  }
  res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise(r => server.listen(5181, '127.0.0.1', r));

const profileDir = path.join(process.env.TEMP || '.', 'cp-subpath-' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9336', '--user-data-dir=' + profileDir,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];
const bad = [];

try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9336/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch {}
    await sleep(300);
  }
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 1; const pending = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.text);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
  });
  const send = (method, params = {}) => new Promise(r => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:5181/critter-packs/' });
  await sleep(4500);
  const titleOk = await send('Runtime.evaluate', { expression: `document.body.innerText.includes('幻兽卡匣')`, returnByValue: true });
  console.log('Subpath title loaded:', titleOk.result?.value);
  await send('Runtime.evaluate', { expression: `localStorage.clear(); [...document.querySelectorAll('button')].find(b => b.innerText.includes('图鉴收藏'))?.click();` });
  await sleep(700);
  await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('img')].filter(i => i.src.includes('creatures/f_01.webp') && i.getBoundingClientRect().left > 780)[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))` });
  await sleep(1200);
  const centerCheck = await send('Runtime.evaluate', { expression: `(() => {
    const b = [...document.querySelectorAll('div')].find(d => d.className.includes('bg-black/75') && d.className.includes('fixed'));
    if (!b) return 'modal missing';
    const r = b.getBoundingClientRect();
    const inner = b.firstElementChild.getBoundingClientRect();
    return { backdropLeft: r.left, backdropWidth: r.width, innerCenterX: Math.round(inner.left + inner.width / 2) };
  })()`, returnByValue: true });
  console.log('Modal centering check:', JSON.stringify(centerCheck.result?.value));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('screenshots/11_subpath_modal_centered.png', Buffer.from(shot.data, 'base64'));
  console.log('Errors:', JSON.stringify(errors), 'Bad responses:', JSON.stringify(bad.filter(x => !x.includes('favicon'))));
  ws.close();
} finally {
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { server.close(); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
