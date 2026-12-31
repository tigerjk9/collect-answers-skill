// rooms.sql 을 진짜 PostgreSQL 에 넣고 모듈로 드나든다. PostgreSQL 이 없으면 건너뛴다.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../skills/collect-answers/assets/collect-answers.js';
import { startPostgres } from './postgres.mjs';

let pg, rooms;
before(async () => { pg = await startPostgres(); if (pg) rooms = C.createRooms({ url: 'https://db.test', key: 'k' }, { fetch: pg.fetch }); });
after(() => pg?.stop());
const it = (name, fn) => test(name, async (t) => (pg ? fn(t) : t.skip('PostgreSQL 이 없음')));
const by = (i) => `device-${String(i).padStart(12, '0')}`;
const send = async (code, i, n = 1, data = i) => rooms.submit(code, { by: by(i), n }, await C.packAnswer({ form: 'form0001', by: by(i), n, data }));
const open = async () => rooms.open(await C.packQuestion('form0001', { 글: '소금물' }));
const datas = async (r) => (await Promise.all(r.answers.map(C.openPack))).map((x) => x.data).sort();

it('열고, 문제를 받고, 내고, 모으고, 닫는다', async () => {
  const r = await open();
  assert.match(r.code, /^\d{6}$/);
  assert.deepEqual((await C.openPack((await rooms.get(r.code)).question)).data, { 글: '소금물' });
  assert.ok((await send(r.code, 1)).ok);
  assert.deepEqual(await datas(await rooms.results(r.code, r.key)), [1]);
  assert.ok((await rooms.close(r.code, r.key)).ok);
  assert.equal((await rooms.get(r.code)).reason, 'not_found');
  assert.equal(pg.sql(`select count(*) from collect_answers where room='${r.code}'`), '0');
});
it('바뀐 답만 다시 준다. 늦게 닿은 옛 답은 버린다', async () => {
  const r = await open();
  await send(r.code, 1); await send(r.code, 2);
  const a = await rooms.results(r.code, r.key);
  assert.equal((await rooms.results(r.code, r.key, a.seq)).answers.length, 0);
  await send(r.code, 2, 3, '고침'); await send(r.code, 2, 2, '옛것');
  assert.deepEqual(await datas(await rooms.results(r.code, r.key, a.seq)), ['고침']);
  assert.equal((await rooms.results(r.code, r.key)).answers.length, 2);
});
it('40명이 한꺼번에 내는 동안 지켜봐도 한 장도 빠지지 않는다', async () => {
  const r = await open(), basket = C.createBasket('form0001', { storage: null });
  const stop = C.watchRoom(rooms, r, { every: 30, onAnswers: async (list) => { for (const t of list) basket.add(await C.openPack(t)); } });
  const res = await Promise.all(Array.from({ length: 40 }, (_, i) => send(r.code, i)));
  assert.ok(res.every((x) => x.ok));
  for (let i = 0; i < 60 && basket.size < 40; i++) await new Promise((k) => setTimeout(k, 50));
  stop(); assert.equal(basket.size, 40);
});
it('60명까지 받고, 찬 뒤에도 낸 사람은 고칠 수 있다', async () => {
  const r = await open();
  pg.sql(`insert into collect_answers select '${r.code}', 'filler-' || lpad(i::text, 12, '0'), 1, 'jMQ', 0 from generate_series(1, 59) i`);
  assert.ok((await send(r.code, 1)).ok);
  assert.equal((await send(r.code, 2)).reason, 'full');
  assert.ok((await send(r.code, 1, 2)).ok);
});
it('열쇠가 틀리면 답을 볼 수도 닫을 수도 없다', async () => {
  const r = await open();
  for (const k of ['', 'x', r.code, null]) { assert.equal((await rooms.results(r.code, k)).reason, 'forbidden'); assert.equal((await rooms.close(r.code, k)).reason, 'forbidden'); }
  assert.equal(pg.sql(`select count(*) from collect_rooms where key_hash='${r.key}'`), '0');
});
it('시간이 지난 방은 열리지 않고, 새 방을 열 때 지워진다', async () => {
  const r = await open();
  pg.sql(`update collect_rooms set expires_at = now() - interval '1 second' where code='${r.code}'`);
  assert.equal((await rooms.get(r.code)).reason, 'not_found'); assert.equal((await send(r.code, 1)).reason, 'not_found'); assert.equal((await rooms.results(r.code, r.key)).reason, 'not_found');
  await open(); assert.equal(pg.sql(`select count(*) from collect_rooms where code='${r.code}'`), '0');
});
it('이상한 값과 한도를 거절한다', async () => {
  assert.equal((await rooms.open('<b>')).reason, 'bad_input'); assert.equal((await rooms.open('jMQ', 73)).reason, 'bad_input'); assert.equal((await rooms.open(`j${'A'.repeat(24000)}`)).reason, 'bad_input');
  const r = await open();
  assert.equal((await rooms.submit(r.code, { by: 'short', n: 1 }, 'jMQ')).reason, 'bad_input');
  assert.equal((await rooms.submit(r.code, { by: by(1), n: 1 }, `j${'A'.repeat(2000)}`)).reason, 'bad_input');
  pg.sql(`insert into collect_rooms (code, key_hash, question, expires_at) select lpad((900000 + i)::text, 6, '0'), 'x', 'jMQ', now() + interval '1 hour' from generate_series(1, 120) i on conflict do nothing`);
  assert.equal((await open()).reason, 'busy');
  pg.sql(`delete from collect_rooms where key_hash = 'x'`);
});
it('브라우저 열쇠로는 표를 바로 읽거나 쓸 수 없다', () => {
  for (const q of ['select * from collect_rooms', 'select * from collect_answers', "insert into collect_answers values ('1','2',1,'j',1)", 'delete from collect_rooms']) assert.throws(() => pg.sql(`set role anon; ${q}`), /permission denied/);
  assert.equal(pg.sql("select count(*) from pg_class where relname in ('collect_rooms','collect_answers') and relrowsecurity"), '2');
});
it('두 번 넣어도 모아 둔 답이 남는다', async () => {
  const r = await open(); await send(r.code, 1); pg.load();
  assert.equal((await rooms.results(r.code, r.key)).answers.length, 1);
});
