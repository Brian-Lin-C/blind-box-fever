import subprocess, time, json, os, pathlib, urllib.request, shutil

# Clean up any test chromes on debug port 9340 is done in finally
root = pathlib.Path.cwd()
prof = pathlib.Path(os.environ.get("TEMP", ".")) / f"cp-toy-test2-{int(time.time())}"
prof.mkdir(parents=True, exist_ok=True)

chrome = subprocess.Popen([
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "--headless=new", "--remote-debugging-port=9340",
    f"--user-data-dir={prof}",
    "--window-size=1440,900", "--no-first-run", "about:blank",
], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# Use Node with native WebSocket via child script to avoid python websocket dependency
node_script = root / "scripts/_run_ws_test.mjs"
node_code = r"""
import fs from 'node:fs';
const url = 'http://localhost:5184/';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let targets;
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch('http://127.0.0.1:9340/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch {}
  await sleep(200);
}
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 1; const pending = new Map();
const errors = [], bad = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
});
const send = (method, params = {}) => new Promise(r => { const i = id++; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) console.log('EVAL ERR:', r.exceptionDetails.exception?.description);
  return r.result?.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('screenshots/' + name, Buffer.from(r.data, 'base64'));
};

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
// 在下次文档加载前清空存档，避开 beforeunload 回写
await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (!window.__clearedOnce) { try { localStorage.removeItem('blind-box-fever-save-v1'); } catch(e){} }` });
await send('Page.navigate', { url });
await sleep(4000);

await shot('fix_01_main.png');
console.log('scrollHeight:', await ev(`document.documentElement.scrollHeight`));

// 原地连点主按钮 10 次（间隔 110ms），验证不弹窗且全部拆开
for (let i = 0; i < 10; i++) {
  await ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => (x.innerText.includes('拆开盲盒') || x.innerText.includes('免费拆盒')) && x.closest('main')); if (b) { b.click(); b.blur(); } })()`);
  await sleep(115);
}
console.log('Single open no modal:', await ev(`![...document.querySelectorAll('div.fixed')].some(el => el.className.includes('z-[85]') && el.offsetHeight > 0)`));
await shot('fix_02_rapid10.png');

// 等 3 秒让大隐藏横幅自动消失验证
await sleep(3200);
console.log('Chaser banner auto-dismissed:', await ev(`!document.body.innerText.includes('估值 ¥3.8K · 声望 +5')`));
await shot('fix_03_after_banner_gone.png');

// 拉丝带拖拽测试：模拟指针按下向上拉 90px 松开
const boxRect = await ev(`(() => { const r = document.querySelector('main img[alt$="盲盒"], main img[alt="森林茶会"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width/2, y: r.top + r.height*0.2 } : null; })()`);
console.log('Box rect found:', boxRect);
if (boxRect) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: boxRect.x, y: boxRect.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: boxRect.x, y: boxRect.y - 30, button: 'left' });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: boxRect.x, y: boxRect.y - 90, button: 'left' });
  await sleep(120);
  await shot('fix_04_ribbon_pulling.png');
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: boxRect.x, y: boxRect.y - 90, button: 'left', clickCount: 1 });
  await sleep(600);
}

// 自动机解锁并高速运转
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('领免费补给'))?.click()`);
await sleep(300);
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('流水线强化'))?.click()`);
await sleep(300);
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('升级 · 450 金'))?.click()`);
await sleep(500);
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '启动')?.click()`);
await sleep(2200);
await shot('fix_05_machine_running.png');
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '暂停')?.click()`);

// 空格键连发测试 6 次
await ev(`document.activeElement && document.activeElement.blur()`);
for (let i = 0; i < 6; i++) {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
  await sleep(90);
}
await sleep(400);
await shot('fix_06_space_combo.png');

// 读游戏 DOM 显示的已拆盒数（左侧未解锁提示里有“已拆 X”）
const domOpened = await ev(`document.body.innerText.match(/已拆 (\\d+)/)?.[1] || 'unknown'`);
console.log('DOM opened boxes count:', domOpened);

// 图鉴第二页与详情
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('图鉴与涂装'))?.click()`);
await sleep(900);
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('第 2 页'))?.click()`);
await sleep(600);
await shot('fix_07_binder_p2.png');
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === '合上' || b.innerText.includes('合上'))?.click()`);
await sleep(600);

// 端盒弹窗
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('端盒 12连'))?.click()`);
await sleep(200);
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('端盒盛宴'))?.click()`);
await sleep(1000);
await shot('fix_08_case_facedown.png');
// 用固定主按钮连续点 4 次逐张翻开
for (let i = 0; i < 4; i++) {
  await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('翻开下一只'))?.click()`);
  await sleep(180);
}
await shot('fix_09_case_partial4.png');
await ev(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('全部翻开'))?.click()`);
await sleep(2600);
await shot('fix_10_case_all12.png');

console.log('CONSOLE ERRORS:', JSON.stringify(errors));
console.log('HTTP >=400:', JSON.stringify(bad.filter(u => !u.includes('favicon'))));
ws.close();
process.exit(0);
"""
node_script.write_text(node_code, encoding="utf-8")

try:
    subprocess.run(["node", str(node_script)], timeout=110, check=True)
finally:
    try:
        subprocess.run(["taskkill", "//PID", str(chrome.pid), "//T", "//F"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        pass
    try:
        shutil.rmtree(prof, ignore_errors=True)
    except Exception:
        pass
