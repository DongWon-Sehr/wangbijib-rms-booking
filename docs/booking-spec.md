# Wangbijib RMS Booking — 고객 예약 프론트엔드 설계서

**프로젝트명:** wangbijib-rms-booking  
**문서 유형:** 프론트엔드 화면·UX 상세설계  
**버전:** Draft 0.3  
**최근작성일:** 2026.11.30 15:51:30  
**상위 문서:** [wangbijib-rms-api/README.md](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/README.md)

---

## 1. 서비스 개요 및 진입 구조

### 1.1 목적 및 범위
`wangbijib-rms-booking`은 Wangbijib 및 Hansik Wangbijib 9개 지점의 해외·국내 고객을 위한 자체 온라인 예약 웹 애플리케이션이다. 기존 Squarespace 내 Elfsight 예약 위젯과 `CustomJs.js` 패치 스크립트를 완전히 대체하고, **신규 예약 접수 → 9인 이상 단체 보증금 카드 가승인 → 비회원 예약 조회·변경·취소**까지 일관된 웹 경험을 제공한다.

> **현황 조사 근거:** Playwright로 실제 운영 페이지(`https://www.wangbijib-restaurant.com/reservations`)의 렌더링된 Elfsight 위젯 DOM(Step 1 지점 목록·주소·배지·프로모션·비활성 본점, Step 2 종로점 캘린더·Morning/Afternoon/Evening 슬롯·Break Time, Step 3 입력 폼·라벨·10분 지각 취소 동의 체크박스)을 직접 실사(최종 제출 버튼 미클릭)하고, `wangbijib-rms-admin/widget/elfsight/CustomJs.js`(671줄), `wangbijib-rms-admin/README.md`, `wangbijib-rms-api` 설계 문서(`README.md`, `data-model.md`, `reservation-api.md`, `infrastructure.md`)를 교차 반영했다.

### 1.2 Squarespace 진입 및 딥링크 구조
- **전용 도메인 이동 (확정):** Squarespace 홈페이지(`https://www.wangbijib-restaurant.com/`, 상단 메뉴: `Menu`, `Branches`, `Reservations`)의 `Reservations` 메뉴 및 지점별 예약 버튼 클릭 시 `https://booking.wangbijib-restaurant.com`으로 이동한다.
  - 이중 `iframe`(Squarespace → Booking → PayPal JS SDK / 3DS) 중첩 시 브라우저 보안 정책으로 결제창이 차단되고 모바일 스크롤·키보드 이슈가 발생하므로 독립 페이지를 표준으로 한다.
- **URL 딥링크 파라미터:**
  - `?store=<slug>`: 유효한 활성 지점 `slug`(예: `?store=myeongdong-central`)가 전달되면 Step 1에서 해당 지점을 사전 선택하고 바로 Step 2(날짜·시간·인원)로 진입한다. 비활성 지점(`myeongdong-main`)이나 유효하지 않은 `slug`는 Step 1에 머무르며 안내 배너를 노출한다.
  - `?lang=<locale>`: 지원 언어(`en`, `ko`, `ja`, `zh`)를 즉시 적용하고 `localStorage`에 저장한다.
- **브랜드 통일성 & 모바일 우선(Mobile-First):**
  - 상단 브랜드 헤더에 Wangbijib 로고, 언어 전환 드롭다운, `Manage Booking`(`/manage/find`) 링크, `Official Site`(`https://www.wangbijib-restaurant.com/`) 복귀 링크를 배치해 도메인 전환 위화감을 최소화한다.
  - 해외 여행객 대다수가 모바일 브라우저·인앱 브라우저로 접속하므로 360px~430px 뷰포트를 기본 레이아웃으로 설계하고, 데스크톱에서는 중앙 정렬 컨테이너(`max-w-2xl` / Step 1 카드 그리드 `max-w-4xl`)로 확장한다.

---

## 2. 라우팅 및 페이지 구조

Cloudflare Pages 정적 SPA로 배포하며, 모든 경로에서 `index.html`을 반환하도록 `public/_redirects`를 포함한다.

```text
# public/_redirects
/* /index.html 200
```

| 경로 | 페이지 | 접근 조건 | 주요 역할 |
|---|---|---|---|
| `/` | 신규 예약 위저드 | 공개 (`?store=`, `?lang=`) | Step 1(지점) → Step 2(일시·인원) → Step 3(정보) → Step 4(9인+ 결제) |
| `/confirmed/:code` | 예약 확정 완료 | 완료 직후 세션 상태 또는 제한 안내 | 예약번호, KST 일시, 지점 지도, 관리 링크 메일 확인 안내 |
| `/r/:token` | 비회원 예약 관리 | 이메일 전용 관리 토큰 (`GET /public/manage/:token`) | 예약 상세 조회, 마감시간 내 변경·취소, 보증금 상태 확인 |
| `/manage/find` | 관리 링크 찾기 | 공개 (Turnstile 보호) | 링크 분실 시 예약번호 + 이메일로 Magic Link 재발송 |
| `*` | 404 / 만료 링크 | 공개 | 잘못된 경로 안내 및 새 예약(`/`) · 링크 찾기(`/manage/find`) 이동 |

> **보안 원칙:** `/confirmed/:code`는 예약번호만으로 타인의 개인정보를 조회할 수 없도록 별도 조회 API를 두지 않는다. 예약 완료 직후 브라우저 `sessionStorage`에 저장된 요약 정보만 표시하며, 새 탭/만료 세션으로 직접 진입 시 "확인 이메일에서 예약 상세와 관리 링크를 확인해 주세요" 안내와 `/manage/find` 버튼을 노출한다.

---

## 3. 단계별 예약 플로우

상단에 진행 단계 표시기(Stepper)를 고정 노출하며, 1~8인은 4단계(Step 1→2→3→5), 9인 이상은 5단계(Step 1→2→3→4→5)로 자동 분기한다.

### Step 1: 지점 선택

`GET /api/v1/public/branches` 응답을 기반으로 9개 지점 카드를 렌더링한다.

#### 지점별 표시 순서 및 규칙 (라이브 DOM 실사 + `CustomJs.js` + `data-model.md` 반영)

| 순서 | 지점명 (`name.en`) | `slug` | 실제 주소 (라이브 DOM 기준) | `maxPax` | 상태 / 배지·프로모션 | 시간 규칙 요약 (서버 평가) |
|---:|---|---|---|---:|---|---|
| 1 | Wangbijib Myeongdong Central Branch | `myeongdong-central` | 2nd Floor, 45 Myeongdong 8na-gil, Jung District, Seoul | 38 | `🧀 Free Grilling Cheese on BBQ meat orders` | 없음 |
| 2 | Hansik Wangbijib Central Branch | `hansik-central` | B1 Floor, 45 Myeongdong 8na-gil, Jung District, Seoul | 46 | `✨ Newly Opened` + `🧀 Free Grilling Cheese on BBQ meat orders` | 없음 |
| 3 | Wangbijib Myeongdong Yukho Branch | `myeongdong-yukho` | 64 Namdaemun-ro, Jung District, Seoul | 50 | 활성 | 없음 |
| 4 | Hansik Wangbijib Euljiro Branch | `hansik-euljiro` | 21 Myeongdong 7-gil, Jung District, Seoul | 60 | 활성 | 없음 |
| 5 | Wangbijib Jongno Branch | `jongno` | 24 Samil-daero 15-gil, Jongno District, Seoul | 64 | 활성 | 평일 `14:00~16:59` Break Time / 주말·공휴일 `00:00~16:59` 숨김 |
| 6 | Wangbijib City Hall Branch | `city-hall` | 45 Mugyo-dong, Jung District, Seoul | 75 | 활성 | 전요일 `14:00~16:59` Break Time |
| 7 | Wangbijib Myeongdong 2nd Branch | `myeongdong-2nd` | 13 Myeongdong 9-gil, Jung District, Seoul | 40 | 활성 | 없음 |
| 8 | Hansik Wangbijib Myeongdong Branch | `hansik-myeongdong` | 15 Myeongdong 6-gil, Jung District, Seoul | 20 | 활성 | 없음 |
| 9 | Wangbijib Myeongdong Main Store Branch | `myeongdong-main` | 26 Myeongdong 8ga-gil, Jung District, Seoul | 0 | **비활성 (`Not Available`)** — 워크인 전용 안내 | 온라인 예약 미지원 |

#### 카드 UI 및 공통 안내 구성
- **배지 & 프로모션:** `isNew`(또는 지점 메타 배지)가 있으면 제목 상단에 `✨ Newly Opened` 필 배지, `promoText`가 있으면 지점명 바로 아래에 주황 강조 줄(`#c2410c`, `🧀 Free Grilling Cheese on BBQ meat orders`)을 노출한다.
- **지점 정보:** 다국어 지점명, 주소, `View on Google Maps` 외부 링크(`target="_blank" rel="noopener noreferrer"`), 1팀 최대 예약 인원(`Up to {maxPax} guests`), 지점 설명(접힘 없이 기본 전체 표시, 줄바꿈·강조 네이티브 렌더링).
- **비활성 지점 처리:** `enabled === false` 또는 `maxPax === 0`인 본점(`myeongdong-main`)은 실제 운영 문구(`Main Store currently accepts walk-in guests only and does not take reservations.`)를 표시하고 버튼을 `Not Available` 비활성 상태로 둔다.
- **매장 공통 안내 블록 (기존 `Wangbijib 왕비집 王妃家` About 문구 계승):** 예약 가능 슬롯이 없더라도 워크인(Walk-in) 방문이 가능하며, 당일 예약은 지점별 마감 정책(`cutoffMinutes`, 기존 운영 기준 당일 6시간 전 등)에 따라 제한됨을 상단 또는 하단 안내 카드로 제공한다.

---

### Step 2: 날짜 · 시간 · 인원 선택

선택한 지점 요약 바(지점 변경 버튼 포함) 아래에 **인원 → 날짜 → 시간 슬롯** 순으로 배치한다.

#### 1) 인원(`pax`) 선택
- 빠른 선택 버튼(`1`~`8`) + 스테퍼/직접 입력(`1` ~ `min(branch.maxPax, 79)`).
- 지점 `maxPax` 초과 또는 `<= 0` / 비정수 입력 시 즉시 인라인 에러를 표시하고 다음 단계 버튼을 비활성화한다.
  - 예: `Maximum capacity exceeded (Max {maxPax} guests for this branch).`
- **9인 이상 선택 시 즉시 안내 배너 노출:**
  - `GET /api/v1/public/branches/:slug/availability` 응답의 `depositRequired`, `depositAmountUsd`를 기반으로 산출 금액을 즉시 표시한다.
  - 차등 보증금 기준: `9~19인 $100 USD`, `20~79인 $100 + ceil((pax - 19) / 10) * $100` (20~29인 `$200`, …, 70~79인 `$700`).
  - 안내 문구: "9인 이상 단체 예약은 노쇼 방지를 위해 `${amount} USD` 카드 가승인(Authorization Hold)이 필요합니다. 정상 방문 시 자동 해제되며 실제 청구되지 않습니다."

#### 2) 날짜(`reservedDate`) 선택
- 모든 날짜 계산은 **KST(`Asia/Seoul`)** 기준 오늘(`todayKST`)부터 선택 가능하며 과거 날짜는 비활성화한다.
- 상단에 `All dates and times are in Korea Standard Time (KST, UTC+9)` 안내를 고정 노출한다.
- 날짜 또는 인원이 변경될 때마다 `GET /api/v1/public/branches/:slug/availability?date=YYYY-MM-DD&pax=N`을 호출한다(TanStack Query 캐싱 + `keepPreviousData`로 깜빡임 방지).

#### 3) 시간 슬롯(`slotTime`) 선택
백엔드가 `slot_masters`, `slot_defaults`, `slot_overrides`, `public_holidays`, `branches.time_rules`, `cutoff_minutes`, 현재 점유 팀 수를 모두 평가한 `slots[]` 결과를 **Morning(`~11:59`) / Afternoon(`12:00~16:59`) / Evening(`17:00~`)** 3개 그룹으로 나누어 렌더링한다(빈 그룹은 숨김).

- 기존 Elfsight는 서비스 길이(`30 minutes`) 제약으로 `11:30 AM - 12:00 PM`처럼 종료 시각을 표시해 혼동을 유발했으나, 신규 UI에서는 **방문 시작 시각(`11:30`, `18:30`)만 단독 표기**해 불필요한 종료 시각 해명 문구를 제거한다.

| `slots[].status` | UI 표시 및 동작 |
|---|---|
| `AVAILABLE` | 선택 가능 버튼 (`11:30`, `18:30` 등 24시간제 또는 로케일별 12/24h 병기). `remainingTeams <= 2`이면 `Only {N} left` 소형 뱃지 노출 |
| `BREAK_TIME` | 비활성 버튼(`opacity-50`, 클릭 불가) + 하단 빨간 라벨 `(Break Time)` |
| `FULL` | 비활성 버튼 + `Sold Out` 라벨 |
| `CLOSED` | 목록에서 숨김 처리 (종로점 주말·공휴일 `00:00~16:59` `hide` 규칙 및 마감 경과 슬롯 포함) |

- 해당 날짜에 `AVAILABLE` 슬롯이 0개이면 "선택한 날짜에 예약 가능한 시간대가 없습니다. 다른 날짜 또는 인근 지점을 선택해 주세요." 빈 상태 UI를 노출한다.
- 공휴일(`isHoliday === true`)인 경우 종로점 등에서 주말 운영 시간이 적용됨을 소형 안내 뱃지로 알린다.

---

### Step 3: 고객 정보 입력 & 확인

선택 요약 카드(지점, KST 날짜·시간, 인원, 9인 이상 시 예상 보증금) 아래에 최소 개인정보 폼을 배치한다.

#### 입력 필드 및 검증 (기존 Elfsight 폼 실사 반영)
> 기존 Elfsight 폼에서는 `Number of Guest (Pax) *`가 Step 3 하단에 자유 텍스트로 있어 전화번호 오입력(`Do not enter phone number` 경고 필요)과 제출 직전 9인+ 보증금 모달 이탈이 발생했다. 신규 시스템에서는 인원 선택을 Step 2의 숫자 스테퍼로 앞당기고, Step 3에서는 고객 정보와 정책 동의에 집중한다.

| 필드 | 필수 | 검증 및 UX 규칙 |
|---|---|---|
| 이름 (`guestName`) | 필수 | 앞뒤 공백 제거 후 1~100자, `placeholder: "English Name"` (해외 고객 대상 영문 성명 안내 계승) |
| 이메일 (`guestEmail`) | 필수 | RFC 기본 형식 검증 + **도메인 오타 경고**(예: `gmial.com`→`gmail.com`, `gamil.com`→`gmail.com`, `naver.con`→`naver.com`, `icloud.con`→`icloud.com`, `outlok.com`→`outlook.com`, `yaho.com`→`yahoo.com`). 오타 의심 시 "Did you mean `user@gmail.com`?" 원클릭 교정 버튼 노출(제출 자체는 차단하지 않음) |
| 전화번호 (`guestPhone`) | 필수 | 국가코드 선택기(`+82`, `+1`, `+81`, `+86`, `+65` 등) + 숫자 입력, 안내문(`Your mobile phone number with country code.`), E.164 정규화 저장. 기존 Elfsight 마스크 번역 깨짐 문제 원천 차단 |
| 요청사항 (`notes`) | 선택 | 최대 500자, 알레르기·유아의자·좌석 요청 안내 placeholder |
| **10분 지각 취소 및 예약 정책 동의** | 필수 | 기존 운영 체크박스 계승: *"I understand that I have to arrive within 10 minutes of my reserved start time, and that arriving later may result in cancellation of my reservation."* + 변경·취소 마감(`cutoffMinutes`) 및 개인정보 최소 수집·보관(방문/취소 후 1년 마스킹) 동의. 9인 이상일 때 보증금 가승인·노쇼 매입 약관 항목 추가 체크 |
| 봇 검증 (`turnstileToken`) | 필수 | Cloudflare Turnstile 위젯 (`@marsidev/react-turnstile`), 토큰 만료/오류 시 자동 리셋 |

#### 제출 동작 (`POST /api/v1/public/reservations`)
- 버튼 문구: 1~8인은 `Confirm Reservation`, 9인 이상은 `Continue to Deposit Hold ($XXX USD)`.
- **1~8인 (`status === "CONFIRMED"`):** 완료 요약을 `sessionStorage`에 저장하고 `/confirmed/:code`로 이동한다.
- **9인 이상 (`status === "PENDING_PAYMENT"`):** 응답의 `reservationCode`, `paymentExpiresAt`, `paypal.orderId`, `depositAmountUsd`를 상태에 보관하고 **Step 4**로 전환한다.
- **주요 에러 처리:**
  - `409 SLOT_FULL` / `409 BRANCH_CLOSED`: 알림 배너 표시 후 Step 2로 복귀해 해당 날짜 슬롯 재조회.
  - `400 TURNSTILE_FAILED`: Turnstile 위젯 리셋 및 재시도 안내.
  - `429 RATE_LIMITED`: 잠시 후 재시도 안내.

---

### Step 4 (9인 이상 조건부): PayPal JS SDK 인라인 카드 가승인 폼

9인 이상 단체 예약(`PENDING_PAYMENT`)에서만 진입한다.

#### 화면 구성
1. **15분 홀드 카운트다운 타이머:** `paymentExpiresAt` 기준 남은 시간(`MM:SS`)을 상단 배너에 표시한다. `00:00` 도달 시 카드 폼을 잠그고 "결제 대기 시간(15분)이 만료되어 임시 확보된 좌석이 해제되었습니다." 안내와 함께 Step 2 재예약 버튼을 제공한다.
2. **보증금 요약 및 정책 안내:**
   - 금액: `${depositAmountUsd}.00 USD` (Authorization Hold — Not Charged Now)
   - "정상 방문 완료 시 매장에서 가승인을 즉시 해제(`Void`)하며 결제 수수료는 발생하지 않습니다. 무단 노쇼 시에만 보증금이 청구(`Capture`)됩니다."
3. **PayPal JS SDK 인라인 임베드:**
   - `@paypal/react-paypal-js`를 `intent: "authorize"`, `currency: "USD"`, `clientId: VITE_PAYPAL_CLIENT_ID`로 로드한다.
   - `Debit or Credit Card` 게스트 결제(PayPal 회원가입 불필요, Visa/Master 등 해외 발급 카드 지원)를 인라인으로 노출한다.
   - `createOrder`: Step 3에서 백엔드가 생성한 `paypal.orderId`를 그대로 반환한다(프론트엔드에서 금액 임의 생성 금지).
   - `onApprove`: `POST /api/v1/public/reservations/:code/paypal/authorize`에 `{ orderId }`를 전달 → `200 OK` (`status: "CONFIRMED"`, `depositStatus: "AUTHORIZED"`) 수신 시 `/confirmed/:code`로 이동한다.
4. **예외·제약 안내 블록:**
   - **29일 유효기간 / 30일 이상 장기예약 안내:** 선택 방문일이 오늘(KST)로부터 **30일 이상** 남은 경우 경고 배너를 노출한다 — "PayPal 카드 가승인은 최대 29일간 유지됩니다(최초 3일 자금 보증). 방문일이 30일 이상 남은 예약은 방문 전 재승인 안내 메일이 발송될 수 있습니다."
   - **국내 고객 단체예약 분기 안내:** 한국 PayPal Business 계정의 국내-국내 거래 제한으로 한국 발급 카드는 승인이 거절될 수 있다. `ko` 로케일 또는 하단 접이식 안내(`Using a Korean-issued card?`)를 통해 국내 고객용 계좌이체·매장 문의(`wangbijib@gmail.com`) 분기 안내를 제공한다.
5. **에러 처리:**
   - `409 PAYMENT_TTL_EXPIRED`: 만료 모달 → Step 2 재예약 유도.
   - `422 PAYMENT_AUTHORIZATION_FAILED`: 카드 승인 거절 안내 + 다른 카드 재시도(남은 TTL 내) 또는 국내 카드 대안 안내.

---

### Step 5: 예약 확정 화면 (`/confirmed/:code`)

- **헤더:** 체크 아이콘 + `Reservation Confirmed` + 예약번호(`reservationCode`, 원클릭 복사 버튼).
- **예약 상세 카드:** 지점명, 주소 + `Google Maps` 링크, 방문 일시(`YYYY-MM-DD HH:mm KST`), 인원, 예약자명·이메일·연락처, 요청사항.
- **단체 보증금 카드 (9인 이상):** `${depositAmountUsd} USD — Authorization Hold Active` + "방문 시 자동 해제(Void) / 마감 전 취소 시 자동 해제" 안내.
- **관리 링크 이메일 안내:** "`{guestEmail}`로 예약 확인 메일(`noreply@wangbijib-restaurant.com`)을 발송했습니다. 메일 내 **Manage Reservation** 링크를 통해 회원가입 없이 예약을 조회·변경·취소할 수 있습니다. 메일이 보이지 않으면 스팸함을 확인해 주세요."
- **하단 액션:** 캘린더 추가(`.ics` 파일 다운로드, `TZID=Asia/Seoul`), `Make Another Reservation`(`/`), `Back to Official Website`.

---

## 4. 비회원 예약 조회·변경·취소 플로우

### 4.1 전용 관리 링크 조회 (`/r/:token`)
- 진입 시 `GET /api/v1/public/manage/:token` 호출.
- `404 INVALID_MANAGE_TOKEN`: "유효하지 않거나 만료된 링크입니다." 화면 + `/manage/find` 이동 버튼.
- **표시 항목:**
  - 예약 상태 배지 (`CONFIRMED` 초록, `VISITED` 파랑, `CANCELLED` 회색, `NO_SHOW` 빨강)
  - 보증금 상태 배지 (`AUTHORIZED` 주황 "Hold Active", `VOIDED` 회색 "Hold Released", `CAPTURED` 빨강 "Charged", `EXPIRED` 노랑)
  - 예약번호, 지점명·주소·구글맵 링크, 방문 일시(KST), 인원, 예약자 정보, 요청사항
  - 변경·취소 가능 마감 시각 안내 (`Modify or cancel available until {cutoffAt in KST}`)

### 4.2 셀프 예약 변경 (`PATCH /api/v1/public/manage/:token`)
- `canModify === true`인 `CONFIRMED` 예약에서만 `Modify Reservation` 버튼 활성화.
- 변경 모달/섹션에서 날짜·시간(해당 지점 `availability` 실시간 재조회)·인원(`1..maxPax`)·요청사항 수정 가능.
- **보증금 변동 분기:**
  - **구간 상승 (예: 8인→10인, 10인→20인):** 프론트엔드에서 사전 경고("보증금이 증가하는 변경은 기존 예약 취소 후 새 예약이 필요합니다")를 표시하며, 서버가 `409 DEPOSIT_REQUIRED`를 반환할 때도 동일 안내와 취소/재예약 동선을 제공한다.
  - **9인 이상 → 8인 이하 축소:** 저장 전 확인 모달에 "인원이 8인 이하로 변경되어 기존 `${depositAmountUsd} USD` 카드 가승인 홀드가 자동 해제(Void)됩니다."를 명시한다.
- 성공 시 갱신된 예약 상세를 즉시 반영하고 변경 확인 메일 발송 토스트를 표시한다.

### 4.3 셀프 예약 취소 (`POST /api/v1/public/manage/:token/cancel`)
- `canCancel === true`인 경우 `Cancel Reservation` 버튼 활성화.
- 취소 확인 모달: 선택 사유 입력(선택) + `depositStatus === "AUTHORIZED"`이면 **"취소 즉시 `${depositAmountUsd} USD` 카드 가승인 홀드가 자동 해제(Void)되며 수수료는 발생하지 않습니다."** 강조 안내.
- 성공 시 예약 상태를 `CANCELLED`, 보증금 상태를 `VOIDED`로 즉시 갱신한다.
- 마감 경과(`canModify === false` / `canCancel === false` 또는 `409 CUTOFF_EXCEEDED`): 버튼을 비활성화하고 "변경·취소 마감 시간이 지났습니다. 매장으로 직접 문의해 주세요 (`wangbijib@gmail.com`)." 문구를 표시한다.

### 4.4 관리 링크 분실 시 Magic Link 재발송 (`/manage/find`)
- 입력: 예약번호(`reservationCode`), 예약 시 이메일(`guestEmail`), Cloudflare Turnstile.
- `POST /api/v1/public/manage/resend-link` 호출.
- **계정 열거(Enumeration) 방지:** 일치 여부와 무관하게 서버 응답과 동일한 중립 완료 화면("일치하는 예약이 있으면 입력하신 이메일로 관리 링크를 발송했습니다.")을 표시한다.

---

## 5. 다국어(i18n) 및 타임존 정책

### 5.1 다국어(i18n) 설계
- **지원 단계:** 1차 `en`(기본값) + `ko` 완전 지원, 2차 `ja` · `zh`는 번역 JSON 추가만으로 확장 가능하도록 설계.
- **언어 결정 우선순위:**
  1. URL 쿼리 `?lang=en|ko|ja|zh`
  2. `localStorage.getItem('wbj_locale')`
  3. 브라우저 `navigator.language` 매핑 (`ko*`→`ko`, `ja*`→`ja`, `zh*`→`zh`, 그 외 `en`)
  4. 기본값 `en`
- **구조:** `react-i18next` 네임스페이스 분리 (`common`, `booking`, `manage`, `errors`).
- **API 연동:** 지점명·프로모션은 API의 다국어 필드(`name[locale] ?? name.en`)를 사용하고, `POST /public/reservations` 요청에 현재 `locale`을 전달해 확인·변경·취소 이메일 언어를 화면 언어와 일치시킨다.
- **브라우저 번역 충돌 해소:** 자체 React 상태 기반으로 동작하므로 기존 `CustomJs.js`처럼 DOM 텍스트 파싱을 보호하기 위해 `translate="no"`를 덕지덕지 붙일 필요가 없다.

### 5.2 타임존 정책 (`Asia/Seoul, KST`)
- 모든 예약 날짜(`reservedDate`), 시간 슬롯(`slotTime`), 마감 시각(`cutoffAt`)은 **항상 `Asia/Seoul (KST, UTC+9)` 기준**으로 계산·표시한다.
- 해외 고객의 브라우저 로컬 타임존(예: 미국 PST, 유럽 CET)으로 자동 변환하면 방문 날짜가 하루 어긋나는 치명적 혼동이 발생하므로, `Intl.DateTimeFormat(..., { timeZone: 'Asia/Seoul' })`으로 강제 고정한다.
- Step 2 캘린더 상단, Step 3 요약, Step 5 확정 화면, `/r/:token` 관리 화면에 `KST (Seoul Time, UTC+9)` 표기를 일관되게 노출한다.

---

## 6. 프론트엔드 기술 스택, 폴더 구조, API 계약 연동

### 6.1 기술 스택

| 영역 | 기술 | 선정 사유 |
|---|---|---|
| 프레임워크 / 번들러 | React 19 + TypeScript + Vite | 경량 SPA, Cloudflare Pages 빠른 빌드·배포 |
| 스타일링 | Tailwind CSS v4 | 모바일 우선 반응형, 브랜드 토큰 일관 관리 |
| 라우팅 | React Router v7 | 선언적 SPA 라우팅 (`/`, `/r/:token`, `/manage/find`, `/confirmed/:code`) |
| 서버 상태 관리 | TanStack Query v5 | 지점/실시간 슬롯 조회 캐싱·재시도·오류 처리 |
| 폼 / 검증 | React Hook Form + Zod | 클라이언트 입력 검증 및 에러 바인딩 |
| 다국어 | `i18next` + `react-i18next` | `en`/`ko` 기본, `ja`/`zh` 무중단 확장 |
| 결제 / 봇 방지 | `@paypal/react-paypal-js`, `@marsidev/react-turnstile` | 9인+ 인라인 카드 가승인, 예약/링크재발송 봇 차단 |
| API 계약 타입 | `openapi-typescript` + `openapi-fetch` | `wangbijib-rms-api` OpenAPI 3.1 스펙 단일 기준 동기화 |

### 6.2 환경변수 (Cloudflare Pages)
- `VITE_API_BASE_URL`: `https://api.wangbijib-restaurant.com`
- `VITE_PAYPAL_CLIENT_ID`: PayPal Business Client ID (Sandbox / Live 분리)
- `VITE_TURNSTILE_SITE_KEY`: Cloudflare Turnstile Site Key
- `VITE_OFFICIAL_SITE_URL`: `https://www.wangbijib-restaurant.com`

### 6.3 폴더 구조

```text
wangbijib-rms-booking/
├── public/
│   └── _redirects                  # Cloudflare Pages SPA fallback (/* /index.html 200)
├── src/
│   ├── api/
│   │   ├── schema.d.ts             # openapi-typescript 자동 생성 (직접 수정 금지)
│   │   ├── client.ts               # openapi-fetch 클라이언트 + 에러 정규화
│   │   └── queries.ts              # branches, availability, manage 쿼리 훅
│   ├── components/
│   │   ├── layout/                 # BrandHeader, Footer, Stepper
│   │   └── ui/                     # Button, Card, Modal, Badge, TimezoneNotice
│   ├── features/
│   │   ├── booking/                # Step1Branch, Step2DateTimePax, Step3GuestForm, Step4DepositPayPal, Step5Confirmed
│   │   └── manage/                 # ManageDetailPage, ModifyForm, CancelModal, FindLinkPage
│   ├── i18n/
│   │   ├── index.ts
│   │   └── locales/                # en/, ko/ (향후 ja/, zh/ 추가)
│   ├── utils/
│   │   ├── kst.ts                  # Asia/Seoul 포맷·오늘 날짜·30일 이상 장기예약 판별
│   │   ├── emailTypo.ts            # 대표 도메인 오타 감지·교정 제안
│   │   └── ics.ts                  # 캘린더(.ics) 생성
│   ├── App.tsx
│   └── main.tsx
└── docs/
    └── booking-spec.md
```

### 6.4 OpenAPI 계약 연동 워크플로우
- `wangbijib-rms-api`가 생성하는 `openapi.json`을 기준으로 `pnpm gen:api`(`openapi-typescript`)를 실행해 `src/api/schema.d.ts`를 갱신한다.
- 모든 공개 API 호출(`/public/branches`, `/public/branches/:slug/availability`, `/public/reservations`, `/public/reservations/:code/paypal/authorize`, `/public/manage/:token`, `/public/manage/:token/cancel`, `/public/manage/resend-link`)은 생성된 타입과 `reservation-api.md`의 표준 에러 코드(`SLOT_FULL`, `BRANCH_CLOSED`, `MAX_PAX_EXCEEDED`, `CUTOFF_EXCEEDED`, `DEPOSIT_REQUIRED`, `PAYMENT_TTL_EXPIRED`, `PAYMENT_AUTHORIZATION_FAILED`, `TURNSTILE_FAILED`, `INVALID_MANAGE_TOKEN`, `RATE_LIMITED`)를 1:1 매핑해 다국어 사용자 메시지로 변환한다.

### 6.5 공개 API 통신 보안 및 웹 표준 방어 정책

`wangbijib-rms-booking`은 브라우저에서 실행되는 비회원 공개 SPA이므로 클라이언트에 비밀 API 키나 OAuth 시크릿을 저장하지 않는다. 대신 엔드포인트 성격에 따라 아래 웹 표준 다계층 방어를 적용한다.

| 대상 구간 | 방어 방식 | 목적 / 구현 원칙 |
|---|---|---|
| **전 구간 공통** | HTTPS (TLS 1.3) + CORS 화이트리스트 | `Access-Control-Allow-Origin`을 운영 `https://booking.wangbijib-restaurant.com`(개발 `dev-booking.`)만 명시 허용 |
| **지점·슬롯 조회 (`GET /public/branches`, `availability`)** | IP 기반 Rate Limit | 과도한 크롤링·슬롯 조회 폭주 차단 |
| **예약 생성 · 링크 재발송 (`POST /public/reservations`, `resend-link`)** | **Cloudflare Turnstile** + 강한 Rate Limit + **`Idempotency-Key` 헤더** | Turnstile 1회성 토큰을 백엔드가 Cloudflare 서버로 검증해 봇/매크로 차단, 프론트 UUID 기반 `Idempotency-Key`로 더블클릭·네트워크 재시도 중복 예약 방지 |
| **비회원 예약 관리 (`/public/manage/:token`)** | **256-bit 랜덤 관리 토큰** (DB에는 `SHA-256` 해시만 보관) | 이메일 링크 보유자만 접근 가능, 예약번호 추측을 통한 타인 예약 조회·취소 원천 차단 |
| **단체 보증금 결제 (`POST .../paypal/authorize`)** | **PayPal 서버측 직접 검증** | 클라이언트가 보낸 `orderId`를 백엔드가 PayPal REST API로 직접 조회해 금액·통화(`USD`)·가승인 상태를 검증 (클라이언트 금액 위변조 차단) |

---

## 7. 기존 Elfsight + `CustomJs.js` 대비 개선·대체 매핑표

| 기존 기능 / 문제점 (Elfsight + `CustomJs.js`) | 신규 `wangbijib-rms-booking` + `wangbijib-rms-api` 대체 방식 | 개선 효과 |
|---|---|---|
| **[기능 1] DOM 감시 기반 `maxPax` · 필수값 검증** (`MutationObserver` + 해시 클래스 우회) | React Hook Form + Zod 클라이언트 검증 + API `400 MAX_PAX_EXCEEDED` 이중 검증 | DOM 구조 변경에 취약한 스크립트 제거, 정확한 실시간 피드백 |
| **[기능 2] 9인 이상 제출 직전 경고 모달 → 수동 메일 결제 링크 발송** | Step 2 보증금 사전 산출 표시 + Step 4 PayPal JS SDK 인라인 카드 가승인(`AUTHORIZE`) | 예약 즉시 확정, 정상 방문 시 `Void`로 결제 수수료 0원 |
| **[기능 3] 본점(`Main Store`) 버튼 DOM 비활성화** | DB `branches.enabled = false` / `max_pax = 0` 기반 네이티브 비활성 카드 렌더링 | 코드 수정 없이 관리자 콘솔에서 지점 활성/비활성 즉시 제어 |
| **[기능 4] `Read more`/`more` 자동 클릭 펼치기** | 지점 설명 기본 전체 렌더링 | 화면 깜빡임 및 접힘 이슈 제거 |
| **[기능 5] 하드코딩된 `STORE_CONFIGS.rules` & `HOLIDAYS`로 시간 버튼 숨김/비활성** | DB `branches.time_rules` + `public_holidays` + 실시간 슬롯 정원을 서버 `availability` API에서 통합 평가 | 실시간 팀 수 마감·임시 휴무·공휴일 자동 반영, 오버부킹 원천 차단 |
| **[기능 6] 모바일 지점 설명 `<br>/<b>/<i>` 문자열 파싱 복구** | 네이티브 React 컴포넌트 구조화 렌더링 | 모바일·데스크톱 동일 레이아웃, XSS 안전 |
| **[기능 7] CSS 가상요소(`::before`/`::after`)로 `✨ Newly Opened` 배지 삽입** | 지점 데이터 기반 네이티브 Badge 컴포넌트 | 지점명 텍스트 파싱 의존성 제거, 유지보수 단순화 |
| **[기능 8] DOM 형제 삽입으로 `🧀 Free Grilling Cheese...` 프로모션 줄 추가** | DB `branches.promo_text` 기반 카드 내 프로모션 컴포넌트 | 관리자 콘솔에서 프로모션 문구 즉시 수정·다국어 지원 |
| **브라우저 번역 시 스크립트 파싱 깨짐 (`translate="no"` 임시 패치)** | 자체 다국어(`react-i18next`: `en`/`ko` + `ja`/`zh` 확장) 및 상태 기반 UI | 브라우저 번역 없이 네이티브 다국어 제공, 파싱 오류 0건 |
| **이메일 오타 미검증 → 바운스·확인 메일 미수신 다발** | Step 3 실시간 도메인 오타 감지 + 원클릭 교정 제안 | 잘못된 이메일 입력 사전 차단 |
| **Step 3 하단 인원 자유입력 & `30 minutes` 종료시각 오해 유발** | Step 2 숫자 스테퍼로 인원 선택 이동 + 시작 시각만 단독 표시 | 전화번호 오입력·종료시각 혼동 제거, 9인+ 보증금 사전 인지 |
| **예약 후 고객 셀프 조회·변경·취소 불가** | 비회원 토큰 기반 `/r/:token` 조회·변경·취소 + `/manage/find` Magic Link 재발송 | 매장 직원의 반복 이메일 응대 대폭 절감 |
