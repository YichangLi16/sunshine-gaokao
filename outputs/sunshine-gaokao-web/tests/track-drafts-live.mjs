import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = 'http://127.0.0.1:' + (process.env.GK_TEST_PORT || '8081');
const drafts = '/me/track-drafts';

// Independent sessions exercise the same server endpoints as the Web and Android clients.
function session() {
  let cookie = '', csrf = '';
  async function request(path, method = 'GET', data) {
    const response = await fetch(base + '/api' + path, {
      method, headers: { Origin: base, Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(60000),
    });
    const header = response.headers.getSetCookie().find(value => value.startsWith('GKSESSION='));
    if (header) cookie = header.split(';')[0];
    const json = await response.json();
    if (json.data?.csrfToken) csrf = json.data.csrfToken;
    return { status: response.status, data: json.data, error: json.error };
  }
  async function call(path, method, data, expected = 200, code) {
    const r = await request(path, method, data);
    assert.equal(r.status, expected, [method || 'GET', path, r.error?.code, r.error?.message].join(' '));
    if (code) assert.equal(r.error?.code, code);
    return r.data ?? r.error;
  }
  return { request, call };
}

const owner = session(), secondDevice = session(), other = session();
const credential = () => ({ username: 'tracks_' + randomUUID().slice(0, 8), password: randomUUID() });
const ownAccount = credential();
const explore = params => '/explore/tracks?' + new URLSearchParams(params);
const entry = (option, facts = {}) => ({ optionRef: option.optionRef, facts });
const create = (entries, adjustments = {}) => ({ version: 0, entries, adjustments });
const invalid = body => owner.call(drafts, 'PUT', body, 422, 'INVALID_TRACK_DRAFT');
const edit = (saved, items, adjustments = {}) => ({ id: saved.id, version: saved.version, entries: items, adjustments });
let registered = false;

try {
  await Promise.all([owner, secondDevice, other].map(s => s.call('/auth/session')));
  await owner.call('/auth/register', 'POST', ownAccount);
  registered = true;
  await Promise.all([secondDevice.call('/auth/login', 'POST', ownAccount), other.call('/auth/register', 'POST', credential())]);
  const [art, colleges, early, group] = await Promise.all([
    owner.call(explore({ track: 'art', phase: 'collection', subject: '历史类' })),
    owner.call(explore({ track: 'collection', subject: '历史类' })),
    owner.call(explore({ track: 'early', phase: 'first', subject: '物理类', q: '北京航空航天大学' })),
    owner.call(explore({ track: 'early', phase: 'first', subject: '物理类', q: '北京电子科技学院' })),
  ]);
  const real = art.items[0];
  assert.ok(real?.optionRef && real.noticeId && real.attachment, 'real published art vacancy with bulletin');
  assert.equal(real.track, 'art');
  const first = colleges.items[0];
  const otherNotice = colleges.notices.find(n => n.id !== first.noticeId && n.category === '普通类' && !n.early
    && n.title.includes('高职') && !n.title.includes('提前'));
  assert.ok(otherNotice, 'same vocational batch has a second bulletin');
  const [otherRound, physics] = await Promise.all([
    owner.call(explore({ track: 'collection', subject: '历史类', bulletin: otherNotice.id })),
    owner.call(explore({ track: 'collection', subject: '物理类', bulletin: first.noticeId })),
  ]);
  assert.equal(otherRound.items[0].batch, first.batch);
  assert.equal(physics.items[0].batch, first.batch);
  await invalid(create([entry(first), entry(otherRound.items[0])]));
  await invalid(create([entry(first), entry(physics.items[0])]));
  await invalid(create([entry(first), entry(real)]));
  await invalid(create([entry(real), entry(real)]));
  await invalid(create([entry(first)], { [first.schoolCode]: true }));

  const flight = early.items.find(x => /英语成绩达到100分/.test(x.note));
  assert.ok(flight, 'flight major with published English requirement');
  const f = { first: '物理', seconds: ['化学','生物'], englishScore: 99 };
  const q = await owner.call('/explore/track-qualification', 'POST', entry(flight, f));
  assert.equal(q.status, 'MISMATCH');
  assert.ok(q.checks.some(c => c.key === 'english' && c.status === 'FAIL' && c.evidence.includes('100分')));
  await invalid(create([entry(flight, f)]));
  await owner.call('/explore/track-qualification','POST', { optionRef: real.optionRef + 'obsolete', facts:{} }, 410, 'TRACK_OPTION_GONE');

  const home = group.items.filter(x => x.schoolCode === group.items[0].schoolCode);
  assert.ok(home.length >= 5, 'same first-round school has at least five majors');
  const anotherCode = group.items.find(x => x.schoolCode !== home[0].schoolCode && x.batch === home[0].batch);
  assert.ok(anotherCode);
  assert.equal(flight.batch, home[0].batch);
  await invalid(create(home.slice(0,5).map(x => entry(x))));
  await invalid(create([entry(home[0]), entry(flight), entry(home[1])]));
  await invalid(create([entry(home[0]), entry(flight), entry(anotherCode)]));
  await invalid(create([entry(home[0])], { [flight.schoolCode]: true }));
  const choices = { [home[0].schoolCode]: false, [flight.schoolCode]: true };
  const bySchool = await owner.call(drafts, 'PUT', create([...home.slice(0,4).map(x => entry(x)), entry(flight)], choices));
  assert.deepEqual(bySchool.adjustments, choices);
  assert.equal(bySchool.majorsPerSchool, 4);
  assert.equal(bySchool.capacity, 2);
  assert.equal(bySchool.itemCount, 5);
  const groupedExport = await secondDevice.call(drafts + '/' + bySchool.id + '/export?version=' + bySchool.version);
  assert.deepEqual(groupedExport.adjustments, choices);
  assert.equal(groupedExport.entries.at(-1).optionRef, flight.optionRef);

  const saved = await owner.call(drafts, 'PUT', create([entry(real)]));
  assert.equal(saved.entries[0].qualification.status, 'NEEDS_INFO');
  assert.equal(saved.noticeId, real.noticeId);
  assert.ok(saved.entries[0].qualification.checks.some(c => c.status === 'MISSING'));
  const route = drafts + '/' + saved.id;
  assert.deepEqual((await secondDevice.call(route)).entries, saved.entries);
  assert.ok((await secondDevice.call(drafts)).items.some(item => item.id === saved.id));
  assert.ok(!(await other.call(drafts)).items.some(item => item.id === saved.id));
  await other.call(route, 'GET', undefined, 404, 'TRACK_DRAFT_NOT_FOUND');
  await other.call(route + '/export?version=1', 'GET', undefined, 404, 'TRACK_DRAFT_NOT_FOUND');
  await other.call(route + '?version=1', 'DELETE', undefined, 404, 'TRACK_DRAFT_NOT_FOUND');
  await other.call(drafts, 'PUT', edit(saved, [entry(real)]), 404, 'TRACK_DRAFT_NOT_FOUND');

  const sameScope = art.items[1];
  assert.equal(sameScope.batch, real.batch);
  const alternatives = [[entry(real, { first: '历史' })], [entry(sameScope, { first: '历史' })]];
  const updates = await Promise.all([owner, secondDevice].map((client,i) =>
    client.request(drafts, 'PUT', edit(saved, alternatives[i]))));
  assert.deepEqual(updates.map(r => r.status).sort(), [200,409]);
  assert.equal(updates.find(r => r.status === 409).error.code, 'TRACK_DRAFT_CONFLICT');
  const current = await owner.call(route);
  assert.equal(current.version, saved.version + 1);
  assert.equal(current.entries[0].optionRef, alternatives[updates.findIndex(r => r.status === 200)][0].optionRef);
  await owner.call(route + '?version=' + saved.version, 'DELETE', undefined, 409, 'TRACK_DRAFT_CONFLICT');
  await owner.call(route + '/export?version=' + saved.version, 'GET', undefined, 409, 'TRACK_DRAFT_CONFLICT');
  const output = await owner.call(route + '/export?version=' + current.version);
  const reviewed = await owner.call('/explore/track-qualification', 'POST', {
    optionRef: current.entries[0].optionRef, facts: current.entries[0].facts,
  });
  assert.deepEqual(output.entries[0].qualification, reviewed);
  assert.equal(output.noticeId, real.noticeId);
  assert.ok(output.source && output.exportedAt && output.notice);
  await owner.call(route + '?version=' + current.version, 'DELETE');
  await owner.call(route, 'GET', undefined, 404, 'TRACK_DRAFT_NOT_FOUND');
  console.log('PASS: published qualification, mixed batch/subject/notice, per-school capacity and adjustment, cross-device save/read, ownership, concurrent version, stale delete/export, and fresh export.');
} finally {
  if (registered) {
    for (const draft of (await owner.call(drafts)).items) {
      await owner.call(drafts + '/' + draft.id + '?version=' + draft.version, 'DELETE');
    }
  }
}
