# Wangbijib RMS Booking

**문서버전:** Draft 0.19  
**최근작성일:** 2026.12.26 16:47:51
**전체 프로젝트 개요:** [wangbijib-rms-api/README.md](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/README.md)

왕비집(Wangbijib) 및 한식 왕비집(Hansik Wangbijib) **해외(외국인) 고객** 을 위한 온라인 예약 웹 애플리케이션입니다. *(국내 고객은 캐치테이블·네이버예약 별도 운영)* 기존 Elfsight 예약 위젯을 대체하며, Cloudflare Pages(`https://booking.wangbijib-restaurant.com`)에 배포됩니다.

## 주요 기능

- **실시간 온라인 예약:** 지점별 예약 모드(`bookingMode`: `ONLINE` / `WALK_IN_ONLY`)·요일 운영시간·브레이크타임(`branch_operating_hours`)·한국 공휴일(지점 설정 시 일요일 운영시간 적용, 날짜 선택기 `Public holiday` 라벨)·일자별 슬롯 오버라이드(`slot_overrides`)·최대 인원(1~79인, 최대 `maxAdvanceDays`일 전 — 기본 21일, 최대 30일, PayPal 사용 중에는 21일 이하, 신규 예약 방문 **6시간 전** 마감 — 예약 마감·변경 마감·취소 마감·사전 예약 최대일은 전 지점 공통 설정(콘솔 관리자), 고객 문구는 서버 값을 그대로 표시) 및 **10분 단위** **Lunch (~4:50 PM) / Dinner (5:00 PM~)** 2개 탭 슬롯(기본 슬롯당 1팀) 실시간 조회
- **예약금 가승인 (기본 5인 이상):** 인원 구간별 예약금(기본 5~8인 `$50`, 9~19인 `$100`, …, 70~79인 `$700`)을 같은 흐름으로 받는다. 구간 표 전체는 콘솔 `ADMIN` 이 정하는 전 지점 공통 설정이고, 어느 구간에도 들지 않는 인원은 예약금 없음(결정 2026.12.26). 구간·금액은 booking 에 박아 두지 않고 서버 값(`depositAmountUsd`, 공개 예약 정책 `depositTiers`)을 쓴다. PayPal·Stripe 중 콘솔에서 켠 한 곳(운영은 Stripe)으로 인라인 카드 가승인(`AUTHORIZE`, `depositAmountUsd` 기준, 10분 결제 TTL, Step 4 남은 시간 카운트다운). 결제사 SDK(PayPal JS SDK / Stripe.js)는 Step 4 진입 시에만 지연 로딩한다. Stripe 는 방문이 3일 전보다 멀면 카드만 등록(`confirmSetup`)하고 방문 3일 전에 서버가 가승인한다. 공통 결제사 어댑터 인터페이스는 구현 예정(현재 Step 4·재가승인 화면에서 결제사별 분기)
- **비회원 고객 예약 관리:** 확인 이메일 전용 보안 링크(`/r/:token`)로 예약 조회 및 고객 직접 **변경(방문 30분 전 마감, 일시 변경 대상 슬롯은 신규 6시간 전 기준 적용)** · **취소(방문 1분 전 마감)** ·고객 이메일 주소 수정(방문 시각 전까지, 30분 변경 마감과 별도), 예약금 예약의 인원 증가 또는 예약금 유효기간을 넘는 날짜 연기 시 인라인 카드 재승인(`AdditionalDepositModal`, 재승인 1회로 함께 처리), 예약 조회(`/manage/find`: 예약번호 + 이메일 또는 전화번호로 즉시 조회, 이메일만 입력 시 예약 목록·기존 관리 링크 메일 발송), 고객당 방문 예정 예약 1건 제한(`409 ACTIVE_RESERVATION_EXISTS`). 예약자 이름은 영문만 입력(영문·공백·`.`·`-`·`'`), 이름·전화번호·지점은 고객 변경 불가(지점 변경은 취소 후 재예약)
- **다국어 · 글로벌 입력 보조 · 한국 표준시(KST):** 통합 JSONB 지점 다국어(`nameI18n`, `descriptionI18n`, `promoTextI18n`) 및 화면 5개 언어 지원(영어 기본, 한국어·일본어·중국어 간체·번체, `en` 폴백), Damerau-Levenshtein 기반 글로벌·아시아 15개 도메인 이메일 오타 감지, 전 구간 `Asia/Seoul (KST)` 기준 계산 및 모든 화면 상단 한국 표준시 안내·현재 서울 시각 표시

## 기술 스택

- **Frontend:** React + TypeScript + Vite + Tailwind CSS
- **Hosting:** Cloudflare Pages (`booking.wangbijib-restaurant.com`)
- **API 연동:** `wangbijib-rms-api` (`https://api.wangbijib-restaurant.com/api/v1`, `wangbijib-rms-api`에 커밋된 `openapi.json` 스냅샷 기반 타입 생성, 드리프트 검증은 `pnpm api:check`(로컬, CI `check` 잡은 api 저장소 `dev` 브랜치 `openapi.json` raw URL 기준) — 운영 서버 `/openapi.json`은 비활성화)

## 테스트

- `pnpm test` (Vitest 단위), `pnpm test:e2e` (Playwright, API는 `page.route` 목 — CI에서 실행)
- **Live E2E (실제 스택, `pnpm test:e2e:live`):** `tests/e2e-live/` + `playwright.live.config.ts`. 목 없이 로컬 API·DB·booking dev 서버에 붙어 예약 생성·조회·변경·이메일 수정·취소, 9인+ 스텁 가승인·재가승인·위약금 3구간 취소, 오류(슬롯 마감·중복 예약·마감 시간·무효 링크·`429`), ko/en, ESC를 모바일·데스크톱으로 검증한다. CI 대상이 아니다.
  - 준비: api `.env`에 `APP_ENV=local`, `TURNSTILE_SECRET_KEY`·PayPal 키 비움(우회 토큰·`FakePaymentAdapter`), `EMAIL_DRY_RUN=true`, **`TRUST_PROXY=true`** → `pnpm db:up && pnpm db:migrate && pnpm db:seed && pnpm dev`. booking `.env`는 `.env.example` 그대로(`VITE_API_BASE_URL=http://localhost:3000/api/v1`, Turnstile·PayPal 키 비움) → `pnpm dev`(5174).
  - API는 IP 기준 Rate Limit이 있어 스위트가 브라우저 컨텍스트마다 API 요청에 임의의 `X-Forwarded-For`를 붙인다(응답은 건드리지 않는 통과 라우트). 그래서 API를 `TRUST_PROXY=true`로 띄워야 한다(로컬 전용, 운영·dev 서버 설정과 무관).
  - 환경변수: `LIVE_BOOKING_URL`(기본 `http://localhost:5174`), `LIVE_API_URL`(기본 `http://localhost:3000`). 고유 이메일 `qa+<run>-<n>@example.com`·임의 전화번호·KST 기준 날짜를 쓰고, `myeongdong-central`·`hansik-central`·`myeongdong-yukho` 지점만 예약한다(console 실제 스택 스위트가 나머지 지점 설정을 바꾼다).
  - 시간 의존: 신규 예약 마감(6시간) 테스트는 오늘 남은 슬롯이 없으면 skip 된다. 9인+ `D-1`·`D-2` 위약금 테스트는 내일·모레 빈 슬롯이 필요하다.

## 관련 문서

- [고객 예약 및 서비스 정책서 (booking-policy.md)](docs/policies/booking-policy.md)
- [고객 예약 프론트엔드 설계서 (booking-spec.md)](docs/booking-spec.md)
- [변경 이력 (CHANGELOG.md)](docs/CHANGELOG.md)
- [개발 진행 체크리스트 (dev-checklist.md)](docs/checklists/dev-checklist.md)
- [전체 프로젝트 개요 (wangbijib-rms-api)](https://github.com/DongWon-Sehr/wangbijib-rms-api)
- [관리자 대시보드 (wangbijib-rms-console)](https://github.com/DongWon-Sehr/wangbijib-rms-console)
