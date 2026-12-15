// Take the landing page's app screenshots (public/screens/*.webp) from the real app.
// Loads the landing page's sample dinner into localStorage, opens each step and saves a
// phone (390x844 @2x) and a desktop (1280x800 @1.5x) screenshot.
//
//   1. npm run dev          (in another terminal; or pass a URL: node scripts/capture-screens.mjs http://localhost:4173/)
//   2. node scripts/capture-screens.mjs
//
// Drives headless Microsoft Edge through the DevTools protocol (no npm packages): unlike
// --window-size, device emulation can go narrower than Edge's ~500px minimum window.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const APP = process.argv[2] ?? 'http://localhost:5173/';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = resolve(import.meta.dirname, '..', 'public', 'screens');
const PORT = 9333;

// The same dinner as src/state/sample.ts, as the calculator stores it.
const DRAFT = {
  version: 1,
  items: [
    { id: 'pizza', name: 'Margherita pizza', price: '18.00' },
    { id: 'steak', name: 'Ribeye', price: '34.00' },
    { id: 'salad', name: 'Caesar salad', price: '12.50' },
    { id: 'bread', name: 'Garlic bread', price: '7.00' },
    { id: 'lemonade', name: 'Lemonade', price: '4.50' },
    { id: 'blank', name: '', price: '' },
  ],
  tax: '9.88',
  taxMode: 'amount',
  taxPercent: '',
  serviceCharge: '',
  discount: '',
  receiptSubtotal: '',
  people: [
    { id: 'dcho', name: 'Dcho', color: 0 },
    { id: 'matt', name: 'Matt', color: 1 },
    { id: 'josh', name: 'Josh', color: 3 },
  ],
  assignments: {
    pizza: ['dcho', 'matt'],
    steak: ['matt'],
    salad: ['josh'],
    bread: ['dcho', 'matt', 'josh'],
    lemonade: ['josh'],
  },
  splitEvenly: false,
  tipChoice: '18',
  tipPercent: '',
  tipAmount: '',
  tipBase: 'preTax',
  step: 1,
};

const DEVICES = {
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1.5, mobile: false },
};

// [file, step, JS to run before the phone shot]. On phones, tapping an item opens the assign tray;
// on desktop it opens under the item, below the fold, so the desktop shot skips it.
const SHOTS = [
  ['1-bill', 1, null],
  ['2-people', 2, "document.querySelector('#line-steak')?.click()"],
  ['3-split', 3, null],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error('Edge did not start');
}

function client(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  return new Promise((r) => (ws.onopen = () => r({ send, close: () => ws.close() })));
}

const profile = mkdtempSync(join(tmpdir(), 'divvyit-shots-'));
const edge = spawn(EDGE, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`,
  'about:blank',
]);

try {
  const cdp = await client(await connect());
  const evaluate = (expression) => cdp.send('Runtime.evaluate', { expression, awaitPromise: true });
  mkdirSync(OUT, { recursive: true });

  for (const [device, metrics] of Object.entries(DEVICES)) {
    await cdp.send('Emulation.setDeviceMetricsOverride', metrics);
    // Phones get touch, so the app shows its phone-only buttons (Share).
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: metrics.mobile, maxTouchPoints: 5 });
    for (const [name, step, prepare] of SHOTS) {
      await cdp.send('Page.navigate', { url: APP });
      await sleep(800);
      await evaluate(`localStorage.setItem('splitit:bill:v1', ${JSON.stringify(JSON.stringify({ ...DRAFT, step }))})`);
      await cdp.send('Page.navigate', { url: `${APP}#/split` });
      await sleep(400);
      await cdp.send('Page.reload'); // same URL with a new hash doesn't reload; the app reads the draft on load
      await sleep(1000);
      await evaluate('document.fonts.ready');
      if (prepare && metrics.mobile) await evaluate(prepare);
      await evaluate('document.activeElement?.blur(); window.scrollTo(0, 0)');
      await sleep(600);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'webp', quality: 82 });
      const file = join(OUT, `${device}-${name}.webp`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(`wrote ${device}-${name}.webp (${Math.round((data.length * 3) / 4 / 1024)} KB)`);
    }
  }
  await evaluate("localStorage.removeItem('splitit:bill:v1')");
  cdp.close();
} finally {
  edge.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
