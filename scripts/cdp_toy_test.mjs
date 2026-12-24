import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const url = process.argv[2] || 'http://localhost:5184/';
const shotDir = path.join(process.cwd(), 'screenshots');
const profileDir = path.join(os.tmpdir(), 'cp-toy-' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9339', '--user-data-dir=' + profileDir,
  '--window-size=1440,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, msgId = 1;
const pending = new Map();
const errors = [], bad = [];
const send = (method, params = {}) => new Promise((r) => { const id = msgId++; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) console.log('EX:', r.exceptionDetails.exception?.description);
  return r.result?.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shotDir, name), Buffer.from(r.data, 'base64'));
}

try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9339/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch {}
    await sleep(300);
  }
  ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? '').join(' '));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(3000);
  // 清存档重开干净档
  await ev(`localStorage.clear()`);
  await ev(`window.location.reload()`);
  await sleep(4000);

  await shot('toy_01_start.png');
  console.log('Desktop scrollHeight:', await ev(`document.documentElement.scrollHeight`));

  // 连点主按钮 8 次测试原地狂拆不弹窗
  const btnSel = `[...document.querySelectorAll('button')].find(b => b.innerText.includes('免费拆盒') || b.innerText.includes('拆开盲盒'))`;
  for (let i = 0; i < 8; i++) {
    await ev(`(() => { const b = ${btnSel}; if (b) { b.click(); b.blur(); } })()`);
    await sleep(140);
  }
  await shot('toy_02_rapid8.png');
  console.log('Modal opened on single rapid open (should be false):', await ev(`!!document.querySelector('.fixed.z-\\[85\\]')`));
  console.log('Boxes opened after 8 clicks:', await ev(`JSON.parse(localStorage.getItem('blind-box-fever-save-v1') || '{}').stats?.boxesOpened`));

  // 测试空格键连发拆盒 6 次
  for (let i = 0; i < 6; i++) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
    await sleep(130);
  }
  await sleep(600);
  await shot('toy_03_space_combo.png');

  // 解锁自动开盒机并启动，观察自动流水线
  await ev(`(() => {
    [...document.querySelectorAll('button')].find(b => b.innerText.includes('流水线强化'))?.click();
  })()`);
  await sleep(300);
  // 用补给先补金币，再买自动机
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('领免费补给'))?.click()`);
  await sleep(200);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('升级 · 450 金'))?.click()`);
  await sleep(500);
  await shot('toy_04_machine_unlocked.png');
  // 点右栏启动
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '启动')?.click()`);
  await sleep(2500);
  await shot('toy_05_auto_running.png');

  // 图鉴测试
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('图鉴与涂装'))?.click()`);
  await sleep(1000);
  await shot('toy_06_binder_page1.png');
  // 翻到第2页看 SE 展位
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('第 2 页'))?.click()`);
  await sleep(700);
  await shot('toy_07_binder_page2.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('合上'))?.click()`);
  await sleep(500);

  // 端盒模式测试（切到端盒 12连 然后点主按钮）
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('选盲盒'))?.click()`);
  await sleep(200);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('端盒 12连'))?.click()`);
  await sleep(200);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('端盒盛宴'))?.click()`);
  await sleep(1000);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('全部翻开'))?.click()`);
  await sleep(2500);
  await shot('toy_08_case12_reveal.png');

  console.log('Errors:', JSON.stringify(errors), 'BadResponses:', JSON.stringify(bad.filter(x => !x.includes('favicon'))));
} finally {
  try { if (ws) ws.close(); } catch {}
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
