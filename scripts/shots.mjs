/**
 * CampusOs visual capture — screenshots the exported web build through
 * CDP (same plumbing as e2e.mjs, no puppeteer needed) so design changes
 * (e.g. the black-border removal) can be reviewed as images.
 *
 * Shots land in shots/:
 *   01-login.png   02-dashboard.png   03-calendar.png
 *   04-classes.png 05-settings.png    06-dark.png
 *
 * Usage:  node scripts/shots.mjs     (serves dist/ on :8090 if needed)
 */
import { spawn, execFileSync } from 'node:child_process';
import { rmSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'shots');
const PORT = 9800 + (process.pid % 150);
const DEBUG = `http://127.0.0.1:${PORT}`;
const APP = 'http://127.0.0.1:8090/';
const PROFILE = join(tmpdir(), 'campusos-shots-profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BROWSERS = [
  process.env.E2E_BROWSER, 'chromium', 'chromium-browser',
  'google-chrome', 'google-chrome-stable', 'brave-browser', 'brave',
].filter(Boolean);

function pickBrowser() {
  for (const bin of BROWSERS) {
    try { execFileSync('which', [bin], { stdio: 'ignore' }); return bin; } catch { /* next */ }
  }
  throw new Error(`no supported browser (tried: ${BROWSERS.join(', ')})`);
}

let id = 0;
const pending = new Map();
let myServer = null;

async function ensureServer() {
  try {
    const r = await fetch(APP);
    if (r.ok) return;
  } catch { /* nobody home */ }
  if (!existsSync(DIST)) throw new Error('dist/ missing — run: npx expo export --platform web');
  console.log('  (serving dist/ on :8090)');
  myServer = spawn('python3', ['-m', 'http.server', '8090', '--bind', '127.0.0.1', '--directory', DIST], { stdio: 'ignore' });
  for (let i = 0; i < 20; i += 1) {
    try { const r = await fetch(APP); if (r.ok) return; } catch { /* not yet */ }
    await sleep(400);
  }
  throw new Error('static server failed to start on :8090');
}

async function launchBrowser() {
  const bin = pickBrowser();
  console.log(`  (browser: ${bin}, cdp port: ${PORT})`);
  rmSync(PROFILE, { recursive: true, force: true });
  const proc = spawn(bin, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--disable-extensions', '--hide-scrollbars', '--window-size=440,940',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, 'about:blank',
  ], { stdio: 'ignore' });
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`${DEBUG}/json/version`); if (r.ok) return proc; } catch { /* not yet */ }
    await sleep(500);
  }
  proc.kill();
  throw new Error('CDP never came up');
}

async function main() {
  await ensureServer();
  mkdirSync(OUT, { recursive: true });
  const browser = await launchBrowser();
  const cleanup = () => {
    try { browser.kill(); } catch { /* gone */ }
    try { execFileSync('pkill', ['-f', 'campusos-shots-profile']); } catch { /* none */ }
    if (myServer) { try { myServer.kill(); } catch { /* gone */ } }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => process.exit(130));

  const res = await fetch(`${DEBUG}/json/new?${encodeURIComponent(APP)}`, { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, bad) => {
    ws.addEventListener('open', ok);
    ws.addEventListener('error', () => bad(new Error('ws error')));
  });
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, resolve);
    ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => reject(new Error(`timeout: ${method}`)), 20000);
  });

  await send('Runtime.enable');
  await send('Page.enable');

  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(String(r.result.exceptionDetails.text));
    return r.result?.result?.value;
  };

  const click = (label) =>
    evalJs(`(() => {
      const el = [...document.querySelectorAll('[aria-label]')]
        .find((n) => n.getAttribute('aria-label') === ${JSON.stringify(label)});
      if (!el) return false;
      el.click();
      return true;
    })()`);

  /** Real mouse press/release at the element's centre (drives RNW switches). */
  const tap = async (label) => {
    const rect = await evalJs(`(() => {
      const el = [...document.querySelectorAll('[aria-label]')]
        .find((n) => n.getAttribute('aria-label') === ${JSON.stringify(label)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    })()`);
    if (!rect) return false;
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', {
        type, x: rect.x, y: rect.y, button: 'left', clickCount: 1,
      });
    }
    return true;
  };

  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const data = r.result?.data;
    if (!data) throw new Error(`no screenshot data for ${name}`);
    writeFileSync(join(OUT, name), Buffer.from(data, 'base64'));
    console.log(`  📸 shots/${name}`);
  };

  console.log('\nShots · boot + login');
  await sleep(6500);
  await shot('01-login.png');

  await click('Fill Student demo credentials');
  await sleep(600);
  await click('Sign in');
  await sleep(3000);
  await shot('02-dashboard.png');

  console.log('Shots · navigation');
  // No bottom tabs — reach Schedule/Classroom through the burger menu.
  await click('Open menu');
  await sleep(1000);
  await click('Schedule');
  await sleep(1600);
  await shot('03-calendar.png');

  await click('Open menu');
  await sleep(1000);
  await click('Classroom');
  await sleep(1600);
  await shot('04-classes.png');

  console.log('Shots · settings + dark theme');
  await click('Open menu');
  await sleep(1000);
  await click('Settings');
  await sleep(1600);
  await shot('05-settings.png');

  const toggled = await tap('Toggle dark theme');
  console.log(`  (dark switch tapped: ${toggled})`);
  await sleep(1800);
  await shot('06-dark.png');

  ws.close();
  console.log(`\n  done → ${OUT}`);
  process.exit(0);
}

main().catch((e) => {
  console.error('\nshots crashed:', e.message);
  process.exit(1);
});
