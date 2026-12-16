// node smoke.js — end-to-end run of carry in a throwaway home folder with two fake chats (Claude Code + Codex).
// Runs on macOS, Linux and Windows. `open --to <tool>` uses ./bin/txcript, or carry fetches it into the temp home on first use.
const assert = require('assert');
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { spawnSync } = require('child_process');
const tx = require('txcript');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'carry-smoke-'));
const env = { ...process.env, HOME: home, USERPROFILE: home };
delete env.CODEX_HOME;
const ts = '2026-01-01T00:00:00.000Z';
const chat = (id, prompt, reply) => JSON.stringify({ meta: { id, timestamp: ts, cwd: home }, messages: [
  { role: 'user', timestamp: ts, content: [{ type: 'text', text: prompt }] },
  { role: 'assistant', timestamp: ts, content: [{ type: 'text', text: reply }] },
] });

const ccDir = path.join(home, '.claude', 'projects', '-tmp-demo');
fs.mkdirSync(ccDir, { recursive: true });
fs.writeFileSync(path.join(ccDir, '11111111-2222-3333-4444-555555555555.jsonl'),
  tx.fromCommon(chat('11111111-2222-3333-4444-555555555555', 'Fix the login bug please', 'Fixed it. Put OPENAI_API_KEY=sk-fakefakefakefakefakefake1234 in .env'), 'claude_code'));
const cxDir = path.join(home, '.codex', 'sessions', '2026', '01', '01');
fs.mkdirSync(cxDir, { recursive: true });
fs.writeFileSync(path.join(cxDir, 'rollout-2026-01-01T00-00-00-66666666-7777-8888-9999-000000000000.jsonl.zst'),
  zlib.zstdCompressSync(tx.fromCommon(chat('66666666-7777-8888-9999-000000000000', 'Add dark mode to settings', 'Added a theme toggle.'), 'codex')));

function carry(...args) {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'carry.js'), ...args], { env, encoding: 'utf8', cwd: home, timeout: 60e3 });
  const out = (r.stdout || '') + (r.stderr || '');
  console.log(`$ carry ${args.join(' ')}\n${out.trim().replace(/^/gm, '  ')}`);
  assert.strictEqual(r.status, 0, `carry ${args[0]} exited ${r.status}`);
  return out;
}

assert.match(carry('install-skill'), /\/carry added to Claude Code[\s\S]*\/carry added to Codex/);
assert(fs.existsSync(path.join(home, '.claude', 'skills', 'carry', 'SKILL.md')));
assert(fs.existsSync(path.join(home, '.codex', 'skills', 'carry', 'SKILL.md')));

// Update notice: from the cached check, on stderr, never inside CI or MCP.
assert.match(carry('--version'), new RegExp(require('./package.json').version.replace(/\./g, '\\.')));
fs.mkdirSync(path.join(home, '.carry'), { recursive: true });
fs.writeFileSync(path.join(home, '.carry', 'update.json'), JSON.stringify({ checked: Date.now(), latest: '99.0.0' }));
const noticeEnv = { ...env }; delete noticeEnv.CI; delete noticeEnv.CARRY_NO_UPDATE_CHECK;
const n = spawnSync(process.execPath, [path.join(__dirname, 'carry.js'), 'list'], { env: noticeEnv, encoding: 'utf8', cwd: home });
assert.match(n.stderr, /carry 99\.0\.0 is out/);
assert.doesNotMatch(n.stdout, /is out/);
fs.rmSync(path.join(home, '.carry', 'update.json'));

const share = path.join(home, 'share');
// Setup turns on Tab completion for this OS's usual shell: bash here on Linux/macOS, PowerShell on Windows.
const win = process.platform === 'win32';
env.SHELL = win ? '' : '/bin/bash';
assert.match(carry('setup', share, '--as', 'ci'), win ? /Tab completion/ : /Turned on Tab completion/); // Windows: on, or how to allow scripts
// A pre-0.4 config kept setup --with emails in `friends`; it must become shareWith, not break pairing or link shares.
{ const f = path.join(home, '.carry', 'config.json'), cfg = JSON.parse(fs.readFileSync(f, 'utf8'));
  fs.writeFileSync(f, JSON.stringify({ ...cfg, friends: ['old@example.com'] }));
  assert.deepStrictEqual(JSON.parse(carry('friends', '--json')), [], 'old email list is not a paired friend'); }
if (!win) {
  const rc = path.join(home, process.platform === 'darwin' ? '.bash_profile' : '.bashrc');
  assert.match(fs.readFileSync(rc, 'utf8'), /source ~\/\.carry\/completion\.bash/);
  carry('setup', share); // twice: no second line
  assert.strictEqual(fs.readFileSync(rc, 'utf8').match(/carry Tab completion/g).length, 1);
  const r = spawnSync('bash', ['-c', `source "${path.join(home, '.carry', 'completion.bash')}"; COMP_WORDS=(carry sh); COMP_CWORD=1; _carry; echo "\${COMPREPLY[@]}"; ` +
    'COMP_WORDS=(carry open x --to codex_); COMP_CWORD=4; _carry; echo "${COMPREPLY[@]}"'], { encoding: 'utf8' });
  assert.match(r.stdout, /^share\ncodex_app\n$/, r.stdout + r.stderr);
} else {
  const ps1 = path.join(__dirname, 'completions', 'carry.ps1');
  const r = spawnSync('powershell', ['-NoProfile', '-Command', `. '${ps1}'; (TabExpansion2 'carry sh' 8).CompletionMatches.CompletionText; ` +
    `(TabExpansion2 'carry open x --to codex_' 24).CompletionMatches.CompletionText`], { encoding: 'utf8' });
  assert.match(r.stdout, /^share\r?\ncodex_app\r?\n$/, r.stdout + r.stderr);
  assert(fs.existsSync(path.join(home, '.carry', 'completion.ps1')));
}
const list = carry('list');
assert.match(list, /fix-the-login-bug-please\s+claude_code/);
assert.match(list, /add-dark-mode-to-settings\s+codex/); // .zst Codex chat found and named

assert.match(carry('share', 'fix-the-login-bug-please'), /1 secret\(s\) redacted/);
carry('share', 'add-dark-mode-to-settings');
const pack = fs.readFileSync(path.join(share, 'fix-the-login-bug-please.carry'), 'utf8');
assert(!pack.includes('sk-fake'), 'secret leaked into pack');
assert(JSON.parse(pack).handoff.includes('Fix the login bug please'));

const packs = carry('packs');
assert.match(packs, /fix-the-login-bug-please\s+by ci/);
assert.match(packs, /add-dark-mode-to-settings\s+by ci/);

// Chat-app route: clipboard/file window may not exist on CI; carry must still succeed and point at handoff.md.
assert.match(carry('open', 'add-dark-mode-to-settings', '--to', 'chat'), /handoff\.md/);
assert(fs.existsSync(path.join(home, '.carry', 'opened', 'add-dark-mode-to-settings', 'handoff.md')));
// Same laptop, other tool: a local chat opens straight from its session file, no share needed.
assert.match(carry('open', 'fix-the-login-bug-please', '--to', 'codex', '--no-resume'), /resume with: codex resume/);

// Summary-only share (what a chat app does) and reading a pack back as text.
fs.writeFileSync(path.join(home, 'note.md'), '# Plan\nShip the landing page. Token: ghp_abcdefghijklmnopqrstuvwxyz0123456789');
assert.match(carry('note', 'landing page plan', '--handoff', path.join(home, 'note.md')), /Shared summary "landing-page-plan".*1 secret/);
assert.match(carry('open', 'landing-page-plan', '--to', 'here'), /Ship the landing page/);

// MCP server: same flows over JSON-RPC, as Claude Desktop / Codex would drive it.
const rpc = (id, method, params) => JSON.stringify({ jsonrpc: '2.0', id, method, params });
const mcpRun = spawnSync(process.execPath, [path.join(__dirname, 'carry.js'), 'mcp'], { env, cwd: home, encoding: 'utf8', timeout: 120e3,
  input: [rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } }),
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    rpc(2, 'tools/list', {}),
    rpc(3, 'tools/call', { name: 'carry_list_chats', arguments: {} }),
    rpc(4, 'tools/call', { name: 'carry_share_summary', arguments: { name: 'mcp note', summary: 'Continue the onboarding flow.' } }),
    rpc(5, 'tools/call', { name: 'carry_open', arguments: { ref: 'mcp-note' } }),
    rpc(6, 'tools/call', { name: 'carry_status', arguments: {} })].join('\n') + '\n' });
const res = Object.fromEntries(mcpRun.stdout.trim().split('\n').map(l => JSON.parse(l)).map(m => [m.id, m]));
const txt = id => res[id].result.content[0].text;
console.log(`$ carry mcp (6 requests)\n  tools: ${res[2].result.tools.map(t => t.name).join(', ')}`);
assert.strictEqual(res[1].result.serverInfo.name, 'carry');
assert.strictEqual(res[2].result.tools.length, 12);
assert.match(txt(3), /fix-the-login-bug-please/);
assert.match(txt(4), /Shared summary "mcp-note"/);
assert.match(txt(5), /Continue the onboarding flow/);
assert.match(txt(6), /synced folder/);

// Project share: chats from one repo folder + Claude Code memory notes + CLAUDE.md, opened into another folder.
const proj = path.join(home, 'billing-app');
fs.mkdirSync(proj);
fs.writeFileSync(path.join(proj, 'CLAUDE.md'), '# Billing app\nUse pnpm. Never touch prod.');
const ccProj = path.join(home, '.claude', 'projects', fs.realpathSync(proj).replace(/[^A-Za-z0-9]/g, '-'));
fs.mkdirSync(path.join(ccProj, 'memory'), { recursive: true });
const projChat = { meta: { id: '22222222-3333-4444-5555-666666666666', timestamp: ts, cwd: fs.realpathSync(proj) }, messages: [
  { role: 'user', timestamp: ts, content: [{ type: 'text', text: 'Refactor the billing module' }] },
  { role: 'assistant', timestamp: ts, content: [{ type: 'text', text: 'Split invoices.js into three files.' }] }] };
fs.writeFileSync(path.join(ccProj, '22222222-3333-4444-5555-666666666666.jsonl'), tx.fromCommon(JSON.stringify(projChat), 'claude_code'));
fs.writeFileSync(path.join(ccProj, 'memory', 'MEMORY.md'), '- [Stripe decision](stripe.md) — we use Stripe Checkout, not Elements\n');
fs.writeFileSync(path.join(ccProj, 'memory', 'stripe.md'), '---\nname: stripe\n---\nWe chose Stripe Checkout because it handles tax.');
// Codex memory is one global file: only the task groups and chat summaries whose folder is in this project count.
const cxMem = path.join(home, '.codex', 'memories'); fs.mkdirSync(path.join(cxMem, 'rollout_summaries'), { recursive: true });
fs.writeFileSync(path.join(cxMem, 'MEMORY.md'), `# Task Group: Billing\n\napplies_to: cwd=${fs.realpathSync(proj)}; reuse_rule=x\n\nInvoices are rounded per line, not per total.\n\n# Task Group: Other\n\napplies_to: cwd=/elsewhere; reuse_rule=x\n\nUnrelated secret plan.\n`);
fs.writeFileSync(path.join(cxMem, 'rollout_summaries', 'billing-run.md'), `thread_id: 1\ncwd: ${fs.realpathSync(proj)}\n\n# Ran the billing tests\n`);
fs.writeFileSync(path.join(cxMem, 'rollout_summaries', 'other-run.md'), 'thread_id: 2\ncwd: /elsewhere\n\n# Other\n');
// A chat started outside the repo (e.g. its parent folder) that edited the repo's files: shows up as "related".
const realProj = fs.realpathSync(proj), ws = path.join(home, 'workspace'); fs.mkdirSync(ws);
const relChat = { meta: { id: '44444444-5555-6666-7777-888888888888', timestamp: ts, cwd: fs.realpathSync(ws) }, messages: [
  { role: 'user', timestamp: ts, content: [{ type: 'text', text: 'Add tax rounding to billing' }] },
  { role: 'assistant', timestamp: ts, content: [{ type: 'text', text: `Edited ${realProj}/invoices.js and ${realProj}/tax.js, then ran the tests in ${realProj}.` }] }] };
const wsDir = path.join(home, '.claude', 'projects', fs.realpathSync(ws).replace(/[^A-Za-z0-9]/g, '-'));
fs.mkdirSync(wsDir, { recursive: true });
fs.writeFileSync(path.join(wsDir, '44444444-5555-6666-7777-888888888888.jsonl'), tx.fromCommon(JSON.stringify(relChat), 'claude_code'));
assert.match(carry('projects'), /billing-app\s+1 chat\(s\) \+1 related\s+3 note\(s\)/);
assert.match(carry('projects', 'billing-app'), /Related chats[\s\S]*add-tax-rounding-to-billing/);
// By name, default: only chats started in the repo, with a hint about the related one.
assert.match(carry('share', '--project', 'billing-app'), /Shared project "billing-app" \(1 chat\(s\): refactor-the-billing-module; 3 memory note\(s\), 1 instruction file\(s\)\)[\s\S]*1 related chat\(s\)[\s\S]*add-tax-rounding-to-billing/);
// --add pulls the related chat in (newest first in the pack).
assert.match(carry('share', '--project', 'billing-app', '--add', 'add-tax-rounding-to-billing'), /\(2 chat\(s\): .*add-tax-rounding-to-billing.*refactor-the-billing-module|\(2 chat\(s\): .*refactor-the-billing-module.*add-tax-rounding-to-billing/);
assert.match(carry('share', '--project', proj, '--related', '--skip', 'refactor-the-billing-module'), /\(1 chat\(s\): add-tax-rounding-to-billing;/);
carry('share', '--project', proj); // leave the pack as the default one for the open checks below
const here = carry('open', 'billing-app', '--to', 'here');
assert.match(here, /Stripe Checkout because it handles tax/);
assert.match(here, /Never touch prod/);
assert.match(here, /rounded per line/); assert.doesNotMatch(here, /Unrelated secret plan/); // Codex notes, this project only
assert.match(here, /refactor-the-billing-module/);

// Open into real tools (needs txcript: ./bin from npm install, or fetched on first use).
{
  assert.match(carry('open', 'add-dark-mode-to-settings', '--to', 'claude_code', '--no-resume'), /resume with: claude --resume/);
  assert.match(carry('open', path.join(share, 'fix-the-login-bug-please.carry'), '--to', 'codex', '--no-resume'), /resume with: codex resume/);

  // Project into Claude Code on "Riya's laptop" (another folder): memory where Claude loads it, CLAUDE.md, chat resumable.
  const riya = path.join(home, 'riya-billing'); fs.mkdirSync(riya);
  assert.match(carry('open', 'billing-app', '--to', 'claude_code', '--dir', riya), /resume with: claude --resume/);
  const riyaMem = path.join(home, '.claude', 'projects', fs.realpathSync(riya).replace(/[^A-Za-z0-9]/g, '-'), 'memory');
  assert.match(fs.readFileSync(path.join(riyaMem, 'MEMORY.md'), 'utf8'), /Stripe decision[\s\S]*Handoff from ci/);
  assert(fs.existsSync(path.join(riyaMem, 'stripe.md')) && fs.existsSync(path.join(riyaMem, 'carry-handoff-billing-app.md')));
  assert.match(fs.readFileSync(path.join(riya, 'CLAUDE.md'), 'utf8'), /Never touch prod/);
  // Opening again must not duplicate index lines or overwrite files.
  assert.match(carry('open', 'billing-app', '--to', 'claude_code', '--dir', riya), /kept your existing/);
  assert.strictEqual(fs.readFileSync(path.join(riyaMem, 'MEMORY.md'), 'utf8').match(/Handoff from ci/g).length, 1);

  // Project into Codex: .carry/ + AGENTS.md pointer.
  const sam = path.join(home, 'sam-billing'); fs.mkdirSync(sam);
  assert.match(carry('open', 'billing-app', '--to', 'codex', '--dir', sam), /resume with: codex resume/);
  assert.match(fs.readFileSync(path.join(sam, 'AGENTS.md'), 'utf8'), /read \.carry\/HANDOFF\.md/);
  assert(fs.existsSync(path.join(sam, '.carry', 'memory', 'stripe.md')));
  assert(fs.existsSync(path.join(sam, '.carry', 'memory', 'codex', 'MEMORY.md')));
  // A project on this laptop opens in its own folder (no share needed).
  assert.match(carry('open', 'billing-app', '--project', '--to', 'codex', '--no-resume'), new RegExp(`wrote ${path.join(fs.realpathSync(proj), '.carry', 'memory').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  // As text, for the app's web chat and download targets.
  const asText = JSON.parse(carry('open', 'billing-app', '--to', 'here', '--json'));
  assert(asText.handoff && typeof asText.transcript === 'string', 'open --to here --json');
  assert(JSON.parse(carry('projects', '--json')).some(p => Array.isArray(p.chats)), 'projects --json');
  assert(JSON.parse(carry('history', '--json')).some(e => e.what === 'shared'), 'history records shares');
}

// carry app: serves only with the token, from its own host and origin, never leaks keys, and only acts on names it listed.
(async () => {
  const app = require('child_process').spawn(process.execPath, [path.join(__dirname, 'carry.js'), 'app', '--no-open'], { env, cwd: home });
  const url = await new Promise((resolve, reject) => {
    let out = ''; app.stdout.on('data', d => { out += d; const m = out.match(/(http:\/\/127\.0\.0\.1:\d+)\/#(\S+)/); if (m) resolve(m); });
    app.on('exit', () => reject(new Error(`carry app exited: ${out}`)));
  });
  const [, base, token] = url, port = new URL(base).port;
  const call = (p, { t = token, body, headers = {} } = {}) => fetch(base + p, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { 'X-Carry-Token': t, ...(body ? { Origin: base } : {}), ...headers } }).then(async r => ({ status: r.status, json: await r.json() }));
  try {
    assert.strictEqual((await fetch(base + '/')).status, 200, 'page');
    assert.strictEqual((await call('/api/state', { t: 'wrong' })).status, 403, 'no token');
    const rebound = await new Promise(r => require('http').get({ host: '127.0.0.1', port, path: '/api/state', // fetch drops a custom Host header
      headers: { Host: `evil.example:${port}`, 'X-Carry-Token': token } }, res => { res.resume(); r(res.statusCode); }));
    assert.strictEqual(rebound, 403, 'rebinding host');
    assert.strictEqual((await call('/api/ping', { body: {}, headers: { Origin: 'https://evil.example' } })).status, 403, 'other origin');
    assert.strictEqual((await call('/api/ping', { body: {} })).status, 200, 'own origin accepted');
    // Many carry processes at once (as /api/state runs them) must not wipe the config.
    const before = JSON.parse(fs.readFileSync(path.join(home, '.carry', 'config.json'), 'utf8'));
    await Promise.all(Array.from({ length: 12 }, () => call('/api/state')));
    const after = JSON.parse(fs.readFileSync(path.join(home, '.carry', 'config.json'), 'utf8'));
    assert.deepStrictEqual(Object.keys(after.shared).sort(), Object.keys(before.shared).sort(), 'parallel reads keep every share');
    assert(after.shared['fix-the-login-bug-please'].at, 'share time kept');
    const st = await call('/api/state');
    assert.strictEqual(st.status, 200);
    assert(st.json.chats.some(c => c.name === 'fix-the-login-bug-please'), 'chats listed');
    assert(st.json.shared.some(s => s.name === 'fix-the-login-bug-please' && s.at), 'share recorded with time');
    assert(!/"key"|secret|token/i.test(JSON.stringify(st.json)), 'no keys in state');
    assert.strictEqual((await call('/api/share', { body: { chat: '../../etc', link: true } })).status, 400, 'unknown chat refused');
    assert.strictEqual((await call('/api/open', { body: { n: 1, name: 'x', to: 'rm -rf' } })).status, 400, 'unknown tool refused');
    assert(Array.isArray(st.json.projects) && Array.isArray(st.json.history) && Array.isArray(st.json.borrowed), 'v2 state');
    assert.strictEqual((await call('/api/share', { body: { project: 'no-such-project', link: true } })).status, 400, 'unknown project refused');
    assert.strictEqual((await call('/api/return', { body: { name: 'x' } })).status, 400, 'nothing borrowed refused');
    const local = await call('/api/open', { body: { chat: 'fix-the-login-bug-please', to: 'codex' } });
    assert(local.json.ok && /resume with: codex resume/.test(local.json.out), 'local chat into Codex from the page');
    assert.strictEqual((await call('/api/open', { body: { chat: 'fix-the-login-bug-please', to: 'files' } })).status, 400, 'summary-only targets are gone');
    assert.strictEqual((await call('/api/open', { body: { chat: '../x', to: 'codex' } })).status, 400, 'unknown local chat refused');
    assert.strictEqual((await call('/api/pair', { body: { invite: '--help' } })).status, 400, 'flag-like name refused');
    assert.strictEqual((await call('/api/pair', { body: { code: 'not a code' } })).status, 400, 'bad code refused');
    const inv = await call('/api/pair', { body: { invite: 'riya' } });
    assert(inv.json.ok && /^carry2\./.test(inv.json.code), `invite makes a code: ${JSON.stringify(inv.json)}`);
    const st2 = (await call('/api/state')).json;
    assert(st2.friends.some(f => f.name === 'riya') && st2.history.some(e => e.what === 'invited'), 'invite listed');
    assert(!/"key"|secret|token/i.test(JSON.stringify(st2)), 'no keys in state after pairing');
    console.log('carry app checks ok');
  } finally { // Windows won't delete a folder a running process still uses: wait for the server to exit first
    const gone = new Promise(r => app.once('exit', r));
    app.kill();
    await gone;
  }
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  console.log(`smoke ok on ${process.platform}`);
})().catch(e => { console.error(e); process.exit(1); });
