// 이 화면 안에서만 도는 흉내 서버. rooms.sql 과 같은 대답을 한다. 진짜로 쓸 때는 이 파일 대신 Supabase 에 rooms.sql 을 넣는다.
export function pretendServer() {
  const rooms = new Map();
  const fail = (why) => { throw new Error(`collect:${why}`); };
  const find = (code, key) => { const r = rooms.get(code) ?? fail('not_found'); if (key !== undefined && r.key !== key) fail('forbidden'); return r; };
  const calls = {
    collect_open: ({ p_question, p_hours }) => { const code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'), key = crypto.randomUUID(); rooms.set(code, { key, question: p_question, seq: 0, answers: new Map(), expires: new Date(Date.now() + p_hours * 36e5).toISOString() }); return { code, key, expires: rooms.get(code).expires }; },
    collect_get: ({ p_code }) => { const r = find(p_code); return { question: r.question, expires: r.expires }; },
    collect_submit: ({ p_code, p_by, p_n, p_answer }) => { const r = find(p_code), old = r.answers.get(p_by); if (!old && r.answers.size >= 60) fail('full'); r.seq += 1; if (!old || p_n >= old.n) r.answers.set(p_by, { n: p_n, answer: p_answer, seq: r.seq }); return { sent: true }; },
    collect_results: ({ p_code, p_key, p_after }) => { const r = find(p_code, p_key); return { seq: r.seq, expires: r.expires, answers: [...r.answers.values()].filter((a) => a.seq > p_after).map((a) => a.answer) }; },
    collect_close: ({ p_code, p_key }) => { find(p_code, p_key); rooms.delete(p_code); return { closed: true }; },
  };
  return async (url, { body }) => {
    await new Promise((r) => setTimeout(r, 120));
    try { return Response.json(calls[url.split('/').pop()](JSON.parse(body))); } catch (e) { return Response.json({ message: e.message }, { status: 400 }); }
  };
}
