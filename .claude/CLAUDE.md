# collect-answers-skill 을 고칠 때

- 스킬 본체는 `skills/collect-answers/`이고 `assets/collect-answers.js`에는 바깥 라이브러리를 넣지 않는다. 데모(`demo/`)는 이 모듈을 복사하지 않고 그대로 불러 쓴다.
- `rooms.sql`의 한도나 함수를 바꾸면 `collect-answers.js`의 `LIMITS`, `demo/pretend-server.js`, `references/rooms.md`도 함께 고친다.
- 이미 넣은 사람이 다시 돌려도 답이 지워지지 않게 `rooms.sql`은 두 번 돌려도 되는 꼴을 지킨다.
- 고친 뒤 `npm test`와 `claude plugin validate --strict .`를 돌린다. PostgreSQL이 없으면 방 시험은 건너뛴다.
- 공개 저장소다. 실제 서버 주소, 열쇠, 이메일, 학생 자료를 넣지 않는다.
