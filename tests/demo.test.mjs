// 데모를 진짜 크로미움으로 끝까지 돌린다. 학생 화면의 QR 을 가짜 카메라 영상으로 만들어 선생님 화면이 읽는지도 본다.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serve } from './serve.mjs';

let chromium;
for (const from of [import.meta.url, '/opt/node-tools/x.js']) { try { ({ chromium } = createRequire(from)('playwright')); break; } catch { /* 다음 자리 */ } }
if (!chromium) throw new Error('playwright 가 필요합니다: npm i --no-save playwright && npx playwright install chromium');
// 바깥 인터넷에 닿지 못하게 막고 띄운다
const launch = (args = []) => chromium.launch({ args, env: { ...process.env, LANG: 'C.UTF-8' }, proxy: { server: 'http://127.0.0.1:9', bypass: 'localhost' } });
const FORM = { id: 'testform', data: { ask: '소금물의 무게는?', picks: ['무거워진다', '그대로다', '가벼워진다'] } };
let site, browser, url; const troubles = [];
before(async () => { site = await serve(); url = `${site.base}/demo/`; browser = await launch(); });
after(async () => { await browser.close(); site.close(); assert.deepEqual(troubles, []); });
async function open(b, { hash = '', width = 1366, height = 768, form = null, init = null } = {}) {
  const c = await b.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }), p = await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('console', (m) => { if (m.type() === 'error') troubles.push(m.text()); }); p.on('pageerror', (e) => troubles.push(e.message));
  p.on('request', (r) => { if (!r.url().startsWith(site.base) && !/^(data|blob):/.test(r.url())) troubles.push(`바깥 요청 ${r.url()}`); });
  if (form) await p.addInitScript((f) => { if (!localStorage.getItem('milk:form')) localStorage.setItem('milk:form', JSON.stringify(f)); }, form);
  if (init) await p.addInitScript(init);
  await p.goto(url + hash); await p.waitForSelector('#main > *'); return p;
}
const count = (p) => p.innerText('.tally b');
const untilCount = (p, n) => p.waitForFunction((x) => document.querySelector('.tally b')?.textContent === x, String(n));
const lib = (p, fn, arg) => p.evaluate(`(async () => { const C = await import('/skills/collect-answers/assets/collect-answers.js'); return (${fn})(C, ${JSON.stringify(arg)}); })()`);

test('한 장씩 걷기: 고르지 않으면 알려 주고, 걷고, 빼고, 되돌리고, 새로 고쳐도 남는다', async () => {
  const p = await open(browser);
  await p.click('text=답 QR 만들기'); assert.match(await p.innerText('.desk .warn'), /골라/);
  await p.click('.pick >> nth=1'); await p.click('text=답 QR 만들기'); await p.click('text=선생님이 비추기'); await untilCount(p, 1);
  await p.click('text=한 반 답 채워 보기'); await untilCount(p, 24);
  await p.click('.milk >> nth=0'); await p.click('text=이 답 빼기'); await untilCount(p, 23);
  await p.click('text=되돌리기'); await untilCount(p, 24);
  await p.click('text=우유 맛끼리 모으기'); assert.equal(await p.locator('.line').count(), 4);
  await p.reload(); await untilCount(p, 24);
  await p.click('text=상자 비우기'); await untilCount(p, 0); await p.context().close();
});
test('진짜 두 기기처럼: 학생 휴대폰의 QR 을 선생님 카메라가 읽는다', async () => {
  const desk = await open(browser), q = await lib(desk, (C, f) => C.packQuestion(f.id, f.data), FORM); await desk.context().close();
  const phone = await open(browser, { width: 390, height: 844, hash: `#q=${q}` });
  await phone.click('.pick >> nth=2'); await phone.fill('.why textarea', '녹으면 가벼워질 것 같아서 저울로 재 보고 싶어요'); await phone.click('text=답 QR 만들기');
  await phone.click('text=답 고치기'); assert.match(await phone.inputValue('.why textarea'), /저울로/); assert.ok(await phone.isChecked('.pick >> nth=2 >> input')); await phone.click('text=답 QR 만들기');
  await phone.waitForSelector('.qr svg');
  // QR 그림 → 1280×720 회색 영상(y4m) 네 장
  const gray = await phone.evaluate(async () => {
    const svg = document.querySelector('.qr svg').cloneNode(true); svg.setAttribute('width', 400); svg.setAttribute('height', 400);
    const img = new Image(); img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`; await img.decode();
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); x.fillStyle = '#6d7a70'; x.fillRect(0, 0, 1280, 720); x.translate(620, 350); x.rotate(0.08); x.filter = 'blur(.8px)'; x.drawImage(img, -200, -200, 400, 400);
    const d = x.getImageData(0, 0, 1280, 720).data; let s = ''; for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(16 + (d[i] * 219) / 255); return btoa(s);
  });
  const dir = mkdtempSync(join(tmpdir(), 'collect-')), file = join(dir, 'qr.y4m'), Y = Buffer.from(gray, 'base64'), UV = Buffer.alloc(1280 * 720 / 2, 128);
  writeFileSync(file, Buffer.concat([Buffer.from('YUV4MPEG2 W1280 H720 F10:1 Ip A1:1 C420\n'), ...Array(4).fill([Buffer.from('FRAME\n'), Y, UV]).flat()]));
  const cam = await launch(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${file}`]);
  try {
    const t = await open(cam, { form: FORM }); await t.click('text=카메라로 답 QR 걷기'); await untilCount(t, 1);
    await t.waitForTimeout(2600); assert.equal(await count(t), '1', '같은 QR 을 계속 비춰도 한 장');
    await t.click('.milk'); assert.match(await t.innerText('.slip'), /가벼워진다[\s\S]*저울로 재/);
  } finally { await cam.close(); rmSync(dir, { recursive: true, force: true }); }
  await phone.context().close();
});
test('링크로 걷기: 대화방 글을 통째로 붙이고, 링크를 바로 열어도 꽂힌다', async () => {
  const p = await open(browser, { form: FORM });
  const links = await lib(p, (C, f) => Promise.all([1, 2, 3].map(async (i) => C.linkTo('a', await C.packAnswer({ form: i === 3 ? 'otherform' : f.id, by: `device-000000000${i}`, n: 1, data: { pick: 0, why: '' } })))), FORM);
  await p.fill('#paste', `모둠1: ${links[0]}\n모둠2 ${links[1]} 요\n${links[2]}`); await p.click('text=링크로 걷기'); await untilCount(p, 2);
  assert.match(await p.innerText('.note'), /3개 가운데 2장/);
  const more = await lib(p, async (C, f) => C.packAnswer({ form: f.id, by: 'device-0000000009', n: 1, data: { pick: 9, why: '<img src=x>' } }), FORM);
  await p.goto(`${url}#a=${more}`); await p.waitForTimeout(300); assert.equal(await count(p), '2', '없는 답 번호는 받지 않는다');
  const tab = await p.context().newPage(); await tab.goto(links[0].replace(/#.*/, '') + `#a=${await lib(p, (C, f) => C.packAnswer({ form: f.id, by: 'device-0000000010', n: 1, data: { pick: 1, why: '<b>x</b>' } }), FORM)}`);
  await untilCount(tab, 3); await untilCount(p, 3); // 다른 창에서 걷은 것이 이 창에도 보인다
  assert.equal(new URL(tab.url()).hash, ''); await p.context().close();
});
test('저절로 모으기: 내면 꽂히고, 고쳐 내면 한 장으로 남고, 다음 친구는 새 장이다', async () => {
  const p = await open(browser); await p.check('.modes label:nth-of-type(2) input'); await p.waitForSelector('.code'); assert.match(await p.innerText('.code'), /^\d{3} \d{3}$/);
  await p.click('.pick >> nth=1'); await p.click('text=선생님께 내기'); await untilCount(p, 1);
  await p.click('text=고쳐서 다시 내기'); await p.click('.pick >> nth=0'); await p.click('text=선생님께 내기'); await p.waitForSelector('.milk[aria-label^="가"]'); assert.equal(await count(p), '1');
  await p.click('text=다음 친구'); await p.click('.pick >> nth=2'); await p.click('text=선생님께 내기'); await untilCount(p, 2);
  await p.click('text=한 반 답 채워 보기'); await untilCount(p, 25); await p.context().close();
});
test('문제 바꾸기: 빈 문제를 막고, 새 문제에는 옛 답이 섞이지 않는다', async () => {
  const p = await open(browser); await p.click('text=한 반 답 채워 보기'); await untilCount(p, 23);
  await p.click('text=문제 바꾸기'); assert.match(await p.inputValue('.slip textarea >> nth=0'), /소금물/); await p.fill('.slip textarea >> nth=1', '하나'); await p.click('text=이 문제로 바꾸기'); assert.match(await p.innerText('.slip .warn'), /두 개/);
  await p.fill('.slip textarea >> nth=0', '달은 왜 모양이 바뀔까요?'); await p.fill('.slip textarea >> nth=1', '그림자 때문\n햇빛을 받는 쪽 때문'); await p.click('text=이 문제로 바꾸기'); await untilCount(p, 0);
  assert.equal(await p.locator('.phone .pick').count(), 2); await p.context().close();
});
test('망가진 링크와 꽉 찬 저장 공간', async () => {
  const p = await open(browser, { hash: '#q=zAAAA' }); assert.match(await p.innerText('main'), /문제를 열지 못했어요/); await p.context().close();
  const f = await open(browser, { init: () => { Storage.prototype.setItem = () => { throw new DOMException('x', 'QuotaExceededError'); }; } });
  await f.click('.pick >> nth=0'); await f.click('text=답 QR 만들기'); await f.click('text=선생님이 비추기'); await untilCount(f, 1); assert.match(await f.innerText('.note'), /화면에만/); await f.context().close();
});
test('휴대폰부터 큰 화면까지 가로로 넘치지 않고, 누를 곳은 44px 이상이다', async () => {
  for (const [width, height] of [[360, 740], [844, 390], [1024, 768], [1920, 1080]]) {
    const p = await open(browser, { width, height }); await p.click('text=한 반 답 채워 보기'); await untilCount(p, 23);
    for (const step of [null, 'text=우유 맛끼리 모으기', 'text=문제 바꾸기']) { if (step) await p.click(step);
      const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('button,a,textarea,.pick,.modes label')].filter((e) => e.offsetParent).map((e) => [e.innerText || e.className, e.getBoundingClientRect()]).filter(([, b]) => Math.min(b.width, b.height) < 43.5).map(([t, b]) => `${t} ${b.width}x${b.height}`) }));
      assert.ok(r.over <= 0, `${width}: ${r.over}px 넘침`); assert.deepEqual(r.small, [], String(width)); }
    await p.context().close();
  }
});
