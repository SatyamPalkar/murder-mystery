// Plays the real page in Chrome by taps, clicks and keys, and writes tests/results.json and pictures in tests/shots/.
//   node tests/browser.mjs            everything, three parts at a time, plus the case tests from tests/*.test.mjs
//   node tests/browser.mjs voting     one part, printed as it goes
//   node tests/browser.mjs again voting charge     plays those parts again and puts them in place of their old results
// Needs playwright-core (PLAYWRIGHT=/path/to/index.mjs) and Chrome (CHROME=/path).
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from 'node:test';
import { parts, notTested } from './browser-parts.mjs';
import { Table } from './browser-table.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url)), ROOT = join(HERE, '..'), SHOTS = join(HERE, 'shots');
const PLAYWRIGHT = process.env.PLAYWRIGHT || '/home/user/tools/node_modules/playwright-core/index.mjs';
const PEER = process.env.PEER || '/home/user/tools/node_modules/peer/dist/module.mjs'; // introduces the browsers to each other, as the public broker does for players
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.mp3': 'audio/mpeg' };
// The strictest rules the game has to live with: nothing but its own files.
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:*; font-src 'none'";
const AT_ONCE = 3;

const serve = () => new Promise(resolve => {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path === '/frame' || path === '/isolated') { res.setHeader('content-type', 'text/html'); res.end(`<style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe sandbox="allow-scripts${path === '/frame' ? ' allow-same-origin' : ''}" src="/"></iframe>`); return; }
    try {
      const file = path.endsWith('/') ? `${path}index.html` : path;
      const body = await readFile(join(ROOT, file));
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'text/plain', 'content-security-policy': POLICY, 'access-control-allow-origin': '*' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  server.listen(0, () => resolve(server));
});

async function startBroker() {
  const { PeerServer } = await import(PEER);
  return new Promise(resolve => { const holder = {}; PeerServer({ port: 0, path: '/', host: '127.0.0.1' }, http => { holder.port = http.address().port; holder.close = () => { http.closeAllConnections?.(); http.close(); }; resolve(holder); }); });
}

async function runPart(name) {
  const { chromium } = await import(PLAYWRIGHT);
  const server = await serve(), results = [];
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const broker = parts[name].online && await startBroker();
  const table = new Table({ browser, results, part: name, group: parts[name].group, shots: SHOTS, url: `http://localhost:${server.address().port}`, broker: broker?.port, tell: process.send ? () => {} : r => console.log(`${r.status === 'pass' ? 'pass' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`) });
  try { await parts[name].play(table); } catch (error) { table.note({ name: 'The whole part ran to the end', status: 'fail', detail: error.message.split('\n')[0], screenshot: null }); }
  await table.finish();
  await browser.close();
  server.close();
  broker?.close();
  return results;
}

/** The tests in tests/*.test.mjs, in the same shape. */
async function caseTests() {
  const files = (await readdir(HERE)).filter(f => f.endsWith('.test.mjs')).map(f => join(HERE, f)), results = [], suites = [];
  const plain = (name, status, group, detail = '') => results.push({ group, name, status, detail, screenshot: null });
  for await (const { type, data } of run({ files })) {
    if (type === 'test:start') suites[data.nesting] = data.name;
    else if ((type === 'test:pass' || type === 'test:fail') && data.details.type !== 'suite' && data.nesting) plain(data.name, type.slice(5), suites[0], data.details.error?.cause?.message?.split('\n')[0]);
  }
  return results;
}

const RESULTS = join(HERE, 'results.json');

/** Plays the named parts, three at a time, and resolves with {part: results}. */
async function runParts(names) {
  const queue = [...names], found = {};
  const worker = async () => {
    for (let name; (name = queue.shift());) {
      const start = Date.now();
      found[name] = [{ group: parts[name].group, name: 'The whole part ran to the end', status: 'fail', detail: 'The browser stopped', screenshot: null }];
      for (const old of (await readdir(SHOTS)).filter(f => f.replace(/-\d+\.jpg$/, '') === name)) await rm(join(SHOTS, old));
      await new Promise(done => spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }).on('message', r => { found[name] = r; }).on('exit', done));
      console.log(`${name}: ${found[name].filter(r => r.status === 'pass').length} of ${found[name].length} passed in ${Math.round((Date.now() - start) / 1000)} s`);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return found;
}

const [first, ...others] = process.argv.slice(2), again = first === 'again';
await mkdir(SHOTS, { recursive: true });
if (first && !again) {
  const results = await runPart(first);
  if (process.send) await new Promise(sent => process.send(results, sent));
  process.exit(); // the broker keeps timers of its own
} else {
  const names = again ? others : Object.keys(parts);
  if (!again) { await rm(SHOTS, { recursive: true, force: true }); await mkdir(SHOTS); }
  const kept = again ? JSON.parse(await readFile(RESULTS, 'utf8')) : [], found = await runParts(names);
  const all = [
    ...Object.keys(parts).flatMap(part => found[part]?.map(r => ({ part, ...r })) || kept.filter(r => r.part === part)),
    ...await caseTests(), ...notTested,
  ];
  await writeFile(RESULTS, `${JSON.stringify(all, null, 1)}\n`);
  const failed = all.filter(r => r.status === 'fail');
  console.log(`${all.filter(r => r.status === 'pass').length} passed, ${failed.length} failed, ${notTested.length} not tested`);
  for (const f of failed) console.log(`FAIL  ${f.group}: ${f.name}  (${f.detail})`);
  process.exitCode = failed.length ? 1 : 0;
}
