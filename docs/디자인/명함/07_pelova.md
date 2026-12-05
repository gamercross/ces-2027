# 07. PELOVA

- `pelova_design_check`: 어긋남 0. 다만 **살펴본 화면 파일이 0개**다(이 저장소의 화면은 JS가 그려서 도구가 볼 HTML이 없다). 색을 한 곳에서만 쓰는지는 `scripts/smoke.mjs`가 본다: 명함 색 열하나를 `web/tokens.css`에 더했고 `web/tokens.js`의 기본값과 글자까지 같아야 통과한다.
- `pelova_security_scan`: 꼭 고칠 것 0, 주의 43(모두 전부터 있던 보드 묶음 · 참고 폴더 · 시험 스크립트). 명함 코드에서는 나온 것이 없다. 글자 모양으로만 찾는 점검이라 안전을 보증하지 않는다. 남이 꾸민 주소는 `scripts/browser-card.mjs` 8절이 실제로 열어 본다.
