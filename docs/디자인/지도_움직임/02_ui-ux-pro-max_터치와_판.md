---
제목: 터치와 판의 규칙 (R74, ui-ux-pro-max)
요약: 스킬의 규칙 글에서 지도 · 손짓 · 아래 판 · 안전 영역에 걸리는 줄을 골라 우리 화면에 맞춰 봤다
날짜: 2026-12-05
만든_이: Claude (ui-ux-pro-max 스킬)
출처: 스킬의 references/quick-reference.md 1 · 2 · 3 · 5 · 7 · 9절, references/pro-rules.md의 내보내기 전 확인표
---

# 터치와 판의 규칙

스킬의 찾기 도구는 파이썬이라 돌리지 않았다(주문: 파이썬 금지). 대신 스킬에 든 규칙 글 두 장을 바로 읽고, 지도 화면에 걸리는 줄만 골랐다. 규칙 이름은 스킬의 이름 그대로다.

## 1. 손짓 (2절 Touch & Interaction · 7절 Animation)

| 규칙 | 뜻 | 우리 화면 | 확인 |
|---|---|---|---|
| `standard-gestures` | 플랫폼의 손짓을 다르게 쓰지 않는다 | 한 손가락 = 옮기기, 두 손가락 = 벌리기 · 돌리기 · 기울이기, 두 번 톡 = 확대, 두 손가락 톡 = 축소. 2D · 3D가 같다 | `scripts/browser-mapfeel.mjs` 2D · 3D 같은 한 벌 |
| `gesture-feedback` | 끌기 · 벌리기는 손끝을 바로 따라온다 | 잡은 땅이 손끝에, 벌린 가운데 점이 손가락 사이에 붙어 있다 | 어긋남 0 ~ 0.1px (기준 2D 2px · 3D 6px) |
| `drag-threshold` | 끌기는 조금 움직인 뒤에 시작한다 | 10px(250ms 넘게 누르고 있었으면 4px). 판은 6px | 9px 톡 = 고르기, 14px = 끌기 |
| `interruptible` · `no-blocking-animation` | 움직이는 중에도 손이 먼저다 | 미끄러지는 중에 대면 바로 멈춘다. 날아가는 중에 끌면 그 자리에서 잡는다 | 댄 뒤 간 거리 0px |
| `gesture-alternative` · `dragging-alternative` | 손짓만으로 되는 일을 만들지 않는다 | 확대 = 크게 · 작게 단추, 돌리기 = 나침반, 기울이기 = 2D / 3D 단추, 옮기기 = 홀 칩 · 찾기 · 화살표 자판, 판 = 손잡이 단추(누르면 한 단계) · 닫기(×) | `browser-mapfeel`의 "자판-지도" · "자판-판" |
| `gesture-conflicts` · `system-gestures` | 시스템 손짓을 막지 않는다 | 지도 칸만 `touch-action: none`. 쪽 전체 확대 금지는 걸지 않는다(viewport는 그대로). 사파리 탭에서 왼쪽 끝에서 시작하는 끌기는 "뒤로"가 가져간다 → 막을 수 없다, 실제 폰에서 확인할 것 | 폰에서 볼 것 |
| `swipe-clarity` | 숨은 손짓은 알려 준다 | 처음 한 번 "두 손가락으로 돌린다 · 3D는 기울인다". 판에는 손잡이 막대 | 안내는 다시 안 뜬다 |
| `tap-delay` | 단추에 300ms 늦음이 없다 | 단추는 `touch-action: manipulation`. 지도 위 톡만 두 번째 톡을 300ms 기다린다(두 번 톡 확대와 가르려고) | – |
| `tap-feedback-speed` | 누르면 100ms 안에 보인다 | 단추는 눌린 모습(:active)이 바로 보인다. 지도의 톡은 300ms 뒤 카드가 올라온다 → 그 사이 고른 홀 · 부스의 테두리를 먼저 칠하지는 않는다(남은 것에 적는다) | 남은 것 |

## 2. 아래 판 (9절 Navigation · 7절 Animation)

| 규칙 | 뜻 | 우리 화면 |
|---|---|---|
| `modal-escape` | 닫는 길이 보이고 아래로 쓸어 내릴 수 있다 | 카드는 ×, 아래로 끌면 한 줄로. 판은 지도를 막지 않는다(뒤 가림막 없음). Esc로도 닫힌다 |
| `transform-performance` · `layout-shift-avoid` | 높이 · 자리 대신 transform으로 움직인다 | 판은 가장 큰 높이로 한 번 놓고 `translate3d`로만 오르내린다. 단추와 출처 줄도 같은 값으로 `transform` |
| `easing` · `exit-faster-than-enter` | 도착은 느려지며, 나가는 것은 더 짧게 | 올라올 때 260ms 느려지며 도착, 내려갈 때 200ms |
| `cancellable-state-transitions` | 끝남 이벤트에 기대지 않는다 | 판의 상태는 놓는 순간 정해 적는다(transitionend를 기다리지 않는다) |
| `spring-physics` | 손에서 놓은 빠르기를 잇는다 | 놓은 빠르기가 0.45px/ms를 넘으면 그 쪽의 다음 높이로, 아니면 가까운 높이로 |
| `scroll handoff` (pro-rules "Scroll and fixed element coexistence") | 판과 속 글이 서로 끌기를 뺏지 않는다 | 반 높이: 속을 끌어도 판이 움직인다. 거의 다: 속 글이 굴러가고, 맨 위에서 아래로 끌면 판이 내려간다. 판 속 `overscroll-behavior: contain` |
| `focus` (pro-rules "Sticky UI and overlays do not obscure keyboard focus") | 자판이 올라와도 적는 칸이 보인다 | 판 속 칸에 들어가면 판이 거의 다 올라온다. 찾은 결과는 찾기 칸 바로 아래에서 시작한다 |

## 3. 단추와 누르는 곳 (2절)

| 규칙 | 우리 화면 |
|---|---|
| `touch-target-size` 44pt / 48dp | 오른쪽 아래 단추 48 × 48, 칩 44, 찾기 칸 52, 손잡이 줄 44, 닫기 44 |
| `touch-spacing` 8px | 단추 사이 8px(전 6px) |
| `safe-area-awareness` | 찾기 칸은 노치 아래에서 시작(`env(safe-area-inset-top)`), 판 · 단추는 탭 줄 위. 탭 줄이 아래 막대(`safe-area-inset-bottom`)를 품는다. 가로 화면은 좌우 안전 영역만큼 들여 쓴다 |
| `no-precision-required` | 3D의 번호 원은 테두리 밖 11px까지 눌린다(그대로). 부스 칸은 가장 가까운 것(22px 안) |
| `hover-vs-tap` | hover에 기대는 것이 없다 |

## 4. 짜임 (5절 Layout)

| 규칙 | 우리 화면 |
|---|---|
| `viewport-meta` (확대를 끄지 않는다) | 그대로 `width=device-width, initial-scale=1, viewport-fit=cover`. `user-scalable=no`를 넣지 않는다 |
| `viewport-units` (100vh 대신 dvh) | 지도는 `position: fixed`로 위 0 · 아래 탭 줄에 붙인다(주소 막대가 드나들어도 따라온다). vh를 쓰지 않는다 |
| `horizontal-scroll` | 옆으로 밀리지 않는다. 지도 탭은 위아래로도 밀리지 않는다 |
| `fixed-element-offset` | 지도의 "보이는 자리"는 찾기 칸 아래 ~ 판 위다. 고른 곳 · 길은 그 가운데에 맞춘다 |
| 가로 화면 (확인표: landscape) | 찾기 칸과 판이 왼쪽 한 줄로 서고 지도는 오른쪽 |

## 5. 움직임 줄이기 · 큰 글자 (1절 · 확인표)

- `reduced-motion`: 관성 없음, 날아가기 · 확대 · 판은 바로 그 자리로.
- 글자 4단계: 판의 한 줄(살짝) 높이는 재서 정한다(글자가 커지면 판도 커진다). 지도 글자는 130%까지(그대로).

## 6. 지은 뒤 확인표 (pro-rules의 "Pre-Delivery Checklist"에서 걸리는 줄)

지은 뒤에 `06_unslop.md` 아래의 "마지막 확인"에 결과를 적는다: 375 · 가로, 움직임 줄이기 · 가장 큰 글자, 어둡게 대비, 누르는 곳 44 이상, 안전 영역, 아이콘은 SVG, 눌린 모습, 손짓 대신 단추 · 자판, 초점이 가려지지 않기.
