// collect-answers: 학생 답을 선생님 화면에 모으는 모듈. 바깥 라이브러리를 쓰지 않는다. MIT License.
//
// 1. 걷기(서버 없음)  : 답을 글자열 하나로 접어 QR 이나 링크에 담고, 선생님 기기가 한 장씩 걷는다.
// 2. 저절로(서버 있음): 여섯 자리 코드로 방에 들어와 내면 선생님 화면에 뜬다. rooms.sql 을 넣은 Supabase 가 필요하다.
// 두 길이 같은 글자열과 같은 바구니를 쓰므로, 서버가 막힌 날에는 그 자리에서 1번으로 넘어갈 수 있다.

export const LIMITS = {
  questionChars: 24000, // 문제 글자열(rooms.sql 과 같다)
  answerChars: 2000,    // 답 글자열(rooms.sql 과 같다)
  jsonBytes: 200000,    // 펼친 내용의 크기
  qrChars: 400,         // QR 에 담을 주소 길이. 재 보니 이보다 길면 화면 절반 크기로 비춰도 놓친다. 넘으면 링크로 보낸다
};
const PACK = /^[jz][A-Za-z0-9_-]+$/;
const isId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(s);

/** reason: 'bad'(모양이 어긋남) | 'too_big' | 'old_browser'(압축을 못 푸는 브라우저) */
export class CollectError extends Error {
  constructor(reason) { super(`collect-answers: ${reason}`); this.name = 'CollectError'; this.reason = reason; }
}

/* ---------- 글자열로 접고 펴기 ---------- */

const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
function fromB64(text) {
  if (text.length % 4 === 1) throw new CollectError('bad');
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function pipe(bytes, stream, max = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { reader.cancel().catch(() => {}); throw new CollectError('too_big'); } // 작은 글자열이 큰 덩어리로 부푸는 것을 막는다
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** 무작위 이름표. 16바이트면 22글자 */
export const newId = (bytes = 16) => toB64(crypto.getRandomValues(new Uint8Array(bytes)));

/** 무엇이든(JSON 으로 적을 수 있는 것) → 주소에 넣어도 되는 글자열. 줄어들 때만 압축한다. */
export async function pack(value, { max = LIMITS.questionChars, plain = false } = {}) {
  const raw = new TextEncoder().encode(JSON.stringify(value));
  if (raw.length > LIMITS.jsonBytes) throw new CollectError('too_big');
  let out = `j${toB64(raw)}`;
  if (!plain && typeof CompressionStream === 'function') {
    try { const z = `z${toB64(await pipe(raw, new CompressionStream('deflate-raw')))}`; if (z.length < out.length) out = z; } catch { /* 압축 없이 보낸다 */ }
  }
  if (out.length > max) throw new CollectError('too_big');
  return out;
}

/** 글자열 → 값. 남이 보낸 것이므로 믿지 않는다. 값의 모양은 쓰는 앱이 한 번 더 본다. */
export async function unpack(text, { max = LIMITS.questionChars } = {}) {
  if (typeof text !== 'string' || !PACK.test(text)) throw new CollectError('bad');
  if (text.length > max) throw new CollectError('too_big');
  if (text[0] === 'z' && typeof DecompressionStream !== 'function') throw new CollectError('old_browser');
  try {
    let bytes = fromB64(text.slice(1));
    if (text[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), LIMITS.jsonBytes);
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch (e) { throw e instanceof CollectError ? e : new CollectError('bad'); }
}

/** 문제 한 벌. id 는 newId(6) 으로 짓고, 문제를 고치면 새로 짓는다(옛 답이 섞이지 않게). */
export const packQuestion = (id, data, opts) => pack({ v: 1, q: id, d: data }, opts);
/** 답 한 장. by 는 누구인지가 아니라 '같은 사람이 다시 낸 것'을 알아보는 무작위 표, n 은 낸 차례 */
export const packAnswer = ({ form, by, n, data }) => pack({ v: 1, a: form, by, n, d: data }, { max: LIMITS.answerChars });

/** 글자열을 열어 { kind:'question', id, data } 나 { kind:'answer', form, by, n, data } 로. 아니면 CollectError */
export async function openPack(text) {
  const p = await unpack(text);
  if (p && p.v === 1 && isId(p.q)) return { kind: 'question', id: p.q, data: p.d };
  if (p && p.v === 1 && isId(p.a) && isId(p.by) && Number.isInteger(p.n) && p.n > 0 && text.length <= LIMITS.answerChars) return { kind: 'answer', form: p.a, by: p.by, n: p.n, data: p.d };
  throw new CollectError('bad');
}

/** 주소 만들기. # 뒤는 웹 서버로 보내지지 않는다. kind: 'q' | 'a' */
export const linkTo = (kind, text, base = location.href) => `${String(base).split('#')[0]}#${kind}=${text}`;
/** 붙여 넣은 글에서 글자열을 모두 찾는다. 단체 대화방 글을 통째로 붙여도 된다. */
export function findPacks(text) {
  const s = String(text ?? '').trim();
  if (PACK.test(s)) return [s];
  return [...new Set([...s.matchAll(/#[qa]=([jz][A-Za-z0-9_-]+)/g)].map((m) => m[1]))];
}

/* ---------- 기기에 담아 두기 ---------- */

const defaultStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const read = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
const write = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

/** 학생 쪽: 이 기기의 표와 낸 차례. 한 기기를 돌려 쓰면 다음 사람 차례에 fresh() 를 부른다. */
export function createStamp(form, { storage = defaultStorage() } = {}) {
  const key = `collect:me:${form}`;
  let me = read(storage, key);
  if (!me || !isId(me.by) || !Number.isInteger(me.n)) me = { by: newId(12), n: 0 };
  return {
    get by() { return me.by; },
    get n() { return me.n; },
    next() { me = { by: me.by, n: me.n + 1 }; write(storage, key, me); return { form, by: me.by, n: me.n }; },
    fresh() { me = { by: newId(12), n: 0 }; write(storage, key, me); },
  };
}

/**
 * 선생님 쪽: 답 바구니. 답마다 따로 적으므로 창 두 개에서 함께 걷어도 서로 지우지 않는다.
 * add(답) → { result, saved }. result: added | updated | same | older | removed(선생님이 뺀 답) | other_form | bad
 * saved 가 false 면 저장 공간이 막혀 화면에만 있다. 새로 고치기 전에 옮겨 적으라고 알린다.
 */
export function createBasket(form, { storage = defaultStorage(), onChange } = {}) {
  const head = `collect:in:${form}:`, map = new Map();
  const load = (key) => { const v = read(storage, key), by = key.slice(head.length); if (v && Number.isInteger(v.n) && isId(by)) map.set(by, v); else map.delete(by); };
  try { for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k.startsWith(head)) load(k); } } catch { /* 저장소가 막힌 브라우저 */ }
  const put = (by, v) => { map.set(by, v); return write(storage, head + by, v); };
  const heard = (e) => { if (e.storageArea !== storage) return; if (e.key === null) map.clear(); else if (e.key.startsWith(head)) load(e.key); else return; onChange?.(); };
  globalThis.addEventListener?.('storage', heard);
  return {
    add(p) {
      if (!p || p.kind !== 'answer') return { result: 'bad', saved: true };
      if (p.form !== form) return { result: 'other_form', saved: true };
      const old = map.get(p.by);
      if (old && p.n <= old.n) return { result: old.gone ? 'removed' : p.n === old.n ? 'same' : 'older', saved: true };
      const saved = put(p.by, { n: p.n, d: p.data });
      onChange?.();
      return { result: old && !old.gone ? 'updated' : 'added', saved };
    },
    /** 낸 차례가 드러나지 않게 무작위 표 순서로 준다 */
    list: () => [...map].filter(([, v]) => !v.gone).sort(([a], [b]) => (a < b ? -1 : 1)).map(([by, v]) => ({ by, n: v.n, data: v.d })),
    get size() { let c = 0; for (const v of map.values()) if (!v.gone) c += 1; return c; },
    /** 빼기. 돌려주는 함수를 부르면 되돌린다. 뺀 표시를 남겨 방에서 다시 받아도 되살아나지 않는다. */
    remove(by) {
      const old = map.get(by);
      if (!old || old.gone) return () => {};
      put(by, { n: old.n, gone: true }); onChange?.();
      return () => { if (map.get(by)?.gone && map.get(by).n === old.n) { put(by, old); onChange?.(); } };
    },
    /** 이 문제의 답을 이 기기에서 모두 지운다 */
    clear() { for (const by of map.keys()) { try { storage.removeItem(head + by); } catch { /* 넘어간다 */ } } map.clear(); onChange?.(); },
    close: () => globalThis.removeEventListener?.('storage', heard),
  };
}

/* ---------- 저절로 모으기: 방 ---------- */

const REASONS = ['not_found', 'forbidden', 'full', 'busy', 'bad_input'];
const isCode = (s) => typeof s === 'string' && /^\d{6}$/.test(s);

/** 브라우저에 넣으면 안 되는 관리용 열쇠인가 */
export function isSecretKey(key) {
  if (/^sb_secret_/.test(key)) return true;
  try { return JSON.parse(new TextDecoder().decode(fromB64(key.split('.')[1]))).role === 'service_role'; } catch { return false; }
}

/**
 * 방 서버와 말하기. 던지지 않고 { ok:true, … } 나 { ok:false, reason } 을 돌려준다.
 * reason: off(설정 없음) | not_found | forbidden | full | busy | bad_input | timeout | network | server
 */
export function createRooms({ url = '', key = '' } = {}, { fetch: f = (...a) => globalThis.fetch(...a), timeout = 8000 } = {}) {
  if (key && isSecretKey(key)) throw new Error('collect-answers: 관리용 비밀 열쇠를 브라우저 코드에 넣었습니다. publishable(anon) 열쇠로 바꾸고, 이미 올렸다면 그 열쇠를 폐기하세요.');
  const enabled = Boolean(url && key), root = String(url).replace(/\/+$/, '');
  async function call(name, args) {
    if (!enabled) return { ok: false, reason: 'off' };
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await f(`${root}/rest/v1/rpc/collect_${name}`, {
        method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl.signal,
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body && typeof body === 'object') return { ok: true, ...body };
      const why = /^collect:([a-z_]+)$/.exec(body?.message ?? '')?.[1];
      return { ok: false, reason: REASONS.includes(why) ? why : 'server' };
    } catch { return { ok: false, reason: ctl.signal.aborted ? 'timeout' : 'network' }; } finally { clearTimeout(timer); }
  }
  const bad = async () => ({ ok: false, reason: 'bad_input' });
  return {
    enabled,
    /** 방 열기 → { code, key, expires }. key 는 연 기기만 가진다. 잃으면 답을 볼 수 없으니 곧바로 저장한다. */
    open: (question, hours = 12) => call('open', { p_question: question, p_hours: hours }),
    /** 학생: 문제 받기 → { question, expires } */
    get: (code) => (isCode(code) ? call('get', { p_code: code }) : bad()),
    submit: (code, { by, n }, answer) => (isCode(code) ? call('submit', { p_code: code, p_by: by, p_n: n, p_answer: answer }) : bad()),
    /** 선생님: after 뒤에 들어온 답만 → { answers:[글자열…], seq, expires } */
    results: (code, teacherKey, after = 0) => (isCode(code) ? call('results', { p_code: code, p_key: teacherKey, p_after: after }) : bad()),
    /** 방과 답을 서버에서 바로 지운다 */
    close: (code, teacherKey) => (isCode(code) ? call('close', { p_code: code, p_key: teacherKey }) : bad()),
  };
}

const hidden = () => globalThis.document?.hidden === true;

/**
 * 방을 지켜본다. 새 답이 오면 onAnswers([글자열…]). 화면이 가려지면 쉬고, 실패하면 간격을 늘린다(3초 → 30초).
 * onState: 'live' | 'retry' | 'ended'(닫혔거나 시간이 지남). 돌려주는 함수를 부르면 멈춘다.
 */
export function watchRoom(rooms, { code, key }, { onAnswers, onState, every = 3000 } = {}) {
  let after = 0, wait = every, timer = 0, busy = false, stopped = false, state = '';
  const say = (s, why) => { if (s !== state) { state = s; onState?.(s, why); } };
  const stop = () => { stopped = true; clearTimeout(timer); globalThis.document?.removeEventListener('visibilitychange', wake); };
  async function tick() {
    clearTimeout(timer);
    if (stopped || busy || hidden()) return;
    busy = true;
    const r = await rooms.results(code, key, after);
    busy = false;
    if (stopped) return;
    if (r.ok && Array.isArray(r.answers) && Number.isInteger(r.seq)) {
      wait = every; after = r.seq; say('live');
      if (r.answers.length) await onAnswers?.(r.answers);
    } else if (['not_found', 'forbidden', 'off', 'bad_input'].includes(r.reason)) { say('ended', r.reason); return stop(); } else { wait = Math.min(30000, wait * 2); say('retry', r.reason ?? 'server'); }
    if (!stopped) timer = setTimeout(tick, wait);
  }
  function wake() { if (!hidden()) tick(); }
  globalThis.document?.addEventListener('visibilitychange', wake);
  tick();
  return stop;
}

/**
 * 학생 쪽 보내기. 끊겨도 마지막 답을 기기에 두었다가 이어 보낸다.
 * onState: 'sending' | 'sent' | 'waiting'(잠시 뒤 다시) | 'failed'(방이 닫힘·가득 참. 이때는 QR 로 넘어간다)
 */
export function createOutbox(rooms, code, { storage = defaultStorage(), onState, retry = 3000 } = {}) {
  const key = `collect:out:${code}`;
  let item = read(storage, key), busy = false, timer = 0, wait = retry, closed = false;
  async function push() {
    clearTimeout(timer);
    if (!item || busy || closed) return;
    const mine = item;
    busy = true; onState?.('sending');
    const r = await rooms.submit(code, mine, mine.text);
    busy = false;
    if (closed) return;
    if (item !== mine) return push(); // 보내는 사이에 고쳐 냈다
    if (r.ok) { item = null; wait = retry; try { storage.removeItem(key); } catch { /* 넘어간다 */ } return onState?.('sent'); }
    if (['not_found', 'full', 'bad_input', 'off'].includes(r.reason)) { item = null; try { storage.removeItem(key); } catch { /* 넘어간다 */ } return onState?.('failed', r.reason); }
    onState?.('waiting', r.reason);
    timer = setTimeout(push, wait); wait = Math.min(30000, wait * 2);
  }
  const now = () => { wait = retry; push(); };
  globalThis.addEventListener?.('online', now);
  if (item) push(); // 지난번에 못 보낸 것
  return {
    /** answer: createStamp().next() 에 data 를 더한 것 */
    async send(answer) { const text = await packAnswer(answer); item = { by: answer.by, n: answer.n, text }; write(storage, key, item); now(); return text; },
    get pending() { return Boolean(item); },
    close() { closed = true; clearTimeout(timer); globalThis.removeEventListener?.('online', now); },
  };
}

/** 실패 까닭을 사람 말로. 무엇이 문제이고 어떻게 하면 되는지를 함께 적는다. */
export const sayReason = (reason, who = 'student') => ({
  not_found: who === 'teacher' ? '이 방은 닫혔거나 시간이 지났어요. 그때까지 모은 답은 이 기기에 남아 있어요.' : '그 코드의 방이 없어요. 숫자를 다시 보고, 맞으면 선생님께 새 코드를 물어보세요.',
  forbidden: '이 방을 연 기기에서만 답을 볼 수 있어요.',
  full: '이 방은 가득 찼어요. 답을 QR로 만들어 선생님께 보여 주세요.',
  busy: '지금은 방을 더 열 수 없어요. 조금 뒤에 다시 열거나, 링크와 QR로 걷어 주세요.',
  too_big: '내용이 너무 길어요. 조금 줄여서 다시 해 주세요.',
  old_browser: '이 브라우저로는 열 수 없어요. 브라우저를 새 판으로 올리거나 다른 기기에서 열어 주세요.',
  bad: '알아볼 수 없는 내용이에요. 링크 전체를 복사했는지 봐 주세요.',
  bad_input: '알아볼 수 없는 내용이에요. 화면을 새로 고친 뒤 다시 해 주세요.',
  timeout: '서버가 답하지 않아요. 인터넷을 확인해 주세요.',
  network: '서버에 닿지 못했어요. 인터넷이 끊겼거나 학교망이 막고 있을 수 있어요.',
  off: '이 앱에는 방 서버가 없어요. 링크와 QR로 걷어 주세요.',
})[reason] ?? '서버에 문제가 있어요. 조금 뒤에 다시 해 주세요.';
