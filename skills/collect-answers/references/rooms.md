# 저절로 모으기: 방

## 준비

1. 사용자에게 Supabase 프로젝트가 있는지 묻는다. 없으면 [supabase.com](https://supabase.com)에서 무료로 만든다. 카드는 필요 없다.
2. `assets/rooms.sql`을 SQL 편집기에 붙여 돌린다. Supabase 도구가 연결되어 있으면 승인을 받은 뒤 마이그레이션으로 넣는다. `collect_`로 시작하는 표나 함수가 이미 있는지 먼저 본다.
3. 프로젝트 설정의 API 화면에서 주소(`https://….supabase.co`)와 publishable(anon) 열쇠를 가져온다. 이 열쇠는 브라우저에 있어도 된다. 표를 직접 읽지 못하고 함수 다섯 개만 부를 수 있다.
4. Supabase의 보안 점검(advisor)이 "누구나 부를 수 있는 security definer 함수"와 "정책 없는 표"를 알린다. 일부러 그렇게 했다. 정책을 더하면 오히려 표가 열린다.

## 선생님 화면

```js
const rooms = createRooms({ url: CONFIG.url, key: CONFIG.key });       // 비어 있으면 rooms.enabled 가 false. 방 단추를 감춘다

const r = await rooms.open(await packQuestion(form.id, form.data), 12); // 12시간. 숙제면 72까지
if (!r.ok) return say(sayReason(r.reason, 'teacher'));                  // 링크와 QR 길은 그대로 보여 준다
localStorage.setItem('room', JSON.stringify(r));                        // 열쇠(r.key)를 잃으면 답을 못 본다. 바로 저장하고, 앱을 열 때 이어서 지켜본다
const stop = watchRoom(rooms, r, {
  onAnswers: async (list) => { for (const text of list) await take(text); },
  onState: (s, why) => showState(s, why),                               // live | retry | ended
});
// 닫기: stop(); await rooms.close(r.code, r.key); 저장한 방도 지운다
```

- `r.key`를 주소나 QR, 화면에 넣지 않는다. 학생이 보면 모든 답을 볼 수 있다.
- `onAnswers`나 `onChange`에서 방을 다시 열거나 `watchRoom`을 다시 부르지 않는다. 묻기가 끝없이 이어진다.
- 화면이 가려지면 스스로 쉰다. 다시 보이면 곧바로 묻는다.

## 학생 화면

```js
const r = await rooms.get(code);                                        // 숫자 여섯 개
if (!r.ok) return say(sayReason(r.reason));
const p = await openPack(r.question);                                   // p.kind 가 'question' 인지, p.data 모양이 맞는지 본다
const stamp = createStamp(p.id);
const out = createOutbox(rooms, code, { onState: (s, why) => showState(s, why) });
sendButton.onclick = () => out.send({ ...stamp.next(), data: answer });
```

- `sent`가 오기 전에는 "냈어요"라고 하지 않는다. `waiting`이면 "인터넷이 이어지면 다시 보낼게요", `failed`이면 답 QR을 보여 준다.
- 코드 칸은 `inputmode="numeric"`으로 하고, 붙여 넣은 빈칸을 지운다. `?room=123456` 주소를 QR로 만들면 숫자를 치지 않아도 된다.

## 담기는 것과 한도

| | 값 | 고치는 곳 |
|---|---|---|
| 남는 시간 | 1~72시간. 지나면 열리지 않고, 다음에 누가 방을 열 때 지워진다. pg_cron을 켜 두면 매시간에도 지운다 | `collect_open` |
| 한 방 | 기기 60대, 답 하나 2000자 | `collect_submit` |
| 전체 | 한 시간에 120개, 한꺼번에 500개(가득 차면 70MB 남짓) | `collect_open` |

- 코드가 여섯 자리라 짐작해서 들어올 수 있다. 문제를 보고 엉뚱한 답을 낼 수 있지만 다른 답은 볼 수 없다. 이름이나 사정이 드러나는 글을 받지 않는다.
- 누군가 방을 계속 열어 한도를 채우면 다른 사람이 못 연다. 그날은 걷기로 하고, `collect_rooms`에서 그 방들을 지운다.
- 무료 프로젝트는 한동안 쓰지 않으면 멈춘다. 수업 전날 한 번 열어 본다.

## 다른 서버를 쓴다면

`createRooms`가 부르는 것은 `POST {url}/rest/v1/rpc/collect_*` 다섯 개뿐이다. 다른 곳에 두려면 `fetch`를 바꿔 넣는다. 답의 모양은 `rooms.sql`을 따른다. 이 길은 Supabase와 같은 방식의 PostgreSQL에서만 시험했다.
