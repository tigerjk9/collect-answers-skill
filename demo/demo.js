import { LIMITS, newId, packQuestion, packAnswer, openPack, linkTo, findPacks, createStamp, createBasket, createRooms, watchRoom, createOutbox, sayReason } from '../skills/collect-answers/assets/collect-answers.js';
import { qrSvg, startScan, sayCamera } from '../skills/collect-answers/assets/collect-answers-qr.js';
import { pretendServer } from './pretend-server.js';

const MILK = ['흰 우유', '딸기 우유', '바나나 우유', '초코 우유'], MARK = ['가', '나', '다', '라'], SEATS = 24, WHY = 60;
const SAMPLE = { ask: '물 100g에 소금 10g을 넣어 다 녹였어요. 소금물의 무게는 어떻게 될까요?', picks: ['110g이 된다', '100g 그대로다', '110g보다 가볍다', '아직 모르겠다'] };
const CLASS = [[0, '소금이 안 보여도 물속에 있으니까'], [1, '녹아서 없어졌으니까'], [0, '넣은 만큼 더해져요'], [1, '물 높이가 그대로였어요'], [2, '녹으면 가벼워질 것 같아요'], [0, '설탕물도 무거웠어요'], [3, ''], [1, '소금이 사라져서'], [0, '맛이 나니까 안에 있는 거예요'], [0, '100 더하기 10'], [2, '녹으면서 조금 날아가요'], [1, '투명하니까'], [0, '작아진 거지 없어진 게 아니에요'], [1, '물에 스며들어서'], [0, ''], [3, '저울로 재 보고 싶어요'], [0, '소금은 어디 안 가요'], [1, '눈에 안 보이니까'], [2, '소금이 풀어져서'], [0, '모래를 넣어도 무거워지잖아요'], [1, '물만 보여요'], [0, '증발시키면 소금이 다시 나와요'], [0, '무게는 합쳐져요']];

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v === false || v == null) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || (k in e && typeof v !== 'string')) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
};
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막혀도 화면은 돈다 */ } } };
const goodForm = (f) => f && typeof f.id === 'string' && typeof f.data?.ask === 'string' && f.data.ask.length <= 200 && Array.isArray(f.data.picks) && f.data.picks.length >= 2 && f.data.picks.length <= 4 && f.data.picks.every((p) => typeof p === 'string' && p.length <= 60);
const cleanAnswer = (d, picks) => (d && Number.isInteger(d.pick) && d.pick >= 0 && d.pick < picks.length ? { pick: d.pick, why: String(d.why ?? '').slice(0, WHY) } : null);
const carton = (pick, said) => { const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 48 66'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', `carton milk${pick}`);
  for (const [c, d] of [['fin', 'M11 1h26v7H11z'], ['roof', 'M11 8h26l7 16H4z'], ['body', 'M4 24h40v41H4z'], ['side', 'M35 24h9v41h-9z'], ['band', 'M4 54h40v11H4z']]) { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); p.setAttribute('d', d); svg.append(p); }
  const t = document.createElementNS(NS, 'text'); t.setAttribute('x', '19.5'); t.setAttribute('y', '46'); t.textContent = MARK[pick]; svg.append(t);
  if (said) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M13 58h13v3H13z'); p.setAttribute('fill', '#fff'); svg.append(p); } return svg; };
const main = document.getElementById('main');
const copy = async (text, btn) => { const was = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = '복사했어요'; } catch { prompt('아래 주소를 복사하세요', text); } setTimeout(() => { btn.textContent = was; }, 1600); };

/* ---------- 학생 화면 ---------- */
// give(답): 저절로 모으기일 때 보내는 함수. 없으면 QR 을 만든다. near: 옆에 선생님 화면이 있을 때 QR 을 바로 걷는 함수
function student(form, { give = null, near = null } = {}) {
  const stamp = createStamp(form.id), box = h('div', { class: 'desk' });
  let pick = null, why = '';
  function ask() {
    const go = h('button', { class: 'go', type: 'submit' }, give ? '선생님께 내기' : '답 QR 만들기'), warn = h('p', { class: 'warn', role: 'alert' });
    box.replaceChildren(h('form', { onsubmit: async (e) => {
      e.preventDefault();
      if (pick === null) { warn.textContent = '우유를 하나 골라 주세요.'; return; }
      go.disabled = true;
      const answer = { ...stamp.next(), data: { pick, why: why.trim() } };
      if (give) give(answer, box, ask, next); else show(await packAnswer(answer));
    } },
      h('p', { class: 'ask' }, form.data.ask),
      h('fieldset', {}, h('legend', { class: 'hide' }, '답 고르기'), form.data.picks.map((p, i) => h('label', { class: 'pick' }, h('input', { type: 'radio', name: 'pick', value: String(i), checked: pick === i, onchange: () => { pick = i; warn.textContent = ''; } }), carton(i), h('span', {}, p)))),
      h('label', { class: 'why' }, '그렇게 생각한 까닭', h('textarea', { rows: 2, maxLength: WHY, value: why, oninput: (e) => { why = e.target.value; } })), warn, go));
  }
  const next = () => { stamp.fresh(); pick = null; why = ''; ask(); };
  function show(text) {
    const link = linkTo('a', text), small = link.length <= LIMITS.qrChars, cp = h('button', { type: 'button', onclick: () => copy(link, cp) }, '링크 복사');
    box.replaceChildren(h('p', { class: 'ask', tabindex: '-1' }, small ? '이 QR을 선생님께 보여 주세요.' : '답이 길어 QR에 담지 못했어요. 링크를 복사해 보내 주세요.'),
      small && h('div', { class: 'qr' }, qrSvg(link, '내 답이 든 QR')),
      near && h('button', { class: 'go', type: 'button', onclick: async (e) => { e.target.disabled = true; await near(text); next(); } }, '선생님이 비추기 (흉내)'),
      h('div', { class: 'row' }, cp, h('button', { type: 'button', onclick: ask }, '답 고치기'), !near && h('button', { type: 'button', onclick: next }, '다음 친구')));
    box.firstChild.focus();
  }
  ask(); return box;
}

/* ---------- 선생님 화면 ---------- */
function teacher(first) {
  let form = goodForm(store.get('milk:form')) ? store.get('milk:form') : { id: newId(6), data: SAMPLE };
  store.set('milk:form', form);
  let basket, mode = 'walk', sorted = false, stopScan = null, stopWatch = null, room = null, fresh = new Set(), crowd = 0;
  const rooms = createRooms({ url: 'https://pretend.invalid', key: 'demo' }, { fetch: pretendServer() });
  const crate = h('div', { class: 'crate' }), tally = h('p', { class: 'tally', 'aria-live': 'polite' }), tools = h('div', { class: 'tools' }), note = h('p', { class: 'note', role: 'status' }), phone = h('section', { class: 'phone', 'aria-label': '학생 화면' }), slip = h('dialog', { class: 'slip' }), question = h('p', { class: 'question' });
  const sortBtn = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { sorted = !sorted; draw(); } }, '우유 맛끼리 모으기');
  const classBtn = h('button', { type: 'button', onclick: () => fillClass() }, '한 반 답 채워 보기');
  const clearBtn = h('button', { type: 'button', onclick: () => empty() }, '상자 비우기');
  slip.addEventListener('click', (e) => { if (e.target === slip) slip.close(); });

  const answers = () => basket.list().map((a) => ({ by: a.by, ...cleanAnswer(a.data, form.data.picks) })).filter((a) => a.pick !== undefined);
  const box = (a) => h('button', { type: 'button', class: fresh.has(a.by) ? 'milk drop' : 'milk', 'aria-label': `${MARK[a.pick]}, ${form.data.picks[a.pick]}${a.why ? `. ${a.why}` : ''}`, onclick: () => read(a) }, carton(a.pick, a.why));
  function draw() {
    const list = answers(), seats = Math.max(SEATS, Math.ceil(list.length / 6) * 6);
    crate.className = sorted ? 'crate sorted' : 'crate';
    if (sorted) crate.replaceChildren(...form.data.picks.map((p, i) => { const mine = list.filter((a) => a.pick === i); return h('div', { class: 'line' }, h('p', {}, h('b', {}, `${MARK[i]} ${mine.length}명`), h('span', {}, p)), h('div', { class: 'stand' }, mine.map(box))); }));
    else crate.replaceChildren(...Array.from({ length: seats }, (_, i) => h('div', { class: 'seat' }, list[i] ? box(list[i]) : null)));
    tally.replaceChildren(h('b', {}, String(list.length)), ` / ${seats}칸`);
    sortBtn.setAttribute('aria-pressed', String(sorted)); clearBtn.disabled = !list.length; classBtn.disabled = Boolean(crowd);
    question.textContent = form.data.ask; fresh = new Set();
  }
  function read(a) {
    const out = h('button', { type: 'button', onclick: () => { const undo = basket.remove(a.by); slip.close(); say('답 하나를 뺐어요.', ['되돌리기', () => { undo(); say(''); }]); } }, '이 답 빼기');
    slip.replaceChildren(h('div', {}, carton(a.pick), h('div', {}, h('p', { class: 'ask' }, form.data.picks[a.pick]), h('p', {}, a.why || '까닭은 적지 않았어요.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'go', onclick: () => slip.close() }, '닫기'), out))));
    slip.showModal();
  }
  const say = (text, act) => note.replaceChildren(text, act ? h('button', { type: 'button', onclick: act[1] }, act[0]) : '');
  async function take(text, quiet) {
    let p; try { p = await openPack(text); } catch (e) { say(sayReason(e.reason)); return null; }
    if (p.kind === 'question') { say('이것은 문제 QR이에요. 학생이 답을 쓴 뒤에 나오는 QR을 비춰 주세요.'); return null; }
    if (p.form === form.id && !cleanAnswer(p.data, form.data.picks)) { say(sayReason('bad')); return null; }
    fresh.add(p.by);
    const { result, saved } = basket.add(p);
    if (!quiet || !saved) say(!saved ? '저장 공간이 막혀 화면에만 있어요. 새로 고치면 사라져요.' : { added: '답 한 장을 꽂았어요.', updated: '고쳐 낸 답으로 바꿨어요.', same: '이미 꽂은 답이에요.', older: '더 나중에 낸 답이 이미 있어요.', removed: '아까 뺀 답이에요.', other_form: '다른 문제의 답이에요. 지금 문제의 답만 꽂을 수 있어요.', bad: sayReason('bad') }[result]);
    return result;
  }
  async function fillClass() {
    const id = ++crowd; const wait = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 130;
    draw();
    for (const [i, [pick, why]] of CLASS.entries()) {
      if (id !== crowd) return;
      const a = { form: form.id, by: `class-friend-${String(i).padStart(4, '0')}`, n: Date.now(), data: { pick: Math.min(pick, form.data.picks.length - 1), why: form.data.ask === SAMPLE.ask ? why : '' } };
      const text = await packAnswer(a);
      if (mode === 'auto' && room) await rooms.submit(room.code, a, text); else await take(text, true);
      if (wait) await new Promise((r) => setTimeout(r, wait));
    }
    crowd = 0; draw(); say(mode === 'auto' ? '23명이 냈어요. 선생님은 아무것도 누르지 않았어요.' : '23장을 걷었어요. 진짜 교실에서는 한 장씩 비추면서 돌아요.');
  }
  function empty() { const keep = basket.list(); crowd = 0; const undo = keep.map((a) => basket.remove(a.by)); say('상자를 비웠어요.', ['되돌리기', () => { undo.forEach((u) => u()); say(''); }]); draw(); }
  function useForm(next) { crowd = 0; basket?.close(); form = next; store.set('milk:form', form); basket = createBasket(form.id, { onChange: draw }); draw(); setMode(mode); }

  function setMode(m) {
    mode = m; crowd = 0; stopScan?.(); stopScan = null; stopWatch?.(); stopWatch = null; if (room) rooms.close(room.code, room.key); room = null; say('');
    if (mode === 'walk') {
      const paste = h('textarea', { rows: 2, id: 'paste', placeholder: '답 링크. 대화방 글을 통째로 붙여도 돼요' });
      const video = h('video', { hidden: true, 'aria-label': '카메라 화면' });
      const cam = h('button', { type: 'button', class: 'go', onclick: async () => {
        if (stopScan) { stopScan(); stopScan = null; video.hidden = true; cam.textContent = '카메라로 답 QR 걷기'; return; }
        cam.disabled = true;
        try { video.hidden = false; stopScan = await startScan(video, async (t) => { const [p] = findPacks(t); if (p) await take(p); else say('답 QR이 아니에요.'); }); cam.textContent = '카메라 끄기'; } catch (e) { video.hidden = true; say(sayCamera(e)); }
        cam.disabled = false;
      } }, '카메라로 답 QR 걷기');
      tools.replaceChildren(h('p', {}, '답이 QR 안에 통째로 들어 있어요. 선생님이 한 장씩 비추면 상자에 꽂혀요.'), video, h('div', { class: 'row' }, cam, h('button', { type: 'button', onclick: hand }, '문제 QR 나눠 주기')),
        h('label', { for: 'paste', class: 'hide' }, '답 링크 붙여 넣기'), h('div', { class: 'row paste' }, paste, h('button', { type: 'button', onclick: async () => {
          const packs = findPacks(paste.value); if (!packs.length) return say('붙여 넣은 글에서 답 링크를 찾지 못했어요.');
          let n = 0; for (const t of packs) if (['added', 'updated'].includes(await take(t, packs.length > 1))) n += 1;
          if (packs.length > 1) say(`링크 ${packs.length}개 가운데 ${n}장을 새로 꽂았어요.`); paste.value = '';
        } }, '링크로 걷기')));
      seat();
    } else openRoom();
  }
  async function openRoom() {
    tools.replaceChildren(h('p', {}, '방을 열고 있어요.'));
    const r = await rooms.open(await packQuestion(form.id, form.data));
    if (mode !== 'auto') { if (r.ok) rooms.close(r.code, r.key); return; }
    if (!r.ok) { tools.replaceChildren(h('p', {}, sayReason(r.reason, 'teacher'))); return; }
    room = r;
    tools.replaceChildren(h('p', {}, '학생이 코드를 넣고 내면 상자에 저절로 꽂혀요.'), h('p', { class: 'code', 'aria-label': `방 코드 ${r.code}` }, `${r.code.slice(0, 3)} ${r.code.slice(3)}`), h('p', { class: 'fine' }, '여기서는 이 화면 안에서 서버를 흉내 내요. 다른 기기에서는 이 코드로 들어올 수 없어요. 진짜로 쓰려면 무료 서버를 연결해요.'));
    stopWatch = watchRoom(rooms, room, { every: 700, onAnswers: async (list) => { for (const t of list) await take(t, true); } });
    seat();
  }
  function seat() {
    const give = mode === 'auto' ? (answer, el, again, next) => {
      const line = h('p', { class: 'ask', tabindex: '-1' }, '보내고 있어요.');
      el.replaceChildren(line, h('div', { class: 'row' }, h('button', { type: 'button', onclick: again }, '고쳐서 다시 내기'), h('button', { type: 'button', onclick: next }, '다음 친구'))); line.focus();
      const out = createOutbox(rooms, room?.code ?? '', { onState: (s, why) => { line.textContent = { sending: '보내고 있어요.', sent: '선생님께 냈어요. 상자를 보세요.', waiting: `${sayReason(why)} 닿을 때까지 다시 보낼게요.`, failed: sayReason(why) }[s]; if (s === 'sent' || s === 'failed') out.close(); } });
      out.send(answer);
    } : null;
    phone.replaceChildren(h('h2', {}, '학생 화면'), student(form, { give, near: (t) => take(t) }));
  }
  async function hand() {
    const link = linkTo('q', await packQuestion(form.id, form.data)), cp = h('button', { type: 'button', onclick: () => copy(link, cp) }, '링크 복사');
    slip.replaceChildren(h('div', {}, h('div', {}, h('p', { class: 'ask' }, '학생 기기로 비추면 이 문제가 열려요.'), link.length <= 700 ? h('div', { class: 'qr' }, qrSvg(link, '문제 QR')) : h('p', {}, '문제가 길어 QR에 담지 못했어요. 링크로 나눠 주세요.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'go', onclick: () => slip.close() }, '닫기'), cp))));
    slip.showModal();
  }
  function edit() {
    const ask = h('textarea', { rows: 3, maxLength: 200, value: form.data.ask }), picks = h('textarea', { rows: 4, value: form.data.picks.join('\n') }), warn = h('p', { class: 'warn', role: 'alert' });
    slip.replaceChildren(h('form', { onsubmit: (e) => { e.preventDefault(); const next = { id: newId(6), data: { ask: ask.value.trim(), picks: picks.value.split('\n').map((s) => s.trim()).filter(Boolean) } };
      if (!next.data.ask) { warn.textContent = '문제를 적어 주세요.'; return; } if (!goodForm(next)) { warn.textContent = '답은 두 개에서 네 개까지, 한 줄에 60자 안으로 적어 주세요.'; return; }
      slip.close(); useForm(next); say('새 문제로 바꿨어요. 상자도 새것이에요.'); } },
      h('label', {}, '문제', ask), h('label', {}, '고를 답 (한 줄에 하나, 네 개까지)', picks), warn, h('div', { class: 'row' }, h('button', { class: 'go', type: 'submit' }, '이 문제로 바꾸기'), h('button', { type: 'button', onclick: () => slip.close() }, '그만두기'))));
    slip.showModal();
  }
  const radio = (m, name, sub) => h('label', {}, h('input', { type: 'radio', name: 'mode', checked: m === mode, onchange: () => setMode(m) }), h('span', {}, h('b', {}, name), sub));
  main.className = 'both';
  main.replaceChildren(
    h('header', {}, h('h1', {}, '우유 상자'), h('p', {}, '다 마신 우유갑을 상자에 꽂듯, 학생 답을 선생님 화면에 모아요.')),
    h('section', { class: 'class', 'aria-label': '선생님 화면' }, h('div', { class: 'asked' }, question, h('button', { type: 'button', onclick: edit }, '문제 바꾸기')), h('div', { class: 'bar' }, tally, h('div', { class: 'row' }, sortBtn, classBtn, clearBtn)), crate, note,
      h('fieldset', { class: 'modes' }, h('legend', { class: 'hide' }, '모으는 방법'), radio('walk', '한 장씩 걷기', '서버 없음'), radio('auto', '저절로 모으기', '서버 필요')), tools),
    phone, slip);
  useForm(form);
  if (first) take(first);
}

async function start() {
  const [, kind, text] = /^#([qa])=(.+)$/.exec(location.hash) ?? [];
  if (!kind) return teacher();
  try {
    const p = await openPack(text);
    if (p.kind === 'answer') { history.replaceState(null, '', location.pathname); return teacher(text); }
    const form = { id: p.id, data: p.data };
    if (!goodForm(form)) throw Object.assign(new Error(), { reason: 'bad' });
    main.className = 'alone'; main.replaceChildren(h('h1', {}, '우유 하나를 골라 답해요'), student(form));
  } catch (e) { main.className = 'alone'; main.replaceChildren(h('h1', {}, '문제를 열지 못했어요'), h('p', {}, sayReason(e.reason ?? 'bad')), h('a', { class: 'go', href: location.pathname }, '우유 상자 열기')); }
}
addEventListener('hashchange', () => location.reload());
start();
