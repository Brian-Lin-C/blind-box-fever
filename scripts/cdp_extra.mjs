import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const url = process.argv[2] || 'http://localhost:5179/';
const shotDir = path.join(process.cwd(), 'screenshots');
const profileDir = path.join(os.tmpdir(), 'cp-extra-' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9334', '--user-data-dir=' + profileDir,
  '--window-size=1440,980', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
let msgId = 1;
const pending = new Map();
const errors = [];
function send(method, params = {}) {
  return new Promise((resolve) => {
    const id = msgId++;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) console.error('EVAL EX:', JSON.stringify(r.exceptionDetails).slice(0, 300));
  return r.result?.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(shotDir, name), Buffer.from(r.data, 'base64'));
}

try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try {
      targets = await (await fetch('http://127.0.0.1:9334/json/list')).json();
      if (targets.some((t) => t.type === 'page')) break;
    } catch {}
    await sleep(300);
  }
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.text || 'ex');
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(3500);
  const t1 = await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes('图鉴收藏')); if (b) { b.click(); return b.innerText; } return 'notfound'; })()`);
  console.log('Tab click result:', t1);
  await sleep(1000);
  console.log('Binder active?', await ev(`document.body.innerText.includes('收集里程碑')`));
  const clicked = await ev(`(() => {
    const imgs = [...document.querySelectorAll('img')].filter(i => i.src.includes('creatures/f_01.webp') && i.offsetParent && i.getBoundingClientRect().left > 780);
    if (imgs[0]) { imgs[0].dispatchEvent(new MouseEvent('click', { bubbles: true })); return imgs.length; }
    return -1;
  })()`);
  console.log('Binder card click match count:', clicked);
  await sleep(900);
  await shot('09_card_detail_open.png');
  console.log('Detail modal visible:', await ev(`document.body.innerText.includes('当前战力')`));

  await ev(`[...document.querySelectorAll('svg.lucide-x')].filter(s => s.offsetParent)[0]?.closest('button')?.click()`);
  await sleep(500);

  // 离线收益：通过 addScriptToEvaluateOnNewDocument 在刷新后、游戏读取前注入旧时间戳（避开旧页面 beforeunload 覆盖）
  await ev(`(() => {
    const s = JSON.parse(localStorage.getItem('critter-packs-save-v1') || '{}');
    if (typeof s.gold !== 'number') s.gold = 600;
    s.lastSavedAt = Date.now() - 40 * 60 * 1000;
    window.__offlineSeed = JSON.stringify(s);
  })()`);
  const seed = await ev(`window.__offlineSeed || JSON.stringify({ lastSavedAt: Date.now() - 2400000, gold: 500, version: 1 })`);
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.setItem('critter-packs-save-v1', ${JSON.stringify(seed)}); } catch (e) {}`,
  });
  await send('Page.reload');
  await sleep(3500);
  await shot('10_offline_modal.png');
  console.log('Offline modal shown:', await ev(`document.body.innerText.includes('欢迎回来，卡牌收藏家')`));
  console.log('Errors:', JSON.stringify(errors));
} finally {
  try { if (ws) ws.close(); } catch {}
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
