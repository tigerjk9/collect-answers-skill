<div align="center">

# collect-answers-skill

**수업용 웹앱에서 학생 답을 선생님 화면에 모아 주는 Claude Code 스킬**

![Claude Code 플러그인](https://img.shields.io/badge/Claude_Code-plugin-d97706)
![로그인 없음](https://img.shields.io/badge/%EB%A1%9C%EA%B7%B8%EC%9D%B8-%EC%97%86%EC%9D%8C-17703d)
[![라이선스 MIT](https://img.shields.io/badge/license-MIT-2458b8)](LICENSE)

**[데모 열기: 우유 상자](https://tigerjk9.github.io/collect-answers-skill/demo/)**

<a href="https://tigerjk9.github.io/collect-answers-skill/demo/"><img src="docs/collect.gif" width="720" alt="오른쪽 학생 화면에서 답을 고르면 QR이 나오고, 왼쪽 초록 우유 상자에 답이 적힌 우유갑이 하나씩 꽂힌 뒤 같은 답끼리 줄을 선다"></a>

<sub>함께 들어 있는 데모 "우유 상자"의 실제 화면<br>우유갑 하나가 학생 답 하나입니다.</sub>

</div>

## 무엇을 해 주나

수업용 앱을 만들다 보면 같은 곳에서 막힙니다. 문제는 학생 기기로 보냈는데, 답을 어떻게 돌려받을까요?

"학생들이 쓴 걸 내 화면에서 모아 보고 싶어"라고 말하면 Claude가 이 스킬을 꺼내 앱을 읽고, 맞는 길을 골라 붙이고, 학생 창과 선생님 창을 따로 열어 확인합니다.

| | 한 장씩 걷기 | 저절로 모으기 |
|---|---|---|
| 방법 | 답이 QR이나 링크 안에 통째로 들어갑니다. 선생님이 비추면 모입니다 | 여섯 자리 코드로 들어와 내면 몇 초 안에 뜹니다 |
| 서버 | 필요 없습니다 | 무료 Supabase 프로젝트가 하나 필요합니다 |
| 어울리는 때 | 모둠별로 걷을 때, 학교망이 서버를 막을 때 | 한 반이 한꺼번에 낼 때, 숙제 |

**서버 없이는 저절로 모이지 않습니다.** 종이를 걷듯 누군가 한 장씩 걷어야 합니다. 대신 준비할 것이 없습니다. 두 길을 함께 두면 서버가 막힌 날에는 그 자리에서 QR로 걷을 수 있습니다.

- **이름과 계정을 받지 않습니다.** 같은 기기가 다시 낸 것은 무작위 표로 알아봅니다.
- **두 번 내도 한 장입니다.** 고쳐 내면 새 답으로 바뀌고, 늦게 닿은 옛 답은 버립니다.
- **끊겨도 이어 보냅니다.** 못 보낸 답은 기기에 두었다가 인터넷이 이어지면 보냅니다.
- **대화방 글을 통째로 붙여도 됩니다.** 글 사이에서 답 링크만 찾아냅니다.

[해설 봉투](https://explanation-envelope.vercel.app/)와 모름 등불 같은 교실용 앱에 답 모으기를 붙이며 배운 것을 다른 앱에서도 쓸 수 있게 옮겼습니다.

## 설치하고 쓰기

Claude Code에 아래 문장을 붙여 넣습니다.

```text
https://github.com/tigerjk9/collect-answers-skill 의 README를 읽고 Claude Code 플러그인으로 설치해 줘.
```

직접 하려면 터미널에서 두 줄을 실행합니다.

```bash
claude plugin marketplace add tigerjk9/collect-answers-skill
claude plugin install collect-answers@collect-answers-skill
```

**새 세션을 열고** 수업용 앱이 있는 프로젝트에서 평소처럼 말합니다.

| 이렇게 말하면 | 하는 일 |
|---|---|
| "학생들이 푼 결과를 내가 어떻게 받아 봐?" | 두 길을 견주어 주고 QR 걷기부터 붙입니다 |
| "반 전체 투표가 교탁 화면에 바로 뜨게 해줘" | 여섯 자리 코드로 들어오는 방을 붙입니다 |
| "선생님 화면에 답이 두 번씩 들어와" | 다시 낸 답을 알아보게 고칩니다 |

처음 쓰는 분은 [사용 안내](skills/collect-answers/README.md)를 보세요. 두 길 가운데 고르는 법과 수업에서 쓰는 순서, 잘 안될 때 볼 것을 차례대로 적었습니다.

지우려면 `claude plugin uninstall collect-answers@collect-answers-skill`을 실행합니다.

## 데모 열어 보기

[https://tigerjk9.github.io/collect-answers-skill/demo/](https://tigerjk9.github.io/collect-answers-skill/demo/)

"한 장씩 걷기"는 진짜로 됩니다. **문제 QR 나눠 주기**를 눌러 휴대폰으로 비추면 문제가 열리고, 휴대폰에 나온 답 QR을 컴퓨터 카메라에 비추면 상자에 꽂힙니다. 문제와 고를 답도 바꿀 수 있습니다.

"저절로 모으기"는 화면 안에서 서버를 흉내 냅니다. 다른 기기에서는 들어올 수 없습니다.

<img src="docs/room.png" width="720" alt="저절로 모으기를 고른 화면. 우유 상자에 답이 꽂혀 있고 아래에 방 코드 여섯 자리가 크게 보인다">

내 컴퓨터에서 열려면 Node.js가 필요합니다.

```bash
git clone https://github.com/tigerjk9/collect-answers-skill.git
cd collect-answers-skill
npm run demo
```

## 스킬 없이 모듈만 쓰기

[collect-answers.js](skills/collect-answers/assets/collect-answers.js) 한 파일을 복사하면 됩니다. QR이 필요하면 [collect-answers-qr.js](skills/collect-answers/assets/collect-answers-qr.js)와 `vendor` 폴더도 함께 복사합니다.

```js
import { packAnswer, openPack, linkTo, createStamp, createBasket } from './collect-answers.js';

// 학생
const stamp = createStamp('salt-water');
const link = linkTo('a', await packAnswer({ ...stamp.next(), data: { pick: 0, why: '녹아도 있으니까' } }));

// 선생님
const basket = createBasket('salt-water', { onChange: draw });
basket.add(await openPack(link.split('#a=')[1]));   // { result: 'added', saved: true }
basket.list();                                      // [{ by, n, data: { pick: 0, why: '녹아도 있으니까' } }]
```

걷는 법은 [walk.md](skills/collect-answers/references/walk.md)에, 방을 붙이는 법과 한도는 [rooms.md](skills/collect-answers/references/rooms.md)에 있습니다.

## 쓰기 전에 알아 둘 것

- 문제 QR 안의 내용은 학생도 펴 볼 수 있습니다. 정답을 넣지 마세요.
- QR에는 주소까지 400자쯤 담깁니다. 고른 번호와 한글 60자쯤입니다. 넘으면 링크로 보냅니다.
- 방 코드는 여섯 자리라 짐작해서 들어올 수 있습니다. 다른 사람의 답은 볼 수 없지만 엉뚱한 답을 낼 수는 있습니다. 이름이나 개인 사정이 드러나는 글은 받지 마세요.
- 방은 1~72시간이 지나면 열리지 않습니다. 선생님이 닫으면 서버에서 바로 지워집니다.
- 한 방에 기기 60대, 한 시간에 방 120개까지입니다. `rooms.sql`에서 바꿀 수 있습니다.

## 폴더 구조

```text
skills/collect-answers/
  SKILL.md               Claude가 따르는 절차
  assets/                복사해 쓰는 모듈, QR 도구, 방 서버(rooms.sql)
  references/            걷는 법, 방을 붙이는 법
demo/                    우유 상자
tests/                   모듈 시험, 방 시험, 데모 시험
.claude-plugin/          플러그인과 마켓플레이스 정보
```

고친 뒤에는 시험을 돌립니다. Node.js 22와 Playwright가 필요하고, PostgreSQL이 없으면 방 시험은 건너뜁니다.

```bash
npm i --no-save playwright
npx playwright install chromium
npm test
```

## 확인한 것과 못 한 것

2026-12-31, Linux의 Claude Code 2.1.358, Node.js 22, 크로미움, PostgreSQL 16에서 확인했습니다.

| 확인한 것 | 결과 |
|---|---|
| 모듈 시험 (접고 펴기, 망가진 글, 다시 낸 답, 꽉 찬 저장 공간, 끊긴 뒤 이어 보내기 등) | 16개 통과 |
| 방 시험 (진짜 PostgreSQL에 `rooms.sql`을 넣고 40명이 한꺼번에 내기, 열쇠, 시간, 한도 등) | 9개 통과 |
| 데모 시험 (휴대폰 화면의 QR을 가짜 카메라 영상으로 읽기, 창 두 개, 화면 폭 네 가지 등) | 7개 통과 |
| 실제 휴대폰의 답 QR을 컴퓨터 카메라로 걷기 (공개한 데모에서 만든 사람이 직접) | 됨 |
| 말만 했을 때 스킬이 불리는가 (Sonnet) | 9개 요청 모두 맞음. 불러야 할 5개는 부르고, 아닌 4개는 부르지 않음 |
| 답을 모으지 못하던 작은 앱에 Claude가 스킬로 QR 걷기를 붙인 결과 (Sonnet) | 걷기, 고쳐 내기, 다음 친구, 새로 고침이 됨. 답에 든 코드는 글자로만 보임 |

> [!NOTE]
> 아래는 확인하지 못했습니다.
>
> - 여러 기종의 휴대폰과 교실 조명. 실제 기기로는 한 쌍만 해 보았습니다. 수업 전에 쓸 기기로 한 번 걷어 보세요.
> - 이 `rooms.sql`을 실제 Supabase에 넣는 것. 같은 방식의 함수를 다른 앱에서 쓰고 있지만, 이 파일은 PostgreSQL에서만 돌렸습니다.
> - Claude가 스킬로 방까지 붙이는 것. QR 걷기만 붙여 보았습니다.
> - Safari와 Firefox, 학교망, 실제 교실에서 스무 명 넘게 걷는 데 걸리는 시간.

## 만든 사람과 라이선스

[닷커넥터(김진관)](https://github.com/tigerjk9)이 Claude Code와 함께 만들었습니다. 코드는 [MIT](LICENSE)입니다. 함께 든 QR 도구 [qrcode-generator](skills/collect-answers/assets/vendor/LICENSE-qrcode-generator.txt)는 MIT, [jsQR](skills/collect-answers/assets/vendor/LICENSE-jsQR.txt)은 Apache-2.0, 데모의 [SUITE 글꼴](demo/vendor/SUITE-LICENSE.txt)은 SIL OFL 1.1입니다.
