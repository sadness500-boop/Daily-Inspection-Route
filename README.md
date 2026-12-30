# Daily Inspection Route (일일 점검 경로)
### 에스텍 그룹 · v1.0.0 · 통합관리 시스템 프로그램 코드 `stdr`

하루 동안 사업장을 돌며 점검한 경로를 **카카오맵** 위에 기록하고, 구간마다 **실제 출발·도착 시각 · 운행거리(km) · 통행료(고속도로·유료도로)** 를 보여 주며, 「일일동향보고」의 **■ 차량일지** 양식 그대로 엑셀을 만드는 프로그램입니다.

- 웹: https://sadness500-boop.github.io/Daily-Inspection-Route/
- 미리보기(데모, 서버 연결 없음): 위 주소 끝에 `?demo=1` (일반 사용자 화면은 `?demo=1&as=user`)
- 파일 하나로 여는 배포본: `releases/Daily-Inspection-Route_v1.0.0.html`
- PC 프로그램: 릴리스 `pc-latest` → `Daily-Inspection-Route-PC-Setup.exe`
- 안드로이드 앱: 릴리스 `app-latest` → `stdr-latest.apk`
- 사용자 매뉴얼: `manuals/Daily-Inspection-Route_사용자매뉴얼.pdf` (Word 원본 같은 폴더)

### 기능
- **카카오맵 주화면** — 에스텍 그룹 사업장 151곳 · 본사 · 지사 4곳(사업장 현황 지도 기준) 표시, 카카오 장소 검색
- **하루 경로** — 1구간 지점 A→B, 2구간 C→D, 3구간 E→F … 구간별 실제 출발·도착(「지금」 단추), km, 통행료, 예상·실제 소요
- **이동수단** — 처음에 도보 / 대중교통 / 자차(자전거·오토바이·자동차·경차·승합차·대형버스) 지정, 구간별 따로 지정 가능
- **두 지점 조회** — 불특정 지점 1·2의 km · 통행료 · 예상 도착, 바로 구간으로 추가
- **차량일지 엑셀** — 업로드 양식 「일일 점검 경로 data」의 ■ 차량일지 형식으로 만들기(날짜별 시트 · 월간 합계) · 기존 엑셀 불러오기
- **경로 재생** — 실제 시각대로 도로를 따라 이동(내비 주행 기록 재생)
- **기록 비공개** — 기본은 기록한 본인만 보기(제작자 제외). 본인이 특정인에게 허용/해제, 제작자는 누구의 기록이든 허용·제한·🔒 잠금
- **통합 로그인** — 통합관리 시스템과 같은 Supabase 서버 · 같은 아이디

### 서버 (한 번만)
1. Supabase → SQL Editor → `server/supabase_stdr.sql` 전체 Run (표 · 보안 규칙 · 함수 · 프로그램 등록부 sort 115)
2. Edge Function `dr-route` 배포(`supabase/functions/dr-route/index.ts`) + 비밀값 `KAKAO_REST_KEY` = 카카오 REST API 키
3. 카카오 개발자 → 플랫폼 Web 사이트 도메인 `https://sadness500-boop.github.io` · 카카오맵 사용 ON → JavaScript 키를 프로그램 「🛠 제작자 관리 › 카카오맵·서버」에 저장

> 카카오 REST 키 · secret/service_role 키는 저장소에 절대 넣지 않습니다. `auth-config.json` 에는 공개해도 되는 publishable 키만 있습니다.

### 폴더
```
source/        원본(index.html · app.js · sites.js · vendor) — python3 source/build.py 로 index.html 생성
index.html     빌드 결과(한 파일)
server/        서버 SQL
supabase/      Edge Function(카카오 경로 대리 호출)
desktop/       윈도우 PC 프로그램(Electron)
icons/ assets/ 앱 아이콘(업로드 사진 1) · 메인화면 히어로(업로드 사진 2)
releases/      버전별 배포본(HTML · APK)
manuals/       사용자 매뉴얼(Word · PDF)
```

Designed & Developed by Rat Rae Choi

#### v1.5.3 — 👥 인원명부 연동
- 안정화 — 다른 기기에서 고친 오늘 경로를 화면으로 돌아올 때 다시 불러옴, 서버에 못 올린 이 기기 변경은 덮어쓰지 않고 다시 올림

#### v1.5.2 — 👥 인원명부 연동
- 여러 기기(PC·휴대폰·태블릿) 실시간 연동 — 통합 로그인 공유, 화면 복귀·1분마다 다른 기기 기록 불러오기, 저장 실패 시 자동 재시도

#### v1.5.1 (2026-12-25)
- 안정화 — 15개 프로그램 공통 오류 방어(예기치 않은 오류에도 화면이 멈추지 않고 기록 · 저장공간 가득 참 알림), 공통 상단 버튼 최신화, 통합 로그인 · 인원명부 · 기준정보 연결 보강 · 지도(카카오 · 오픈스트리트맵)를 하나도 못 불러와도 경로 기록 · 계산 화면이 멈추지 않도록
