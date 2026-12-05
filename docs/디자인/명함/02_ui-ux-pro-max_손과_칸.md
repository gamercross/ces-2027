# 02. ui-ux-pro-max: 손가락과 적는 칸

찾기 도구는 파이썬이라 돌리지 않고 지침 글(`references/quick-reference.md`)을 읽어 골랐다.

| 지침 | 이 화면에서 |
|---|---|
| `touch-target-size` (Material 48) | 명함 화면의 누르는 곳은 모두 48px 이상. 강조색 네 개는 28px 그림에 48px 누름 자리 |
| `input-type-keyboard` · `autofill-support` | 메일 `type=email`, 전화 `type=tel`, 주소 칸 `inputmode=url`, 별명 · 메일 · 전화는 폰이 채워 준다 |
| `inline-validation` · `error-clarity` | 칸을 떠날 때 살피고, 틀리면 그 칸 바로 아래 한 줄. 고치면 바로 사라진다 |
| `focus-management` | 저장을 누르면 첫 틀린 칸으로 간다. 줄을 더하면 새 줄의 "해"로 간다 |
| `focus-not-obscured` | 위에 붙어 있는 명함이 적는 칸을 가리지 않게 칸에 `scroll-margin-top`을 뒀다 |
| `progressive disclosure` | 꼭 적을 것은 둘. 만들기 단추까지 360 × 740 한 화면에 들고, 나머지는 단추 아래 세 묶음 |
| `orientation-support` | 폰을 세우면 명함을 눕혀서 채우고, 눕히면 그대로 채운다 |
| `safe-area-awareness` | 화면 가득의 단추 줄은 아래 안전 여백 위에 선다 |

## 두 말을 적는 법

칸을 두 배로 늘리지 않았다. 명함 아래의 **한국어 · English** 단추 하나가 명함의 말과 걸어온 길의 적는 칸을 같이 바꾼다. 영어를 비우면 한국어가 그대로 보이고, 영어 칸의 흐린 글이 한국어로 적은 것이라 무엇을 옮기는지 보인다.

## 잃지 않게

적는 칸이 길어졌으므로 다른 탭에 다녀와도 적던 것이 남는다(이 탭에만, 저장하거나 그만두면 지운다).
