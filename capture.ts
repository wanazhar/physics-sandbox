import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const cached = resolve(homedir(), '.cache/ms-playwright/chromium_headless_shell-1255',
  process.arch === 'arm64' ? 'chrome-headless-shell-linux-arm64' : 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const executable = process.env.CHROMIUM_PATH ?? (existsSync(cached) ? cached : 'chromium-browser');
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};
const server = createServer((request, response) => {
  const name = request.url === '/' ? '/index.html' : request.url ?? '';
  if (!/^\/[\w-]+\.(?:html|js|css)$/.test(name)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const bytes = readFileSync(resolve(root, 'game', name.slice(1)));
    response.writeHead(200, { 'Content-Type': mime[extname(name)] }).end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise<void>((ok, reject) => server.once('error', reject).listen(0, '127.0.0.1', ok));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('No local server address');

const chrome = spawn(executable, ['--headless', '--no-sandbox', '--disable-dev-shm-usage',
  '--disable-background-networking', '--remote-debugging-pipe', '--no-startup-window'],
{ stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] });
const stdin = chrome.stdio[3]!;
const stdout = chrome.stdio[4]!;
type Reply = { id?: number; result?: any; error?: { message: string }; method?: string; params?: any };
let sequence = 0;
let buffer = '';
let sessionId: string | undefined;
let pageError: string | undefined;
const pending = new Map<number, { ok: (value: any) => void; reject: (error: Error) => void }>();
function fail(error: Error) {
  for (const pair of pending.values()) pair.reject(error);
  pending.clear();
}
chrome.once('error', fail);
chrome.once('exit', code => fail(new Error('Chromium exited with code ' + code)));
stdin.on('error', fail);
stdout.setEncoding('utf8');
stdout.on('data', (chunk: string) => {
  buffer += chunk;
  let end: number;
  while ((end = buffer.indexOf('\0')) !== -1) {
    const message = JSON.parse(buffer.slice(0, end)) as Reply;
    buffer = buffer.slice(end + 1);
    if (message.method === 'Runtime.exceptionThrown') {
      pageError = message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text;
    }
    const call = pending.get(message.id ?? -1);
    if (!call) continue;
    pending.delete(message.id!);
    if (message.error) call.reject(new Error(message.error.message));
    else call.ok(message.result);
  }
});
function send(method: string, params: object = {}) {
  const id = ++sequence;
  return new Promise<any>((ok, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Chromium did not respond to ' + method));
    }, 12000);
    pending.set(id, {
      ok: value => { clearTimeout(timer); ok(value); },
      reject: error => { clearTimeout(timer); reject(error); },
    });
    stdin.write(JSON.stringify({ id, sessionId, method, params }) + '\0');
  });
}

async function evaluate(expression: string) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

async function until(expression: string) {
  const deadline = Date.now() + 12000;
  do {
    if (pageError) throw new Error(pageError);
    if (await evaluate(expression)) return;
    await wait(10);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for ' + expression);
}

async function key(code: string, down: boolean) {
  await send('Input.dispatchKeyEvent', { type: down ? 'rawKeyDown' : 'keyUp', code,
    key: code === 'Space' ? ' ' : code.at(-1)?.toLowerCase() });
}

async function press(code: string) {
  await key(code, true);
  await key(code, false);
}

async function mouse(type: string, x: number, y: number, down = false) {
  const rect = await evaluate('document.querySelector("#field").getBoundingClientRect().toJSON()');
  await send('Input.dispatchMouseEvent', { type, x: rect.left + x * rect.width / 1000,
    y: rect.top + y * rect.height / 560, button: type === 'mouseMoved' ? 'none' : 'left',
    buttons: Number(down), clickCount: 1 });
}

async function shot(name: string) {
  if (pageError) throw new Error(pageError);
  const output = resolve(root, 'screenshots');
  const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > 256 * 1024) throw new Error(name + ' exceeds the screenshot cap');
  mkdirSync(output, { recursive: true });
  writeFileSync(resolve(output, name), bytes);
}

const clock = (seconds: number) => until(`parseFloat(document.querySelector('#clock').textContent) >= ${seconds}`);
const click = (selector: string) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:' + address.port + '/' });
  await until('document.querySelector("#count")?.textContent.includes("10 PARTS")');

  await key('KeyD', true);
  await press('Space');
  await clock(1.18);
  await key('KeyW', true);
  await clock(1.47);
  await key('KeyW', false);
  await clock(1.75);
  await shot('01-cover.png');
  await clock(2.22);
  await key('KeyD', false);
  await key('KeyA', true);
  await clock(2.81);
  await key('KeyA', false);

  await click('[data-site="salvage"]');
  await mouse('mousePressed', 326, 375, true);
  await mouse('mouseReleased', 326, 375);
  await until('document.querySelector("#count").textContent.includes("9 PARTS")');
  await press('Space');
  await clock(2.55);
  await shot('02-tower-collapse.png');
  await until('document.querySelector("#progress").textContent.includes("CONTRACT COMPLETE")');
  await shot('04-salvage-delivered.png');

  await click('[data-site="yard"]');
  await press('Digit3');
  for (const [x, y, a, b] of [[282,455,356,347],[356,347,433,455],[248,343,565,343]]) {
    await mouse('mouseMoved', x, y);
    await mouse('mousePressed', x, y, true);
    await mouse('mouseMoved', a, b, true);
    await mouse('mouseReleased', a, b);
  }
  await press('Digit1');
  for (const x of [294, 348, 402]) {
    await mouse('mousePressed', x, 310, true);
    await mouse('mouseReleased', x, 310);
  }
  await press('Digit3');
  await mouse('mouseMoved', 563, 341);
  await mouse('mousePressed', 563, 341, true);
  await mouse('mouseMoved', 730, 279, true);
  await until('document.querySelector("#count").textContent.includes("6 PARTS")');
  await evaluate('new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))');
  await shot('03-building-a-gantry.png');
  await mouse('mouseReleased', 730, 279);
} finally {
  chrome.kill();
  server.close();
}
