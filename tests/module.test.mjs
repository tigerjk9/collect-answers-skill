import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../skills/collect-answers/assets/collect-answers.js';

const memory = (limit = Infinity) => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, setItem(k, v) { if (m.size >= limit && !m.has(k)) throw new Error('QuotaExceededError'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; };
const answer = async (o = {}) => C.openPack(await C.packAnswer({ form: 'form0001', by: 'device-0000000001', n: 1, data: { pick: 0 }, ...o }));
const reason = (r) => (e) => e instanceof C.CollectError && e.reason === r;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('접었다 펴면 같다: 한글, 그림 글자, 빈 값, 긴 글', async () => {
  for (const v of [{ a: '물에 녹은 소금 🧂' }, [], '', 0, null, '가'.repeat(3000)]) assert.deepEqual(await C.unpack(await C.pack(v)), v);
  assert.equal((await C.pack('가'.repeat(3000)))[0], 'z');
  assert.equal((await C.pack('가'.repeat(300), { plain: true }))[0], 'j');
});
test('망가진 글자열은 까닭을 붙여 거절한다', async () => {
  const good = await C.pack({ a: 1 });
  for (const t of ['', 'x', 'j', 'jA', 'zAAAA', `${good}%`, good.slice(0, -3), null, 5, '<script>']) await assert.rejects(C.openPack(t), reason('bad'), String(t));
  await assert.rejects(C.openPack(await C.pack({ v: 1, a: 'form0001', by: 'device-0000000001', n: 0, d: 1 })), reason('bad'));
  await assert.rejects(C.openPack(await C.pack({ v: 1, q: '__proto__x<', d: 1 })), reason('bad'));
});
test('작은 글자열이 크게 부푸는 것을 막는다', async () => {
  const z = new Uint8Array(await new Response(new Blob([new Uint8Array(5e6)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  const t = `z${Buffer.from(z).toString('base64url')}`;
  assert.ok(t.length < C.LIMITS.questionChars);
  await assert.rejects(C.unpack(t), reason('too_big'));
});
test('답이 너무 길면 접을 때 알린다', async () => {
  const noise = Array.from({ length: 900 }, () => String.fromCharCode(0xac00 + Math.floor(Math.random() * 11000))).join('');
  await assert.rejects(C.packAnswer({ form: 'form0001', by: 'device-0000000001', n: 1, data: noise }), reason('too_big'));
});
test('대화방 글을 통째로 붙여도 링크를 모두 찾는다', async () => {
  const a = await C.pack(1), b = await C.pack({ 나: '이' });
  const chat = `[모둠1] 오후 2:10\n${C.linkTo('a', a, 'https://x.kr/app/#old')}\n저도요(${C.linkTo('a', b, 'https://x.kr/app/')}) 끝. ${C.linkTo('a', a, 'https://x.kr/app/')}`;
  assert.deepEqual(C.findPacks(chat), [a, b]);
  assert.deepEqual(C.findPacks(`  ${a}\n`), [a]);
  assert.deepEqual(C.findPacks('안녕하세요'), []);
});
test('바구니: 고쳐 낸 답은 바뀌고, 옛 답과 남의 문제는 들어오지 않는다', async () => {
  const s = memory(), b = C.createBasket('form0001', { storage: s });
  assert.equal(b.add(await answer({ n: 2, data: '둘' })).result, 'added');
  assert.equal(b.add(await answer({ n: 2, data: '둘' })).result, 'same');
  assert.equal(b.add(await answer({ n: 1, data: '하나' })).result, 'older');
  assert.equal(b.add(await answer({ n: 3, data: '셋' })).result, 'updated');
  assert.equal(b.add(await answer({ form: 'form0002' })).result, 'other_form');
  assert.equal(b.add({ kind: 'question' }).result, 'bad');
  assert.deepEqual(C.createBasket('form0001', { storage: s }).list().map((x) => x.data), ['셋']);
});
test('바구니: 뺀 답은 다시 받아도 되살아나지 않고, 되돌리면 돌아온다', async () => {
  const s = memory(), b = C.createBasket('form0001', { storage: s }), a = await answer({ n: 2 });
  b.add(a);
  const undo = b.remove(a.by);
  assert.equal(b.size, 0);
  assert.equal(C.createBasket('form0001', { storage: s }).add(a).result, 'removed');
  undo();
  assert.equal(b.size, 1);
  b.remove(a.by);
  assert.equal(b.add(await answer({ n: 3 })).result, 'added');
  b.clear();
  assert.equal(s.length, 0);
});
test('바구니: 저장 공간이 차도 화면에는 있고, 저장 못 했다고 알린다', async () => {
  const b = C.createBasket('form0001', { storage: memory(1) });
  assert.deepEqual(b.add(await answer()), { result: 'added', saved: true });
  assert.deepEqual(b.add(await answer({ by: 'device-0000000002' })), { result: 'added', saved: false });
  assert.equal(b.size, 2);
  assert.equal(C.createBasket('form0001', { storage: null }).add(await answer()).saved, false);
});
test('기기 표: 새로 고쳐도 같고, 다음 사람 차례에는 바뀐다', () => {
  const s = memory(), a = C.createStamp('form0001', { storage: s }), first = a.next();
  const again = C.createStamp('form0001', { storage: s });
  assert.deepEqual(again.next(), { ...first, n: 2 });
  again.fresh();
  assert.notEqual(again.next().by, first.by);
  assert.equal(again.n, 1);
});
test('관리용 열쇠를 넣으면 멈춘다', () => {
  const jwt = (role) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;
  assert.throws(() => C.createRooms({ url: 'https://x.co', key: 'sb_secret_abc' }));
  assert.throws(() => C.createRooms({ url: 'https://x.co', key: jwt('service_role') }));
  assert.ok(C.createRooms({ url: 'https://x.co', key: jwt('anon') }).enabled);
});
test('서버가 끊기거나 이상한 답을 해도 던지지 않는다', async () => {
  const say = (f, o) => C.createRooms({ url: 'https://x.co/', key: 'k' }, { fetch: f, ...o }).get('123456');
  assert.equal((await say(async () => { throw new TypeError('x'); })).reason, 'network');
  assert.equal((await say(async () => new Response('<html>', { status: 502 }))).reason, 'server');
  assert.equal((await say(async () => new Response('막힘', { status: 200 }))).reason, 'server');
  assert.equal((await say((u, o) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('a')))), { timeout: 20 })).reason, 'timeout');
  assert.equal((await C.createRooms().get('123456')).reason, 'off');
  assert.equal((await C.createRooms({ url: 'https://x.co', key: 'k' }).get('12')).reason, 'bad_input');
});
test('보내기: 끊기면 기다렸다 이어 보내고, 그사이 고친 답만 간다', async () => {
  const s = memory(), got = [], states = []; let up = false;
  const rooms = { submit: async (c, { n }) => { if (!up) return { ok: false, reason: 'network' }; got.push(n); return { ok: true }; } };
  const box = C.createOutbox(rooms, '123456', { storage: s, onState: (x) => states.push(x), retry: 10 });
  await box.send({ form: 'form0001', by: 'device-0000000001', n: 1, data: 1 });
  await box.send({ form: 'form0001', by: 'device-0000000001', n: 2, data: 2 });
  await wait(5); up = true; await wait(80);
  assert.deepEqual(got, [2]);
  assert.equal(states.at(-1), 'sent'); assert.equal(s.length, 0); assert.equal(box.pending, false);
});
test('보내기: 탭을 닫았다 열어도 못 보낸 답이 남아 있다', async () => {
  const s = memory(), down = C.createOutbox({ submit: async () => ({ ok: false, reason: 'timeout' }) }, '123456', { storage: s, retry: 1000 });
  await down.send({ form: 'form0001', by: 'device-0000000001', n: 1, data: 1 }); await wait(5); down.close();
  const got = []; C.createOutbox({ submit: async (c, a) => { got.push(a.n); return { ok: true }; } }, '123456', { storage: s });
  await wait(5); assert.deepEqual(got, [1]);
});
test('보내기: 방이 가득 차면 되풀이하지 않고 알린다', async () => {
  let calls = 0; const states = [];
  const box = C.createOutbox({ submit: async () => { calls += 1; return { ok: false, reason: 'full' }; } }, '123456', { storage: memory(), retry: 5, onState: (...x) => states.push(x) });
  await box.send({ form: 'form0001', by: 'device-0000000001', n: 1, data: 1 }); await wait(40);
  assert.equal(calls, 1); assert.deepEqual(states.at(-1), ['failed', 'full']);
});
test('지켜보기: 가만히 있을 때 정한 간격보다 자주 묻지 않고, 닫히면 멈춘다', async () => {
  let calls = 0, reply = { ok: true, seq: 0, answers: [] }; const states = [];
  const stop = C.watchRoom({ results: async () => { calls += 1; return reply; } }, { code: '123456', key: 'k' }, { every: 20, onState: (...s) => states.push(s) });
  await wait(110); assert.ok(calls >= 3 && calls <= 6, `${calls}번`);
  reply = { ok: false, reason: 'not_found' }; await wait(40); const at = calls; await wait(60);
  assert.equal(calls, at); assert.deepEqual(states, [['live', undefined], ['ended', 'not_found']]); stop();
});
test('까닭마다 사람 말이 있다', () => {
  for (const r of ['not_found', 'forbidden', 'full', 'busy', 'too_big', 'old_browser', 'bad', 'bad_input', 'timeout', 'network', 'off', 'server', '모름']) assert.match(C.sayReason(r), /요\.$/);
});
