---
name: collect-answers
description: 수업용 웹앱에서 학생이 낸 답·투표·의견·결과를 선생님 화면에 모으거나, 문제를 학생 기기로 나눠 주는 일이면 코드를 쓰기 전에 먼저 부른다. 로그인 없이, 서버 없이 QR·링크로 한 장씩 걷는 길과 여섯 자리 방 코드로 저절로 모이는 길(무료 Supabase)을 고르고 붙이고 시험하는 모듈과 절차가 들어 있다. "학생 답 모으기", "선생님 화면에 모이게 해줘", "학생들이 낸 걸 어떻게 돌려받지", "방 코드로 들어오게", "QR로 제출", "로그인 없이 제출", "반 전체 결과 보기", "실시간 투표", "출구 티켓", "모두의 교실처럼", "classroom room code", "collect student responses", "exit ticket" 같은 요청에 쓴다. 이미 붙인 앱에서 답이 안 모이거나 겹치거나 사라질 때도 쓴다. 구글 폼·패들렛 같은 서비스를 쓰는 일, 성적 관리나 학생 계정이 필요한 일, 시험 부정행위 방지에는 쓰지 않는다.
---

# 학생 답 모으기

학생 기기에서 쓴 답이 선생님 화면에 모이게 한다. 바탕은 [assets/collect-answers.js](assets/collect-answers.js) 하나이고 바깥 라이브러리를 쓰지 않는다. QR이 필요하면 [assets/collect-answers-qr.js](assets/collect-answers-qr.js)와 `assets/vendor/`를 함께 쓴다.

## 1. 앱을 읽고 길을 고른다

먼저 코드에서 넷을 찾는다. 학생이 낸 답이 어떤 모양인지, 문제가 앱 안에 있는지 선생님이 만드는지, 배포 방식(정적 페이지인지), 보안 정책(CSP)이 있는지.

| | 한 장씩 걷기 | 저절로 모으기 |
|---|---|---|
| 어떻게 | 답이 QR이나 링크에 **통째로** 들어간다. 선생님이 비추거나 링크를 붙인다 | 여섯 자리 코드로 들어와 내면 몇 초 안에 뜬다 |
| 필요한 것 | 없음 | 사용자의 무료 Supabase 프로젝트 하나 |
| 맞는 때 | 모둠 6~8장, 짧은 답, 학교망이 서버를 막을 때 | 한 반 전체, 바로 보며 이야기할 때, 숙제 |
| 약한 점 | 사람이 한 장씩 걷어야 한다. QR에는 주소까지 400자쯤만 담긴다 | 프로젝트를 관리해야 하고, 인터넷이 끊기면 멈춘다 |

- 사용자가 고르지 않았으면 **걷기부터** 붙인다. 준비할 것이 없고, 나중에 방을 더해도 버릴 코드가 없다. 같은 글자열과 같은 바구니를 쓰기 때문이다.
- "실시간으로", "저절로", "코드만 넣으면"이라고 했으면 방을 붙인다. 서버 없이는 저절로 모이지 않는다고 분명히 말한다. 방을 붙여도 걷기를 함께 둔다. 서버가 막힌 날 수업이 멈추지 않는다.
- 두 길 모두 이름·번호·계정을 받지 않는다. 누구인지 알아야 하면 모둠 이름이나 학생이 지은 별칭을 답에 넣게 하고, 진짜 이름을 넣지 말라고 화면에 적는다.

## 2. 걷기를 붙인다

`assets/`의 js 두 개와 `vendor/`를 프로젝트의 같은 폴더에 복사한다. `vendor/`의 라이선스 파일도 함께 옮긴다.

```js
import { newId, packQuestion, packAnswer, openPack, linkTo, findPacks, createStamp, createBasket, sayReason, LIMITS } from './collect-answers.js';
import { qrSvg, startScan, sayCamera } from './collect-answers-qr.js';

// 선생님: 문제 나눠 주기. id 는 저장해 두고, 문제를 고치면 새로 짓는다
const form = { id: newId(6), data: { ask: '소금물의 무게는?', picks: ['110g', '100g'] } };
const questionLink = linkTo('q', await packQuestion(form.id, form.data));

// 학생: 답을 접어 보여 주기
const stamp = createStamp(form.id);                          // 다시 내도 같은 사람으로 센다
const answerLink = linkTo('a', await packAnswer({ ...stamp.next(), data: { pick: 0, why: '녹아도 있으니까' } }));
if (answerLink.length <= LIMITS.qrChars) box.replaceChildren(qrSvg(answerLink, '내 답이 든 QR'));
// 길면 '링크 복사'만 보인다. 한 기기를 돌려 쓰면 '다음 친구' 단추에서 stamp.fresh()

// 선생님: 걷기. 카메라든 붙여 넣은 글이든 주소의 #a= 이든 모두 take 로 보낸다
const basket = createBasket(form.id, { onChange: draw });
async function take(text) {
  try {
    const p = await openPack(text);
    if (p.kind !== 'answer' || !goodAnswer(p.data)) return say(sayReason('bad'));   // goodAnswer: 이 앱의 답 모양인지 직접 본다
    const { result, saved } = basket.add(p);                 // added updated same older removed other_form bad
    say(result, saved);                                      // saved 가 false 면 저장 공간이 막힌 것이다. 꼭 알린다
  } catch (e) { say(sayReason(e.reason)); }
}
scanButton.onclick = async () => { try { stop = await startScan(video, (t) => findPacks(t).forEach(take)); } catch (e) { say(sayCamera(e)); } };
pasteButton.onclick = () => findPacks(textarea.value).forEach(take);   // 대화방 글을 통째로 붙여도 된다
```

앱을 열 때 `location.hash`를 본다. `#q=`이면 학생 화면을 그 문제로 열고, `#a=`이면 선생님 화면을 열어 `take`한 뒤 `history.replaceState`로 주소에서 지운다. 새로 고칠 때 되풀이되지 않는다.

화면 글, 나눠 주는 법, 자주 걸리는 곳은 [references/walk.md](references/walk.md)에 있다.

## 3. 방을 붙인다

[references/rooms.md](references/rooms.md)를 읽고 한다. 짧게는 이렇다.

1. [assets/rooms.sql](assets/rooms.sql)을 사용자의 Supabase에 넣는다. **사용자의 데이터베이스를 바꾸는 일이므로** 표 두 개와 함수 다섯 개가 생긴다고 먼저 알리고 승인을 받는다.
2. 프로젝트 주소와 publishable(anon) 열쇠를 설정 파일에 적는다. `service_role`이나 `sb_secret_` 열쇠는 절대 브라우저 코드에 넣지 않는다. 모듈도 이 열쇠를 보면 멈춘다.
3. CSP가 있으면 `connect-src`에 그 주소를 더한다.
4. `createRooms`, `watchRoom`(선생님), `createOutbox`(학생)를 잇는다. 받은 답은 2번의 `take`로 보낸다.

프로젝트가 없으면 만드는 법을 알려 주고, 그동안 걷기로 쓰게 한다. 다른 사람의 서버 주소를 빌려 쓰지 않는다.

## 4. 남이 보낸 것으로 다룬다

QR과 링크는 누구나 만들 수 있다. 모듈은 길이와 겉모양만 본다.

- 답의 속 모양(고른 번호가 보기 안에 있는지, 글자 수)은 앱이 본다. 어긋나면 버리고 알린다.
- 답은 `textContent`로만 화면에 넣는다. `innerHTML`에 넣으면 답에 든 코드가 선생님 화면에서 돈다.
- 문제 글자열은 누구나 펴 볼 수 있다. **정답을 넣으면 학생이 볼 수 있다.** 채점은 선생님 화면에서 한다.
- 선생님 화면을 크게 띄운다면 글로 쓴 답은 누른 뒤에 보이게 하고, 답을 빼는 단추를 둔다. 장난 글이 그대로 뜨는 일을 막는다.

## 5. 눌러서 확인한다

모듈만 믿지 말고 이 앱에서 끝까지 돌린다. Playwright로 학생 창과 선생님 창을 따로 연다. 시험 자료가 진짜 서버에 쌓이지 않게 `createRooms`의 `fetch`를 흉내 서버로 바꾸거나, 시험이 끝나면 방을 닫는다.

| 할 일 | 맞는 결과 |
|---|---|
| 학생 창에서 답하고 그 링크를 선생님 창에 붙인다 | 한 장 늘고 내용이 같다 |
| 같은 것을 두 번 넣는다. 고쳐서 다시 낸다 | 늘지 않는다. 새 답으로 바뀐다 |
| 선생님 창을 새로 고친다. 창 두 개로 걷는다 | 모은 답이 모두 남는다 |
| 답을 빼고 되돌린다. 다른 문제의 답을 넣는다 | 되돌아온다. 들어오지 않고 까닭을 말한다 |
| 가장 긴 답으로 QR을 만든다 | 400자를 넘으면 링크로 넘어간다 |
| `<img src=x onerror=…>`를 답으로 낸다 | 글자 그대로 보인다 |
| (방) 40명이 한꺼번에 낸다. 보내는 중에 인터넷을 끊었다 잇는다 | 40장이 모인다. 이어서 간다 |
| (방) 선생님이 1분 동안 가만히 있는다 | 요청이 20번 안팎이다. 훨씬 많으면 화면 고침이 다시 묻기를 부르는 것이다 |

## 6. 알릴 때

어느 길을 붙였는지, 선생님이 수업에서 할 일을 차례로, 확인한 것과 못 한 것을 나눠 말한다. 실제 휴대폰 카메라, 교실 조명, 학교망은 여기서 확인할 수 없으니 **수업 전에 기기 두 대로 한 번 걷어 보라**고 권한다. 방을 붙였으면 무엇이 서버에 얼마나 남는지도 알린다.
