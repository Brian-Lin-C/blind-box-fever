import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execSync } from 'node:child_process';

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).slice(1) || 'index.html';
  let fp = path.join(process.cwd(), 'dist', rel);
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(process.cwd(), 'dist', 'index.html');
  res.writeHead(200, { 'Content-Type': mime[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise((r) => server.listen(5185, '127.0.0.1', r));

const prof = path.join(os.tmpdir(), 'cp-final-' + Date.now());
fs.mkdirSync(prof, { recursive: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--remote-debugging-port=9341', '--user-data-dir=' + prof,
  '--window-size=1440,900', '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
let id = 1;
const pending = new Map();
const errors = [], bad = [];
const send = (method, params = {}) => new Promise((r) => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) console.log('EVAL EX:', r.exceptionDetails.exception?.description);
  return r.result?.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join('screenshots', name), Buffer.from(r.data, 'base64'));
};

try {
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9341/json/list')).json(); if (targets.some((t) => t.type === 'page')) break; } catch {}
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
  await send('Page.navigate', { url: 'http://127.0.0.1:5185/' });
  await sleep(4200);

  await shot('final_01_start.png');
  console.log('1. Desktop one-screen scrollHeight:', await ev(`document.documentElement.scrollHeight`));

  // 连点主按钮 12 次（原地狂拆）
  for (let i = 0; i < 12; i++) {
    await ev(`(() => { const b = [...document.querySelectorAll('main button')].find(x => (x.innerText.includes('拆开盲盒') || x.innerText.includes('免费拆盒'))); if (b) { b.click(); b.blur(); } })()`);
    await sleep(95);
  }
  await shot('final_02_rapid12.png');
  console.log('2. Rapid 12 single-opens no modal:', await ev(`![...document.querySelectorAll('div.fixed')].some(el => el.className.includes('z-[85]') && el.offsetHeight > 0)`));
  await sleep(2900);
  await shot('final_03_clean_table.png');

  // 丝带拖拽测试
  const r = await ev(`(() => { const b = document.querySelector('main img[src*="box_forest"]')?.getBoundingClientRect() || document.querySelectorAll('main img')[5]?.getBoundingClientRect(); return b ? { x: b.left + b.width/2, y: b.top + b.height*0.45 } : null; })()`);
  if (r) {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y - 35, button: 'left' });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y - 95, button: 'left' });
    await sleep(80);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y - 95, button: 'left', clickCount: 1 });
    await sleep(400);
    console.log('3. Ribbon pull gesture completed OK');
  }

  // 领补给 -> 解锁自动机 -> 启动 -> 加速升级到高速
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('领免费补给'))?.click()`);
  await sleep(300);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('流水线强化'))?.click()`);
  await sleep(300);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('升级 · 450 金'))?.click()`);
  await sleep(500);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '启动')?.click()`);
  await sleep(2500);
  await shot('final_04_auto_machine.png');
  console.log('4. Auto machine running:', await ev(`document.body.innerText.includes('运转中') || document.body.innerText.includes('暂停')`));

  // 图鉴遍历全部 4 系列 × 2 页，检查 52 张图全部加载成功无破图
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('暂停'))?.click()`);
  await sleep(200);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('图鉴与涂装'))?.click()`);
  await sleep(800);
  await shot('final_05_binder_p1.png');
  const seriesNames = ['森林茶会', '深海果冻', '暗黑机甲', '星界神话'];
  let allImagesOk = true;
  for (const sn of seriesNames) {
    await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('${sn}') && b.closest('.book-spread'))?.click()`);
    await sleep(400);
    for (const pg of [1, 2]) {
      await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('第 ${pg} 页') && b.closest('.book-spread'))?.click()`);
      await sleep(400);
      const badImgs = await ev(`[...document.querySelectorAll('.book-spread img')].filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.src)`);
      if (badImgs && badImgs.length > 0) { allImagesOk = false; console.log('BAD IMG in', sn, pg, badImgs); }
      if (sn === '森林茶会' && pg === 2) await shot('final_06_binder_forest_p2.png');
    }
  }
  console.log('5. All 52 toy images load cleanly across all series/pages:', allImagesOk);
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('合上'))?.click()`);
  await sleep(500);

  // 端盒 12 连：逐张翻开 4 张 -> 全部翻开
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('端盒 12连'))?.click()`);
  await sleep(200);
  await ev(`[...document.querySelectorAll('main button')].find(b => b.innerText.includes('端盒盛宴'))?.click()`);
  await sleep(900);
  for (let i = 0; i < 4; i++) {
    await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('翻开下一只'))?.click()`);
    await sleep(200);
  }
  await shot('final_07_case_partial.png');
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('全部翻开'))?.click()`);
  await sleep(2600);
  await shot('final_08_case_all.png');

  // 等存档落盘后读取统计
  await sleep(2500);
  const stats = await ev(`JSON.parse(localStorage.getItem('blind-box-fever-save-v1') || '{}').stats`);
  console.log('6. Saved stats:', JSON.stringify(stats));
  console.log('CONSOLE ERRORS:', JSON.stringify(errors));
  console.log('HTTP >=400:', JSON.stringify(bad.filter((u) => !u.includes('favicon'))));
  ws.close();
} finally {
  try { execSync(`taskkill //PID ${chrome.pid} //T //F`, { stdio: 'ignore' }); } catch {}
  try { server.close(); } catch {}
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
}
process.exit(0);
