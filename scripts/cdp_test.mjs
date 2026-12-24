import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const url = process.argv[2] || 'http://localhost:5179/';
const root = process.cwd();
const shotDir = path.join(root, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });

const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profileDir = path.join(os.tmpdir(), 'cp-chrome-test-' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--remote-debugging-port=9333',
    '--user-data-dir=' + profileDir,
    '--window-size=1440,980',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-dev-shm-usage',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws = null;
let msgId = 1;
const pending = new Map();
const errors = [];
const badResponses = [];

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = msgId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expr) {
  const res = await send('Runtime.evaluate', {
    expression: expr,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error('Eval error: ' + JSON.stringify(res.exceptionDetails.exception?.description || res.exceptionDetails.text));
  }
  return res.result?.value;
}

async function shot(name) {
  const res = await send('Page.captureScreenshot', { format: 'png' });
  const out = path.join(shotDir, name);
  fs.writeFileSync(out, Buffer.from(res.data, 'base64'));
  console.log('Saved screenshot:', out);
}

async function clickButtonText(text) {
  const ok = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.innerText.includes(${JSON.stringify(text)}) && !x.disabled && x.offsetParent);
    if (b) { b.click(); return true; }
    return false;
  })()`);
  return ok;
}

try {
  let targets = null;
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9333/json/list');
      targets = await r.json();
      if (targets.some((t) => t.type === 'page')) break;
    } catch {}
    await sleep(300);
  }
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res) => ws.addEventListener('open', res));

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id).resolve(msg.result || {});
      pending.delete(msg.id);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'unknown exception');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    } else if (msg.method === 'Network.responseReceived') {
      const st = msg.params.response?.status;
      if (st >= 400) badResponses.push(`${st} ${msg.params.response.url}`);
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(3000);
  await evaluate('localStorage.clear()');
  await send('Page.reload');
  await sleep(4500);

  await shot('01_main.png');
  const canvasCount = await evaluate(`document.querySelectorAll('canvas').length`);
  console.log('Canvas count:', canvasCount);

  // 1. 免费开 1 包流程
  console.log('Click free pack:', await clickButtonText('免费开 1 包'));
  await sleep(800);
  await shot('02_pack_sealed.png');

  await evaluate(`(() => {
    const modal = [...document.querySelectorAll('h2')].find(h => h.innerText.includes('翠野森灵') && h.closest('.fixed'))?.closest('.fixed');
    const img = modal?.querySelector('img');
    img?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return !!img;
  })()`);
  await sleep(1000);
  console.log('Click flip all:', await clickButtonText('全部翻开'));
  await sleep(2400);
  await shot('03_pack_reveal.png');
  const summaryBtnShown = await evaluate(`[...document.querySelectorAll('button')].some(b => b.innerText.includes('收入囊中') && b.offsetParent)`);
  console.log('Summary bar shown after flip all:', summaryBtnShown);
  console.log('Click close ceremony:', await clickButtonText('收入囊中'));
  await sleep(600);
  console.log('Ceremony modal closed:', await evaluate(`!document.querySelector('[data-pack-ceremony]')`));

  // 2. 领补给 + 十连
  await clickButtonText('领补给');
  await sleep(300);
  console.log('Click 10x forest:', await clickButtonText('十连 · 450金'));
  await sleep(700);
  await evaluate(`(() => {
    const h2 = [...document.querySelectorAll('h2')].find(h => h.innerText.includes('翠野森灵') && h.closest('.fixed'));
    const modal = h2?.closest('.fixed');
    modal?.querySelector('img')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await sleep(1000);
  await clickButtonText('全部翻开');
  await sleep(3200);
  await shot('04_ten_reveal.png');
  console.log('Click close 10x ceremony:', await clickButtonText('收入囊中'));
  await sleep(800);
  console.log('10x modal closed:', await evaluate(`!document.querySelector('[data-pack-ceremony]')`));

  // 3. 图鉴与升星详情
  console.log('Click binder tab:', await clickButtonText('图鉴收藏'));
  await sleep(1200);
  await shot('05_binder.png');
  await evaluate(`(() => {
    const imgs = [...document.querySelectorAll('img')].filter(i => i.src.includes('creatures/f_01.webp') && i.offsetParent);
    imgs[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await sleep(900);
  await shot('06_card_detail.png');
  await evaluate(`(() => {
    const svgs = [...document.querySelectorAll('svg.lucide-x')].filter(s => s.offsetParent);
    svgs[0]?.closest('button')?.click();
  })()`);
  await sleep(400);

  // 4. 强化页与自动战斗观察
  await clickButtonText('强化工坊');
  await sleep(500);
  await shot('07_upgrades.png');
  await clickButtonText('卡包商店');
  await sleep(6000); // 观察战斗推进
  await shot('08_battle_running.png');

  const summary = await evaluate(`(() => {
    const text = document.body.innerText;
    return {
      saved: !!localStorage.getItem('critter-packs-save-v1'),
      goldSnippet: text.match(/挂机产出/) ? true : false,
      canvasCount: document.querySelectorAll('canvas').length,
      imgsLoaded: [...document.querySelectorAll('img')].filter(i => i.offsetParent).map(i => ({ ok: i.complete && i.naturalWidth > 0, src: i.src.split('/').slice(-2).join('/') })).filter(x => !x.ok),
    };
  })()`);

  console.log('=== TEST SUMMARY ===');
  console.log(JSON.stringify({ canvasCount, summary, errors, badResponses: badResponses.filter(u => !u.includes('favicon')) }, null, 2));
} catch (e) {
  console.error('TEST FAILED:', e);
} finally {
  try {
    if (ws) {
      ws.send(JSON.stringify({ id: 9999, method: 'Browser.close' }));
      ws.close();
    }
  } catch {}
  await sleep(500);
  try {
    execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' });
  } catch {}
  try {
    fs.rmSync(profileDir, { recursive: true, force: true });
  } catch {}
}
process.exit(0);
