import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const profileDir = path.join(os.tmpdir(), 'cp-inspect-' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9335', '--user-data-dir=' + profileDir, 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9335/json/list')).json(); if (targets.some(t=>t.type==='page')) break; } catch {}
    await sleep(300);
  }
  const ws = new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 1; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); } });
  const send = (method, params={}) => new Promise(r => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5179/' });
  await sleep(3500);
  const res = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    [...document.querySelectorAll('button')].find(x => x.innerText.includes('图鉴收藏'))?.click();
    return 'clicked';
  })()` });
  await sleep(800);
  await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('img')].filter(i => i.src.includes('creatures/f_01.webp') && i.offsetParent && i.getBoundingClientRect().left > 780)[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))` });
  await sleep(1200);
  const info = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const backdrop = [...document.querySelectorAll('div')].find(d => d.className.includes('bg-black/75') && d.className.includes('z-\\[75\\]')) || [...document.querySelectorAll('div')].find(d => d.className.includes('z-[75]'));
    if (!backdrop) return 'no backdrop found';
    const chain = [];
    let el = backdrop;
    while (el && chain.length < 10) {
      const cs = getComputedStyle(el);
      chain.push({ cls: el.className.slice(0,80), pos: cs.position, transform: cs.transform, filter: cs.filter, willChange: cs.willChange, rect: [Math.round(el.getBoundingClientRect().x), Math.round(el.getBoundingClientRect().y), Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)] });
      el = el.parentElement;
    }
    const inner = backdrop.firstElementChild;
    return { backdropRect: backdrop.getBoundingClientRect().toJSON(), innerRect: inner.getBoundingClientRect().toJSON(), innerTransform: getComputedStyle(inner).transform, chain };
  })()` });
  console.log(JSON.stringify(info.result?.value, null, 2));
  ws.close();
} finally {
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
