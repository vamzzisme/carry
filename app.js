// `carry app`: a local page that shows what you shared, what friends sent you and who you're paired with, with share and
// open buttons. Only this computer can reach it (127.0.0.1), and every API call needs the random token from the URL the
// browser was opened with. Actions run the carry CLI as a child process with checked arguments, the same way `carry mcp` does.
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), os = require('os');
const { spawn } = require('child_process');
const { openTarget } = require('./system');

const CARRY = path.join(__dirname, 'carry.js');
const PAGE = path.join(__dirname, 'app.html');
const TOOLS = ['claude_code', 'claude_app', 'codex', 'codex_app', 'chat'];
const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
const HEARTBEAT = 90e3, IDLE = 30 * 60e3; // page pings every 20 s; quit when it stops, or after 30 min without a real request

function carry(args, timeout = 3 * 60e3) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [CARRY, ...args], { env: { ...process.env, CARRY_NO_UPDATE_CHECK: '1' }, windowsHide: true });
    let out = '', err = '';
    const t = setTimeout(() => p.kill(), timeout);
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => { clearTimeout(t); resolve({ ok: code === 0, out: out.trim(), err: err.trim() }); });
    p.on('error', e => { clearTimeout(t); resolve({ ok: false, out: '', err: e.message }); });
  });
}
const json = async args => { const r = await carry(args); try { return JSON.parse(r.out); } catch { throw new Error(r.err || r.out || 'carry failed'); } };
function config() { try { return JSON.parse(fs.readFileSync(path.join(os.homedir(), '.carry', 'config.json'), 'utf8')); } catch { return {}; } }

// The checks every API request must pass. Exported so the test can call it without a server.
function allowed(req, { token, port }) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!hosts.includes(req.headers.host)) return 'host'; // DNS rebinding: another site's name pointing at 127.0.0.1
  const t = req.headers['x-carry-token'] || '';
  if (t.length !== token.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(token))) return 'token';
  if (req.method !== 'GET' && !hosts.map(h => `http://${h}`).includes(req.headers.origin)) return 'origin';
  return null;
}

function serve(args = []) {
  const token = crypto.randomBytes(24).toString('base64url');
  const known = { chats: [], friends: [] }; // names the page may act on: only what this server itself sent it
  let lastPing = Date.now(), lastUse = Date.now(), port;

  const body = req => new Promise((resolve, reject) => {
    let s = '';
    req.on('data', d => { s += d; if (s.length > 64e3) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { reject(new Error('bad JSON')); } });
  });
  const send = (res, code, v) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); };

  const routes = {
    'GET /api/state': async () => {
      const [chats, shared, friends] = await Promise.all([json(['list', '--json', '-n', '40']), json(['packs', '--json']), json(['friends', '--json'])]);
      known.chats = chats.map(c => c.name); known.friends = friends.map(f => f.name);
      const c = config();
      return { user: c.user || null, mode: c.web ? 'drive' : c.folder ? 'folder' : null, cwd: process.cwd(), version: require('./package.json').version, chats, shared, friends };
    },
    'GET /api/inbox': () => json(['inbox', '--json']),
    'POST /api/share': async b => {
      if (!known.chats.includes(b.chat)) throw new Error('Unknown chat. Reload the page.');
      const to = [].concat(b.to || []), emails = [].concat(b.emails || []);
      if (to.some(f => !known.friends.includes(f))) throw new Error('Unknown friend. Reload the page.');
      if (emails.some(e => !EMAIL.test(e))) throw new Error('That email looks wrong.');
      if (!to.length && !emails.length && !b.link) throw new Error('Pick a friend, an email or a link.');
      return carry(['share', b.chat, ...(to.length ? ['--to', to.join(',')] : []), ...(emails.length ? ['--with', emails.join(',')] : []), ...(b.link ? ['--link'] : [])]);
    },
    'POST /api/open': async b => {
      if (!TOOLS.includes(b.to)) throw new Error('Unknown tool.');
      const item = (config().lastInbox || [])[Number(b.n) - 1];
      if (!Number.isInteger(b.n) || !item || item.name !== b.name) throw new Error('The inbox changed. Reload the page.');
      // Coding tools: write the session and return the resume command (no terminal here to run it in). Apps open themselves.
      return carry(['open', String(b.n), '--to', b.to, ...(/^(claude_code|codex)$/.test(b.to) ? ['--no-resume'] : [])], 5 * 60e3);
    },
    'POST /api/ping': async () => ({ ok: true }),
  };

  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY',
        'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://api.fontshare.com; font-src https://fonts.gstatic.com https://cdn.fontshare.com; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
      return res.end(fs.readFileSync(PAGE));
    }
    const route = routes[`${req.method} ${url.pathname}`];
    if (!route) return send(res, 404, { error: 'not found' });
    const bad = allowed(req, { token, port });
    if (bad) return send(res, 403, { error: `refused (${bad})` });
    lastPing = Date.now();
    if (url.pathname !== '/api/ping') lastUse = Date.now();
    try { send(res, 200, await route(req.method === 'POST' ? await body(req) : {})); }
    catch (e) { send(res, 400, { error: e.message }); }
  });

  srv.listen(Number(args[args.indexOf('--port') + 1]) || 0, '127.0.0.1', () => {
    port = srv.address().port;
    const link = `http://127.0.0.1:${port}/#${token}`;
    console.log(`carry app is running at ${link}\nKeep this window open; Ctrl+C stops it. It also stops when you close the page.`);
    if (!args.includes('--no-open')) openTarget(link);
  });
  const timer = setInterval(() => {
    if (Date.now() - lastPing > HEARTBEAT || Date.now() - lastUse > IDLE) { console.log('carry app stopped (page closed or idle).'); clearInterval(timer); srv.close(); process.exit(0); }
  }, 10e3);
  return srv;
}

module.exports = { serve, allowed };
