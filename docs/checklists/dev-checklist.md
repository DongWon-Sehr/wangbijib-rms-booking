# Wangbijib RMS Booking — 개발 진행 체크리스트

**프로젝트명:** wangbijib-rms-booking  
**문서 유형:** 개발 진행 체크리스트  
**문서버전:** Draft 0.74
**최근작성일:** 2027.01.02 12:49:36
**상위 문서:** [전체 개발 체크리스트 (wangbijib-rms-api)](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/docs/checklists/dev-checklist.md)

> 단계 번호는 전체 체크리스트와 같다. 각 단계는 api의 해당 API가 준비된 뒤(`openapi.json` 갱신 후) 시작한다. 이 레포가 쓰지 않는 단계(2·3·5)는 생략한다.
>
> **현재 상태 (2026.12.18):** 공식 오픈 2026.12.16. `dev`·`main`(운영) 모두 배포 중 — 운영 최신은 1.0.4(운영 반영 2026.12.18, API 1.4.2 기준 API 타입 재생성, 동작 변화 없음). 이전 운영 반영 2026.12.18 은 1.0.3(API 1.4.0·콘솔 1.2.0 과 함께 — 결제사 중립 결제 경로 `payment/authorize`·`payment/authorize-additional`), 그 전은 1.0.2(API 1.3.0·콘솔과 함께 — 결제 대기 `DEPOSIT_PENDING`, 방문 2시간 전 예약금 증가 인원 변경 차단, 배지·진행 단계·선택 색). 이전 운영 반영 2026.12.18 #119 는 배포 알림 제목 분류(버전 변경 없음), #117 은 1.0.1(중국어 간체 订金 통일, PR 전용 CI), 2026.12.17 #114·#115 는 1.0.0(v0.13.0 포함), 2026.12.17 #111 은 0.12.0(API 0.26.0·콘솔 0.26.0 과 함께 — 0.12.0 서버 공통 마감 문구·하단 문의 안내·예약 가능 기간 `maxAdvanceDays`, 0.11.1 API 타입 재생성, 0.11.0 예약 관리 프로모션 표시, 0.10.2 "예약금" 용어 통일. 이전: 운영 반영 2026.12.16 — 0.10.1 이메일 오타 감지 국가 코드 예외, 0.10.0 이전 홈페이지 예약의 예약금 결제 대기 결제, 0.9.0 오픈 전 점검 수정·레거시 예약 변경 매장 문의 안내, 0.8.1 예약 조회·링크 받기 안내 수정 — 0.8.0 예약 변경 최종 확인 창은 2026.12.15). Stripe 카드 단계(Step 4·재가승인 Stripe 카드 입력, 방문 3일보다 먼 예약은 `confirmSetup` 카드 등록 후 나중에 가승인)는 2026.12.14 운영에서 켜졌고 운영 실카드로 카드 입력·카드 등록·즉시 가승인을 확인했다. 3-D Secure 카드도 2026.12.17 운영에서 사용자가 확인했다. 문서 PR #83(카드 정보 처리 정책에 Stripe 반영)도 이 릴리스로 운영 반영. CI API 타입 드리프트 검증·Step 4 결제 전용 `ErrorBoundary` 는 2026.12.15 반영(앱 버전 0.6.3). 공식 홈페이지 예약 링크 전환 완료: 헤더·모바일 메뉴 `Reservations` 와 본문 `BOOK NOW`/`Book Now` 버튼 4개 모두 `booking.` 으로 바뀜(본문 버튼 2026.12.17 사용자 교체, 공개 HTML 확인), `/reservations` → `booking.` 301 URL 매핑도 2026.12.17 적용(`curl -sI` 확인). 남은 작업: Google 비즈니스 프로필 예약 링크 교체, Elfsight 해지(아직 유지 중)(6절).
>
> **이전 기록 (2026.12.08 기준):** `dev`·`main`(운영) 모두 배포 완료 — 첫 운영 릴리스 #37(2026.12.07)에 #29~#36(공용 하단 선택 바, 결제 만료 복귀, Step 4 동의 게이팅·홀드 재사용/해제, `StatusPage`·ja/zh 언어, 한국 표준시 안내, 12시간제·월 이름 날짜·`Current time` 칩) 포함. 이어서 2026.12.07 운영 릴리스(#49): #42(Step 4 카드 버튼만 표시 + 카드 발급 국가 플로팅 안내) · #43(안내 뱃지·`남은 시간` 칸 연한 호박색) · #44(Step 3 제출 버튼 Turnstile 토큰 대기 + 제출 중 로딩 표시) · #46(Step 4 자체 결제 버튼 · 안내 문구) · #47(결제 버튼 문구). 2026.12.08 운영 릴리스(#52): #50(화면 다듬기 · 카드 발급 국가 플로팅 안내 삭제) · #51(USD 단위·한국어 결제 문구·타이머 문구). 현재 `dev`와 `main` 내용이 같다. 남은 작업: 운영 컷오버(Squarespace `Reservations` 링크 → `booking.` · 새 탭 끄기).
>
> **이전 기록 (2026.12.05~06 기준):** 0단계(Cloudflare Pages · `dev-booking.` CNAME), 1단계 고객 예약(8인 이하) + 고객 예약 관리, 4단계 신규 9인+ PayPal 가승인(`Step4DepositPayPal` · 5단계 스텝바 반영) 구현 완료 및 `https://dev-booking.wangbijib-restaurant.com` 배포 완료(`VITE_PAYPAL_CLIENT_ID` Sandbox 반영, dev에서 9인+ 신규 예약 Sandbox 흐름 검증). ~~`main`(운영)은 미배포.~~ (이후 2026.12.07 첫 운영 릴리스 #37) 관리 페이지(`/r/:token`) 직접 진입 시 가짜 Turnstile 토큰으로 `422 TURNSTILE_FAILED` 가 나던 버그는 수정됨(실제 Turnstile → 예약 세션, `401` 시 Turnstile 재실행 후 1회 재시도, E2E로 회귀 방지). 같은 작업에서 마감 후 비활성 버튼·문구, 변경 폼 슬롯 초기화·`VERSION_CONFLICT` 재입력·성공 토스트, 취소/Step 3 멱등키 재시도 규칙, `404`만 무효 링크 화면, 인원 오류 문구 분리, 누락 에러 코드 i18n, 공통 접근성 모달, 하드코딩 문구 i18n, `translate="no"` 를 반영했다. 9인+ 단체 예약금 UI 보강(Step 3 추가 동의·예상 금액, Step 4 위약금 표·동의 체크·`D-2` 경고·`wbj_pending_payment` 복구·`Date` 헤더 시계 보정·뒤로가기 확인·SDK 재시도, Step 5 예약금 카드, `/r/:token` 예약금 영역·위약금 지점 변경 안내·`D-2` 날짜 잠금·인원 축소 안내/확인 모달)도 반영했다. api CORS `Access-Control-Expose-Headers: Date` 는 반영되어 시계 보정이 실제로 동작한다(2026.12.05 로컬 실제 스택에서 응답 헤더 확인). 9인+ 단체 고객 수정(인원 `1..min(maxPax, 79)`, `AdditionalDepositModal` → `authorize-additional` 재가승인, 홀드 2건 안내, 날짜 연기 재승인 사전 안내)도 반영했다(api #34). 가승인 예약금 고객 취소 모달(`cancellationPreview` 위약금 경고·확인 체크·청구/해제 요약, api #40)도 반영했다. 공식 홈페이지 GNB·파비콘·글꼴 미러링(브랜드 셸, 공식 링크 같은 탭, 헤더는 Playwright 실측 값으로 정밀 일치, 푸터는 로고만)도 반영했다. 교차 도메인 분석은 보류(공식 사이트 제작자 협의). **2026.12.06:** #29(공용 하단 선택 바·입력 검증 스타일·예약금 문구)·#30(결제 만료 → Step 2 슬롯 재확인·입력 유지·맨 위 스크롤) `dev` 머지·배포 완료. `feat/booking-floating-bar`(Step 4 동의 게이팅·PayPal z-index·완료 직후 깜빡임 수정·`CopyButton` 토스트·Step 4/재가승인 화면 간결화·Step 1~3 가독성·시간 탭 남은 수 제거·Step 4 → 3 입력값 유지·결제 대기 홀드 재사용/해제(api #65 연동))는 사용자 UI 검토 후 `dev` PR로 반영. 남은 작업: 6단계 운영(`prod`) 배포·컷오버(Squarespace `Reservations` 링크 → `booking.` · 새 탭 끄기 포함). 전체 진행·인수인계는 [api dev-checklist](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/dev/docs/checklists/dev-checklist.md) "현재 상태 및 인수인계" 절.
> 브랜치 규칙: `main`·`dev` 직접 push 금지. `dev`에서 작업 브랜치 → PR(base `dev`) → 머지(`dev` = Cloudflare Pages dev 배포, `main` = 운영).

---

## 0. 뼈대

- [x] 결제사 선택(2026.12.14): Step 3 결제사 선택(2곳일 때), Step 4·재가승인 모달 Stripe 카드 입력(`StripeCardForm`), `VITE_STRIPE_PUBLISHABLE_KEY`, CSP Stripe 도메인 (`booking-flow.spec.ts`) — *Step 3 결제사 선택은 같은 날 아래 "결제사 선택 UI 제거" 항목으로 대체됨(현재 코드에 없음)*
- [x] 환경변수 기본값 제거(2026.12.14): `.env` 만 읽고 필수 값이 없으면 실행·빌드·테스트 중단(`checkEnv`), `.env.example` 간소화, CI 는 `.env.example` 복사
- [x] Step 1 정리(2026.12.14): 워크인 전용 지점 카드에 위치 보기(지도) 토글 추가, 예약 마감 안내를 접지 않고 예약 가능 기간 문구와 한 문단으로 상시 노출 (`booking-flow.spec.ts`)
- [x] Step 1 전 지점 지도(2026.12.14): Google 내 지도(My Maps) 임베드, 좁은 화면은 목록 아래·1600px 이상은 오른쪽 여백에 스크롤 고정, `hl=en` (`booking-flow.spec.ts`)
- [x] 결제 키 누락 시 대체 버튼 제거(2026.12.14): dev·prod 빌드는 오류 안내만 표시, Step 3에서 제출 차단 (`deposit.test.tsx`)
- [x] 공휴일 이름 번역(2026.12.14): 날짜 선택의 공휴일 표시를 화면 언어로(기독탄신일 → Christmas·크리스마스, 선거·임시·대체공휴일 포함), 모르는 이름은 한국어 화면에서만 원문 표시 (`holiday.test.ts`)
- [x] 결제사 선택 UI 제거(2026.12.14): 결제사는 콘솔에서 한 곳만 켜지므로 Step 3의 선택을 없애고 `paymentProvider` 를 보내지 않음 (`booking-flow.spec.ts`)
- [x] Step 1 카드 정리(2026.12.14): 목록 폭 864px, 워크인 카드 흰 배경, 두 버튼 같은 크기·화살표 제거, 전 지점 지도 옆 배치 기준 1600px
- [x] 지점 번호(2026.12.14): 전 지점 지도가 켜져 있을 때 지점 이름 앞에 지도 번호 핀과 같은 번호 동그라미 표시, 지도가 꺼지면 숨김 (`booking-flow.spec.ts`)
- [x] Step 3: 응답이 `CONFIRMED` 일 때만 확정 화면 이동, 모르는 결제 정보의 결제 대기 응답은 새로고침 안내(2026.12.14, 앱 버전 0.6.2)
- [x] Step 3 제출 실패 시 Turnstile 토큰 재발급 + `PAYMENT_PROVIDER_ERROR` 문구에서 PayPal 제거(2026.12.14, 앱 버전 0.6.2) — 결제사 오류 뒤 재시도가 봇 검증 실패로 보이던 문제 (`booking-flow.spec.ts`)
- [x] 가승인 실패 안내에 재결제 기한·자동 취소 문구(2026.12.14, 앱 버전 0.6.1, `depositRetryDeadline`) — 5개 언어
- [x] 레거시 대기 결제(앱 버전 0.10.0, API 0.16.0 `LEGACY_PENDING`, dev·운영 반영 2026.12.16): 예약 관리에 `예약금 결제 대기` 배지, 기한 전 안내 + `예약금 결제하기` → `DEPOSIT_RETRY` 결제 창(이전 홈페이지 예약 문구), 기한 후 매장 문의 안내 — 5개 언어 (`booking-flow.spec.ts`)
- [x] 직원 증원 결제 요청(2026.12.24, 앱 버전 1.1.0, API 1.12.0 `staffPaxRequest`): 예약 관리에 안내(새 인원·예약금·기한(한국 시각)·미결제 시 기존 인원 유지) + `Pay Deposit` → `{ version, pax }` `PATCH` → `PAX_INCREASE` 재가승인 창, 결제 후 새 인원 반영 — 5개 언어 (`booking-flow.spec.ts`)
- [x] Stripe 카드 등록 후 나중에 가승인(2026.12.14, 앱 버전 0.6.0): `stripe.holdAt` 이 있으면 `confirmSetup` 으로 카드만 등록, Step 4 "오늘은 잡히지 않음 · 방문 3일 전 가승인" 안내와 `Save Card` 버튼, 완료 화면 `Card Saved` 문구, 예약 관리 `CARD_SAVED`(예정 금액·일시)·`AUTH_FAILED`(안내 + 카드 재입력 버튼 → `DEPOSIT_RETRY` 재가승인 창) — 5개 언어 (`booking-flow.spec.ts`)
- [x] Stripe 실제 키로 카드 입력·3-D Secure 검증(카드 등록 `confirmSetup` 포함) — 운영 라이브 키·실카드로 확인 완료(2026.12.14): 카드 입력, `confirmSetup` 카드 등록, 즉시 가승인. 3-D Secure 카드 확인(사용자 확인 2026.12.17)
- [x] 약관 전문 보기 모달에 신규 예약 마감·결제 기록 5년 보관·국외 처리 수탁사 고지 추가(5개 언어), `POLICY_VERSION` `2026-12-v2` (2026.12.14)
- [x] Vite + React + TypeScript 프로젝트 생성, 폴더 구조 ([booking-spec.md](../booking-spec.md) 6.1·6.3절)
- [x] `.env.example` 기준 로컬 `.env` 설정 (6.2절)
- [x] `openapi.json` 기반 API 타입 생성(`pnpm generate:api`), 로컬 드리프트 검증 `pnpm api:check` (6.4절)
- [x] CI 드리프트 검증 연동(2026.12.15, 앱 버전 0.6.3): `check` 잡에서 `pnpm api:check` 실행, 스펙은 `OPENAPI_SPEC_URL` 로 api 저장소 `dev` 브랜치에 커밋된 `openapi.json`(raw GitHub URL)을 받는다. 연동하며 뒤처져 있던 `schema.d.ts`(메일 템플릿 코드 `DEPOSIT_HOLD_PLACED`)를 다시 생성
- [x] CI(`.github/workflows/ci.yml`): `check` 잡(typecheck·API 타입 드리프트·단위 테스트·빌드) + `e2e` 잡(Playwright, 모바일·데스크톱 chromium, API는 `page.route` 목, 실패 시 `playwright-report/`·`test-results/` 아티팩트)
- [x] CI 실행 시점 정리(2026.12.14): `dev` 대상 PR 과 `dev` 배포 직전에만 실행, 릴리스 PR(`dev` → `main`)과 `main` 배포에서는 같은 코드를 다시 검사하지 않음
- [x] CI 를 PR 에서만 실행(2026.12.18): 테스트는 `dev` 대상 PR 에서만 돌고, `dev` 머지 후에는 다시 테스트하지 않고 바로 배포한다. `dev` 룰셋은 필수 상태 검사(`check`·`e2e`)와 최신 브랜치(머지 전 `dev` 최신 반영) 를 요구하므로 머지되는 결과물이 곧 테스트를 통과한 코드다. 문서만 바뀐 PR(`**/*.md`·`docs/**`, 단 단위 테스트 `tests/unit/i18n.test.ts` 가 읽는 `docs/booking-spec.md` 는 코드로 취급)은 `ci.yml` 의 `changes` 잡이 판별해 `check`·`e2e` 를 건너뛰고(skip = 필수 검사 통과로 간주), 머지 후 push 도 `deploy.yml` 의 `paths` 필터로 배포를 건너뛴다
- [x] 표준 에러 코드 → i18n 문구 매핑 골격 (6.4절)
- [x] 다국어(i18n)·KST 타임존 처리 (5절)
- [x] 보안 헤더 `public/_headers` (6.5절)
- [x] Cloudflare Pages 프로젝트 생성·GitHub 연결, `dev-booking.` CNAME (setup-checklist)

## 1. 고객 예약 (예약금 없는 8인 이하)

- [x] 라우팅·딥링크 (1.2절, 2절)
- [x] Step 1 지점 선택 (3절)
- [x] Step 2 날짜·시간·인원 — 빈 시간 조회, 마감·최대 인원·`maxAdvanceDays`
- [x] 예약 세션: Turnstile → `X-Booking-Session`
- [x] Step 3 고객 정보 입력·확인 — 영문 이름 규칙 안내·검증
- [x] Step 5 예약 확정 화면, "View My Reservation"
- [x] 관리 링크 조회 `/r/:token` (4.1절) — 지점 변경 안내 문구
- [x] 고객 변경 (4.2절, 예약금 재승인 모달은 4단계)
- [x] 고객 변경 최종 확인 창: 바꾼 항목만 이전 값(취소선) → 새 값, 예약금 안내 포함, `변경`/`취소`(입력값 유지), 바뀐 항목 없으면 바로 저장 — 인원 축소 확인 모달 대체 (v0.8.0, 단위·E2E 테스트)
- [x] 고객 취소 — `Idempotency-Key` (4.3절)
- [x] 고객 이메일 주소 수정
- [x] 예약 조회 `/manage/find` (4.4절)
- [x] 조회·링크 받기 상태 안내(v0.8.1, API 0.12.0 연동): 대상 없음·방문이 지난 예약(방문 시각 + 10분)·노쇼·만료는 `예약 정보가 없습니다`(`RESERVATION_LOOKUP_FAILED`, 이메일로 링크 받기 포함), 결제 대기는 `RESERVATION_PAYMENT_INCOMPLETE` "약 10분 뒤 새 예약" 안내 — 5개 언어, `booking-flow.spec.ts`
- [x] UX 견고성·접근성·테스트 (6.6절) — 루트 `ErrorBoundary` + Step 4 결제 영역 `ErrorBoundary`, 흐름 검증은 Playwright 목 E2E
- [x] Step 4 결제 전용 `ErrorBoundary` 분리 (6.6절, 2026.12.15, 앱 버전 0.6.3): 공통 `ErrorBoundary` 의 `fallback` 으로 결제 영역(재가승인 모달 포함)만 결제 오류 안내·다시 불러오기·뒤로(닫기)로 바꾸고 예약 상태는 유지, SDK `onload` 오류도 이 경계로 전달 (`booking-flow.spec.ts`)
- [x] 관리 링크(`/r/:token`) 직접 진입(메일 링크·새 탭, 세션 미보유) 시 슬롯 조회 Turnstile 세션 오류 수정 — 공통 훅 `useBookingSession`(실제 Turnstile 토큰으로만 세션 생성, Step 2·3 `401` 시 Turnstile 재실행 후 1회 재시도)
- [x] E2E 테스트: 세션 없이 `/r/:token` 직접 진입 → 슬롯 조회·고객 변경 성공 확인 (목은 `manage-`·`refresh-` 토큰을 `422` 로 거부)
- [x] 마감 경과 시 변경·취소 버튼 비활성 표시 + 정책 문구 (4.3절)
- [x] 변경 폼: 날짜 변경 시 슬롯 초기화, 브레이크타임·마감 슬롯 비활성 표시·빈 상태, 성공 토스트, `VERSION_CONFLICT` 재조회 후 폼 재입력
- [x] 멱등키: 취소·Step 3·PayPal 승인 `IDEMPOTENCY_IN_PROGRESS` 같은 키 재시도, `IDEMPOTENCY_MISMATCH` 키 교체(Step 3는 본문이 바뀌면 새 키)
- [x] `/r/:token` 조회 실패: `404`만 무효 링크 화면, 네트워크·`5xx`·`429`는 재시도 화면 / 이동된 예약 카드에 `/manage/find` 버튼
- [x] Step 2 인원 오류 문구 분리(잘못된 값 / 지점 최대 인원 / 80인 이상 `mailto:`) → 스테퍼 1개로 교체, 지점 상한 초과·앞자리 `0`·음수·소수 입력 자체를 막음(사후 에러 문구 삭제, 상한 도달 시 대형 단체 `mailto:` 안내)
- [x] 공통 드롭다운 `Combobox`(키보드·`aria-activedescendant`·바깥 클릭 닫기) — 언어 선택, Step 3 이메일 도메인(검색 필터, `직접 입력` 항상 맨 아래 고정), 전화 국가 번호에 적용
- [x] Step 4 PayPal `Pay` 버튼 숨김(`hideSubmitButtonForCardForm`) + 브랜드색 자체 결제 버튼(`card-submit-btn` → `submitCardForm()`), 당시 국가 안내 영문 문구 `Card issuing country`·결제 버튼 문구 `Place a $100 USD Hold` 는 이후 삭제·변경됨(현재 버튼 문구 `Place Deposit Hold ($100 USD)`, 4단계 항목 참조)
- [x] Step 3 제출 버튼 Turnstile 토큰 대기(스피너 + `보안 확인 중...`), 제출 중 스피너 + 전체 화면 로딩 안내(`step3-submitting-overlay`)
- [x] 이메일 오타 감지에서 다른 실제 국가 코드 도메인 제외(앱 버전 0.10.1, API 0.16.2 와 같은 규칙, dev·운영 반영 2026.12.16): 마지막 라벨만 다르고 둘 다 2글자면 `Intl.DisplayNames` 국가 목록으로 확인 — `yahoo.com.hk`·`yahoo.com.sg`·`yahoo.co.uk` 제안 없음, `yahoo.com.tq` 는 `yahoo.com.tw` 제안 (`utils.test.ts`)
- [x] Step 3 포커스 이동(진입 시 성명, 도메인 선택 후 다음 칸, `직접 입력` 선택 시 도메인 입력칸)
- [x] Step 4 남은 시간 하단 고정 바(1분 이하 빨간색, iOS safe-area, 본문 하단 여백), `Back` 을 Step 2·3과 같은 우측 상단 공통 `BackButton` 으로 통일 → #29에서 공용 선택 바 안의 카운트다운으로 통합
- [x] Step 2~4 공용 하단 선택 바 `SelectionBar`(지점·KST 날짜/요일·시각·인원), Step 3 상단 요약 카드·폼 내 제출 버튼 제거 → 바 CTA(필수 입력·동의가 유효할 때만 활성), Step 4는 같은 바에 카운트다운 병합 (#29)
- [x] 입력칸 검증 스타일 `.wbj-field`(파란 포커스 링, `aria-invalid` 빨간 테두리·그림자는 blur 후에도 유지, 입력·이탈 후에만 오류 표시, 이메일 오류 문구) (#29)
- [x] 단계 이동 시 창 맨 위로 즉시 스크롤(Step 3 → 4 포함), Step 3 입력값(이름·이메일·전화·요청사항)을 위저드가 보관 (#30)
- [x] Step 2 `Lunch`/`Dinner` 탭의 남은 슬롯 수 표시 제거(미운영·마감 상태만), 미사용 `tablesLeft` 키 삭제 (E2E)
- [x] Step 1~3·스텝바 가독성: 본문 16px+·제목 18~20px·메타/도움말 14~16px `stone-700` 이상, 버튼·날짜 칩·시간·인원 스테퍼 48px 터치 영역, 입력칸 16px·48px, Step 1 안내 한 줄 + "예약 마감 시간" 접이식, KST 안내 한 줄, Turnstile 가운데 정렬 (375px 가로 넘침 없음 확인)
- [x] 누락 에러 코드 i18n(en·ko) + 설계서 6.4절 표의 모든 코드에 번역이 있는지 확인하는 단위 테스트
- [x] 공통 `Modal`(ESC 닫기·포커스 트랩·초기 포커스·포커스 복귀·`aria-labelledby`), Step 4 타이머 `aria-live` 경고
- [x] Step 3 `409 SLOT_FULL`·`BRANCH_CLOSED`·`CUTOFF_EXCEEDED` 후 Step 2 복귀 시 슬롯 재조회(가용성 캐시 무효화) — 실제 스택 QA에서 캐시(15초)가 방금 마감된 슬롯을 계속 선택 가능으로 보여 주던 버그 수정, 목 E2E로 회귀 방지
- [x] 관리 페이지 예약금 카드: 해제·청구 후 "가승인 금액 $0 USD" 행 숨김(활성 `AUTHORIZED`일 때만 표시) — 콘솔 QA 실스택 교차 검증에서 발견, 목 E2E로 회귀 방지
- [x] 하드코딩 문구 i18n 이전(Step 4, 404 페이지, 스텝바·인원 버튼 라벨, 입력 컴포넌트 등), `translate="no"`(전화번호·슬롯 시각·지점명·예약번호)
- [x] 공식 홈페이지 브랜드 셸 미러링 (booking-spec 1.2절) — `BrandHeader`(공식 로고·`Menu`/`Branches`/`Reservations` 순서·1px 밑줄 활성 표시·Instagram, 공식 링크 모두 같은 탭, `Reservations` 활성), 모바일 전체 화면 메뉴(공통 `Modal`: ESC·포커스), `BrandFooter`(로고만, 공식 푸터·띠는 따라 하지 않음), 파비콘·apple-touch-icon, 제목 `Reservations | Wangbijib Seoul`, Encode Sans Semi Condensed(Acumin 대체, Playwright 비교로 선정), 흰 배경. 헤더는 Playwright로 공식 헤더 computed style·좌표를 1440~375px에서 실측해 여백(`2vw`/`4vw`/`6vw`)·800px 분기·15px 메뉴·`1.5vw` 간격·hover 없음·모바일 메뉴 크기(`8.5vw`/`6.6vw`/`6vw`)·X 아이콘·Instagram 글리프까지 맞췄다. `LocaleBar`는 예약 조회·언어 선택을 함께 오른쪽 정렬. 기존 `Official Site` 새 탭 링크 제거. 단위·목 E2E(데스크톱·모바일) 추가
- [x] 예약 생성 요청에서 `locale` 제거(메일 언어 개념 없음, 2026.12.06) — UI en/ko 번역은 유지, `schema.d.ts` 재생성
- [x] 예약 화면 언어 추가 `ja`·`zh-Hans`·`zh-Hant`(2026.12.06, booking #34 dev·prod 배포) — 로케일 파일 3종, 선택 목록 English·한국어·日本語·简体中文·繁體中文, `?lang=` 대소문자 무관, 브라우저 매핑(`zh-TW/HK/MO`·`zh-Hant*`→번체, 그 외 `zh*`→간체, `ja*`→일본어), `<html lang>`·제목 갱신, CJK 시스템 글꼴 대체, 관리 화면 시각·국가 이름·지도 `hl` 현지화, 지점명은 모든 언어에서 영문(`nameI18n.en`, ko 화면 포함). 단위(키·보간 토큰 일치, 매핑) + 목 E2E(언어별 Step 1~4, 데스크톱·모바일, 390/360px 가로 넘침·원시 키 없음)
- [ ] 교차 도메인 분석(analytics): 보류 — 공식 사이트 제작자와 협의 후 결정
- [x] 공식 사이트 문구 정리 요청: 헤더 Instagram 아이콘이 `instagram.com/squarespace`(기본값)로 연결됨, 푸터 영업시간 `11AM` vs 하단 띠 `11:30AM` 불일치 — 문제 아님(사용자 확인 2026.12.18, 의도된 설정 — 예: Instagram 통계에서 유입 경로 확인용 태그). 2026.12.18 공개 HTML 기준 사이트 제목은 설정됨(`— Your Site Title` 해소)

## 4. 예약금 (구간 표, 기본 5~79인, PayPal · Stripe)

- [ ] 예약금 구간 표(결정 2026.12.26) 대응 — api `booking_policy` 의 `depositTiers`(`{minPax, maxPax, amountUsd}[]`, 기본 5~8 $50·9~19 $100·…·70~79 $700, 콘솔 `ADMIN` 이 표 전체 편집) 가 공개(`GET /public/booking-policy`)되고 API 타입 재생성(`pnpm generate:api`·`api:check`) 후 착수
- [ ] 예약금 인원·금액 하드코딩 제거: `src/utils/policy.ts` 의 `DEPOSIT_MIN_PAX = 9`·`calcDepositUsd` 고정 규칙을 공개 구간 표 기반(`calcDepositUsd(pax, tiers)` = 든 구간 금액, 없으면 `0`, 불러오기 전 `DEFAULT_DEPOSIT_TIERS`)으로 바꾸고, 예약금 필요 여부·예상 금액·인원 칸 구간 경계(방문 2시간 전 제한)를 그 표로 판단. 실제 금액은 서버 `depositAmountUsd`(가용 조회·예약 생성·예약 관리) 우선 (단위 테스트: 기본 표, 설정 표, 구간 사이·구간 밖 `0`)
- [ ] 5~8인 구간 예약도 9인 이상과 같은 흐름 확인: Step 2 예약금 배너, Step 3 예약금 동의·`Continue to Deposit Hold ($50 USD)`, `PENDING_PAYMENT`·Step 4 가승인·Stripe 카드 등록, 완료 화면 예약금 카드, 예약 관리 증원 재가승인(4→6인 `$0`→`$50`, 6→12인 `$50`→`$100`)·축소 시 예약금 유지·취소 위약금 안내 (`booking-flow.spec.ts` 목 E2E)
- [ ] 고객 문구에서 고정 인원(`9+`·`groups of 9 or more`·"단체") 제거: `booking:depositBanner` 등 예약금 안내를 인원·금액 변수로(5개 언어, 영어 기준). 약관 전문·`POLICY_VERSION` 변경 필요 여부 확인
- [ ] 소급 없음 확인: 설정 변경 전 만든 5~8인 예약(`depositStatus = NA`)은 예약 관리 화면에 예약금 영역 없이 그대로 표시, 인원 변경 시점에만 새 설정 적용(서버 응답 기준)
- [ ] Live E2E(`tests/e2e-live/`)에 5~8인 스텁 가승인 시나리오 추가, dev 배포 후 Stripe 테스트 카드로 5인 예약 확인

- [x] Step 4 PayPal 카드 가승인 폼(지연 로딩), 10분 TTL 처리·남은 시간 카운트다운·만료 시 예약 시간 다시 확인하기(Step 2 복귀, 아래 항목) (3절 Step 4)
- [x] 결제 시간 만료 → `예약 시간 다시 확인하기` 로 Step 2 복귀(결제 대기 삭제·새 `Idempotency-Key`·가용성 재조회, 이전 시간이 `AVAILABLE` 이면 선택 유지·마감이면 해제 + `SLOT_FULL` 배너), 만료 문구에서 "좌석 해제·처음부터" 표현 제거, 재승인 모달은 `reauthExpired` + `Continue` (#30)
- [x] 고객 문구: 위약금 표 머리글 `When`·`Charged`·`Released (not charged)`(ko `구간`·`청구`·`해제 (청구 안 됨)`), 고객 문구에 `Void` 미사용, Step 4 제목·29일 안내에서 PayPal 제거 (#29)
- [x] Step 4 위약금 동의 게이팅 — 동의 전 PayPal 버튼 `actions.disable()`·흐림, 클릭 시 `depositConsentRequired` 안내(`role="alert"`)·체크박스 빨간 강조·포커스(`aria-invalid`), 스텁 버튼도 `aria-disabled` + 같은 안내(`inert` 제거)
- [x] Step 4 화면 간결화: `$Y 가승인` 카드 1개(한 문장 + 3줄 취소 요약), 위약금 구간 짧은 경고, 가승인 상세·위약금 전체 표는 재가승인과 공유하는 닫힌 "취소·노쇼 정책 보기", 짧은 공용 동의 문구
- [x] 재가승인(`AdditionalDepositModal`) 화면 간결화: 제목 `예약금 가승인 변경`, `현재 가승인 $X → 새 가승인 $Y` 카드 + 해제 한 문장 + 회색 메모 2줄, 사유·안전 배너·중복 금액 블록 제거, 위약금 구간 경고 단위 테스트
- [x] Step 4 → `Back` → Step 3 입력값(이메일 도메인·직접 입력·국가번호·요청사항 포함) 유지, 새로고침 후에도 결제 대기 기록(`guestDraft`)으로 복구 (E2E)
- [x] 결제 대기 홀드 수명 주기(api #65): 생성 응답 `pendingToken` 저장(`wbj_pending_payment`), `Back` → 재제출 시 새 `Idempotency-Key` + `resumePendingToken` 으로 같은 홀드 재사용(카운트다운 이어짐, `SLOT_FULL` 은 기존 처리), 처음부터 다시 시작 시 `POST /public/reservations/:code/release`, Step 4 `pagehide` 시 `keepalive` 해제(승인 처리 중 제외, 새로고침은 Step 3으로 복구), `409 PAYMENT_ORDER_SUPERSEDED` 안내, 이전 API·해제 오류 무시 (E2E)
- [x] PayPal 버튼 컨테이너 `isolation: isolate` — SDK iframe(`z-index: 100`, 카드 폼)이 하단 선택 바를 덮던 문제 수정
- [x] Step 4 카드 버튼만 표시(`fundingSource: 'card'`, PayPal 로그인 버튼 제거) + 카드 폼이 펼쳐지면 국기 옆 `카드 발급 국가` 플로팅 안내(`card-country-hint`, IP 기준 기본 국가 혼동 방지). 플로팅 안내는 이후 삭제됨(아래 항목). 하단 바 `남은 시간` 칸은 브랜드색 대신 연한 호박색(`amber-100`)
- [x] Step 4 국기 옆 `카드 발급 국가` 플로팅 안내 삭제(운영 폼 실측: 미국·브라질·러시아는 국기 위치가 달라 어긋남) — 대신 api가 Step 3 전화번호 국가를 PayPal 주문의 결제자 국가로 넣어 폼 기본 국가를 맞춤(api #90). 자체 결제 버튼은 PayPal 로딩 스피너(`386px`) 동안 숨김(펼침 기준 `450px`)
- [x] 화면 다듬기: Step 4 결제 버튼 문구를 Step 3과 같은 형식으로(`Place Deposit Hold ($100 USD)`, 5개 언어), 공통 `Combobox` 옵션 포커스 배경 진하게(`stone-200`), `SelectionBar` 인원 글씨 키움(16px 굵게), 타이머 라벨 `Time left to pay`(5개 언어, 이후 `Complete your booking in` 으로 변경 — 아래 항목), GNB 메뉴명 영어 고정(`common:navMenu`·`navBranches`·`reservations` 삭제)
- [x] 문구 통일(영어는 hold, 한국어 버튼은 짧게 "결제", 가승인 설명은 본문에): 금액에 `USD` 단위 표기(Step 4 상단 `$100 USD temporary hold`, 동의 문구, 인원 증가 재승인 창의 기존·신규 금액과 안내), 뒤로가기 확인 창 버튼 `Stay and Place Hold`(ko `계속 결제하기`), 한국어 버튼 `예약금 결제로 계속`·`예약금 결제하기`, 하단 바 타이머 라벨 `Complete your booking in`(ko `예약 완료까지 남은 시간`) + 작은 안내 "시간이 지나면 예약 시간 선택부터 다시 진행해야 합니다." — 5개 언어
- [x] 승인 처리 중 `가승인 처리 중...` 로딩(`role="status"`)으로 결제 버튼 대체, 성공 시 위저드 Step 4 상태를 지우지 않고 `/confirmed/:code` 로 이동(이동 직전 Step 3 화면이 한 프레임 보이던 깜빡임 수정)
- [x] 공용 `CopyButton`(`복사` → 복사 후 `다시 복사`), 화면 위 가운데 토스트 "클립보드에 복사되었습니다"/실패 시 빨간 토스트 — Step 5 예약번호에 적용, 문구가 바뀌어도 버튼 폭 고정(두 문구를 숨겨 겹쳐 둠)
- [x] 확정 화면 `View My Reservation` → 관리 화면 `/r/:token` 바로 열기(예약 생성·가승인 응답의 `manageToken`, 토큰 없으면 `/manage/find`)
- [x] Step 3 9인+ 추가 동의·예상 예약금·`Continue to Deposit Hold ($XXX USD)` 버튼
- [x] Step 4 위약금 표·동의 체크박스(버튼 활성 조건)·`D-2`~당일 경고·해제 3~7일 안내·i18n
- [x] Step 4 "가승인 최대 29일 유지" 안내 삭제(PayPal·Stripe 모두, 5개 언어) — 가승인은 노쇼 처리 기간(방문일 다음 날)까지만 유지되면 되므로 최대 유지기간 안내는 불필요 (v0.12.0, 단위·E2E 로 미표시 확인)
- [x] 고객 화면의 남은 `셀프` 문구를 `온라인` 으로 교체 — ko 변경·취소 마감 경과 안내(`modifyCutoffPassed`·`cancelCutoffPassed`)·예약금 안내(`depositActiveBody` "D-2 이후 날짜 변경은 온라인으로 할 수 없으며"), en `self-modification` → `online modification` (ja·zh 는 이미 온라인) (v0.12.0, E2E 마감 문구 확인)
- [x] 예약 마감·변경 마감·취소 마감·예약 가능 기간 전 지점 공통 설정 대응(API 0.26.0) — 마감 문구(`policyDeadlines`·`policySections`·`modifyCutoffPassed`)를 서버 값으로 표시(`cutoffTextVars`, en 단·복수), `409 DEPOSIT_CHANGE_CONTACT_STORE` 폼 원복·문의 안내(인원 증가·예약금 재결제·날짜 연기 공통 문구), 관리 화면 날짜 선택기 최대 `max(오늘 + maxAdvanceDays, 기존 방문일)`(사이 날짜 선택 시 `DATE_OUT_OF_RANGE` 문구 표시) + 슬롯 조회 `X-Manage-Token`, Step 2 인원 상한 기타 문의 안내(`groupContactNotice`) 삭제 — 5개 언어, `booking-flow.spec.ts` (v0.12.0)
- [x] 예약 화면 하단 문의 안내(`BookingHelpNote`, `booking:helpContactNotice`) — Step 1~5 모든 단계 하단에 오류·예약 문제 시 `wangbijib@gmail.com`(`mailto:` 링크) 문의 한 줄, 위저드 레이아웃 1곳 + Step 5, 5개 언어, `booking-flow.spec.ts` 단계별 표시 확인 (v0.12.0)
- [x] 약관 전문 보기 4번 항목(`booking:policySections` 개인정보 수집 및 보관)의 국외 처리 수탁사에 Stripe(예약금 카드 등록·가승인) 추가 — 운영은 Stripe 로 카드 저장·가승인을 하는데 PayPal 만 적혀 있었음, 5개 언어, `POLICY_VERSION` `2026-12-v3`(v2 + Stripe, 2026.12.17) (v0.13.0)
- [x] local·dev 환경 표시(`EnvBanner`) — 모든 화면 위 가운데 고정 호박색 배지 `LOCAL 환경`/`DEV 환경`(콘솔과 같은 모양·문구), `pointer-events-none` 이라 레이아웃·클릭 영향 없음, `VITE_APP_ENV=prod` 는 미표시, 단위 테스트 (v0.13.0)
- [x] Step 4 `wbj_pending_payment` 새로고침 복구, 뒤로가기 확인 모달(재제출 시 새 `Idempotency-Key`), SDK 로드 실패 재시도, `onCancel` 배너, 에러 코드 문구
- [x] Step 4 서버 `Date` 헤더 시계 보정 — api CORS `Access-Control-Expose-Headers: Date` 반영 확인(로컬 실제 스택)
- [x] Step 5 예약금 카드, `/r/:token` 예약금 영역(상태 배지·가승인액·만료일·청구액·해제/유지 안내)
- [x] `/r/:token` 위약금 발생 시 지점 변경 안내(`mailto:` 제목에 예약번호), `D-2` 날짜 선택 잠금 배너, 인원 축소 안내 배너·확인 모달 (api #34로 실제 동작, v0.8.0부터 변경 최종 확인 창에 포함)
- [x] 취소 모달 `cancellationPreview` 위약금 표시(빨간 `role="alert"`)·지점 이동 `mailto:`·필수 확인 체크박스, 취소 후 청구/해제 요약·`depositProcessing = RETRYING` 안내 (api #40) — `D-2` 50% 부분 승인 취소 요약 안내는 "청구 X · 나머지 Y 해제" 문구로 구분(전액 해제 문구 오표시 수정)
- [x] 재승인 모달(`AdditionalDepositModal`) — 증원·날짜 연기, `currentAuthorizedTotalUsd`·`newDepositAmountUsd` 표시, Step 4 결제 UI·시계 보정 재사용, `wbj_pending_reauth` 새로고침 복구, 오류 코드별 처리 (4.2절)
- [x] 재승인 후 "홀드 2건" 안내(`VOID_PENDING` 동안 유지), 위약금 구간 안내, 날짜 연기 재승인(`DATE_EXPIRY`) 사전 안내, `MODIFY_RESTRICTED_PENALTY_WINDOW` 문의 링크
- [x] 수정 폼 인원 `(1–8)` 제한 해제 → `1..min(branch.maxPax, 79)` (api #34)
- [x] 출시 전 점검 수정(v0.9.0, dev·운영 반영 2026.12.16): 이전 홈페이지 예약 변경 `409 LEGACY_CHANGE_CONTACT_STORE` 안내·폼 원복(API 0.14.0 배포 필요), Stripe 가승인 후 확정 호출 실패 시 `다시 확인`(같은 Intent ID) + 확정 메일 확인 안내 + `pagehide` 해제 안 함, Step 3 제출 성공 후에도 Turnstile 토큰 초기화, Turnstile 위젯 오류·만료 시 `TURNSTILE_FAILED` 안내·다시 시도, 예약 조회·링크 받기 토큰 대기·매 요청 새 토큰, 링크 받기 완료 문구 `manage:resendSent`(5개 언어), 운영 빌드 키 검사(Stripe `pk_live_`, Turnstile 테스트 키 불가)·운영 CSP 에서 dev 호스트 제거·`*.js.stripe.com` 추가, Stripe 카드 입력 중국어 로케일(`zh`·`zh-TW`), `.ics` `VTIMEZONE`·자정 넘는 종료 날짜·다운로드 URL 지연 해제, 조회·관리 화면 입력칸 모바일 16px — `booking-flow.spec.ts`, `useBookingSession.test.tsx`, `utils.test.ts`, `buildEnv.test.ts`
- [x] 결제 대기 상태 이름 변경 대응(앱 버전 1.0.2, 결정 2026.12.18, dev·운영 반영 2026.12.18, API 1.3.0 과 함께): `LEGACY_PENDING` → `DEPOSIT_PENDING`(API 타입·배지·안내·테스트), 예약 관리 화면 결제 대기 안내·매장 문의 안내·결제 창 회색 안내에서 "previous website"(이전 홈페이지 예약) 문구를 빼고 "예약해 주셔서 감사합니다" 로 시작하는 한 가지 문구로 통일(경로별 분기 없음) — 5개 언어 (`booking-flow.spec.ts`). 같은 1.0.2 에 포함: 방문 2시간 전부터 예약금이 늘어나는 인원 변경 차단(인원 상한 + 안내, `422 DEPOSIT_REQUEST_TOO_LATE`, Step 1 마감 안내에 예외 추가), 신규 지점 배지 `✨ Recently Opened`(이모지 문자), 프로모션 문구 앞 `🎁 Promo` 배지(신규는 웜 샌드 필, 프로모션은 복숭아색 배지, 배지 높이 같음), 진행 단계 표시기 현재 단계 색 샌드 바탕 `#ECDFCC`(테두리 없음) + 브라운 숫자 `#6E4B2A`, 완료 단계 연한 웜 그레이 `#A8A29E` 흰 체크. 영업시간 범위 대시 앞뒤 띄어쓰기, Step 1 지점 카드 제목 끝 " Branch" 생략, Step 2 선택한 날짜 칩·시간 버튼 샌드 바탕(현재 단계와 같은 선택 색). 정책: api [payment-and-deposit-policy.md](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/docs/policies/payment-and-deposit-policy.md) 3.6절
- [x] 결제사 중립 경로 전환(앱 버전 1.0.3, 결정 2026.12.18, dev·운영 반영 2026.12.18, API 1.4.0 과 함께 릴리스 1, #123): 가승인 확정 `POST /public/reservations/:code/paypal/authorize` → `.../payment/authorize`, 재가승인 `POST /public/manage/:token/paypal/authorize-additional` → `.../payment/authorize-additional`(예전 경로는 API 릴리스 2까지 별칭), API 타입 재생성, 공용 내부 이름 `authorizeDeposit`·`Step4Deposit`·`paymentFormLoadFailed`·`paymentFormRetry`, E2E 모의 경로 교체.
- [x] API 1.4.2 타입 맞춤(앱 버전 1.0.4, dev·운영 반영 2026.12.18, #126): API 1.4.1 에서 예전 `/paypal/authorize*` 별칭·옛 필드가 없어져 `src/api/schema.d.ts` 를 api `dev` 기준으로 재생성(`api:check` 통과), 동작 변화 없음

## QA — 실제 스택 Live E2E (2026.12.05)

스위트: `tests/e2e-live/` · `playwright.live.config.ts` · `pnpm test:e2e:live` (CI 제외, 준비 방법은 README "테스트"). 로컬 api(`origin/dev` `fd83542`, `FakePaymentAdapter`·Turnstile 우회·`EMAIL_DRY_RUN`)에 목 없이 연결, 모바일·데스크톱 chromium 22건 통과.

| 시나리오 | 로컬 결과 | 비고 |
|---|---|---|
| 지점 목록(온라인 3곳 선택 가능, `myeongdong-main` 워크인 `Not Available` 비활성) | 통과 | |
| 8인 이하 예약 → 확정 → `/manage/find` 조회 → 새 컨텍스트 `/r/:token` 직접 진입 | 통과 | |
| 고객 변경(날짜·슬롯·인원·요청사항), 기존 슬롯 반환 확인 | 통과 | `BOOKING_MODIFIED` 메일 로그 |
| 고객 이메일 수정 → 토큰 회전(기존 링크 무효 화면) | 통과 | 새 주소로 `BOOKING_CONFIRMED` |
| 고객 취소(예약금 없음) | 통과 | |
| 9인+ 스텁 가승인 → 예약금 영역 → 증원(10→22) 재가승인 모달(스텁) → `$200` | 통과 | |
| 예약금 취소 `D+5` 0%(Void, 원·추가 홀드 모두 `VOIDED`) / `D+2` 50% / `D+1` 100% | 통과 | DB `reservation_payments`·`outbox_jobs` 확인 |
| Step 3 제출 중 슬롯 마감 → `SLOT_FULL` → Step 2 슬롯 재조회 | 수정 후 통과 | 버그 #18 (캐시가 마감 슬롯을 계속 선택 가능으로 표시) |
| 중복 활성 예약(ko) → 안내 모달, ESC 닫기, 조회 링크 | 통과 | |
| 신규 예약 마감(6시간): UI 슬롯 비활성 + API `409 CUTOFF_EXCEEDED` | 통과 | 오늘 남은 슬롯 없으면 skip |
| 무효 관리 토큰 → 무효 링크 화면 → 예약 조회 | 통과 | |
| 조회 오입력 중립 오류, 같은 예약번호 6번째 `429` | 통과 | |
| ko/en 전환, 이메일 수정·취소 모달 ESC + 포커스 복귀 | 통과 | |
| 9인+ 날짜 연기 재가승인(`DATE_EXPIRY`) | 미검증 | 가짜 홀드 29일 > 사전예약 기본 21일이라 로컬에서 만들 수 없음(목 E2E로만 검증) |
| PayPal Sandbox 실제 카드 입력(신규·재가승인) | 사용자 확인 필요 | 실제 카드 제외 범위 |

## 6. 전환

- [x] prod Pages 배포, `booking.` CNAME *(첫 운영 릴리스 #37 2026.12.07, 최신 #114·#115(1.0.0, 2026.12.17, v0.13.0 포함) — `booking.` CNAME·응답 200 확인 2026.12.15)*
- [x] 공식 사이트(Squarespace) 예약 진입점을 기존 Elfsight 페이지에서 새 예약 사이트로 전환 — 2026.12.16 데스크톱 내비게이션·모바일 메뉴 `Reservations` → `https://booking.wangbijib-restaurant.com`, 2026.12.17 홈페이지 본문 `BOOK NOW`/`Book Now` 버튼 4개 교체(사용자 변경, 공개 HTML 확인 — 홈페이지 예약 링크 7개 모두 `booking.`, `/reservations` 링크 없음)·`/reservations` → `booking.` 301 URL 매핑 적용(`curl -sI` 로 `301` 확인) (booking-spec 1.2절·7절 대체 매핑표, 절차는 api setup-checklist 3절 "Squarespace 전환")
- [ ] Google 비즈니스 프로필 예약 링크를 `booking.` 으로 교체, Elfsight 위젯 구독 해지(전환 안정화 후, 아직 유지) — Google 비즈니스 프로필: 변경 안내 공지 완료(2026.12.18), 반영 확인 대기. Elfsight: 2026.12 말까지 지켜본 뒤 해지 예정(사용자 결정 2026.12.18)
- [x] 시간대·관리 화면 안내 피드백(2026.12.06): 시각 뒤 `KST` 전부 제거 + 모든 화면 상단 "한국 표준시(서울) 기준 · 현재 HH:mm" 안내(Step 2 개별 시계 제거), 단체 D-2 날짜 변경 불가 안내 간결화(제목 + 한 줄, 주황 상자), 지점 변경 안내를 일반·단체 공통 파란 상자로 강조(위약금 구간은 이메일 문의 줄 추가) — 5개 언어
- [x] 시각 표기 12시간제 통일(`dev` 배포): 상단 시계에 날짜 추가("현재 시각 12월 7일 (월) 2:37 AM"), 영업시간·브레이크·슬롯·시간대 제목·하단 요약 바·확정·예약 관리·마감 안내·점심/저녁 탭을 언어 무관 `h:mm AM/PM`(`formatTime12`)로 — API·저장은 24시간 그대로. 날짜는 월 이름 표기(`formatDateLabel`, en `Wed, Dec 9` / ko `12월 9일 (수)`, 날짜 칩 요일·일 아래 월 이름만(`Dec`), 예약 관리 날짜 입력칸 아래 표시). 지점 변경 안내 문구 "예약 지점은 변경할 수 없습니다. 이 예약을 취소한 뒤 새로 예약해 주세요."(5개 언어)
- [x] 공통 상태 화면 `StatusPage`(콘솔과 동일 디자인): 404·렌더링 오류·지점/관리 상세 첫 로딩 실패·새 버전(청크 로드 실패 1회 자동 새로고침), 다국어 `updateTitle`/`updateBody`, e2e 404 (2026.12.06, booking #34 dev·prod 배포)
- [x] 개인정보 보관 기간 1년 → 3년 통일(booking 1.2.1, 2026.12.31, 사용자 결정): 약관 전문 보기의 개인정보 비식별화 시점을 방문일 1년 후에서 3년 후로 변경(5개 언어). 동의 약관 버전 `POLICY_VERSION` `2026-12-v3` → `2026-12-v4`
- [x] 결제 기록 5년 보관 항목에 결제자 이름·이메일 추가(booking 1.2.2, 2027.01.02, 사용자 결정): 약관 전문 보기의 결제 기록 5년 보관 항목에 결제자 이름·이메일을 추가(5개 언어). 동의 약관 버전 `POLICY_VERSION` `2026-12-v4` → `2027-01-v5`
