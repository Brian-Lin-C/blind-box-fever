import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const url = process.argv[2] || 'http://localhost:5182/';
const shotDir = path.join(process.cwd(), 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });
const profileDir = path.join(os.tmpdir(), 'cp-v2-' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9337', '--user-data-dir=' + profileDir,
  '--window-size=1440,900', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, msgId = 1;
const pending = new Map();
const errors = [], bad = [];
const send = (method, params = {}) => new Promise((r) => { const id = msgId++; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) console.log('EVAL EX:', r.exceptionDetails.exception?.description);
  return r.result?.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shotDir, name), Buffer.from(r.data, 'base64'));
}

try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9337/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch {}
    await sleep(300);
  }
  ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.text || 'ex');
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? '').join(' '));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(4000);
  await shot('v2_01_table.png');
  console.log('No vertical scroll on desktop:', await ev(`document.documentElement.scrollHeight <= 902`), await ev(`document.documentElement.scrollHeight`));

  // 点击撕开卡包按钮
  console.log('Click main pack button:', await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes('免费撕包')); if (b) { b.click(); return true; } return false; })()`));
  await sleep(900);
  await shot('v2_02_pack.png');
  await ev(`(() => {
    const h2 = [...document.querySelectorAll('h2')].find(h => h.innerText.includes('翠野森灵') && h.closest('.fixed'));
    h2?.closest('.fixed')?.querySelector('img')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await sleep(900);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('全部翻开'))?.click()`);
  await sleep(2200);
  await shot('v2_03_reveal.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('收入囊中'))?.click()`);
  await sleep(1000);

  // 再开十连填充桌面散落卡
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('十连 9折'))?.click()`);
  await sleep(200);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('免费补给金币'))?.click()`);
  await sleep(200);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('撕开卡包') || b.innerText.includes('免费撕包'))?.click()`);
  await sleep(700);
  await ev(`(() => {
    const h2 = [...document.querySelectorAll('h2')].find(h => h.closest('.fixed'));
    h2?.closest('.fixed')?.querySelector('img')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await sleep(900);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('全部翻开'))?.click()`);
  await sleep(2500);
  await shot('v2_04_ten.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('收入囊中'))?.click()`);
  await sleep(900);
  await shot('v2_05_table_scattered.png');

  // 卡册弹窗
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('翻开图鉴卡册'))?.click()`);
  await sleep(1200);
  await shot('v2_06_binder.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('合上卡册'))?.click()`);
  await sleep(500);

  // 强化工具栏
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('强化工具'))?.click()`);
  await sleep(600);
  await shot('v2_07_tools.png');

  console.log('Errors:', JSON.stringify(errors), 'Bad:', JSON.stringify(bad.filter(x => !x.includes('favicon'))));
} finally {
  try { if (ws) ws.close(); } catch {}
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
