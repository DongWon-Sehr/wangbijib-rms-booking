# Wangbijib RMS Booking — 고객 예약 프론트엔드 설계서

**프로젝트명:** wangbijib-rms-booking  
**문서 유형:** 프론트엔드 화면·UX 상세설계  
**버전:** Draft 0.16  
**최근작성일:** 2026.12.02 22:42:00  
**상위 문서:** [wangbijib-rms-api/README.md](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/README.md)  
**관련 정책 문서:** [고객 예약 및 서비스 정책서 (booking-policy.md)](policies/booking-policy.md)

---

## 1. 서비스 개요 및 진입 구조

### 1.1 목적 및 범위
`wangbijib-rms-booking`은 Wangbijib 및 Hansik Wangbijib 9개 지점의 **해외(외국인) 고객** 을 위한 자체 온라인 예약 웹 애플리케이션이다. *(국내 고객은 캐치테이블·네이버예약 별도 운영)* 기존 Squarespace 내 Elfsight 예약 위젯과 `CustomJs.js` 패치 스크립트를 완전히 대체하고, **신규 예약 접수 → 9인 이상 단체 보증금 카드 가승인 → 비회원 예약 조회·변경·취소** 까지 일관된 웹 경험을 제공한다.

### 1.2 Squarespace 진입 및 딥링크 구조
- **전용 도메인 이동:** Squarespace 홈페이지(`https://www.wangbijib-restaurant.com/`, 상단 메뉴: `Menu`, `Branches`, `Reservations`)의 `Reservations` 메뉴 및 지점별 예약 버튼 클릭 시 `https://booking.wangbijib-restaurant.com`으로 이동한다.
  - 이중 `iframe`(Squarespace → Booking → PayPal JS SDK / 3DS) 중첩 시 브라우저 보안 정책으로 결제창이 차단되고 모바일 스크롤·키보드 이슈가 발생하므로 독립 페이지를 표준으로 한다.
- **URL 딥링크 파라미터:**
  - `?store=<slug>`: `bookingMode === "ONLINE"`인 유효한 지점 `slug`(예: `?store=myeongdong-central`)가 전달되면 Step 1에서 해당 지점을 사전 선택하고 바로 Step 2(날짜·시간·인원)로 진입한다. 워크인 전용 지점(`bookingMode === "WALK_IN_ONLY"`, 예: `myeongdong-main`)이나 유효하지 않은 `slug`(API에서 제외된 `HIDDEN` 지점 포함)는 Step 1에 머무르며 안내 배너를 노출한다.
  - `?lang=<locale>`: 지원 언어(`en`, `ko`, `ja`, `zh`)를 즉시 적용하고 `localStorage`에 저장한다.
- **브랜드 통일성 & 모바일 우선(Mobile-First):**
  - 상단 브랜드 헤더에 Wangbijib 로고, 언어 전환 드롭다운, `Manage Booking`(`/manage/find`) 링크, `Official Site`(`https://www.wangbijib-restaurant.com/`) 복귀 링크를 배치해 도메인 전환 위화감을 최소화한다.
  - 해외 여행객 대다수가 모바일 브라우저·인앱 브라우저로 접속하므로 360px~430px 뷰포트를 기본 레이아웃으로 설계하고, 데스크톱에서는 중앙 정렬 컨테이너(`max-w-2xl` / Step 1 카드 그리드 `max-w-4xl`)로 확장한다.

---

## 2. 라우팅 및 페이지 구조

Cloudflare Pages 정적 SPA로 배포하며, 모든 경로에서 `index.html`을 반환하도록 `public/_redirects`를 포함하고 보안 헤더는 `public/_headers`로 제어한다(6.5절 참조).

```text
# public/_redirects
/* /index.html 200
```

| 경로 | 페이지 | 접근 조건 | 주요 역할 |
|---|---|---|---|
| `/` | 신규 예약 위저드 | 공개 (`?store=`, `?lang=`, History step 연동) | Step 1(지점) → Step 2(일시·인원) → Step 3(정보) → Step 4(9인+ 결제) |
| `/confirmed/:code` | 예약 확정 완료 | 완료 직후 세션 상태 또는 제한 안내 | 예약번호, KST 일시, 지점 지도, 관리 링크 메일 확인 안내 |
| `/r/:token` | 비회원 예약 관리 | 이메일 전용 관리 토큰 (`GET /public/manage/:token`) | 예약 상세 조회, 마감시간 내 변경·취소, 보증금 상태 확인 |
| `/manage/find` | 관리 링크 찾기 | 공개 (Turnstile 보호) | 링크 분실 시 예약번호 + 이메일로 새 Magic Link 재발송(기존 링크 무효화) |
| `*` | 404 / 만료 링크 | 공개 | 잘못된 경로 안내 및 새 예약(`/`) · 링크 찾기(`/manage/find`) 이동 |

> **보안 원칙:** `/confirmed/:code`는 예약번호만으로 타인의 개인정보를 조회할 수 없도록 별도 조회 API를 두지 않는다. 예약 완료 직후 브라우저 `sessionStorage`에 저장된 요약 정보만 표시하며, 새 탭/만료 세션으로 직접 진입 시 "확인 이메일에서 예약 상세와 관리 링크를 확인해 주세요" 안내와 `/manage/find` 버튼을 노출한다.

---

## 3. 단계별 예약 플로우

상단에 진행 단계 표시기(Stepper)를 고정 노출하며, 1~8인은 4단계(Step 1→2→3→5), 9인 이상은 5단계(Step 1→2→3→4→5)로 자동 분기한다. 각 스텝 전환은 브라우저 History와 연동해 모바일 뒤로가기 제스처 시 앱 이탈 대신 이전 스텝으로 자연스럽게 복귀한다(6.6절 참조).

### Step 1: 지점 선택

`GET /public/branches` 응답(통합 다국어 JSONB 맵 `nameI18n`·`descriptionI18n`·`promoTextI18n`, 예약 모드 **`bookingMode: "ONLINE" | "WALK_IN_ONLY"`**, 요일별 `operatingHours[]`: `dayOfWeek`, `isClosed`, `openTime`, `closeTime`, `breakStartTime`, `breakEndTime`)을 기반으로 지점 카드를 렌더링한다. `HIDDEN` 상태 지점은 API 응답에서 제외되어 화면에 노출되지 않는다.

#### 지점별 표시 순서 및 운영시간 요약

| 순서 | 지점명 (`nameI18n.en`) | `slug` | 주소 | `maxPax` | `bookingMode` / 배지·프로모션 | 요일별 운영시간 · 브레이크타임 (`operatingHours`, 서버 평가) |
|---:|---|---|---|---:|---|---|
| 1 | Wangbijib Myeongdong Central Branch | `myeongdong-central` | 2nd Floor, 45 Myeongdong 8na-gil, Jung District, Seoul | 38 | `ONLINE` · `🧀 Free Grilling Cheese on BBQ meat orders` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 2 | Hansik Wangbijib Central Branch | `hansik-central` | B1 Floor, 45 Myeongdong 8na-gil, Jung District, Seoul | 46 | `ONLINE` · `✨ Newly Opened` + `🧀 Free Grilling Cheese on BBQ meat orders` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 3 | Wangbijib Myeongdong Yukho Branch | `myeongdong-yukho` | 64 Namdaemun-ro, Jung District, Seoul | 50 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 4 | Hansik Wangbijib Euljiro Branch | `hansik-euljiro` | 21 Myeongdong 7-gil, Jung District, Seoul | 60 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 5 | Wangbijib Jongno Branch | `jongno` | 24 Samil-daero 15-gil, Jongno District, Seoul | 64 | `ONLINE` | 평일 브레이크타임 `14:00~17:00` / 주말 `openTime = 17:00` (17:00 이전 슬롯 미노출 · 특정일 예외는 `slot_overrides`) |
| 6 | Wangbijib City Hall Branch | `city-hall` | 45 Mugyo-dong, Jung District, Seoul | 75 | `ONLINE` | 전요일 브레이크타임 `14:00~17:00` (특정일 예외는 `slot_overrides`) |
| 7 | Wangbijib Myeongdong 2nd Branch | `myeongdong-2nd` | 13 Myeongdong 9-gil, Jung District, Seoul | 40 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 8 | Hansik Wangbijib Myeongdong Branch | `hansik-myeongdong` | 15 Myeongdong 6-gil, Jung District, Seoul | 20 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 9 | Wangbijib Myeongdong Main Store Branch | `myeongdong-main` | 26 Myeongdong 8ga-gil, Jung District, Seoul | 0 | **`WALK_IN_ONLY` (`Not Available`)** — 워크인 전용 안내 | 온라인 예약 미지원 |

#### 카드 UI 및 공통 안내 구성
- **배지 & 프로모션:** `isNew`가 있으면 제목 상단에 `✨ Newly Opened` 필 배지, `promoTextI18n`이 있으면 현재 로케일(`promoTextI18n[locale] ?? promoTextI18n.en`) 기준으로 지점명 바로 아래에 주황 강조 줄(`#c2410c`, `🧀 Free Grilling Cheese on BBQ meat orders`)을 노출한다.
- **지점 정보:** 통합 다국어 지점명(`nameI18n[locale] ?? nameI18n.en`), 주소, `View on Google Maps` 외부 링크(`target="_blank" rel="noopener noreferrer"`), 1팀 최대 예약 인원(`Up to {maxPax} guests`), 다국어 지점 설명(`descriptionI18n[locale] ?? descriptionI18n.en`, 접힘 없이 기본 전체 표시, 줄바꿈·강조 네이티브 렌더링).
- **운영시간 · 브레이크타임 표시:** 각 지점의 `operatingHours[]`(`dayOfWeek`, `isClosed`, `openTime`, `closeTime`, `breakStartTime`, `breakEndTime`)를 기반으로 실제 요일별 영업시간, 휴무일(`isClosed`), 브레이크타임 구간을 현재 로케일(`i18n`) 형식으로 지점 카드 및 정보 영역에 직접 표시한다.
- **워크인 전용 지점 처리 (`bookingMode`):** `bookingMode === "WALK_IN_ONLY"`인 지점(예: 명동본점 `myeongdong-main`)은 워크인 전용 카드로 렌더링하여 실제 운영 문구(`Main Store currently accepts walk-in guests only and does not take reservations.`)를 표시하고 예약 버튼을 `Not Available` 비활성 상태로 둔다. `HIDDEN` 상태 지점은 `GET /public/branches` 응답에서 제외되므로 목록에 표시되지 않는다.
- **매장 공통 안내 블록:**
  - 전 인원(1~79인) 통일 방문일 기준 **최대 21일(3주) 전부터** (`maxAdvanceDays = 21`, KST 자정 기준) 예약 가능.
  - **신규 예약 마감:** 방문 **6시간 전** (`bookingCutoffHours = 6`) / **셀프 변경 마감:** 기존 방문 **30분 전** (`modifyCutoffMinutes = 30`) / **셀프 취소 마감:** 기존 방문 **1분 전** (`cancelCutoffMinutes = 1`).
  - **80인 이상 대형 단체** 또는 지점 최대 인원 초과 시 매장 별도 문의(`wangbijib@gmail.com`) 안내.
  - 예약 가능 슬롯이 없더라도 워크인(Walk-in) 방문이 가능함을 상단 또는 하단 안내 카드로 제공.

---

### Step 2: 날짜 · 시간 · 인원 선택

선택한 지점 요약 바(지점 변경 버튼 포함) 아래에 **인원 → 날짜 → 시간 슬롯** 순으로 배치한다.

#### 1) 인원(`pax`) 선택
- 빠른 선택 버튼(`1`~`8`) + 스테퍼/직접 입력(`1` ~ `min(branch.maxPax, 79)`).
- 지점 `maxPax` 초과, `80인 이상`, 또는 `<= 0` / 비정수 입력 시 즉시 인라인 에러를 표시하고 다음 단계 버튼을 비활성화한다.
  - 지점 상한 초과: `Maximum capacity exceeded (Max {maxPax} guests for this branch).`
  - **80인 이상 또는 지점 상한 초과 대형 단체 안내:** `For groups of 80+ (or exceeding branch capacity), please contact us directly at wangbijib@gmail.com.` (`mailto:wangbijib@gmail.com` 링크 포함).
- **9인 이상 선택 시 즉시 안내 배너 노출:**
  - `GET /public/branches/:slug/availability` 응답의 `depositRequired`, `totalAuthorizedAmountUsd`를 기반으로 산출 금액을 즉시 표시한다.
  - 차등 보증금 기준: `9~19인 $100 USD`, `20~79인 $100 + ceil((pax - 19) / 10) * $100` (20~29인 `$200`, …, 70~79인 `$700`).
  - 안내 문구: "9인 이상 단체 예약은 노쇼 방지를 위해 `${amount} USD` 카드 가승인(Authorization Hold)이 필요합니다. 정상 방문 시(매장 수동 즉시 해제 또는 방문 예정일 후 3일 이내 노쇼 미처리 시 자동 해제) 또는 방문 3일 전(`D-3 23:59 KST`) 이전 취소 시 100% 해제(수수료 `$0`, 해제 후 카드 한도 복구 영업일 3~7일 소요 가능)되며, `D-2` 취소 시 50%, `D-1`·당일 취소 및 노쇼 시 100%가 청구됩니다."

#### 2) 날짜(`reservedDate`) 선택
- 모든 날짜 계산은 **KST(`Asia/Seoul`) 자정** 기준으로 수행한다.
- **선택 가능 범위 (`maxAdvanceDays = 21`, 전 인원 통일):** `todayKST`부터 `todayKST + 21일`까지만 선택 가능하며, **과거 날짜와 21일 초과 날짜는 캘린더에서 비활성화** 한다.
- 상단에 `All dates and times are in Korea Standard Time (KST, UTC+9)` 고정 배너와 함께 **Live KST 시계** (예: `Current Seoul Time: 20:20 KST`, 1초/1분 자동 갱신)를 표시해 해외 체류 고객의 시차 착오를 방지한다.
- 날짜 또는 인원이 변경될 때마다 `GET /public/branches/:slug/availability?date=YYYY-MM-DD&pax=N`을 호출한다(TanStack Query v5 `placeholderData: keepPreviousData` 적용으로 슬롯 전환 시 깜빡임 방지).

#### 3) 시간 슬롯(`slotTime`) 선택
백엔드가 `slot_masters`, `slot_defaults`, `slot_overrides`, `branch_operating_hours`(`operatingHours`), `bookingCutoffHours`(방문 6시간 전 마감), 현재 점유 팀 수를 모두 평가한 `slots[]` 결과를 레스토랑 도메인에 맞춘 **`Lunch (~16:30)` / `Dinner (17:00~)`** 2개 섹션으로 나누어 렌더링한다(빈 섹션은 숨김). 브레이크타임 구간 슬롯은 섹션 내/경계에 다국어 `BREAK_TIME` 배지로 명확히 표시한다. *(전역 공휴일 캘린더는 운영하지 않으며, 특정 날짜의 휴무·특별 운영은 지점별 `slot_overrides`로 반영된다.)*

- `GET /public/branches/:slug/availability`는 지점 휴무일(`isClosed = true`)이거나 운영시간(`openTime..closeTime`) 밖인 슬롯(예: 종로점 주말 `17:00` 이전 슬롯)을 응답 목록에서 자연스럽게 제외(미노출)하며, 브레이크타임 구간(`breakStartTime <= slotTime < breakEndTime`) 슬롯은 `status: "BREAK_TIME"`으로 반환한다.
- 시간 슬롯은 종료 시각을 표기하지 않고 **방문 시작 시각(`11:30`, `18:30`)만 단독 표기** 하여 이용 시간 오해를 방지한다.

| `slots[].status` | UI 표시 및 동작 |
|---|---|
| `AVAILABLE` | 선택 가능 버튼 (`11:30`, `18:30` 등 24시간제 또는 로케일별 12/24h 병기). `remainingTeams <= 2`이면 `Only {N} left` 소형 뱃지 노출 |
| `BREAK_TIME` | 비활성 버튼(`opacity-50`, 클릭 불가) + 현재 로케일(`i18n`) 기준 브레이크타임 라벨 표시 (`en`: `Break Time` / `ko`: `브레이크타임` / `ja`: `休憩時間` / `zh`: `休息时间`, `breakStartTime <= slotTime < breakEndTime` 구간) |
| `FULL` | 비활성 버튼 + `Sold Out` 라벨 |
| `CLOSED` | 목록에서 미노출 처리 (`slot_overrides` 특정일 휴무·정원 `0`, 신규 6시간 마감 경과 슬롯 포함; `isClosed` 및 `openTime..closeTime` 외 슬롯은 서버 응답에서 이미 제외) |

- 해당 날짜에 `AVAILABLE` 슬롯이 0개이면 "선택한 날짜에 예약 가능한 시간대가 없습니다. 다른 날짜 또는 인근 지점을 선택해 주세요." 빈 상태 UI와 워크인 안내를 노출한다.

---

### Step 3: 고객 정보 입력 & 확인

선택 요약 카드(지점, KST 날짜·시간, 인원, 9인 이상 시 예상 보증금) 아래에 최소 개인정보 폼을 배치한다.

#### 입력 필드 및 검증

| 필드 | 필수 | 검증 및 UX 규칙 |
|---|---|---|
| 이름 (`guestName`) | 필수 | 앞뒤 공백 제거 후 1~100자, `placeholder: "English Name"` (해외 고객 대상 영문 성명 안내) |
| 이메일 (`guestEmail`) | 필수 | RFC 기본 형식 검증 + **경량 Damerau-Levenshtein (거리 ≤ 2) 도메인 오타 감지** — **15개 글로벌·아시아 주요 도메인** (`gmail.com`, `icloud.com`, `yahoo.com`, `hotmail.com`, `outlook.com`, `live.com`, `me.com`, `yahoo.co.jp`, `yahoo.com.tw`, `qq.com`, `163.com`, `naver.com`, `daum.net`, `hanmail.net`, `protonmail.com`) 대상 매칭으로 일본·대만·홍콩·싱가포르·서구권 고객 오타(예: `gmial.com`, `yaho.co.jp`, `yahoo.con.tw`, `icloud.con`)를 감지. 오타 의심 시 "Did you mean `user@gmail.com`?" 원클릭 교정 버튼 노출(제출 자체는 차단하지 않음) |
| 전화번호 (`guestPhone`) | 필수 | **전체 국가 검색 가능 국가코드 선택기** (`+82`, `+1`, `+81`, `+86`, **`+886` 대만**, `+65`, `+852`, `+44` 등 전 세계 ISO 국가명·국가번호 검색 지원) + 숫자 입력, 안내문(`Your mobile phone number with country code.`), **E.164 정규화** (`+886912345678` 등) 검증·전송 |
| 요청사항 (`notes`) | 선택 | 최대 500자, 알레르기·유아의자·좌석 요청 안내 placeholder |
| **예약 정책 및 개인정보 동의** (`policyAgreed`, `policyVersion`) | 필수 | *"I understand that I have to arrive within 10 minutes of my reserved start time, and that arriving later may result in cancellation of my reservation."* + 신규 6시간 / 셀프 변경 30분 / 셀프 취소 1분 마감 정책 + 개인정보 최소 수집·국외 이전(Cloudflare/PayPal/Brevo/OCI)·보관 기간(방문일 기준 1년 자동 마스킹, 결제 증빙 5년 분리 보관) 동의. 9인 이상일 때 보증금 가승인, 정상 방문 시 해제 기준(매장 수동 즉시 해제 또는 방문 예정일 후 3일 이내 노쇼 미처리 시 자동 해제·청구 `$0`) 및 해제 후 카드 한도 복구 소요(영업일 3~7일), **KST 기준 4단계 취소·노쇼 위약금(`D-3` 이전 0% / `D-2` 50% / `D-1`·당일·노쇼 100%, 원래 총 가승인액 기준)**, **인원 축소 시 기존 보증금 유지(감액·자동 해제 없음)** 및 **`D-2` 이후 날짜 변경 셀프 제한** 약관 항목 추가 체크. 전문 보기 모달([booking-policy.md](policies/booking-policy.md) 기준) 제공 |
| 봇 검증 (`turnstileToken`) | 필수 | Cloudflare Turnstile 위젯 (`@marsidev/react-turnstile`), 토큰 만료/오류 시 자동 리셋 |

#### 제출 동작 (`POST /public/reservations`)
- 요청 본문에 `policyAgreed: true` 및 프론트엔드 상수 `policyVersion`(예: **`"2026-12-v1"`** )을 반드시 포함하며, 서버는 해당 `policyVersion`과 서버 기준 동의 시각(UTC)을 저장한다.
- 요청 헤더에 UUID 기반 `Idempotency-Key`를 포함한다.
- 버튼 문구: 1~8인은 `Confirm Reservation`, 9인 이상은 `Continue to Deposit Hold ($XXX USD)`.
- **1~8인 (`status === "CONFIRMED"`):** 완료 요약을 `sessionStorage`에 저장하고 `/confirmed/:code`로 이동한다.
- **9인 이상 (`status === "PENDING_PAYMENT"`):** 응답의 `reservationCode`, `paymentExpiresAt`, `paypal.orderId`, `totalAuthorizedAmountUsd`, 서버 응답 `Date` 헤더 기반 `clockOffsetMs` 및 예약 요약을 `sessionStorage`에 영속화하고 **Step 4** 로 전환한다.
- **주요 에러 처리:**
  - `409 SLOT_FULL` / `409 BRANCH_CLOSED` / `409 CUTOFF_EXCEEDED`: 알림 배너 표시 후 Step 2로 복귀해 해당 날짜 슬롯 재조회.
  - `409 IDEMPOTENCY_MISMATCH`: 동일 `Idempotency-Key`에 상이한 본문이 전송된 경우 새 UUID로 키를 교체한 뒤 재시도 안내.
  - `400 DATE_OUT_OF_RANGE` / `400 MAX_PAX_EXCEEDED` / `400 VALIDATION_ERROR`: 해당 필드 인라인 에러 또는 Step 2 복귀 안내.
  - `400 TURNSTILE_FAILED`: Turnstile 위젯 리셋 및 재시도 안내.
  - `429 RATE_LIMITED`: 잠시 후 재시도 안내.

---

### Step 4 (9인 이상 조건부): 단체 보증금 카드 가승인 폼 (PayPal SDK 어댑터 · 지연 로딩)

9인 이상 단체 예약(`PENDING_PAYMENT`)에서만 진입한다.

#### 아키텍처 및 견고성 원칙
1. **결제 SDK 어댑터(`src/payments/DepositPaymentAdapter`) 및 지연 로딩(Lazy Load):**
   - PayPal JS SDK(`@paypal/react-paypal-js`)는 초기 번들에 포함하지 않고 **Step 4 진입 시 동적 지연 로딩(Lazy Load)** 하여 1~8인 예약자(대다수 트래픽)의 초기 로딩 성능을 보호한다.
   - 결제 UI·승인 흐름을 `src/payments/DepositPaymentAdapter.ts` 인터페이스로 추상화하고 기본 구현체 `PayPalDepositAdapter`를 분리해, 향후 **WeChat Pay · Alipay · Line Pay** 등 아시아권 결제 수단 추가·교체 시 위저드 코어 수정 없이 확장할 수 있게 한다.
2. **`sessionStorage` 결제 상태 영속화 (새로고침 · 3DS 복구):**
   - `wbj_pending_payment` 키로 `reservationCode`, `paymentExpiresAt`, `orderId`, `totalAuthorizedAmountUsd`, `clockOffsetMs`, 예약 요약 정보를 `sessionStorage`에 저장한다.
   - 카드 3DS 인증 리다이렉트, 인앱 브라우저 전환, 페이지 새로고침 후 돌아와도 유효한 TTL이 남아 있으면 Step 4를 자동 복구한다. 확정(`CONFIRMED`), 만료(`00:00`), 또는 사용자의 새 예약 전환 시 `sessionStorage`를 즉시 정리한다.
3. **서버 `Date` 헤더 기반 15분 카운트다운 타이머 오차 보정:**
   - 해외 여행객 단말기의 로컬 시계 오차(Clock Skew)로 남은 시간이 잘못 계산되는 문제를 막기 위해, `POST /public/reservations` 응답의 HTTP `Date` 헤더와 `Date.now()`의 차분(`clockOffsetMs`)을 저장해 `remainingMs = Date.parse(paymentExpiresAt) - (Date.now() + clockOffsetMs)`로 보정 표시한다.
   - `00:00` 도달 시 카드 폼을 잠그고 "결제 대기 시간(15분)이 만료되어 임시 확보된 좌석이 해제되었습니다." 안내와 함께 Step 2 재예약 버튼을 제공한다.
4. **뒤로가기(Step 4 → Step 3) 재제출 처리:**
   - Step 4에서 뒤로가기 시 "결제를 중단하고 이전 단계로 돌아가시겠습니까? 정보를 수정해 다시 제출하면 새 보증금 결제가 생성됩니다." 확인 모달을 노출한다.
   - Step 3로 복귀해 정보를 수정·재제출할 때는 **기존 `Idempotency-Key`를 새 UUID로 교체** 하고 이전 `wbj_pending_payment` 세션을 폐기해 기존 미결제 주문 충돌 및 `409 IDEMPOTENCY_MISMATCH`를 방지한다.
5. **`paypal/authorize` 멱등성(`Idempotency-Key`) 및 승인 흐름:**
   - `createOrder`: Step 3에서 백엔드가 생성한 `paypal.orderId`를 그대로 반환한다(프론트엔드에서 금액 임의 생성 금지).
   - `onApprove`: `POST /public/reservations/:code/paypal/authorize`에 `{ orderId }`와 **`Idempotency-Key` 헤더** 를 전달해 네트워크 재시도·이중 콜백 시에도 안전하게 1회만 처리되도록 보장한다. `200 OK` (`status: "CONFIRMED"`, `depositStatus: "AUTHORIZED"`) 수신 시 `wbj_pending_payment`를 제거하고 완료 요약을 저장한 뒤 `/confirmed/:code`로 이동한다.
6. **SDK 로드 실패 / `onCancel` / `onError` 복구 UI:**
   - **SDK 로드 실패** (네트워크 단절, 광고차단기·인앱 브라우저 스크립트 차단): "결제 모듈을 불러오지 못했습니다. 광고 차단 기능을 해제하거나 네트워크를 확인한 뒤 다시 시도해 주세요." 안내 + `Retry Loading Payment Form` 버튼 제공.
   - **`onCancel`** (사용자가 팝업/3DS 창을 닫음): `PENDING_PAYMENT` 세션을 유지한 채 "결제가 취소되었습니다. 남은 시간 내에 다시 시도할 수 있습니다." 비차단 배너 표시 및 결제 폼 즉시 재사용 허용.
   - **`onError`** (PayPal SDK 내부 오류): 상세 기술 에러 노출 없이 다국어 오류 배너 + 재시도 UI(남은 TTL 내) 제공.

#### 화면 구성 및 안내
- **보증금 요약:**
  - 금액: `${totalAuthorizedAmountUsd}.00 USD` (`Authorization Hold — Not Charged Now`)
- **4단계 취소·노쇼 위약금 표 (Step 4 동의 체크박스 상단 필수 노출):**
  - KST 달력 일수 기준(`daysUntilVisit = reserved_date_kst - today_kst`)의 4단계 취소·노쇼 정책 표를 **보증금 가승인 동의 체크박스 바로 위** 에 명확히 노출한다.

  | 구간 (`Asia/Seoul, KST` 달력 일수) | 위약금 | 해제 | PayPal 처리 | 표준 영문 고지 문구 (`en`) |
  |---|---:|---:|---|---|
  | 방문 3일 전 이전 (`D-3 23:59 KST`까지) | **0%** | **100%** | `Void` (`$0` 청구) | `Cancellation 3+ days before reservation (KST): 100% release (No charge)` |
  | 방문 2일 전 (`D-2 00:00~23:59 KST`) | **50%** | **50%** | `Partial Capture` (`50%` + `final_capture: true`) | `Cancellation 2 days before reservation (KST): 50% charge / 50% release` |
  | 방문 1일 전 (`D-1 00:00~23:59 KST`) | **100%** | **0%** | `Full Capture` (`100%` 매입) | `Cancellation 1 day before reservation (KST): 100% charge (No refund)` |
  | 방문 당일 (`방문 1분 전`까지) 또는 노쇼 (`NO_SHOW`) | **100%** | **0%** | `Full Capture` (`100%` 매입) | `Cancellation on the reservation day or No-show: 100% charge (No refund)` |
  | 정상 방문 | **0%** | **100%** | `Void` / `D+3` `Auto-Void` (`$0` 청구) | `Normal visit: Released by the restaurant or automatically voided within 3 days after the visit date ($0 charge; card issuer release may take 3–7 business days)` |

  - **`D-2` ~ 방문 당일 신규 예약 즉시 위약금 적용 강조 배너:** 현재 KST 기준 `daysUntilVisit <= 2`에 해당하는 날짜로 신규 예약하는 경우, 4단계 위약금 표와 동의 체크박스 사이에 빨간/주황 경고 배너를 띄워 **"현재 예약일은 위약금 구간(`D-2`~당일, KST)에 해당하여 확정 즉시 취소 시 `50%` 또는 `100%` 위약금이 적용되며, 날짜 변경은 온라인으로 불가합니다(인원 증감은 변경 마감 30분 전까지 가능하나 인원 축소 시 보증금은 감액되지 않습니다)."** 를 강조 고지한다.
  - **보증금 위약금 최종 동의 체크박스:** 4단계 위약금 표 바로 아래에 필수 확인 체크박스를 배치하고, 체크 완료 시에만 PayPal 카드 가승인 버튼을 활성화한다.
- **카드사 한도 반영 및 해제(`Void` · `D+3` 자동 릴리즈) 고지:** "가승인은 실제 청구가 아니나 카드사 정책에 따라 이용 한도에 일시 반영될 수 있습니다. 정상 방문한 경우 매장에서 수동으로 즉시 해제(`Void`)하거나, **방문 예정일 후 3일 이내 노쇼 처리가 없으면 시스템이 정상 방문으로 판단해 자동으로 전액 해제(`Auto-Void`, 청구 `$0`)** 합니다. 정상 방문 또는 `D-3` 이전 취소로 해제 시 당사·PayPal 수수료는 `$0`이며, 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 **영업일 기준 3~7일(최대 7일)** 이 소요될 수 있습니다."
- **29일 유효기간 안내:** "PayPal 카드 가승인은 최대 29일간 유지되며, 신규 예약은 방문일 기준 최대 21일 이내만 접수하므로 별도 재승인이 필요 없습니다."
- **주요 API 에러 처리:**
  - `409 PAYMENT_TTL_EXPIRED`: 지연 승인 시 서버가 자동 `Void` 처리했음을 안내하는 만료 모달 → Step 2 재예약 유도.
  - `422 PAYMENT_AUTHORIZATION_FAILED`: 카드 승인 거절 안내 + 다른 해외 발급 Visa/Master 카드로 재시도(남은 TTL 내).
  - `502 PAYMENT_PROVIDER_ERROR`: 결제 대행사 일시 오류 안내 + 남은 TTL 내 재시도 버튼 제공.

---

### Step 5: 예약 확정 화면 (`/confirmed/:code`)

- **헤더:** 체크 아이콘 + `Reservation Confirmed` + 예약번호(`reservationCode`, 원클릭 복사 버튼).
- **예약 상세 카드:** 지점명, 주소 + `Google Maps` 링크, 방문 일시(`YYYY-MM-DD HH:mm KST`), 인원, 예약자명·이메일·연락처, 요청사항.
- **단체 보증금 카드 (9인 이상):** `${totalAuthorizedAmountUsd} USD — Authorization Hold Active` + "정상 방문 시 매장에서 수동 즉시 해제(`Void`)하거나, **방문 예정일 후 3일 이내 노쇼 처리가 없으면 시스템이 자동 해제(`Auto-Void`, 청구 `$0`)** 합니다. 방문 3일 전(`D-3 23:59 KST`) 이전 취소 시에도 100% 해제(`Void`, 수수료 `$0`)되며, 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 영업일 3~7일 소요될 수 있습니다. `D-2` 취소 시 50% 청구(`Partial Capture`), `D-1`·당일 취소 및 노쇼 시 100% 청구(`Full Capture`). `D-2` 이후 날짜 변경은 셀프 불가(인원 축소 시 기존 보증금 변동 없이 유지, 인원 증가로 구간 상승 시 차액만 추가 가승인 가능)." 안내.
- **관리 링크 이메일 안내:** "`{guestEmail}`로 예약 확인 메일(`noreply@wangbijib-restaurant.com`)을 발송했습니다. 메일 내 **Manage Reservation** 링크를 통해 회원가입 없이 예약을 조회·변경·취소할 수 있습니다. 메일이 보이지 않으면 스팸함을 확인해 주세요."
- **하단 액션:** 캘린더 추가(`.ics` 파일 다운로드, `TZID=Asia/Seoul`), `Make Another Reservation`(`/`), `Back to Official Website`.

---

## 4. 비회원 예약 조회·변경·취소 플로우

### 4.1 전용 관리 링크 조회 (`/r/:token`)
- 진입 시 `GET /public/manage/:token` 호출.
- `404 INVALID_MANAGE_TOKEN`: "유효하지 않거나 만료된 링크입니다. 링크를 재발송한 경우 최신 이메일의 링크를 이용해 주세요." 화면 + `/manage/find` 이동 버튼.
- **표시 항목:**
  - **예약 상태 배지:**
    - `PENDING_PAYMENT`: 노랑 (`Payment Pending`)
    - `CONFIRMED`: 초록 (`Confirmed`) — *정상 방문 시 별도 체크인 상태로 전환하지 않고 유지*
    - `NO_SHOW`: 빨강 (`No-Show`)
    - `CANCELLED`: 회색 (`Cancelled`)
    - `EXPIRED`: 회색/주황 (`Expired`)
  - **보증금 상태 배지 (API `depositStatus` Enum 1:1 매핑):**
    - `NA`: 보증금 없음 (1~8인 일반 예약 — 보증금 카드·배지 미노출)
    - `PENDING`: 노랑 (`Payment Pending` — 결제 대기 중)
    - `AUTHORIZED`: 주황 (`Hold Active`)
    - `VOIDED`: 회색 (`Hold Released`)
    - `CAPTURED`: 빨강 (`Charged` — 50% 부분 매입 / 100% 전액 매입 모두 포함하며 실제 매입·해제 금액 병기)
    - `PARTIALLY_REFUNDED`: 하늘 (`Partially Refunded` — 매입 완료 보증금에 대한 관리자 50% 부분 환불 완료, 실제 환불·잔여 청구 금액 병기)
    - `REFUNDED`: 파랑 (`Refunded` — 매입 완료 보증금 전액 환불)
    - `EXPIRED`: 노랑 (`Hold Expired`)
  - **총 가승인액(`totalAuthorizedAmountUsd`) 및 다중 가승인 내역(`payments[]`) 투명 표시:**
    - 보증금 영역 상단에 **총 가승인액(`${totalAuthorizedAmountUsd} USD`)** 을 대표 금액으로 표시한다.
    - 인원 증원 차액 추가 가승인(`1:N`)이 발생하여 `payments[]`가 2건 이상인 경우, **최초 가승인 + 추가 가승인 건별 내역** (각 결제 건의 금액·상태·만료 예정일 `expiresAt`)을 투명하게 나열해 고객이 총 보증금 구성을 한눈에 확인할 수 있게 한다.
    - 인원 축소(9인+ 구간 내 축소 또는 8인 이하 축소)로 기존 총 가승인액이 유지 중인 경우, *"기존 보증금 가승인 금액(`${totalAuthorizedAmountUsd} USD`)은 변동 없이 유지되며, 정상 방문 시 전액 해제(청구 없음)됩니다."* 안내 문구를 함께 표시한다.
  - **정상 방문 후 보증금 해제 안내:** `depositStatus === "AUTHORIZED"`인 `CONFIRMED` 예약의 보증금 영역에 *"정상 방문 후 매장에서 수동 즉시 해제(`Void`)하거나, 방문 예정일 후 3일 이내 노쇼 처리가 없으면 시스템이 자동으로 전액 해제(`Auto-Void`, 청구 `$0`)합니다. 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 영업일 3~7일이 소요될 수 있습니다."* 안내를 표시하며, `VOIDED` 상태 전환 후에도 카드 한도 복구 소요(영업일 3~7일) 안내를 함께 노출한다.
  - **지점 확장 정보 (`branch`):** 응답의 `branch` 확장 필드(`slug`, `nameI18n`, `address`, `googleMapLink`, `maxPax`, `bookingCutoffHours`, `modifyCutoffMinutes`, `cancelCutoffMinutes`)를 활용해 추가 API 호출 없이 지점 주소·Google Maps 링크·최대 인원·마감 기준을 렌더링한다.
  - 예약번호, 방문 일시(KST), 인원, 예약자 정보, 요청사항.
  - 변경·취소 가능 마감 시각 및 위약금 상태 안내: 변경 마감(`Modify available until {modifyCutoffAt in KST}`, 기존 방문 시각 **30분 전** ) 및 취소 마감(`Cancel available until {cancelCutoffAt in KST}`, 기존 방문 시각 **1분 전** )을 각각 표시하며, 보증금이 걸린 예약인 경우 `cancellationPreview` 기준 현재 취소 위약금 구간(`0%` / `50%` / `100%`, 원래 `totalAuthorizedAmountUsd` 기준)과 `D-2` 이후 **날짜 변경 제한** 여부를 함께 안내한다.

### 4.2 셀프 예약 변경 (`PATCH /public/manage/:token`)
- `canModify === true`인 `CONFIRMED` 예약(기존 방문 시각 **30분 전** 이전)에서만 `Modify Reservation` 버튼 활성화.
- 동일 지점 내에서 날짜·시간(해당 지점 `availability` 실시간 재조회)·인원(`1..min(branch.maxPax, 79)`)·요청사항 수정 가능(지점 변경은 취소 후 재예약 안내).
- **위약금 구간 진입 후 날짜 변경(연기) 우회 차단 (`D-2 00:00 KST` 이후, `daysUntilVisit <= 2`):**
  - 인원 축소로 보증금이 줄어들지 않으므로 `D-2` 이후 위약금 구간 차단(`409 MODIFY_RESTRICTED_PENALTY_WINDOW`)은 **날짜 변경(연기)에만 적용** 된다.
  - 보증금 예약(`depositStatus === "AUTHORIZED"`)이 `D-2 00:00 KST` 이후(`daysUntilVisit <= 2`)에 진입하면 변경 폼에서 **날짜 선택기만 비활성화** 하고, **동일 날짜 내 시간 변경** (새 대상 슬롯이 방문 6시간 전 마감 충족 시), **인원 증감** (구간 상승 시 차액 추가 가승인 포함, 인원 축소 시 기존 보증금 유지), **요청사항(`notes`) 수정** 은 변경 마감(30분 전)까지 모두 셀프로 허용한다.
  - 날짜 선택기 비활성 영역에 안내 배너("방문 2일 전(`D-2 KST`) 이후 위약금 구간에서는 날짜 변경이 온라인으로 불가합니다. 날짜 조정이 필요하시면 `wangbijib@gmail.com`으로 문의해 주세요.")를 노출하며, 서버가 `409 MODIFY_RESTRICTED_PENALTY_WINDOW`를 반환할 때도 동일한 안내와 문의 링크를 표시한다.
- **일시 변경 시 대상 슬롯 제약:**
  - 새로 선택하는 대상 슬롯은 **신규 예약 마감(방문 6시간 전, `bookingCutoffHours = 6`)** 및 **최대 21일 이내(`maxAdvanceDays = 21`)** 조건을 충족해야 한다.
  - **보증금 예약 날짜 연기 시 29일 홀드 만료 검증 (`expiresAt - 24h`, `D-3 23:59 KST`까지 가능):** 기존 `AUTHORIZED` 보증금(다중 가승인 `1:N`인 경우 가장 먼저 만료되는 가승인 포함)의 만료 시각 안전 버퍼(`expiresAt - 24h`)를 초과하는 날짜·시각으로 연기 시도 시 프론트엔드에서 사전 경고하며, 서버가 `409 DEPOSIT_EXPIRY_EXCEEDED`를 반환하면 "기존 보증금 유효기간(29일)을 초과하는 날짜로는 변경할 수 없습니다. 기존 예약을 취소(D-3 이전 무료 해제)한 뒤 새 날짜로 다시 예약해 주세요." 안내와 취소 동선을 제공한다.
- **인원 증감에 따른 보증금 분기 (`1:N` 차액 추가 가승인 · 축소 시 기존 보증금 유지):**
  1. **인원 증가로 보증금 구간 상승 (8인 이하→9인+ 및 9인+→상위 구간, 예: 6인 `$0`→12인 `$100` / 15인 `$100`→25인 `$200`) — 셀프 차액 추가 가승인 (`1:N`):**
     - 취소 후 재예약할 필요 없이, 변경 마감(30분 전)까지 지점 `maxPax`·`79인` 이하 범위에서 `/r/:token` 화면 내 셀프 증원을 지원한다.
     - 변경 폼에서 인원을 상위 보증금 구간으로 올리면 예상 **추가 가승인 차액(`additionalAmountUsd`)** 과 총 보증금(`totalAuthorizedAmountUsd` 예정액)을 즉시 사전 안내한다.
     - **인라인 추가 가승인 UX 흐름:**
       1. 사용자가 변경 저장(`PATCH /public/manage/:token`)을 요청하면 서버가 `requiresAdditionalDeposit: true`, `additionalAmountUsd`, `paypal.orderId`, `paymentExpiresAt`(15분 TTL)를 반환한다.
       2. 프론트엔드는 **인라인 PayPal 추가 가승인 모달/스텝(`AdditionalDepositModal`)** 을 표시한다.
          - Step 4와 동일한 결제 견고성 아키텍처 적용: `DepositPaymentAdapter` **Lazy Load**, `sessionStorage` 상태 영속화(3DS 리다이렉트·새로고침 복구), 서버 `Date` 헤더 기반 15분 타이머 오차 보정, 4단계 취소·노쇼 위약금 표 및 동의 체크박스(현재 `D-2`~당일인 경우 즉시 위약금 경고 배너 포함), SDK 로드 실패 / `onCancel` / `onError` 복구 UI.
          - **기존 확정 예약 안전 유지 안내 배너(필수):** *"추가 결제를 취소하거나 창을 닫거나 15분 내에 완료하지 않더라도, 기존 확정 예약(원래 인원 및 원래 보증금 가승인)은 전혀 변경되지 않고 안전하게 유지됩니다."*를 모달 상단에 명확히 고지한다.
       3. PayPal 승인 콜백(`onApprove`) 시 **`Idempotency-Key` 헤더** 와 함께 `POST /public/manage/:token/paypal/authorize-additional`을 호출한다.
       4. 완료(`200 OK`) 시 `sessionStorage`의 임시 추가 결제 상태를 정리하고, 갱신된 새 인원·총 보증금(`totalAuthorizedAmountUsd`)·다중 가승인 내역(`payments[]`)을 `/r/:token` 화면에 즉시 반영하며 변경 확인 메일 발송 토스트를 표시한다.
       5. 추가 가승인 15분 TTL 만료(`00:00` 또는 `409 PAYMENT_TTL_EXPIRED`) 시 지연 승인이 자동 `Void`되었음과 함께 **기존 확정 예약이 원래대로 유지됨** 을 안내하고 변경 폼으로 안전하게 복귀한다.
  2. **인원 축소 (9인+ 구간 내 축소 및 9인+→8인 이하 축소 모두, 예: 25인 `$200`→12인 / 12인 `$100`→6인) — 보증금 변동 없이 원래 가승인 유지:**
     - **보증금 감액 없음, 자동 `Void` 없음.** `D-2` 이후 위약금 구간에서도 변경 마감(30분 전)까지 셀프 인원 축소를 허용한다.
     - 인원 축소 저장 전 확인 모달에 아래 안내 배너를 필수로 표시한다:
       > *"인원을 줄여도 기존 보증금 가승인 금액(`${totalAuthorizedAmountUsd} USD`)은 변동 없이 유지되며, 정상 방문 시 전액 해제(청구 없음)됩니다. 단, `D-2` 이후 늦은 취소(`D-2` 50% / `D-1`·당일 100%) 또는 노쇼(100%) 시 원래 총 가승인액(`${totalAuthorizedAmountUsd} USD`)을 기준으로 위약금이 계산됩니다."*
- 추가 가승인이 필요 없는 일반 변경 성공 시 갱신된 예약 상세를 즉시 반영하고 변경 확인 메일 발송 토스트를 표시한다.

### 4.3 셀프 예약 취소 (`POST /public/manage/:token/cancel`)
- `canCancel === true`(기존 방문 시각 **1분 전** 이전)인 경우 `Cancel Reservation` 버튼 활성화.
- **취소 확인 모달 (`cancellationPreview` 연동):**
  - `GET /public/manage/:token` 응답(및 취소 모달 오픈 시 최신 상태 재조회)의 `cancellationPreview` (`tier`, `penaltyRate`, `penaltyAmountUsd`, `releaseAmountUsd`)를 읽어 현재 `Asia/Seoul (KST)` 달력 일수 기준 위약금과 해제 금액을 명확히 표시한다. *(위약금·해제 금액은 인원 축소 여부와 무관하게 **원래 총 가승인액 `totalAuthorizedAmountUsd`** — 최초 + 추가 가승인 `1:N` 합산 — 기준으로 산출된다.)*
  - **1~8인(보증금 없음) 또는 무료 취소 구간 (`D-3 23:59 KST`까지, `penaltyRate === 0`):** 선택 사유 입력(선택) + `depositStatus === "AUTHORIZED"`인 경우 **"방문 3일 전 이전 취소로 위약금은 `$0`이며, 총 `${releaseAmountUsd} USD` 카드 가승인 홀드가 즉시 자동 해제(`Void`)됩니다. 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 영업일 3~7일이 소요될 수 있습니다."** 안내.
  - **위약금 구간 (`D-2`: `50%` / `D-1`·당일: `100%`, `penaltyRate > 0`):**
    - **빨간 경고 배너(`role="alert"`)** 로 적용 구간(`tier`), 원래 총 가승인액(`totalAuthorizedAmountUsd`) 기준 **실제 청구될 위약금(`${penaltyAmountUsd} USD`, 예: `$50` / `$100` 등)**, **해제될 금액(`${releaseAmountUsd} USD`, 예: `$50` / `$0`)** 을 강조 표시한다(`D-2`: PayPal `Partial Capture` + `final_capture: true`로 50% 매입 및 잔여 50% 자동 해제 / `D-1`·당일: `Full Capture` 100% 매입, 환불 불가).
    - **필수 확인 체크박스** (예: *"I acknowledge that `${penaltyAmountUsd} USD` will be charged as a cancellation penalty and `${releaseAmountUsd} USD` will be released."*)를 체크해야만 최종 취소 실행 버튼이 활성화된다.
- 성공 시 예약 상태를 `CANCELLED`로 갱신하고, 보증금 상태를 위약금 구간에 따라 `VOIDED`(0% 무료 해제) 또는 `CAPTURED`(50% 부분 매입 / 100% 전액 매입)로 즉시 반영하며 청구/해제 금액 요약을 표시한다.
- 마감 경과(`canModify === false` / `canCancel === false` 또는 `409 CUTOFF_EXCEEDED`): 해당 버튼을 개별 비활성화하고, 변경 마감(방문 30분 전) 경과 시 "셀프 변경 마감 시간(방문 30분 전)이 지났습니다(취소는 방문 1분 전까지 가능).", 취소 마감(방문 1분 전) 경과 시 "셀프 변경·취소 마감 시간이 지났습니다. 매장으로 직접 문의해 주세요 (`wangbijib@gmail.com`)." 문구를 표시한다.

### 4.4 관리 링크 분실 시 Magic Link 재발송 (`/manage/find`)
- 입력: 예약번호(`reservationCode`), 예약 시 이메일(`guestEmail`), Cloudflare Turnstile.
- `POST /public/manage/resend-link` 호출.
- **계정 열거(Enumeration) 방지 및 토큰 회전 안내:** 일치 여부와 무관하게 서버 응답과 동일한 중립 완료 화면("일치하는 예약이 있으면 입력하신 이메일로 새 관리 링크를 발송했습니다. **보안을 위해 기존에 발급된 이전 관리 링크는 즉시 무효화됩니다.** ")을 표시한다.

---

## 5. 다국어(i18n) 및 타임존 정책

### 5.1 다국어(i18n) 설계
- **지원 단계 및 폴백 정책:** 1차 `en`(기본값) + `ko` 완전 지원, 2차 `ja` · `zh`는 번역 JSON 추가만으로 확장 가능하도록 설계한다. 미지원 언어 또는 일부 번역 키 누락 시 자동으로 `en`으로 안전 폴백(`fallbackLng: 'en'`)한다.
- **언어 결정 우선순위:**
  1. URL 쿼리 `?lang=en|ko|ja|zh`
  2. `localStorage.getItem('wbj_locale')`
  3. 브라우저 `navigator.language` 매핑 (`ko*`→`ko`, `ja*`→`ja`, `zh*`→`zh`, 그 외 `en`)
  4. 기본값 `en`
- **구조:** `react-i18next` 네임스페이스 분리 (`common`, `booking`, `manage`, `errors`, `policy`).
- **해석 기준:** 다국어 약관·정책 표현 간 해석 차이가 있을 경우 영문(`en`) 원문을 우선 기준으로 한다.
- **API 연동:** 지점명·설명·프로모션은 API의 통합 다국어 JSONB 맵(`nameI18n`, `descriptionI18n`, `promoTextI18n`에서 `field[locale] ?? field.en` 폴백)을 사용하고, `operatingHours` 요일별 운영시간·브레이크타임 포맷 및 `BREAK_TIME` 상태 라벨(`Break Time` / `브레이크타임` / `休憩時間` / `休息时间`)은 프론트엔드 `i18n` 리소스로 현지화한다. 또한 `POST /public/reservations` 요청에 현재 `locale`을 전달해 확인·변경·취소·중복 확인 이메일 언어를 화면 언어와 일치시킨다.
- **브라우저 번역 충돌 방지:** React 상태 기반으로 데이터를 직접 관리하므로 브라우저 자동 번역 시에도 UI 동작이나 데이터 파싱 오류가 발생하지 않는다.

### 5.2 타임존 정책 (`Asia/Seoul, KST`)
- 모든 예약 날짜(`reservedDate`), 시간 슬롯(`slotTime`), 변경·취소 마감 시각(`modifyCutoffAt`, `cancelCutoffAt`), 사전 예약 가능 기간(`todayKST ~ todayKST + 21일`), **9인 이상 단체 보증금 4단계 취소 위약금 및 변경 제한 D-Day 달력 일수(`daysUntilVisit = reserved_date_kst - today_kst`)** 는 **항상 `Asia/Seoul (KST, UTC+9)` 기준** 으로 계산·표시한다.
- 해외 고객의 브라우저 로컬 타임존(예: 미국 PST, 유럽 CET)으로 자동 변환하면 방문 날짜가 하루 어긋나는 치명적 혼동이 발생하므로, `Intl.DateTimeFormat(..., { timeZone: 'Asia/Seoul' })`으로 강제 고정한다.
- **Step 2 Live KST 시계 표시:** Step 2 상단에 실시간 서울 현재 시각(`Current Seoul Time: HH:mm KST`)을 노출하고, Step 3 요약, Step 5 확정 화면, `/r/:token` 관리 화면에 `KST (Seoul Time, UTC+9)` 표기를 일관되게 유지한다.

---

## 6. 프론트엔드 기술 스택, 폴더 구조, API 계약 연동

### 6.1 기술 스택

| 영역 | 기술 | 선정 사유 |
|---|---|---|
| 프레임워크 / 번들러 | React 19 + TypeScript + Vite | 경량 SPA, Cloudflare Pages 빠른 빌드·배포 |
| 스타일링 | Tailwind CSS v4 | 모바일 우선 반응형, 브랜드 토큰 일관 관리 |
| 라우팅 | React Router v7 | 선언적 SPA 라우팅 (`/`, `/r/:token`, `/manage/find`, `/confirmed/:code`) |
| 서버 상태 관리 | TanStack Query v5 | 지점/실시간 슬롯 조회 캐싱, `placeholderData: keepPreviousData`로 깜빡임 방지 |
| 폼 / 검증 | React Hook Form + Zod | 클라이언트 입력 검증, E.164 전화번호·에러 바인딩 |
| 다국어 | `i18next` + `react-i18next` | `en`/`ko` 기본, `ja`/`zh` 무중단 확장 및 `en` 폴백 |
| 결제 / 봇 방지 | `DepositPaymentAdapter` (`@paypal/react-paypal-js` Lazy Load), `@marsidev/react-turnstile` | 9인+ 인라인 카드 가승인(향후 결제사 교체 대응), 예약/링크재발송 봇 차단 |
| API 계약 타입 | `openapi-typescript` + `openapi-fetch` | `wangbijib-rms-api` OpenAPI 3.1 스펙 단일 기준 동기화 + CI 드리프트 검증 |
| 테스트 | Vitest + React Testing Library + MSW + Playwright | 단위·통합(Mock API) 및 크로스브라우저·모바일 E2E 검증 |

### 6.2 환경변수 (`.env.example` 및 Cloudflare Pages 빌드 타임 주입)
- 정적 SPA(Vite)는 `VITE_*` 환경변수를 **빌드 타임(Build Time)** 에 클라이언트 번들로 주입한다(서버처럼 런타임 `.env` 파일을 배포하지 않음).
- **로컬 개발:** 저장소 루트의 [`.env.example`](../.env.example)을 `.env.local`(Git 무시 대상)로 복사해 사용한다.
- **`dev` / `prod` 배포:** **Cloudflare Pages → Settings → Environment variables** (`Preview` / `Production`)에 `VITE_*` 값을 설정한다(GitHub Actions로 빌드·배포하는 경우 GitHub Actions Environments 시크릿/변수 사용).
- **보안 원칙 (시크릿 금지):** 모든 `VITE_*` 변수는 브라우저 번들에 공개되므로 **비밀 키(PayPal Secret, Turnstile Secret Key, API/SMTP 키 등)를 절대 `VITE_*`에 넣지 않는다.** 모든 시크릿은 `wangbijib-rms-api` 백엔드에만 보관한다.

| 변수명 | 예시 / 환경별 값 | 설명 |
|---|---|---|
| `VITE_APP_ENV` | `local` / `dev` / `prod` | 실행 환경 식별자 |
| `VITE_API_BASE_URL` | 로컬: `http://localhost:3000/api/v1`<br>개발: `https://dev-api.wangbijib-restaurant.com/api/v1`<br>운영: `https://api.wangbijib-restaurant.com/api/v1` | **`/api/v1` 포함 규약 통일** (클라이언트는 뒤에 `/public/branches` 등 상대 경로 결합) |
| `VITE_PAYPAL_CLIENT_ID` | PayPal Business Client ID (Sandbox / Live 분리) | 9인+ JS SDK 로드용 공개 클라이언트 ID (Secret 금지) |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile Site Key | 위젯 렌더링용 공개 사이트 키 (Secret Key 금지) |
| `VITE_OFFICIAL_SITE_URL` | `https://www.wangbijib-restaurant.com` | 공식 홈페이지 복귀 링크 |

### 6.3 폴더 구조

```text
wangbijib-rms-booking/
├── .env.example                        # Vite 공개 환경변수 템플릿 (로컬 .env.local 복사, CF Pages 빌드 타임 주입)
├── public/
│   ├── _redirects                      # Cloudflare Pages SPA fallback (/* /index.html 200)
│   └── _headers                        # 보안 헤더 (Referrer-Policy: no-referrer, CSP 등)
├── src/
│   ├── api/
│   │   ├── schema.d.ts                 # openapi-typescript 자동 생성 (직접 수정 금지)
│   │   ├── client.ts                   # openapi-fetch 클라이언트 + Date 헤더 오프셋 + 에러 정규화
│   │   └── queries.ts                  # branches, availability(keepPreviousData), manage 쿼리 훅
│   ├── payments/
│   │   ├── DepositPaymentAdapter.ts    # 결제 제공자 추상 인터페이스 (PayPal/WeChat/Alipay/Line 확장)
│   │   └── PayPalDepositAdapter.ts     # PayPal JS SDK 동적 지연 로딩 구현체
│   ├── components/
│   │   ├── ErrorBoundary.tsx           # 전역 및 결제 구간 ErrorBoundary + 복구 UI
│   │   ├── layout/                     # BrandHeader, Footer, Stepper
│   │   └── ui/                         # Button, Card, Modal, Badge, TimezoneNotice, LiveKstClock, PhoneInput
│   ├── features/
│   │   ├── booking/                    # Step1Branch, Step2DateTimePax, Step3GuestForm, Step4Deposit, Step5Confirmed
│   │   └── manage/                     # ManageDetailPage, ModifyForm, AdditionalDepositModal, CancelModal, FindLinkPage
│   ├── i18n/
│   │   ├── index.ts
│   │   └── locales/                    # en/, ko/ (향후 ja/, zh/ 추가)
│   ├── utils/
│   │   ├── kst.ts                      # Asia/Seoul 포맷·오늘 날짜·maxAdvanceDays(21일)·시계 오프셋 보정
│   │   ├── emailTypo.ts                # Damerau-Levenshtein(거리≤2) 기반 15개 글로벌·아시아 도메인 오타 감지·교정 제안
│   │   ├── phone.ts                    # 전 세계 국가코드 검색 목록(+886 포함) 및 E.164 정규화
│   │   ├── policy.ts                   # POLICY_VERSION 상수 및 정책 메타데이터
│   │   └── ics.ts                      # 캘린더(.ics) 생성 (TZID=Asia/Seoul)
│   ├── App.tsx
│   └── main.tsx
├── tests/
│   ├── unit/                           # Vitest + RTL + MSW 단위·통합 테스트
│   └── e2e/                            # Playwright E2E 시나리오
└── docs/
    ├── booking-spec.md
    └── policies/
        └── booking-policy.md
```

### 6.4 OpenAPI 계약 연동, CI 드리프트 검증 및 표준 에러 코드 i18n 매핑
- **타입 생성 및 CI 드리프트 검증:**
  - `wangbijib-rms-api`가 생성하는 `openapi.json`을 기준으로 `pnpm generate:api`(`openapi-typescript`)를 실행해 `src/api/schema.d.ts`를 갱신한다.
  - CI 파이프라인에서 스펙 기준 재생성 후 `git diff --exit-code src/api/schema.d.ts`를 검사해 백엔드 스펙과 프론트엔드 타입 간 드리프트(불일치)를 PR 단계에서 자동 차단한다.
- **표준 에러 코드 1:1 i18n 매핑 (`errors` 네임스페이스):**

| HTTP | 표준 에러 코드 | 사용자 안내 및 프론트엔드 복구 동작 |
|---|---|---|
| `400` | `VALIDATION_ERROR` | 입력 필드 검증 오류 메시지 바인딩 |
| `400` | `MAX_PAX_EXCEEDED` | 지점 최대 인원 안내 + 80인 이상 시 `wangbijib@gmail.com` 문의 링크 |
| `400` | `DATE_OUT_OF_RANGE` | KST 기준 오늘~21일 이내 날짜만 선택 가능 안내 + Step 2 캘린더 복귀 |
| `400` | `TURNSTILE_FAILED` | 봇 검증 만료/실패 안내 + Turnstile 위젯 자동 리셋 |
| `404` | `NOT_FOUND` | 요청한 지점 또는 예약을 찾을 수 없음 안내 |
| `404` | `INVALID_MANAGE_TOKEN` | 만료/무효화된 링크(토큰 회전 포함) 안내 + `/manage/find` 이동 버튼 |
| `409` | `SLOT_FULL` | 선택 시간대 마감 안내 + Step 2(또는 변경 모달) 슬롯 자동 재조회 |
| `409` | `BRANCH_CLOSED` | 해당 일시 영업 종료/휴무 안내 + Step 2 슬롯 자동 재조회 |
| `409` | `CUTOFF_EXCEEDED` | 신규(6시간 전)·변경(30분 전)·취소(1분 전) 마감 경과 안내 + `wangbijib@gmail.com` 안내 |
| `409` | `DEPOSIT_EXPIRY_EXCEEDED` | 기존 가승인 29일 만료(`expiresAt - 24h`) 초과 날짜 변경 불가 안내 + 취소 후 재예약 동선 |
| `409` | `IDEMPOTENCY_MISMATCH` | 동일 `Idempotency-Key`에 서로 다른 요청 본문 전송 시 충돌 안내 + 새 UUID `Idempotency-Key` 생성 후 재시도 유도 |
| `409` | `MODIFY_RESTRICTED_PENALTY_WINDOW` | 보증금 예약 위약금 구간(`D-2 00:00 KST` 이후, `daysUntilVisit <= 2`) **날짜 변경(연기)** 셀프 불가 안내(동일 날짜 시간·인원 증감·요청사항은 변경 마감 30분 전까지 수정 가능) + `wangbijib@gmail.com` 문의 링크 |
| `409` | `PAYMENT_TTL_EXPIRED` | 15분 결제 대기 만료(지연 승인 시 자동 `Void`) 모달 — 신규 9인+ 예약은 Step 2 재예약 유도, 인원 증원 차액 추가 가승인은 기존 확정 예약(원래 인원·원래 가승인) 무변경 안전 유지 안내 후 변경 폼 복귀 |
| `409` | `CONFLICT` | 동시 요청 상태 충돌 안내 + 최신 상태 자동 재조회 |
| `422` | `PAYMENT_AUTHORIZATION_FAILED` | 카드 승인 거절 안내 + 다른 카드 재시도(남은 TTL 내) |
| `429` | `RATE_LIMITED` | 요청 횟수 초과 안내 + 잠시 후 재시도 유도 |
| `500` | `INTERNAL_ERROR` | 일시적 서버 오류 안내 + 재시도 및 `wangbijib@gmail.com` 문의 안내 |
| `502` | `PAYMENT_PROVIDER_ERROR` | 결제 대행사(PayPal) 일시 장애 안내 + 남은 TTL 내 재시도 유도 |

### 6.5 공개 API 통신 보안 및 보안 헤더(`public/_headers`)

`wangbijib-rms-booking`은 브라우저에서 실행되는 비회원 공개 SPA이므로 클라이언트에 비밀 API 키나 OAuth 시크릿을 저장하지 않는다. 대신 엔드포인트별 다계층 방어와 Cloudflare Pages 응답 헤더를 적용한다.

```text
# public/_headers
/*
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://www.paypal.com https://www.sandbox.paypal.com; frame-src https://challenges.cloudflare.com https://www.paypal.com https://www.sandbox.paypal.com; connect-src 'self' https://api.wangbijib-restaurant.com https://dev-api.wangbijib-restaurant.com https://www.paypal.com https://www.sandbox.paypal.com https://challenges.cloudflare.com; img-src 'self' data: https://www.paypalobjects.com; style-src 'self' 'unsafe-inline';
```

| 대상 구간 | 방어 방식 | 목적 / 구현 원칙 |
|---|---|---|
| **전 구간 공통** | HTTPS (TLS 1.3) + CORS 화이트리스트 + `public/_headers` | `Referrer-Policy: no-referrer`로 `/r/:token` 외부 링크 클릭 시 토큰 리퍼러 유출 원천 차단, CSP로 허용 스크립트·프레임 최소화 |
| **지점·슬롯 조회 (`GET /public/branches`, `availability`)** | IP 기반 Rate Limit | 과도한 크롤링·슬롯 조회 폭주 차단 |
| **예약 생성 · 링크 재발송 (`POST /public/reservations`, `resend-link`)** | **Cloudflare Turnstile** + 강한 Rate Limit + **`Idempotency-Key` 헤더** | Turnstile 1회성 토큰 검증으로 봇/매크로 차단, UUID `Idempotency-Key`로 더블클릭·재시도 중복 예약 방지 |
| **비회원 예약 관리 (`/public/manage/:token`)** | **256-bit 랜덤 관리 토큰** (DB `SHA-256` 해시 보관) + **토큰 회전** | 링크 보유자만 접근 가능, `/manage/find` 재발송 또는 이메일 오타 교정 시 새 토큰 발급 및 기존 링크 즉시 무효화 |
| **단체 보증금 결제 (`POST .../paypal/authorize`, `POST /public/manage/:token/paypal/authorize-additional`)** | **PayPal 서버측 직접 검증** + **`Idempotency-Key` 헤더** | 백엔드가 `orderId`를 PayPal REST API로 직접 검증(금액·통화 위변조 차단) 및 최초·차액 추가 가승인 중복 콜백 멱등 처리 |

### 6.6 UX 견고성, 접근성(a11y), 테스트 전략
- **History 연동 모바일 뒤로가기:** 위저드 Step 1~4 전환 시 브라우저 History 상태(`history.pushState` / 쿼리 또는 라우터 state)를 동기화해 모바일 뒤로가기 제스처 시 앱을 벗어나지 않고 직전 스텝으로 이동한다. Step 4에서는 확인 모달로 의도치 않은 결제 이탈을 방지한다.
- **접근성(a11y) 및 `ErrorBoundary`:**
  - 모든 폼 입력·슬롯 버튼·모달에 시맨틱 태그, `aria-label`, 포커스 트랩(모달), 44×44px 이상 터치 타깃, WCAG AA 명도 대비를 적용한다.
  - 에러 배너, 슬롯 잔여 수 갱신, 15분 결제 타이머 경고에는 `aria-live="polite"`/`role="alert"`를 적용해 스크린리더에 전달한다.
  - 루트 전역 `ErrorBoundary`와 Step 4 결제 전용 `ErrorBoundary`를 분리 배치해 예기치 않은 런타임 예외 발생 시 백지 화면 대신 안전한 복구 UI(새로고침 / 처음으로 / `wangbijib@gmail.com` 안내)를 노출한다.
- **테스트 전략 (Vitest · MSW · Playwright):**
  - **단위·통합 테스트 (`Vitest` + `React Testing Library` + `MSW`):**
    - KST 날짜/21일(`maxAdvanceDays`) 범위 계산, 신규 6시간/변경 30분/취소 1분 마감 경계, 서버 `Date` 헤더 시계 오프셋 보정, `Lunch (~16:30)` / `Dinner (17:00~)` 2섹션 슬롯 그룹핑 및 `BREAK_TIME` 다국어 배지 표시.
    - Damerau-Levenshtein(거리 ≤ 2) 기반 15개 글로벌·아시아 도메인 이메일 오타 교정 제안, 전체 국가코드 검색(`+886` 포함) 및 E.164 정규화, `policyAgreed`/`policyVersion`(`"2026-12-v1"`) 필수 제출 검증.
    - MSW 기반 API 모킹으로 Step 1→4 플로우(Step 4 4단계 위약금 표·`D-2`~당일 신규 예약 경고 배너·동의 체크박스 포함), `sessionStorage` 새로고침 복구, `onCancel`/`onError`/SDK 로드 실패 복구, `/r/:token` 인원 증가 차액 추가 가승인(`requiresAdditionalDeposit: true` → `AdditionalDepositModal` Lazy Load·`sessionStorage` 복구·`Idempotency-Key` → `authorize-additional` 완료 및 취소·이탈·15분 만료 시 기존 확정 예약 안전 유지 안내), 인원 축소(9인+ 구간 내 및 8인 이하 축소) 보증금 유지 배너(감액·자동 `Void` 없음), `totalAuthorizedAmountUsd`·`payments[]` 다중 가승인 내역 표시, `DEPOSIT_EXPIRY_EXCEEDED`, `D-2` 이후 날짜 변경만 `MODIFY_RESTRICTED_PENALTY_WINDOW` 잠금(인원 증감 허용), 취소 모달 `cancellationPreview`(원래 `totalAuthorizedAmountUsd` 기준) 빨간 경고 배너 + 필수 확인 체크박스 분기 검증.
  - **E2E 테스트 (`Playwright`):**
    - 모바일 뷰포트(390×844) 중심 핵심 여정: 딥링크(`?store=&lang=`) 진입, 1~8인 즉시 확정, 9인+ PayPal Sandbox 가승인 완료, `/r/:token` 변경·취소, `/manage/find` 재발송, History 뒤로가기 동작 검증.

---

## 7. 기존 Elfsight + `CustomJs.js` 대비 개선·대체 매핑표

| 기존 기능 / 문제점 (Elfsight + `CustomJs.js`) | 신규 `wangbijib-rms-booking` + `wangbijib-rms-api` 대체 방식 | 개선 효과 |
|---|---|---|
| **[기능 1] DOM 감시 기반 `maxPax` · 필수값 검증** (`MutationObserver` + 해시 클래스 우회) | React Hook Form + Zod 클라이언트 검증 + API `400 MAX_PAX_EXCEEDED` 이중 검증 + 80인+ 문의 안내 | DOM 구조 변경에 취약한 스크립트 제거, 정확한 실시간 피드백 |
| **[기능 2] 9인 이상 제출 직전 경고 모달 → 수동 메일 결제 링크 발송** | Step 2 보증금 사전 산출 표시 + Step 4 `DepositPaymentAdapter`(PayPal SDK 지연 로드) 인라인 카드 가승인(`AUTHORIZE`) | 예약 즉시 확정, 정상 방문 시 수동 `Void` 또는 `D+3` `Auto-Void`로 결제 수수료 0원, 향후 결제사 확장 용이 |
| **[기능 3] 본점(`Main Store`) 버튼 DOM 비활성화** | DB `branches.booking_mode = "WALK_IN_ONLY"` 기반 네이티브 워크인 전용 카드(`Not Available` 비활성 버튼) 렌더링 (`HIDDEN` 지점은 API 응답에서 자동 제외) | 코드 수정 없이 관리자 콘솔에서 지점 예약 모드(`ONLINE` / `WALK_IN_ONLY` / `HIDDEN`) 즉시 제어 |
| **[기능 4] `Read more`/`more` 자동 클릭 펼치기** | `descriptionI18n` 기반 지점 설명 기본 전체 렌더링 | 화면 깜빡임 및 접힘 이슈 제거 |
| **[기능 5] 하드코딩된 `STORE_CONFIGS.rules` & 휴무 배열로 시간 버튼 숨김/비활성** | DB `branch_operating_hours`(`operatingHours`: 요일별 영업시간·휴무·브레이크타임) + 날짜 지정 `slot_overrides` + `bookingCutoffHours(6h)` + 실시간 슬롯 정원을 서버 `availability` API에서 통합 평가, 프론트엔드 `Lunch (~16:30)` / `Dinner (17:00~)` 2섹션 그룹핑 및 `BREAK_TIME` 다국어 배지 렌더링 | 지점 카드 실제 운영시간 표시, 영업시간 외 자동 미노출·레스토랑 맥락에 맞는 시간 그룹핑·다국어 브레이크타임 안내, 특정일 휴무/단축 즉시 반영 및 오버부킹 원천 차단 |
| **[기능 6] 모바일 지점 설명 `<br>/<b>/<i>` 문자열 파싱 복구** | `descriptionI18n` 기반 네이티브 React 컴포넌트 구조화 렌더링 | 모바일·데스크톱 동일 레이아웃, XSS 안전 |
| **[기능 7] CSS 가상요소(`::before`/`::after`)로 `✨ Newly Opened` 배지 삽입** | 지점 데이터 기반 네이티브 Badge 컴포넌트 | 지점명 텍스트 파싱 의존성 제거, 유지보수 단순화 |
| **[기능 8] DOM 형제 삽입으로 `🧀 Free Grilling Cheese...` 프로모션 줄 추가** | DB `branches.promo_text_i18n`(`promoTextI18n`) 기반 카드 내 프로모션 컴포넌트 | 관리자 콘솔에서 프로모션 문구 즉시 수정·통합 JSONB 다국어 지원 |
| **브라우저 번역 시 스크립트 파싱 깨짐 (`translate="no"` 임시 패치)** | 자체 다국어(`react-i18next`: `en`/`ko` + `ja`/`zh` 확장, `en` 폴백) 및 통합 JSONB 지점 다국어(`nameI18n`, `descriptionI18n`, `promoTextI18n`) | 브라우저 번역 없이 네이티브 다국어 제공, 파싱 오류 0건 |
| **이메일 오타 미검증 → 바운스·확인 메일 미수신 다발** | Step 3 Damerau-Levenshtein(거리 ≤ 2) 기반 15개 글로벌·아시아 도메인 실시간 오타 감지 + 원클릭 교정 제안 | 일본·대만·홍콩·싱가포르·서구권 고객의 잘못된 이메일 입력 사전 차단 |
| **Step 3 하단 인원 자유입력 & `30 minutes` 종료시각 오해 유발** | Step 2 숫자 스테퍼로 인원 선택 이동 + 시작 시각만 단독 표시 + Live KST 시계 | 전화번호 오입력·시차/종료시각 혼동 제거, 9인+ 보증금 사전 인지 |
| **예약 후 고객 셀프 조회·변경·취소 불가** | 비회원 토큰 기반 `/r/:token` 조회·변경(방문 30분 전 마감)·취소(방문 1분 전 마감) + `/manage/find` 토큰 회전 재발송 | 매장 직원의 반복 이메일 응대 대폭 절감, 보안 강화 |
