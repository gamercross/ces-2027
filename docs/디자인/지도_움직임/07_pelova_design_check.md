---
제목: PELOVA 디자인 점검 (R74)
요약: pelova_design_check를 돌렸다. 색 대비 · 글꼴 불러오기에 걸린 것이 없고, 도구가 화면 파일을 찾지 못해 색 표 견주기는 저장소의 smoke로 갈음했다
날짜: 2026-12-05
만든_이: Claude (PELOVA pelova_design_check)
출처: pelova_design_check의 답 · scripts/smoke.mjs의 색 검사 · git diff
---

# PELOVA 디자인 점검

## 1. 도구가 본 것 (2026-12-05, 지도 화면을 다 고친 뒤)

| 본 것 | 결과 |
|---|---|
| design.md가 있는가 | 있다 |
| design.md 색 표의 대비(글자 / 바탕 4.5:1 등) | 걸린 것 0 |
| 인터넷에서 글꼴을 불러오는가 | 0 (시스템 글꼴만) |
| 화면이 색 표에 없는 색을 쓰는가 | **보지 못했다.** 도구가 살핀 화면 파일이 0개다(`files: 0`). 이 저장소의 화면은 `web/` 아래에 있는데 도구가 그 자리를 화면으로 잡지 못했다 |

도구의 말: "화면 0개가 design.md 기준과 맞아요. (색 값과 글꼴 불러오기만 살펴봤어요)"

## 2. 도구가 못 본 것을 갈음한 것

- **색 표 밖의 색**: `scripts/smoke.mjs`가 `web/app.css` · `colors.js` · `map3d.js` · `views/map.js` · `qr.js`에 맨 색 값(#······)이 없는지 본다(색은 `tokens.css`의 이름으로만 쓴다). 통과.
- **이번에 더한 줄**: `git diff e542cc9`의 더한 줄에서 `web/app.css` · `web/views/map.js` · `web/mapsheet.js` · `web/mapfeel.js` · `web/map3d.js` · `web/mapfind.js` · `web/views/plan.js`에 맨 색 값 · `rgb(` · 바깥 주소가 0개다. 새 색을 만들지 않았다: 지도 위에 뜨는 것은 `--panel`, 손짓 안내는 `--btn` · `--on-btn`, 보조 글자는 `--ink-2`.
- **대비**: `impeccable detect`(390 × 844)가 고치기 전 1건(판 속 칸의 예시 글 3.5:1)을 잡았고, 고친 뒤 0건이다.
- **바깥 글꼴 · 바깥 스크립트**: 더한 것 없다.

## 3. 점검이 보증하지 않는 것

- PELOVA 점검은 색 값과 글꼴 불러오기만 본다. 간격 · 누르는 곳 크기 · 움직임 · 읽는 차례는 보지 않는다(02 ~ 06 문서와 `scripts/browser-mapfeel.mjs`가 본다).
- `scripts/serve-lan.mjs`가 만드는 QR 그림(앱 화면이 아니라 켠 사람의 터미널과 파일)에는 색 값이 둘 들어 있다: 흰 바탕 #ffffff와 글자색 #111111(`tokens.css`의 `--qr-bg` · `--qr-ink`와 같은 값).
