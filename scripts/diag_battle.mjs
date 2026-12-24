import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const profileDir = path.join(os.tmpdir(), 'cp-diag-' + Date.now());
fs.mkdirSync(profileDir, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9338', '--user-data-dir=' + profileDir,
  '--window-size=1440,900', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
try {
  let targets;
  for (let i = 0; i < 40; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9338/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch {}
    await sleep(300);
  }
  const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 1; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://localhost:5182/' });
  await sleep(5000);
  const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const c = document.querySelector('canvas');
    if (!c) return 'no canvas';
    const rect = c.getBoundingClientRect();
    const pr = c.parentElement.getBoundingClientRect();
    const cs = getComputedStyle(c);
    const app = window.__battleApp;
    const stageInfo = app ? { scale: [app.stage.scale.x, app.stage.scale.y], pos: [app.stage.position.x, app.stage.position.y], children: app.stage.children.map(ch => ({ type: ch.constructor.name, n: ch.children?.length, vis: ch.visible, alpha: ch.alpha, kids: ch.children?.slice(0,4).map(k => ({ pos: [Math.round(k.x), Math.round(k.y)], vis: k.visible, w: Math.round(k.width), h: Math.round(k.height) })) })), rendererType: app.renderer.type } : null;
    return { stageInfo, attrW: c.width, attrH: c.height, rect: [rect.x, rect.y, rect.width, rect.height], parentRect: [pr.x, pr.y, pr.width, pr.height], styleW: cs.width, styleH: cs.height, display: cs.display, opacity: cs.opacity };
  })()` });
  console.log(JSON.stringify(r.result?.value, null, 2));
  ws.close();
} finally {
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
