/**
 * CampusOs E2E smoke test — drives the exported web build headlessly
 * through the real UI via the Chrome DevTools Protocol (raw WebSocket,
 * no puppeteer/playwright needed).
 *
 * Flow: boot (fresh profile → login screen) → demo chip → Sign in
 *       → Dashboard → drawer → Schedule → drawer → Classroom
 *       → drawer → Settings → change-password modal
 *
 * Usage:
 *   npm run test:e2e              (auto-serves dist/ on :8090 if needed)
 *   E2E_BROWSER=chromium npm run test:e2e   to force a specific browser
 *
 * Robustness: unique CDP port per run, kills leftovers using this test's
 * profile dir, clean profile every run, visibility-aware assertions
 * (drawer content is always in the DOM, so we check on-screen geometry).
 *
 * NOTE: body-text matching is lower-cased — the UI uppercases many labels
 * via Tailwind, and Element.innerText reflects text-transform.
 */
import { spawn, execFileSync } from 'node:child_process';
import { rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const PORT = 9400 + (process.pid % 400);
const DEBUG = `http://127.0.0.1:${PORT}`;
const APP = 'http://127.0.0.1:8090/';
const PROFILE = join(tmpdir(), 'campusos-e2e-profile');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BROWSERS = [
  process.env.E2E_BROWSER,
  'chromium',
  'chromium-browser',
  'google-chrome',
  'google-chrome-stable',
  'brave-browser',
  'brave',
].filter(Boolean);

function pickBrowser() {
  for (const bin of BROWSERS) {
    try {
      execFileSync('which', [bin], { stdio: 'ignore' });
      return bin;
    } catch { /* next */ }
  }
  throw new Error(`no supported browser found (tried: ${BROWSERS.join(', ')})`);
}

let id = 0;
const pending = new Map();
const problems = [];
let lastBody = '';
let myServer = null;

/** Serve dist/ on :8090 if nothing is listening there yet. */
async function ensureServer() {
  try {
    const r = await fetch(APP);
    if (r.ok) return;
  } catch { /* nobody home */ }
  if (!existsSync(DIST)) {
    throw new Error('dist/ not found — run `npm run export:web` first');
  }
  console.log('  (serving dist/ on :8090)');
  myServer = spawn('python3', ['-m', 'http.server', '8090', '--bind', '127.0.0.1', '--directory', DIST], {
    stdio: 'ignore',
  });
  for (let i = 0; i < 20; i += 1) {
    try {
      const r = await fetch(APP);
      if (r.ok) return;
    } catch { /* not yet */ }
    await sleep(400);
  }
  throw new Error('static server failed to start on :8090');
}

async function launchBrowser() {
  const bin = pickBrowser();
  console.log(`  (browser: ${bin}, cdp port: ${PORT})`);

  // remove leftovers from earlier runs so we never drive a stale instance
  try { execFileSync('pkill', ['-f', 'campusos-e2e-profile']); } catch { /* none */ }
  await sleep(700);
  rmSync(PROFILE, { recursive: true, force: true });

  const proc = spawn(
    bin,
    [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
      '--disable-extensions', '--hide-scrollbars', '--window-size=440,940',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${PROFILE}`, 'about:blank',
    ],
    { stdio: 'ignore' },
  );
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`${DEBUG}/json/version`);
      if (r.ok) return proc;
    } catch { /* not up yet */ }
    await sleep(500);
  }
  proc.kill();
  throw new Error('CDP never came up');
}

async function main() {
  await ensureServer();
  const browser = await launchBrowser();
  const cleanup = () => {
    try { browser.kill(); } catch { /* gone */ }
    try { execFileSync('pkill', ['-f', 'campusos-e2e-profile']); } catch { /* none */ }
    if (myServer) { try { myServer.kill(); } catch { /* gone */ } }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => process.exit(130));

  const res = await fetch(`${DEBUG}/json/new?${encodeURIComponent(APP)}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`target create failed: ${res.status}`);
  const target = await res.json();

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, bad) => {
    ws.addEventListener('open', ok);
    ws.addEventListener('error', () => bad(new Error('ws error')));
  });

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      problems.push(`exception: ${d.text} ${d.exception?.description || ''}`.slice(0, 300));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      if (!/favicon|net::|Download the React DevTools/i.test(text)) {
        problems.push(`console.error: ${text.slice(0, 300)}`);
      }
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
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

  /** Lower-cased rendered text (also captured for failure diagnostics). */
  const body = async () => {
    lastBody = String(await evalJs('document.body.innerText') || '').toLowerCase();
    return lastBody;
  };

  /** Is an aria-labelled element actually on-screen? (drawer lives off-canvas) */
  const onScreen = (label) =>
    evalJs(`(() => {
      const el = [...document.querySelectorAll('[aria-label]')]
        .find((n) => n.getAttribute('aria-label') === ${JSON.stringify(label)});
      if (!el) return false;
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.x >= -2 && r.x < window.innerWidth
        && r.y >= -2 && r.y < window.innerHeight;
    })()`);

  const click = (label) =>
    evalJs(`(() => {
      const el = [...document.querySelectorAll('[aria-label]')]
        .find((n) => n.getAttribute('aria-label') === ${JSON.stringify(label)});
      if (!el) return false;
      el.click();
      return true;
    })()`);

  const rectOf = (label) =>
    evalJs(`(() => {
      const el = [...document.querySelectorAll('[aria-label]')]
        .find((n) => n.getAttribute('aria-label') === ${JSON.stringify(label)});
      if (!el) return 'not found';
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
               vw: window.innerWidth, vh: window.innerHeight };
    })()`);

  let passed = 0;
  let failed = 0;
  const ok = (cond, label) => {
    if (cond) { passed += 1; console.log(`  ✓ ${label}`); }
    else {
      failed += 1;
      console.log(`  ✗ ${label}`);
      console.log(`      page: ${JSON.stringify(String(lastBody).slice(0, 260))}`);
    }
  };
  const has = (t, needle) => t.includes(needle);

  console.log('\nE2E · boot (fresh profile → must be the login screen)');
  await sleep(6000);
  let t = await body();
  ok(has(t, 'campusos'), 'app booted (brand visible)');
  ok(await onScreen('Sign in'), 'login screen is showing (Sign in on-screen)');
  ok(has(t, 'demo accounts'), 'demo-accounts hint present');
  ok(await onScreen('Remember me'), 'remember-me checkbox present');
  ok(problems.length === 0, 'no page errors during boot');

  console.log('\nE2E · student login');
  ok((await click('Fill Student demo credentials')) === true, 'demo chip found + tapped');
  await sleep(600);
  ok((await click('Sign in')) === true, 'Sign in button tapped');
  await sleep(2500);
  t = await body();
  ok(has(t, 'hi juan!'), 'greeting shows first name');
  ok(await onScreen('Open menu'), 'logged in → dashboard header visible');
  ok(has(t, 'notes') && has(t, 'tasks'), 'Notes + Tasks sections render');
  ok(/days left|due today|late/.test(t), 'due badge copy present');
  ok(await onScreen('Edit your latest note'), 'Notes card is tappable');

  console.log('\nE2E · navigation');
  // No bottom tab bar — the drawer (burger) is the only navigation:
  // open the menu, tap the destination, menu auto-closes on navigate.
  ok((await click('Open menu')) === true, 'drawer opened from dashboard');
  await sleep(900);
  ok((await click('Schedule')) === true, 'Schedule menu item tapped');
  await sleep(1500);
  ok(!(await onScreen('Settings')), 'drawer auto-closed after navigating');
  t = await body();
  ok(has(t, 'mon') && has(t, 'sun'), 'Mon–Sun week strip renders');
  ok(has(t, 'class day') && has(t, 'weekend'), 'legend swatches render');
  ok(/january|february|march|april|may|june|july|august|september|october|november|december/.test(t),
    'month header renders');

  ok((await click('Open menu')) === true, 'drawer reopened from schedule');
  await sleep(900);
  ok((await click('Classroom')) === true, 'Classroom menu item tapped');
  await sleep(1500);
  t = await body();
  ok(has(t, 'join class'), 'Classroom shows student Join action');
  ok(has(t, 'room 302'), 'seeded class card renders with room');

  console.log('\nE2E · drawer + settings');
  ok(!(await onScreen('Settings')), 'drawer starts closed (Settings off-screen)');
  ok((await click('Open menu')) === true, 'drawer logo tapped');
  await sleep(900);
  ok(await onScreen('Settings'), 'drawer opened (Settings now on-screen)');
  const logoutVisible = await onScreen('Log out');
  if (!logoutVisible) console.log(`      logout rect: ${JSON.stringify(await rectOf('Log out'))}`);
  ok(logoutVisible, 'logout row visible in drawer');
  ok((await click('Settings')) === true, 'Settings menu item tapped');
  await sleep(1500);
  t = await body();
  ok(has(t, 'dark theme') && has(t, 'reset demo data'), 'Settings page renders');
  ok((await click('Change password')) === true, 'Change password row tapped');
  await sleep(800);
  t = await body();
  ok(has(t, 'current password'), 'Change-password modal opens');

  console.log(`\n${'─'.repeat(46)}`);
  console.log(`  ${passed} passed, ${failed} failed`);
  if (problems.length) {
    console.log('  page errors:');
    problems.slice(0, 8).forEach((p) => console.log(`   ✗ ${p}`));
  } else {
    console.log('  no page errors ✅');
  }
  ws.close();
  process.exit(failed === 0 && problems.length === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('\nE2E crashed:', e.message);
  process.exit(1);
});
