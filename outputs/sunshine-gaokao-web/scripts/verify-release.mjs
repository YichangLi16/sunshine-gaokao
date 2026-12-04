import assert from 'node:assert/strict';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:8081');
if (origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password)
  throw Error('Supply a bare site origin');
const read = (path) => fetch(new URL(path, origin), {redirect: 'error', signal: AbortSignal.timeout(15000)});
async function json(path, expectedStatus) {
  const response = await read(path);
  assert.equal(response.status, 200, path + ' HTTP ' + response.status);
  const {data} = await response.json();
  if (expectedStatus) {
    assert.equal(data?.status, expectedStatus, path);
    assert.equal(response.headers.has('set-cookie'), false, path + ' created a session');
  }
  return {data, response};
}
await json('/api/health/live', 'UP');
await json('/api/health', 'UP');
const ready = await json('/api/health/ready', 'READY');
assert.equal(ready.data.year, 2026);
const {response: session} = await json('/api/auth/session');
const cookie = session.headers.get('set-cookie') || '';
assert.match(cookie, /GKSESSION=/i);
assert.match(cookie, /;\s*HttpOnly\b/i);
assert.match(cookie, /;\s*SameSite=Lax\b/i);
if (origin.protocol === 'https:') assert.match(cookie, /;\s*Secure\b/i);

const page = await read('/');
assert.equal(page.status, 200);
const html = await page.text();
const assets = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)].map(m => m[1]);
assert(assets.some(path => path.endsWith('.js')) && assets.some(path => path.endsWith('.css')), 'Missing JS/CSS entry');
for (const asset of assets) {
  const response = await read(asset);
  assert.equal(response.status, 200, asset);
  assert.match(response.headers.get('content-type') || '', /javascript|css/i, asset);
  assert((await response.arrayBuffer()).byteLength > 0, asset);
}
for (const subject of ['物理类', '历史类']) {
  const {data} = await json('/api/explore/schools?' + new URLSearchParams({subject}));
  assert(data.total > 0 && data.items?.length > 0, 'Empty school search for ' + subject);
}
console.log('通过：主页与静态资源、会话 Cookie、存活、数据库、2026 数据就绪、物理与历史类院校查询');
