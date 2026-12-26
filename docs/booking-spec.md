# Wangbijib RMS Booking — 고객 예약 프론트엔드 설계서

**프로젝트명:** wangbijib-rms-booking  
**문서 유형:** 프론트엔드 화면·UX 상세설계  
**문서버전:** Draft 0.82
**최근작성일:** 2026.12.26 19:20:29
**상위 문서:** [wangbijib-rms-api/README.md](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/README.md)  
**관련 정책 문서:** [고객 예약 및 서비스 정책서 (booking-policy.md)](policies/booking-policy.md)

---

## 1. 서비스 개요 및 진입 구조

### 1.1 목적 및 범위
`wangbijib-rms-booking`은 Wangbijib 및 Hansik Wangbijib 9개 지점의 **해외(외국인) 고객** 을 위한 자체 온라인 예약 웹 애플리케이션이다. *(국내 고객은 캐치테이블·네이버예약 별도 운영)* 기존 Squarespace 내 Elfsight 예약 위젯과 `CustomJs.js` 패치 스크립트를 완전히 대체하고, **신규 예약 접수 → 예약금 대상(기본 5인 이상) 예약금 카드 가승인 → 비회원 예약 조회·변경·취소** 까지 일관된 웹 경험을 제공한다.

### 1.2 Squarespace 진입 및 딥링크 구조
- **전용 도메인 이동:** Squarespace 홈페이지(`https://www.wangbijib-restaurant.com/`, 상단 메뉴: `Menu`, `Branches`, `Reservations`)의 `Reservations` 메뉴 및 지점별 예약 버튼 클릭 시 `https://booking.wangbijib-restaurant.com`으로 이동한다.
  - 이중 `iframe`(Squarespace → Booking → PayPal JS SDK / 3DS) 중첩 시 브라우저 보안 정책으로 결제창이 차단되고 모바일 스크롤·키보드 이슈가 발생하므로 독립 페이지를 표준으로 한다.
- **URL 딥링크 파라미터:**
  - `?store=<slug>`: `bookingMode === "ONLINE"`인 유효한 지점 `slug`(예: `?store=myeongdong-central`)가 전달되면 Step 1에서 해당 지점을 사전 선택하고 바로 Step 2(날짜·시간·인원)로 진입한다. 워크인 전용 지점(`bookingMode === "WALK_IN_ONLY"`, 예: `myeongdong-main`)이나 유효하지 않은 `slug`(API에서 제외된 `HIDDEN` 지점 포함)는 Step 1에 머무르며 안내 배너를 노출한다.
  - `?lang=<locale>`: 지원 언어(현재 `en`, `ko`, `ja`, `zh-Hans`, `zh-Hant` — `src/i18n/index.ts` `SUPPORTED_LOCALES` 목록, 대소문자 무관 정확한 코드만 인정: `?lang=zh-hant` → `zh-Hant`)를 즉시 적용하고 `localStorage`(`wbj_locale`)에 저장한다. 파라미터·저장값이 없으면 브라우저 언어 목록(`navigator.languages`)에서 지원 언어를 순서대로 찾아 쓰고(5.1절 매핑), 없으면 `en` 이다. 선택 목록 순서·자국어 이름은 English, 한국어, 日本語, 简体中文, 繁體中文 이다. 언어 추가는 로케일 파일 + `SUPPORTED_LOCALES`·`LOCALE_LABELS`(선택 목록의 자국어 이름)·i18n `resources` 항목 추가로 끝나도록 목록 기반으로 처리한다.
- **브랜드 통일성 & 모바일 우선(Mobile-First):**
  - **공식 홈페이지 GNB 미러링(`BrandHeader`):** 고객이 같은 사이트로 느끼도록 Squarespace 공식 홈페이지 헤더를 그대로 재현한다. 2026.12.05 공식 사이트를 Playwright로 실측(1440·1280·1024·768·390·375px, computed style·요소 좌표·헤더 영역 픽셀 비교)한 값 기준.
    - 데스크톱(폭 800px 이상, Squarespace 기준과 동일): 왼쪽 공식 로고 이미지(`public/brand/wangbijib-logo.png`, 공식 CDN `wangbijib-logo-2025.png` 와 픽셀 동일, 높이 70px), 여백 좌우 `4vw`·상하 `2vw`(1440px에서 헤더 높이 127.6px), 오른쪽 메뉴 `Menu` → `Branches` → `Reservations`(15px/21px, 검정, 항목 간격 `1.5vw`) 순서와 Instagram 아이콘(Squarespace 기본 Instagram 글리프, 24px, 메뉴와 간격 `2.5vw`, 오른쪽 끝은 `4vw` 여백선에 맞춤). hover 효과는 공식과 같이 없고, 현재 항목만 1px 밑줄(글자 상자 하단에서 1.5px 위)이다. 헤더는 공식과 같이 흰 배경·비고정(스크롤 시 함께 이동)이다.
    - 모바일(800px 미만): 여백 `6vw`, 로고 높이 45px(768~799px는 70px), 오른쪽 두 줄 햄버거(35px·1px 선, 선 간격 11px, 47px 폭 버튼 — 공식 37px 높이를 터치 영역 44px로 키우고 중심은 동일).
    - 링크: 로고는 `https://www.wangbijib-restaurant.com/`, `Menu`·`Branches`는 공식 사이트 절대 URL(`/menu`, `/branches`)로 **같은 탭** 이동(`target="_blank"` 금지). `Reservations`는 현재 항목(`aria-current="page"`, 밑줄)으로 예약 홈(`/`, 위저드 초기화)으로 이동한다. Instagram 아이콘은 공식과 같이 새 탭(`noopener noreferrer`)으로 `@wangbijib_official` 을 연다(공식 헤더 아이콘은 현재 Squarespace 기본값 `instagram.com/squarespace` 를 가리키는 설정 누락이라 예약 사이트는 실제 계정으로 연결).
    - 헤더(GNB)에는 공식 사이트에 없는 항목을 두지 않는다. 메뉴명(`Menu`·`Branches`·`Reservations`)은 선택 언어와 관계없이 항상 영어로 표시한다(공식 사이트에 언어 전환이 없음). (공식 메뉴 ↔ 예약 사이트를 오갈 때 헤더가 바뀌지 않도록). 모바일은 헤더에 로고·햄버거(두 줄)만 두고, 햄버거를 누르면 공식과 같은 전체 화면 흰 메뉴를 연다: 상단은 헤더와 같은 위치의 로고와 X 닫기(28px 선 두 개를 ±45° 회전, 햄버거와 같은 자리), 가운데 정렬 `Menu`·`Branches`·`Reservations`(글자 크기 576px 미만 `8.5vw`·576~767px `6.6vw`·768px 이상 `6vw`, 항목 상하 `3vw`, 밑줄 없음), 하단 Instagram 아이콘(25px, 55px 행, 아래 여백 `6vw`). 메뉴는 공통 `Modal` 을 사용해 ESC 닫기·포커스 트랩·닫기 버튼 초기 포커스·햄버거로 포커스 복귀, `aria-expanded`·`aria-label`(`Open Menu`/`Close Menu`)을 적용한다.
    - **예약 조회·언어 선택 바(`LocaleBar`):** `Find My Reservation`(예약 조회, 돋보기 아이콘, `/manage/find`, 해당 페이지에서는 `aria-current="page"`) 링크와 언어 선택(지구본 아이콘 + 자국어 이름 드롭다운, `aria-label` `Language`/`언어`)을 함께 오른쪽 정렬(예약 조회가 언어 선택 바로 왼쪽, 바 왼쪽은 비움)한 작은 바를 헤더 아래·스텝 표시 위에 둔다. 예약 위저드뿐 아니라 완료·관리(`/r/:token`)·예약 조회·404 화면 등 모든 페이지에 같은 위치로 표시한다(13~14px 회색 글씨, 최소 높이 40px 터치 영역, 키보드 포커스 링 `#8B2635`, 360px 폭에서도 가로 넘침 없음).
    - **환경 표시(`EnvBanner`, v0.13.0):** `VITE_APP_ENV` 가 `local`·`dev` 이면 모든 페이지 화면 맨 위 가운데에 작은 호박색 배지(`LOCAL 환경`/`DEV 환경`, 콘솔과 같은 모양)를 고정으로 띄운다. 클릭이 통과하고(`pointer-events-none`) 레이아웃을 밀지 않는다. `prod` 는 표시하지 않는다.
    - 기존 헤더의 `Official Site` 새 탭 링크는 제거했다(로고·메뉴가 공식 사이트로 같은 탭 복귀). Step 5의 `Back to Official Website` 링크도 같은 탭이다. 예약 사이트 → 공식 사이트 링크는 모두 같은 탭이며, 새 탭은 외부 소셜(Instagram)과 Google 지도만 허용한다.
  - **푸터(`BrandFooter`):** 공식 푸터(영업시간·지점·소셜 3열, 하단 스크롤 띠)는 따라 하지 않고 가운데 공식 로고만 둔다(높이 70px, 상하 여백 48px, 대체 텍스트 `Wangbijib`, 링크 없음). 링크·주소·소셜·띠·저작권 문구는 두지 않는다.
  - **하단 문의 안내(`BookingHelpNote`):** 예약 화면의 모든 단계(Step 1~4 위저드 본문 끝, Step 5 완료 화면 끝 — 요약 없이 직접 들어온 완료 화면 포함)에 흰 바탕 테두리 카드(`rounded-xl` · `#E7E2DA` 테두리 · `p-4`, 본문 `text-base` · `stone-800`, 가운데 정렬, 메일 링크는 굵은 `#8B2635` 밑줄 — 예전 Step 1 기타 문의 카드와 같은 모양)로 "오류가 발생하거나 예약이 잘 되지 않으면 `wangbijib@gmail.com` 으로 문의해 주세요."(`booking:helpContactNotice`, 5개 언어)를 둔다. 주소는 `CONTACT_EMAIL` 의 `mailto:` 링크(`translate="no"`)다. 위저드 레이아웃(`BookingWizard`)에 한 번만 두어 단계마다 중복하지 않으며, 하단 선택 요약 바(sticky)는 단계 본문 안에서 끝나므로 이 줄을 가리지 않는다. 관리 화면(`/r/:token`·`/manage/find`)에는 두지 않는다.
  - **파비콘·제목·글꼴:** 공식 사이트 파비콘(소유주 로고, Squarespace에 올린 1000×1000 이미지)을 받아 `public/favicon.png`(48px)·`public/apple-touch-icon.png`(180px)로 둔다(공식에는 apple-touch-icon 지정이 없어 같은 이미지로 생성). 문서 제목은 공식 패턴 `<페이지> | <사이트>` 를 따라 `Reservations | Wangbijib Seoul`(ko `예약 | Wangbijib Seoul`, ja `ご予約 | Wangbijib Seoul`, zh-Hans `预订 | Wangbijib Seoul`, zh-Hant `線上訂位 | Wangbijib Seoul`)이며 언어 변경 시 제목과 `<html lang>`(활성 코드)을 함께 갱신한다. 공식 글꼴은 Squarespace 라이선스의 Adobe Fonts(Typekit) `acumin-pro-semi-condensed`(본문·메뉴)와 `kepler-std-condensed-display`(대형 제목)라 재사용할 수 없으므로, Playwright로 무료 후보(Barlow·Archivo·IBM Plex·Fira·Roboto·Open Sans·Sofia·Saira 등 Semi/Condensed 계열)를 공식 메뉴 글자 폭·모양과 비교해 가장 가까운 **Encode Sans Semi Condensed** (OFL, 400·600, `@fontsource` 자체 호스팅, CSP 변경 없음, 15px 기준 `Menu`·`Reservations` 폭이 공식과 1px 이내)를 사이트 전체 기본 글꼴로 쓴다(한글은 시스템 글꼴로 대체). Encode Sans에는 CJK 글리프가 없으므로 `body:lang(ja|zh-Hans|zh-Hant)`에서 언어별 시스템 글꼴(ja `Hiragino Sans`·`Noto Sans JP`·`Yu Gothic`·`Meiryo`, zh-Hans `PingFang SC`·`Noto Sans SC`·`Microsoft YaHei`, zh-Hant `PingFang TC`·`Noto Sans TC`·`Microsoft JhengHei`)로 대체해 한자가 한국어 자형(`Noto Sans KR`)으로 그려지지 않게 한다(웹폰트 추가 없음). 페이지 배경은 공식과 같은 흰색(`#FFFFFF`)이며 버튼 등 예약 UI 강조색(`#8B2635`)은 유지한다.
  - **가독성 (구체화):** 고령 외국인 고객도 읽기 쉽게 Step 1~3 본문은 16px 이상, 지점명·섹션 제목 18~20px, 지점 메타(최대 인원·오늘 영업시간·주소)·도움말·오류 문구는 14~16px에 `stone-700` 이상 진한 색(실제 내용에 `stone-400/500` 금지, WCAG AA 4.5:1 이상)을 쓴다. 버튼·날짜 칩·시간 버튼·인원 스테퍼는 터치 영역 48px 이상, 입력칸은 16px(iOS 확대 방지)·높이 48px. Step 1 안내는 예약 가능 기간("방문일 기준 최대 N일 전부터 예약할 수 있습니다(한국 시간).", N 은 `maxAdvanceDays`)과 신규·변경·취소 마감(기본 6시간·30분·1분, 서버 값 표시)을 접지 않고 한 문단으로 항상 보여 준다(2026.12.14 접이식 제거). 시간대 안내는 모든 화면 상단(예약 조회·언어 선택 줄)에 한 줄("모든 시간은 한국 표준시(서울) 기준입니다" + 안내 앞 정보 아이콘, 흰색 시계 칩 "🕒 현재 시각 12월 7일 (월) 2:37 AM"(en "🕒 Current time Mon, Dec 7, 2:37 AM", 라벨은 연한 색·시각은 굵게, 1초마다 확인해 분이 바뀌면 바로 갱신·초는 표시하지 않음) — 날짜는 화면 언어, 시각은 언어와 관계없이 12시간제)로 표시한다(5.2절), Turnstile 위젯은 가운데 정렬. 스텝바 라벨은 진행·완료 단계를 굵고 진하게 표시한다. 레이아웃·브랜드색은 그대로다.
  - **Squarespace 측 설정(운영 컷오버 시):** 공식 사이트 `Reservations` 메뉴 링크를 `https://booking.wangbijib-restaurant.com` 으로 바꾸고 **새 탭에서 열기(Open in new tab)를 끈다**. 모바일 메뉴 상단의 헤더 버튼 `Reservations` 도 운영 주소로 바꾸고 새 탭을 끈다. (2026.12.17 공개 페이지 HTML 확인: 데스크톱 메뉴·모바일 메뉴의 `Reservations` 는 `https://booking.wangbijib-restaurant.com` 으로 바뀌었다. 홈페이지 본문의 `BOOK NOW`/`Book Now` 버튼 4개도 2026.12.17 `booking.` 으로 바뀌어 `/reservations` 를 가리키는 링크는 없다. 옛 외부 링크용 `/reservations` → `https://booking.wangbijib-restaurant.com` 301 URL 매핑도 2026.12.17 적용했다(`curl -sI` 로 `301` 확인). 남은 전환: Google 비즈니스 프로필 예약 링크(변경 안내 공지 완료 2026.12.18, 반영 확인 대기), Elfsight 해지(2026.12 말까지 지켜본 뒤 해지 예정).)
  - **교차 도메인 분석(analytics):** 보류. 공식 사이트 제작자와 협의 후 결정한다(예약 사이트에는 현재 분석 스크립트 없음).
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
| `/` | 신규 예약 위저드 | 공개 (`?store=`, `?lang=`, History step 연동) | Step 1(지점) → Step 2(일시·인원) → Step 3(정보) → Step 4(예약금 대상 결제) |
| `/confirmed/:code` | 예약 확정 완료 | 완료 직후 세션 상태 또는 제한 안내 | 예약번호(예약 조회용 보관 강조), KST 일시, 지점 지도, 관리 링크 메일 확인 안내 |
| `/r/:token` | 비회원 예약 관리 | 관리 토큰 (이메일 링크 또는 예약 조회로 진입, `GET /public/manage/:token`) | 예약 상세 조회, 마감시간 내 변경·취소, 이메일 주소 수정, 예약금 상태 확인 |
| `/manage/find` | 예약 조회 | 공개 (Turnstile 보호) | 탭 ① 예약번호 + 이메일 또는 전화번호로 즉시 조회(`POST /public/manage/lookup` → `/r/:token` 이동) / 탭 ② 이메일만 입력 시 해당 이메일의 방문 전 확정 예약 관리 링크 메일 발송(없으면 `예약 정보가 없습니다`)(`POST /public/manage/resend-link`, 기존 링크 유지) |
| `*` | 404 / 만료 링크 | 공개 | 잘못된 경로 안내 및 새 예약(`/`) · 예약 조회(`/manage/find`) 이동 |

- **오류 화면:** 공통 상태 화면 `StatusPage`(콘솔과 같은 디자인 — 아이콘 원·`404`/`500` 코드·제목·설명·버튼, 원문 오류·모듈명 비노출): `404`(없는 주소·만료 관리 링크), `500`(렌더링 오류 `ErrorBoundary`·지점 목록/관리 상세 첫 로딩 실패, 다시 시도 버튼), 새 버전(배포 후 옛 파일 로드 실패 시 `vite:preloadError`로 1회 자동 새로고침, 10초 내 재실패면 안내). 입력·저장·결제 중 서버 오류는 전체 화면으로 넘기지 않고 그 자리에 안내한다(입력값 보존). Step 4 결제 영역의 렌더링 오류도 결제 전용 `ErrorBoundary` 가 그 자리에서 받는다(6.6절).

> **보안 원칙:** `/confirmed/:code`는 예약번호만으로 타인의 개인정보를 조회할 수 없도록 별도 조회 API를 두지 않는다(예약번호 단독 조회 불가 — 조회는 `/manage/find`에서 예약번호 + 이메일 또는 전화번호 2요소로만 가능). 예약 완료 직후 브라우저 `sessionStorage`에 저장된 요약 정보(확정·가승인 응답의 관리 토큰 포함, 같은 탭에서만 유지)만 표시하며, 새 탭/만료 세션으로 직접 진입 시 "확인 이메일에서 예약 상세와 관리 링크를 확인하거나, 예약 조회에서 예약번호와 이메일 또는 전화번호로 조회해 주세요" 안내와 `/manage/find` 버튼을 노출한다.

---

## 3. 단계별 예약 플로우

상단에 진행 단계 표시기(Stepper)를 고정 노출하며(현재 단계는 꽉 찬 색이 아닌 샌드 원 `--select-bg` `#ECDFCC`(테두리 없음) + 브라운 숫자·굵은 글자 `--select-fg` `#6E4B2A`(원 안 숫자 대비 5.9:1, 흰 바탕 글자 7.8:1 — 선택한 날짜·시간과 같은 선택 색) — 테마색 `#8B2635` 의 꽉 찬 색은 다음 단계 버튼에만; 완료 단계는 연한 웜 그레이 원 `--brand-step-done` `#A8A29E` 에 흰 체크(장식, 2.5:1 — 의미는 단계 이름이 전달, 숫자는 화면 낭독기용 `sr-only`) + 단계 이름 `font-medium` `stone-500`(4.8:1), 남은 단계 회색, v1.0.2), 1~8인은 4단계(Step 1→2→3→5), 9인 이상은 5단계(Step 1→2→3→4→5)로 자동 분기한다. 각 스텝 전환은 브라우저 History와 연동해 모바일 뒤로가기 제스처 시 앱 이탈 대신 이전 스텝으로 자연스럽게 복귀한다(6.6절 참조). 스텝이 바뀔 때마다(앞·뒤 모두, Step 3 → Step 4 포함) 화면을 즉시(부드러운 스크롤 없이) 맨 위로 올린다. Step 3의 성명 자동 포커스와 Step 2 상단 배너는 그대로 보인다.

### Step 1: 지점 선택

`GET /public/branches` 응답(통합 다국어 JSONB 맵 `nameI18n`·`descriptionI18n`·`promoTextI18n`, 예약 모드 **`bookingMode: "ONLINE" | "WALK_IN_ONLY"`**, 요일별 `operatingHours[]`: `dayOfWeek`, `isClosed`, `openTime`, `closeTime`, `breakStartTime`, `breakEndTime`)을 기반으로 지점 카드를 렌더링한다. `HIDDEN` 상태 지점은 API 응답에서 제외되어 화면에 노출되지 않는다.

#### 지점별 표시 순서 및 운영시간 요약

- **표시 순서:** 예약 사이트는 따로 정렬하지 않고 `GET /public/branches` 응답 순서(지점 `displayOrder` 오름차순, 같으면 `slug` 순)를 그대로 쓴다. 워크인 전용 지점도 따로 묶지 않고 같은 목록의 제자리에 워크인 카드로 보여 준다(2026.12.17, 이전에는 워크인 전용을 맨 아래 별도 묶음으로 보였음). 순서는 직원이 콘솔 `설정 → 지점 · 영업시간 관리` 의 지점 목록에서 순서 편집(`ADMIN`, `PUT /admin/branches/order`)으로 정하며, 새 지점은 맨 뒤에 붙는다. 아래 표의 순서는 현재 설정 예시다.

| 순서 | 지점명 (`nameI18n.en`) | `slug` | 주소 | `maxPax` | `bookingMode` / 배지·프로모션 | 요일별 운영시간 · 브레이크타임 (`operatingHours`, 서버 평가) |
|---:|---|---|---|---:|---|---|
| 1 | Wangbijib Myeongdong Central Branch | `myeongdong-central` | 2nd Floor, 45 Myeongdong 8na-gil, Jung District, Seoul | 38 | `ONLINE` · `🧀 Free Grilling Cheese on BBQ meat orders` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 2 | Hansik Wangbijib Central Branch | `hansik-central` | B1 Floor, 45 Myeongdong 8na-gil, Jung District, Seoul | 46 | `ONLINE` · `✨ Recently Opened` + `🧀 Free Grilling Cheese on BBQ meat orders` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 3 | Wangbijib Myeongdong Yukho Branch | `myeongdong-yukho` | 64 Namdaemun-ro, Jung District, Seoul | 50 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 4 | Hansik Wangbijib Euljiro Branch | `hansik-euljiro` | 21 Myeongdong 7-gil, Jung District, Seoul | 60 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 5 | Wangbijib Jongno Branch | `jongno` | 24 Samil-daero 15-gil, Jongno District, Seoul | 64 | `ONLINE` | 평일 브레이크타임 `14:00~17:00` / 주말 `openTime = 17:00` (17:00 이전 슬롯 미노출 · 공휴일은 일요일 운영시간 적용 · 특정일 예외는 `slot_overrides`) |
| 6 | Wangbijib City Hall Branch | `city-hall` | 45 Mugyo-dong, Jung District, Seoul | 75 | `ONLINE` | 전요일 브레이크타임 `14:00~17:00` (특정일 예외는 `slot_overrides`) |
| 7 | Wangbijib Myeongdong 2nd Branch | `myeongdong-2nd` | 13 Myeongdong 9-gil, Jung District, Seoul | 40 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 8 | Hansik Wangbijib Myeongdong Branch | `hansik-myeongdong` | 15 Myeongdong 6-gil, Jung District, Seoul | 20 | `ONLINE` | 전요일 운영 (`operatingHours` 기준, 브레이크타임 없음 · 특정일 예외는 `slot_overrides`) |
| 9 | Wangbijib Myeongdong Main Store Branch | `myeongdong-main` | 26 Myeongdong 8ga-gil, Jung District, Seoul | 0 | **`WALK_IN_ONLY` (`Not Available`)** — 워크인 전용 안내 | 온라인 예약 미지원 |

#### 카드 UI 및 공통 안내 구성
- **Step 2 선택한 날짜·시간 (v1.0.2):** 선택한 날짜 칩과 선택한 시간 버튼은 꽉 찬 테마색 대신 현재 단계와 같은 샌드 바탕 `--select-bg` `#ECDFCC` + 브라운 굵은 글자 `--select-fg` `#6E4B2A`(5.9:1, 테두리 없음)로 표시한다. 선택 안 한 칩·버튼과 비활성 버튼은 그대로. 키보드 포커스는 브라우저 기본 외곽선 그대로.
- **지점 카드 제목 (v1.0.2):** Step 1 지점 목록 카드 제목만 영어 지점명 끝의 " Branch" 를 떼고 보여 준다(`Wangbijib Myeongdong Central Branch` → `Wangbijib Myeongdong Central`, 옆 `Select Branch` 버튼과 중복 방지, 화면 표시 전용 — 데이터·다른 화면(Step 2 이후 요약, 선택 바, 예약 관리, 메일)은 전체 이름 그대로, 떼고 나서 비면 전체 이름).
- **시간 범위 표기 (v1.0.2):** 영업시간·브레이크타임 등 시간 범위는 공통 함수 `formatTimeRange` 로 대시 앞뒤에 한 칸씩 띄워 `11:30 AM – 9:00 PM`, `Break Time 2:00 PM – 5:00 PM` 처럼 쓴다(대시는 en dash `–`, 대시 앞은 줄바꿈 안 되는 공백 U+00A0 이라 모바일에서 줄이 바뀌어도 대시가 앞 시간 뒤에 남음). Step 1 오늘 영업시간·주간 영업시간, Step 2 영업시간·브레이크타임, 영업시간 밖 안내(`notOperatingDetail`·`outsideHoursNotice`, 5개 언어)에 적용.
- **배지 & 프로모션:** `isNew`가 있으면 제목 상단에 `✨ Recently Opened` 필 배지(✨ 는 아이콘이 아닌 이모지 문자 U+2728, `aria-hidden`; 두 배지는 같은 모양·높이(테두리 1px·`py-1`·`leading-5`, 이모지와 글자 세로 가운데 정렬) — 신규는 웜 샌드 `--badge-new-bg` `#EFE5D7`(테두리는 투명, 높이 유지용 1px) + 에스프레소 글자 `--badge-new-text` `#3D302A`(대비 10.2:1), ✨ 는 1.15em 크기에 짙은 금색 외곽선(`drop-shadow(0 0 0.5px)` 두 번, `--badge-new-emoji-outline` `#B98424`)을 둬 밝은 바탕에서도 보이게 함, 프로모션은 복숭아색 배지(`--badge-promo-bg` `#FBE3D0` + 글자 `--badge-promo-text` `#9A3412`, 5.9:1) 뒤에 기존 주황 문구(`#B03A0A`)를 8px 간격으로 잇는다(감싸는 상자 없음). 문구가 길면 줄바꿈되고 배지는 첫 줄 옆에 고정(한 줄이면 가운데 정렬), 테마색 `#8B2635` 은 쓰지 않음; 다른 언어 문구는 `신규 오픈`·`ニューオープン`·`新店开业`·`新開幕`), `promoTextI18n`이 있으면 현재 로케일(`promoTextI18n[locale] ?? promoTextI18n.en`) 기준으로 지점명 바로 아래에 주황 강조 줄(`#c2410c`, `🧀 Free Grilling Cheese on BBQ meat orders`)을 노출한다. 문구 앞에는 신규 배지와 같은 모양의 `🎁 Promo` 필 배지(`promo-badge-{slug}`, 🎁 는 `aria-hidden` 이모지, 화면 낭독기가 읽는 일반 텍스트; ko `프로모션`·ja `プロモ`·zh-Hans `优惠`·zh-Hant `優惠`, v1.0.2)를 붙이며, 문구가 없으면 배지도 없다. 예약 관리 화면의 프로모션 줄(`manage-promo`)에도 같은 배지(`manage-promo-badge`)를 붙인다.
- **지점 정보:** 지점명(지점명은 번역하지 않으며 모든 화면 언어에서 영문 `nameI18n.en` 을 표시 — Step 1 카드·선택 바·Step 3/4/5 요약·관리 화면·지점 이동 안내 공통), 주소, 접고 펼 수 있는 **위치 보기** Google Maps 임베드(예약 퍼널 이탈 방지를 위해 외부 Google Maps 링크는 두지 않으며, `googleMapEmbedUrl` 우선 사용·미설정 시 `address` 기반 지도로 폴백), 1팀 최대 예약 인원(`Up to {maxPax} guests`), 다국어 지점 설명(`descriptionI18n[locale] ?? descriptionI18n.en`, 접힘 없이 기본 전체 표시, 줄바꿈·강조 네이티브 렌더링).
- **운영시간 · 브레이크타임 표시:** 각 지점의 `operatingHours[]`(`dayOfWeek`, `isClosed`, `openTime`, `closeTime`, `breakStartTime`, `breakEndTime`)를 기반으로 실제 요일별 영업시간, 휴무일(`isClosed`), 브레이크타임 구간을 현재 로케일(`i18n`) 형식으로 지점 카드 및 정보 영역에 직접 표시한다.
- **워크인 전용 지점 처리 (`bookingMode`):** `bookingMode === "WALK_IN_ONLY"`인 지점(예: 명동본점 `myeongdong-main`)은 워크인 전용 카드로 렌더링하여 실제 운영 문구(`This branch currently accepts walk-in guests only and does not take online reservations.`)를 표시하고 예약 버튼을 `Not Available` 비활성 상태로 둔다. `HIDDEN` 상태 지점은 `GET /public/branches` 응답에서 제외되므로 목록에 표시되지 않는다.
  - **위치 보기 (2026.12.14):** 워크인 전용 카드도 주소 옆에 온라인 예약 지점과 같은 `View location` 토글과 접이식 구글 지도를 둔다(한 번에 한 지점의 지도만 펼친다).
  - **지점 번호 (2026.12.14):** 전 지점 지도가 켜져 있으면 지점 이름 앞에 번호 동그라미(`branch-pin-<slug>`)를 붙인다. 번호는 화면에 보이는 순서(콘솔 지점 순서, 워크인 전용 지점 포함)로 자동으로 매기며, Google 내 지도의 번호 핀과 같은 번호·같은 색(회색 `#757575`)이다. 지도와 코드로 연동되지는 않으므로 지점 표시 순서를 바꾸거나 지점을 추가·숨김하면 내 지도의 항목 순서를 손으로 맞춘다. 지도가 꺼져 있으면 번호도 나오지 않는다. 메인 색(`#8B2635`)은 실행 버튼에만 쓴다.
  - **카드 정리 (2026.12.14):** Step 1 목록 폭은 상단 진행 표시와 같은 864px(`max-w-4xl`)이다. 워크인 전용 카드도 흰 배경이며, `Select Branch` 와 `Not Available` 버튼은 같은 크기(넓은 화면 176×48px, 휴대폰은 카드 가로 전체)이고 화살표 아이콘은 없다.
  - **전 지점 지도 (2026.12.14):** 지점 목록 아래에 모든 지점을 핀으로 표시한 Google 내 지도(My Maps) 임베드를 둔다(제목 `All Locations`, 5개 언어). 화면 너비 2368px(목록 864px + 양쪽에 간격 24px·카드 704px·간격 24px) 이상에서는 목록 오른쪽 여백에 아래 지도 카드의 768px 이상 크기(폭 704px·높이 768px·최대 화면 85%)로 놓이고 스크롤을 따라온다(일반 PC 폭에서는 보이지 않음). 2368px 미만에서는 목록 아래에 두지 않고, 화면 오른쪽 가운데에 고정된 세로 탭(`지도`, 5개 언어, `all-locations-tab`)을 누르면 탭과 지도 카드(`all-locations-card`, 넓은 화면 카드와 같은 제목·테두리 지도, 휴대폰 폭 최대 448px·높이 480px·최대 화면 80%, 768px 이상 폭 최대 704px·높이 768px·최대 화면 85%)가 한 덩어리로 오른쪽 화면 밖에서 서류철처럼 밀려 나온다(페이드 없이 가로 이동만, 약 300ms, 동작 줄이기 설정이면 즉시). 열리면 탭이 카드 왼쪽 손잡이(접기 버튼)가 되고 카드는 화면 오른쪽 끝에 붙으며, 다시 누르면 탭만 남기고 밀려 들어간다. 자리가 없으면 목록 위에 겹쳐 뜨며 배경은 어둡게 하지 않는다(비모달 대화상자, 탭 재클릭·바깥 클릭·Esc 로 닫힘, 별도 닫기 버튼 없음, 열면 포커스가 카드로 가고 Esc 로 닫으면 탭으로 돌아옴, 닫힌 카드는 `inert`). 지도는 처음 열 때 불러오고 이후 다시 불러오지 않는다. 탭은 메인 색 대신 진한 회색(`stone-700`)을 쓴다. 탭이 카드 버튼을 가리지 않도록 이때 목록 오른쪽에 탭 폭(32px)만큼 여백을 둔다. 핀 이름은 지도에 영문으로 입력해 두었고 바탕 지도는 `hl=en` 이다. 지도 주소는 `Step1Branch.tsx` 의 상수 한 곳이며, 지점이 늘거나 바뀌면 Google 내 지도에서 핀만 고치면 된다(재배포 불필요). 콘솔 `설정 → 지점 · 영업시간 관리` 의 `전 지점 지도` 스위치(`GET /public/site-settings` 의 `allLocationsMap`)가 켜져 있을 때만 보이며 기본값은 꺼짐이다. 중심·배율(`ll`, `z=15`)을 주소에 고정해 모든 핀이 보이게 한다. 유료 Maps JavaScript API는 쓰지 않는다. 임베드 상단 막대의 전체 화면·공유 버튼은 Google이 넣는 것으로 끌 수 없다.
  - **결제 키 누락은 오류로 처리 (2026.12.14):** 결제사의 공개 키(`VITE_PAYPAL_CLIENT_ID`, `VITE_STRIPE_PUBLISHABLE_KEY`)가 빌드에 없으면 다른 결제 흐름이나 대체 버튼으로 넘어가지 않는다. Step 3 제출을 막고(예약을 잡지 않음) Step 4·추가 예약금 창에서는 `payment-config-error` 오류 안내를 보여 준다. 예외는 `VITE_APP_ENV=local` 테스트 빌드의 PayPal 대체 버튼 하나뿐이다.
- **예약 안내 문구 (2026.12.14):** Step 1 상단에 예약 가능 기간(`policyFooterNotice`)과 마감 시간(`policyDeadlines`)을 접지 않고 한 문단으로 항상 보여 준다(접이식 `Booking deadlines` 제거). 예약 마감(`bookingCutoffHours`)·고객 변경 마감(`modifyCutoffMinutes`)·고객 취소 마감(`cancelCutoffMinutes`)·예약 가능 기간(`maxAdvanceDays`)은 **전 지점 공통 설정** 이다(콘솔 관리자 설정, API 0.26.0). API 는 공개 지점 목록·관리 상세 `branch` 에 같은 공통 값을 그대로 채워 주므로, 화면은 지점을 고르기 전에도 목록의 첫 지점 값을 쓴다(v0.12.0). 예약 가능 기간의 일수는 첫 온라인 예약 지점의 `maxAdvanceDays` 이고, 온라인 예약 지점이 하나도 없으면(모두 현장 방문 전용) 예약 가능 기간 문장은 빼고 마감 시간만 보여 준다. **마감 시간 문구는 서버 값을 따른다 (v0.12.0):** Step 1 `policyDeadlines`, Step 3 정책 모달(`policySections` 2번), 관리 화면 변경 마감 경과 안내(`modifyCutoffPassed`)의 시간·분은 고정 숫자가 아니라 지점(또는 관리 상세 `branch`)의 세 값으로 채운다(en 은 `1 minute`/`30 minutes` 단·복수, 값은 그대로 표시).
- **매장 공통 안내 블록:**
  - 전 인원(1~79인) 통일 방문일 기준 **최대 `maxAdvanceDays`일 전부터** (KST 자정 기준) 예약 가능. 기본 21일, 최대 30일이며 전 지점 공통 설정이고 지점 API 응답(`maxAdvanceDays`)을 따른다. PayPal 사용 중에는 21일을 넘길 수 없다(API 가드, PayPal 가승인 29일 유효).
  - **신규 예약 마감:** 방문 **6시간 전** (`bookingCutoffHours = 6`) / **고객 변경 마감:** 기존 방문 **30분 전** (`modifyCutoffMinutes = 30`) / **고객 취소 마감:** 기존 방문 **1분 전** (`cancelCutoffMinutes = 1`).
  - **지점 최대 인원 초과 단체는 받지 않는다 (2026.12.14):** 별도 협의 안내를 없앴다. Step 1 하단의 기타 문의 메일 카드와 Step 2 인원 상한 도달 시 기타 문의 안내(`booking:groupContactNotice`)는 2026.12.17 삭제했고, 메일 문의는 모든 단계 공통 하단 안내(`booking:helpContactNotice`) 한 줄로만 알린다.
  - 예약 가능 슬롯이 없더라도 워크인(Walk-in) 방문이 가능함은 Step 2의 빈 시간대 안내 문구(`booking:noSlotsAvailable`)에서 알린다(Step 1 에는 별도 하단 카드가 없고 공통 하단 메일 안내만 있다).

---

### Step 2: 날짜 · 시간 · 인원 선택

선택한 지점 요약 바(지점 변경 버튼 포함) 아래에 **인원 → 날짜 → 시간 슬롯** 순으로 배치한다.

- **하단 선택 요약 바(공통 `SelectionBar`, Step 2·3·4):** Step 2부터 화면 하단에 떠 있는(sticky) 같은 바 1개를 둔다. 왼쪽에 선택한 **지점명(브랜드색)·KST 날짜(요일)·시작 시각** 을 크게(날짜·시각 18~20px 굵게) 표시하고 그 아래 인원(16px 굵게)을 표시한다. 오른쪽(모바일은 아래 전체 폭)에는 단계별 주요 버튼 또는 카운트다운을 둔다: Step 2 `Continue`, Step 3 제출 버튼, Step 4 결제 남은 시간(라벨 `booking:timerBarLabel` — en `Complete your booking in` · ko `예약 완료까지 남은 시간`, 그 아래 작은 글씨 `booking:timerBarNote` — "시간이 지나면 예약 시간 선택부터 다시 진행해야 합니다."). 인원 증가 재승인 창의 작은 타이머는 `booking:timerVisibleLabel`(`Time left`)을 쓴다. sticky 이므로 페이지 끝에서는 본문 흐름 안에 자리 잡아 버튼·푸터를 가리지 않는다(별도 하단 여백 불필요).

#### 1) 인원(`pax`) 선택
- **스테퍼 1개:** `−` 버튼 · 숫자 입력칸 · `+` 버튼(각 44px, 원형 버튼)과 라벨 아래 `Up to {maxPax} guests` 안내만 둔다(이전의 `1`~`8` 빠른 선택 버튼은 제거). 허용 범위는 `1` ~ `min(branch.maxPax, 79)`.
- **초과 입력 자체를 막는다(사후 에러 없음):** 상한보다 큰 값을 입력·붙여넣기하면 즉시 상한으로 고정하고, 상한에서는 `+` 버튼, `1`에서는 `−` 버튼을 비활성화한다. 입력칸은 `type="text"` + `inputMode="numeric"`이며 숫자 외 문자(`-`, `.`, `e` 등)는 지우고 앞자리 `0`도 지운다(`012` → `12`, `0` 단독 입력 불가). 입력칸을 비우면 직전 인원을 유지하다가 포커스를 벗어날 때 직전 값으로 되돌린다. 키보드 `↑`/`↓`로도 1씩 조절한다. 다른 지점에서 넘어온 인원이 이 지점 상한보다 크면 상한으로 맞춘다.
- 이전의 지점 상한 초과·잘못된 값 인라인 에러 문구는 입력이 막히므로 삭제했다. 인원이 상한에 도달하면 안내 문구가 강조색으로 바뀐다. 상한 도달 시 따로 보이던 기타 문의 메일 안내(`booking:groupContactNotice`)는 2026.12.17 삭제했고, 메일 문의는 모든 단계 공통 하단 안내(`BookingHelpNote`)로 알린다.
- **예약금 대상 인원(기본 5인 이상) 선택 시 즉시 안내 배너 노출:**
  - **예약금 대상·금액 판단 (결정 2026.12.26):** 예약금 인원 구간과 금액을 booking 에 박아 두지 않는다. 금액은 `GET /public/branches/:slug/availability` 응답의 `depositRequired`, `depositAmountUsd`(서버 계산)를 그대로 표시하고, 서버 값이 오기 전 예상 금액·구간 표·예약금 필요 여부는 `GET /public/booking-policy` 가 내려 주는 예약금 구간 표(`depositTiers: {minPax, maxPax, amountUsd}[]`, 콘솔 ADMIN 설정, 불러오기 전에는 기본 표)로 계산한다(`calcDepositUsd(pax, tiers)` = pax 가 든 구간의 금액, 어느 구간에도 없으면 `0`). 기존 `DEPOSIT_MIN_PAX = 9`·`pax >= 9` 고정 판단은 없앤다.
  - 차등 예약금 기본 구간 표: 5~8인 `$50`, 9~19인 `$100`, 20~29인 `$200`, …, 70~79인 `$700` (USD). 표 전체를 콘솔 ADMIN 이 바꾸며, 어느 구간에도 들지 않는 인원(구간 사이 빈 인원 포함)은 예약금 없음.
  - **소급 없음:** 이미 만든 예약은 저장된 예약금을 그대로 쓰고, 설정 변경은 이후 신규 예약·인원 변경 시점에만 적용된다(서버 기준).
  - 안내 문구(`booking:depositBanner`): "{pax}인 예약은 `${amount} USD` 카드 가승인이 필요합니다 (정상 방문 또는 D-3 이전 취소 시 전액 해제)." (en: `Reservations for {pax} guests require a ${amount} USD temporary hold on your card (released upon normal visit or cancellation 3+ days prior).`) 고정 인원 기준(`9+`)을 문구에 넣지 않는다. 위약금 구간·자동 해제 기준 등 상세는 Step 3 단체 동의와 Step 4에서 안내한다.

#### 0) 봇 검증 및 예약 세션 (Step 2 진입 시 1회)
- Step 2에 처음 진입할 때 Cloudflare Turnstile을 보이지 않는 모드(필요 시에만 체크박스 노출)로 실행하고, 통과 토큰으로 `POST /public/booking-session`을 호출해 **30분짜리 예약 세션 토큰** 을 받는다.
- 토큰은 `sessionStorage`(`wbj_booking_session`)에 보관하고, 이후 슬롯 조회(`availability`)와 예약 제출 요청에 `X-Booking-Session` 헤더로 첨부한다.
- `401 BOOKING_SESSION_REQUIRED`(만료·누락) 응답 시 사용자 안내 없이 Turnstile을 다시 실행해 토큰을 재발급하고 원래 요청을 1회 재시도한다. 재검증에서 Turnstile이 체크박스를 요구하면 Step 2 상단에 위젯을 노출한다.
- **위젯 오류·만료 (v0.9.0):** 세션을 기다리는 중 Turnstile 위젯이 오류를 내거나 토큰이 만료되면 대기를 실패로 끝내 Step 2·변경 폼에 `TURNSTILE_FAILED` 안내와 `다시 시도` 버튼을 보여 준다(끝없는 `불러오는 중...` 방지). 다시 시도하면 위젯을 초기화해 새 토큰을 받는다.
- `/r/:token`의 변경 폼을 열 때도 같은 방식으로 예약 세션 토큰을 받는다(변경 대상 슬롯 조회용). 메일 링크·새 탭으로 직접 진입해 세션이 없으면 변경 폼 안에서 실제 Turnstile 위젯을 실행해 그 토큰으로만 세션을 만든다(임의 문자열 토큰 사용 금지). Step 3 제출 중 `401`도 같은 방식으로 Turnstile을 재실행한다(공통 훅 `useBookingSession`).

#### 2) 날짜(`reservedDate`) 선택
- 모든 날짜 계산은 **KST(`Asia/Seoul`) 자정** 기준으로 수행한다.
- **시각 표기 (2026.12.07 확정):** 화면에 보이는 모든 시각(상단 시계·영업시간·브레이크 타임·슬롯·시간대 묶음 제목·하단 요약 바·확정·예약 관리·마감 안내·점심/저녁 탭)은 UI 언어와 관계없이 12시간제 `h:mm AM/PM`(`formatTime12`)로 쓴다. API 요청·응답·저장값과 `data-testid`는 24시간 `HH:mm` 그대로다. 날짜도 월·일 순서가 지역마다 달라 헷갈리지 않도록 숫자 표기(`2026-12-09`, `12/9`) 대신 월 이름으로 쓴다(`formatDateLabel`): en `Wed, Dec 9`, ko `12월 9일 (수)` — 하단 요약 바·Step 2 제목·날짜 칩(요일·일 숫자 아래 월 이름만 `Dec` / `12월`)·확정·예약 관리·추가 가승인 모달. 예약 관리의 브라우저 기본 날짜 입력칸은 기기 지역 순서로 보이므로 아래에 같은 형식의 날짜를 함께 표시한다.
- **선택 가능 범위 (`maxAdvanceDays`, 전 지점 공통, 기본 21 · 최대 30, 전 인원 통일):** `todayKST`부터 `todayKST + maxAdvanceDays일`까지만 선택 가능하며, 그 범위의 날짜 칩만 가로 스크롤로 표시한다(달력 없음, 범위 밖 날짜는 표시하지 않음).
- 시간대 안내는 Step 2가 아니라 모든 화면 상단 공통 줄에 표시한다(5.2절). 날짜 라벨에는 `(KST)`를 붙이지 않는다.
- 날짜 또는 인원이 변경될 때마다 `GET /public/branches/:slug/availability?date=YYYY-MM-DD&pax=N`을 호출한다(TanStack Query v5 `placeholderData: keepPreviousData` 적용으로 슬롯 전환 시 깜빡임 방지).
- **공휴일 표시:** 선택한 날짜의 `availability` 응답이 `isPublicHoliday: true`이면 날짜 선택 카드 제목 줄에 작은 `Public holiday` 라벨을 표시한다. 공휴일 이름(`holidayName`, 공공데이터 특일 정보의 한글 공식 명칭)은 `src/utils/holiday.ts` 의 대응표로 화면 언어에 맞게 바꿔 병기한다(예: `기독탄신일` → `Public holiday · Christmas`, 한국어 화면 `공휴일 · 크리스마스`; `대체공휴일(설날)` → `Substitute holiday · Lunar New Year (Seollal)`; 선거일·임시공휴일 포함, 2020~2027년 피드의 모든 이름 확인). 대응표에 없는 이름은 한국어 화면에서만 원문을 붙이고 다른 언어는 `Public holiday` 만 보인다(2026.12.14). 라벨은 안내용이며 선택 가능 여부는 `slots[]` 결과를 그대로 따른다.

#### 3) 시간 슬롯(`slotTime`) 선택
백엔드가 `bookingMode`, `branch_operating_hours`(`operatingHours`), `slot_overrides`, 지점 슬롯 목록(`slot_defaults`), `bookingCutoffHours`(방문 6시간 전 마감), 현재 점유 팀 수를 모두 평가한 `slots[]` 결과를 레스토랑 도메인에 맞춘 **`Lunch (~4:50 PM)` / `Dinner (5:00 PM~)`** 2개 탭(항상 표시, 미운영·마감 상태만 병기)으로 나누고 탭 안은 시간별 행으로 렌더링한다. 슬롯은 **10분 단위** (`11:30`, `11:40`, …)이며 현재 슬롯당 기본 1팀이므로(`remainingTeams`는 대부분 `0` 또는 `1`), 시간별 행 안에 모바일 3열·데스크톱 6열 버튼으로 배치한다. 브레이크타임 구간 슬롯은 섹션 내/경계에 다국어 `BREAK_TIME` 배지로 명확히 표시한다. *(한국 공휴일(`public_holidays`)에는 전 지점이 일요일 운영시간으로 평가되며(API 0.21.0), 특정 날짜의 휴무·특별 운영(공휴일 예외 포함)은 그 뒤 지점별 `slot_overrides`로 반영된다.)*

- `GET /public/branches/:slug/availability`는 지점 휴무일(`isClosed = true`)이거나 운영시간(`openTime..closeTime`) 밖인 슬롯(예: 종로점 주말 `17:00` 이전 슬롯)을 응답 목록에서 자연스럽게 제외(미노출)하며, 브레이크타임 구간(`breakStartTime <= slotTime < breakEndTime`) 슬롯은 `status: "BREAK_TIME"`으로 반환한다.
- 시간 슬롯은 종료 시각을 표기하지 않고 **방문 시작 시각(`11:30`, `18:30`)만 단독 표기** 하여 이용 시간 오해를 방지한다.

| `slots[].status` | UI 표시 및 동작 |
|---|---|
| `AVAILABLE` | 선택 가능 버튼 (`11:30 AM`, `6:30 PM` 등 12시간제, 줄바꿈 없이 한 줄 — 데스크톱 6열은 15px). 남은 팀 수는 표시하지 않음 |
| `BREAK_TIME` | 비활성 버튼(`opacity-50`, 클릭 불가) + 현재 로케일(`i18n`) 기준 브레이크타임 라벨 표시 (`en`: `Break Time` / `ko`: `브레이크타임` / `ja`: `ブレイクタイム` / `zh-Hans`: `休息时间` / `zh-Hant`: `休息時間`, `breakStartTime <= slotTime < breakEndTime` 구간) |
| `FULL` | 비활성 버튼 + `Sold Out` 라벨 |
| `CLOSED` | Step 2에서는 비활성 버튼(취소선) + `Closed`(예약마감) 라벨, 예약 변경 폼(`/r/:token`)의 시간 목록에서는 미노출 (`slot_overrides` 특정일 휴무·정원 `0`, 신규 6시간 마감 경과 슬롯 포함; `isClosed` 및 `openTime..closeTime` 외 슬롯은 서버 응답에서 이미 제외) |

- 해당 날짜에 `AVAILABLE` 슬롯이 0개이면 "선택한 날짜에 예약 가능한 시간대가 없습니다. 다른 날짜 또는 인근 지점을 선택해 주세요." 빈 상태 UI와 워크인 안내를 노출한다.

---

### Step 3: 고객 정보 입력 & 확인

폼 카드 제목(`Guest Details`) 줄 우측 상단에 공통 `Back` 버튼을 두고, 그 아래 최소 개인정보 폼을 배치한다. 상단 선택 요약 카드는 제거했고, 선택 정보(지점·KST 날짜·시각·인원)는 **하단 선택 요약 바** 에 표시한다(Step 2 참조).

- **주요 버튼은 하단 바에만 있다:** 예약금 없는 인원 `Confirm Reservation`, 예약금 대상 `Continue to Deposit Hold ($XXX USD)`(예약금 규칙: pax 가 구간 표의 한 구간에 듦, 기본 5~79인). 본문에는 제출 버튼을 두지 않는다. 이름·이메일·전화번호가 모두 유효하고 필수 동의(예약금 대상은 예약금 동의 포함)를 모두 체크할 때까지 비활성이다.
- **입력칸 검증 표시(공통 텍스트 입력·`Combobox`, `.wbj-field`):** 포커스 시 파란 테두리(`#2563eb`) + 파란 링, 잘못된 값은 밝은 빨간 테두리(`#ef4444`) + 빨간 그림자(glow)이며 포커스를 벗어나도 유지한다. 잘못된 상태는 입력했거나 칸을 벗어난(blur) 뒤에만 표시하고, 손대지 않은 빈 칸은 빨갛게 하지 않는다. 이메일은 도메인을 고르기 전까지 미완성이므로 이메일 묶음(아이디·도메인)을 벗어난 뒤에만 표시한다. 잘못된 칸에는 `aria-invalid="true"` 와 `aria-describedby` 로 연결된 오류 문구(`role="alert"`)를 둔다.

#### 포커스 이동(구체화)
- Step 3에 들어오면(슬롯 선택 후 `Continue`) **성명(`Full Name`) 입력칸에 자동 포커스** 한다.
- **제출 버튼 활성 조건·로딩 표시(구체화):** 하단 바 제출 버튼은 입력·동의가 모두 유효하고 **Turnstile 토큰을 받은 뒤에만** 활성화한다. 나머지는 다 채웠는데 토큰만 기다리는 동안에는 버튼에 스피너 + `보안 확인 중...`(`booking:securityChecking`)을 표시한다(토큰 만료·오류·`TURNSTILE_FAILED` 리셋 시에도 같은 상태로 돌아간다). 제출하면 예약 생성 응답이 올 때까지 버튼에 스피너 + `처리 중...` 을 표시하고, 화면 전체를 반투명 흰색으로 덮은 로딩 안내(`role="status"`, `step3-submitting-overlay`)를 띄워 처리 중임을 알린다.
- 이메일 도메인을 고르면 폼 순서상 **다음 입력칸(전화번호 국가 번호 칸)으로 포커스를 옮긴다.** `직접 입력`(Custom domain)을 고르면 그 아래 나타나는 **도메인 직접 입력칸에 포커스** 한다. 붙여넣기·오타 교정 버튼으로 직접 입력 도메인이 채워질 때는 포커스를 옮기지 않는다.
- 포커스는 `focus({ preventScroll: true })` 후 화면 밖일 때만 `scrollIntoView({ block: "nearest" })` 로 부드럽게 보이게 해 화면이 튀지 않게 한다. 모바일은 사용자 터치 직후가 아니면 키보드가 자동으로 뜨지 않을 수 있다(브라우저 정책).

#### 입력 필드 및 검증

| 필드 | 필수 | 검증 및 UX 규칙 |
|---|---|---|
| 이름 (`guestName`) | 필수 | **영문만 허용** — 앞뒤 공백 제거·연속 공백 1칸 정규화 후 2~50자, 영문 대소문자·공백·점(`.`)·하이픈(`-`)·아포스트로피(`'`)만, 첫 글자는 영문(API 1.2절 규칙과 동일, 서버에서도 재검증). `placeholder: "John Smith"`, 입력란 아래 안내문 `Please enter your name in English letters (as on your passport).`(각 언어 화면에 같은 뜻으로 번역). 허용 외 문자 입력 시 즉시 인라인 에러 `Please use English letters only (e.g., Jose instead of José).` 표시, 자동 변환하지 않음. 예약 후 고객이 이름을 변경할 수 없다(제출 전 이름 확인 화면은 구현 예정 — 현재는 이메일 미리보기 줄만 표시) |
| 이메일 (`guestEmail`) | 필수 | RFC 기본 형식 검증 + 아이디 입력칸과 **검색형 도메인 드롭다운** (공통 `Combobox`: 입력하면 도메인 필터링, 예: `gm` → `gmail.com`. `직접 입력`(Custom domain) 항목은 필터와 상관없이 **항상 목록 맨 아래에 고정 표시**, 목록이 길어 스크롤되어도 보임) + **경량 Damerau-Levenshtein (거리 ≤ 2) 도메인 오타 감지** — **15개 글로벌·아시아 주요 도메인** (`gmail.com`, `icloud.com`, `yahoo.com`, `hotmail.com`, `outlook.com`, `live.com`, `me.com`, `yahoo.co.jp`, `yahoo.com.tw`, `qq.com`, `163.com`, `naver.com`, `daum.net`, `hanmail.net`, `protonmail.com`) 대상 매칭으로 일본·대만·홍콩·싱가포르·서구권 고객 오타(예: `gmial.com`, `yaho.co.jp`, `yahoo.con.tw`, `icloud.con`)를 감지. 입력 도메인과 후보가 **마지막 라벨만 다르고 둘 다 2글자** 이면 입력 쪽 라벨을 브라우저 내장 국가 목록(`Intl.DisplayNames` region)으로 확인해, 실제 국가 코드면 오타로 보지 않는다(예: `yahoo.com.hk`·`yahoo.com.sg`·`yahoo.co.uk` 는 제안 없음, `yahoo.com.tq` → `yahoo.com.tw` 제안). 오타 의심 시 "Did you mean `user@gmail.com`?" 원클릭 교정 버튼 노출(제출 자체는 차단하지 않음) |
| 전화번호 (`guestPhone`) | 필수 | **전체 국가 검색 가능 국가코드 선택기** (공통 `Combobox` 검색형, 목록에 없는 국가 번호도 입력값 그대로 사용) (`+82`, `+1`, `+81`, `+86`, **`+886` 대만**, `+65`, `+852`, `+44` 등 전 세계 ISO 국가명·국가번호 검색 지원) + 숫자 입력, 안내문(`Your mobile phone number with country code.`), **E.164 정규화** (`+886912345678` 등) 검증·전송 |
| 요청사항 (`notes`) | 선택 | 최대 500자, 알레르기·유아의자·좌석 요청 안내 placeholder |
| **예약 정책 및 개인정보 동의** (`policyAgreed`, `policyVersion`) | 필수 | *"I understand that I must arrive within 10 minutes of my reservation time, and arriving later may result in cancellation."* + 신규 예약·고객 변경·고객 취소 마감 정책(서버 공통 값, 기본 6시간 / 30분 / 1분) + 개인정보 최소 수집·국외 이전(Cloudflare/PayPal/Stripe/Brevo/OCI)·보관 기간(방문일 기준 1년 자동 마스킹, 결제 증빙 5년 분리 보관) 동의. 9인 이상일 때 예약금 가승인, 정상 방문 시 해제 기준(매장 수동 즉시 해제 또는 방문 예정일 후 2일 이내 노쇼 미처리 시 자동 해제·청구 `$0`) 및 해제 후 카드 한도 복구 소요(영업일 3~7일), **KST 기준 4단계 취소·노쇼 위약금(`D-3` 이전 0% / `D-2` 50% / `D-1`·당일·노쇼 100%, 원래 총 가승인액 기준)**, **인원 축소 시 기존 예약금 유지(감액·자동 해제 없음)** 및 **`D-2` 이후 고객 날짜 변경 제한** 약관 항목 추가 체크. 전문 보기 모달 제공 — 전문 보기 모달은 4개 항목(도착·지각, 신규 예약·변경·취소 마감(서버 공통 값 `{{bookingCutoff}}`·`{{modifyCutoff}}`·`{{cancelCutoff}}` 표시), 고객당 1건, 최소 수집·1년 후 비식별화·결제 기록 5년 보관·국외 처리 수탁사 Cloudflare/PayPal/Stripe/Brevo/Oracle Cloud)을 표시한다(`policyVersion` `2026-12-v3` = v2(2026.12.14 고지 추가) + 수탁사 목록에 Stripe(예약금 카드 등록·가승인) 추가(2026.12.17), [booking-policy.md](policies/booking-policy.md) 기준). 모달의 닫기 버튼을 누르면 동의 체크박스가 체크된다 |
| 봇 검증 (`turnstileToken`) | 필수 | Cloudflare Turnstile 위젯 (`@marsidev/react-turnstile`), 토큰 만료/오류 시 자동 리셋 |

#### 제출 동작 (`POST /public/reservations`)
- 요청 본문에 `policyAgreed: true` 및 프론트엔드 상수 `policyVersion`(예: **`"2026-12-v3"`** )을 반드시 포함하며, 서버는 해당 `policyVersion`과 서버 기준 동의 시각(UTC)을 저장한다.
- 요청 헤더에 UUID 기반 `Idempotency-Key`를 포함한다.
- 요청 본문에 `locale`(UI 언어)을 보내지 않는다. 메일에는 언어 개념이 없어 모든 메일이 정의된 영문 그대로 발송되며, 화면 en/ko 번역은 UI 표시용이다(API notification 정책 4.1절). API는 이전 버전이 보내는 `locale`을 무시한다.
- 버튼 문구: 예약금 없는 인원은 `Confirm Reservation`, 예약금 대상(기본 5인 이상)은 `Continue to Deposit Hold ($XXX USD)`.
- **예약금 대상 추가 동의(구체화):** 공통 정책 체크박스와 별도로 예약금 전용 필수 체크박스 1개를 둔다. 체크박스 문구는 ① `${amount} USD` 가승인 동의, ② 정상 방문 시 해제 기준(매장 해제 또는 방문 예정일 후 2일 이내 자동 해제, 청구 `$0`)·카드 한도 복구 영업일 3~7일, ③ 4단계 위약금(`D-3` 이전 0% / `D-2` 50% / `D-1`·당일·노쇼 100%, 가승인액 기준), ④ 인원 축소 시 예약금 유지·`D-2` 이후 고객 날짜 변경 불가의 4줄로 구성한다. 두 체크박스가 모두 체크돼야 제출 버튼이 활성화된다. 요약 카드와 버튼의 `$XXX`는 Step 2 가용 조회 응답의 `depositAmountUsd`(없으면 `GET /public/booking-policy` 설정값과 Step 2 1)절 공식으로 계산한 예상 금액)이며, 실제 가승인액은 서버 응답의 `depositAmountUsd`를 따른다.
- **예약금 없는 인원 (`status === "CONFIRMED"`):** 완료 요약을 `sessionStorage`에 저장하고 `/confirmed/:code`로 이동한다.
- **예약금 대상 (`status === "PENDING_PAYMENT"`, 기본 5인 이상):** 응답의 `reservationCode`, `paymentExpiresAt`, `paypal.orderId`, `depositAmountUsd`, 서버 응답 `Date` 헤더 기반 `clockOffsetMs` 및 예약 요약을 `sessionStorage`에 영속화하고 **Step 4** 로 전환한다.
- **주요 에러 처리:**
  - `409 SLOT_FULL` / `409 BRANCH_CLOSED` / `409 CUTOFF_EXCEEDED`: 알림 배너 표시 후 Step 2로 복귀해 해당 날짜 슬롯 재조회.
  - `409 ACTIVE_RESERVATION_EXISTS` (고객당 방문 예정 예약 1건 제한 — 같은 이메일 또는 전화번호의 `CONFIRMED` 방문 예정 예약 또는 결제 대기 중인 `PENDING_PAYMENT` 예약이 지점·날짜와 무관하게 이미 있음. 단, 같은 고객의 충돌 예약이 `PENDING_PAYMENT` 1건뿐이면 서버가 그 예약을 만료 처리(슬롯 반환, 카드 홀드 없음)하고 새 제출을 받으므로 이 에러가 나지 않는다): 제출을 차단하는 안내 화면(모달)을 표시한다. 문구: "이미 방문 예정인 예약이 있어 새 예약을 할 수 없습니다. 기존 예약은 관리 링크 또는 예약 조회(예약번호 + 이메일 또는 전화번호)에서 변경할 수 있으며, 이메일로 관리 링크를 다시 받을 수도 있습니다." + `[예약 조회]`(`/manage/find` 조회 탭) · `[이메일로 링크 받기]`(`/manage/find` 이메일 탭) 버튼. 기존 예약의 지점·일시 등 상세 정보는 표시하지 않는다(서버 응답에도 없음). 재시도·키 교체 없이 그대로 안내만 한다.
  - `409 IDEMPOTENCY_MISMATCH`: 동일 `Idempotency-Key`에 상이한 본문이 전송된 경우 새 UUID로 키를 교체한 뒤 재시도 안내.
  - `409 IDEMPOTENCY_IN_PROGRESS`: 동일 키의 최초 요청이 아직 처리 중이므로 잠시 대기 후 **같은 `Idempotency-Key`** 로 재시도한다(키 교체 금지).
  - `400 DATE_OUT_OF_RANGE` / `400 MAX_PAX_EXCEEDED` / `400 VALIDATION_ERROR`: 폼 상단 오류 문구로 안내한다(자동 Step 2 복귀 없음).
  - `400 TURNSTILE_FAILED`: Turnstile 위젯 리셋 및 재시도 안내.
  - `429 RATE_LIMITED`: 잠시 후 재시도 안내.
  - `502 PAYMENT_PROVIDER_ERROR` (예약금 대상, 결제사 주문 생성 실패 — 장애·API 키 권한 부족 등): "We could not load the payment screen. Please try again in a moment or contact wangbijib@gmail.com." 안내(별도 재시도 버튼 없이 같은 제출 버튼으로 다시 제출). 결제사 이름은 쓰지 않는다.
  - **확정 화면 이동 조건 (2026.12.14):** 응답 `status` 가 `CONFIRMED` 일 때만 확정 화면으로 간다. `PENDING_PAYMENT` 인데 이 빌드가 아는 결제 정보(`paypal`·`stripe`)가 없으면 확정으로 넘기지 않고 "Reload the page to continue with the latest version." 을 보여 준다. (결제사가 추가되기 전에 열어 둔 탭이 결제 대기 예약을 확정으로 잘못 보여 주던 문제 — 예약은 10분 뒤 만료됨.)
  - **제출 실패 후 봇 검증 재발급 (2026.12.14):** 제출이 어떤 오류로든 실패하면 Turnstile 위젯을 초기화해 새 토큰을 받는다. 토큰은 1회용이고 서버는 봇 검증을 통과시킨 뒤에 실패할 수 있어(예: 결제사 거부), 같은 토큰으로 다시 제출하면 `TURNSTILE_FAILED` 가 떠서 실제 오류를 가리기 때문이다. v0.9.0부터는 제출이 **성공해도** (예약금 대상 → Step 4) 토큰을 초기화해, Step 4에서 `Back` 후 다시 제출할 때 새 토큰을 보낸다.

---

### Step 4 (예약금 대상 조건부): 예약금 카드 가승인 폼 (PayPal · Stripe, 결제사 SDK 지연 로딩)

> **결제사 선택 (2026.12.14):** 콘솔에서 켠 결제사 목록을 `GET /public/payment-providers` 로 받는다(예약금 대상일 때만 조회).
> - **Step 3 (2026.12.14 변경):** 결제사 선택 UI는 없다. 콘솔에서 결제사는 한 번에 한 곳만 켜지므로 예약 요청에 `paymentProvider` 를 보내지 않고 서버가 켜진 결제사로 주문을 연다. 고객은 결제사 이름이나 로고를 고르지 않고 Step 4에서 카드 정보만 입력한다.
> - **Step 4:** 응답이 `stripe` 이면 PayPal SDK 대신 Stripe.js(`https://js.stripe.com/v3/`, 이 단계에서만 지연 로딩)의 카드 입력(`StripeCardForm`)과 같은 문구의 결제 버튼을 보여 준다. 위약금 동의 전에는 버튼이 비활성이고, 버튼을 누르면 `confirmPayment`(3-D Secure 는 Stripe 자체 창)로 카드를 가승인한 뒤 PayPal 과 같은 `POST /public/reservations/:code/payment/authorize` 를 `orderId` = PaymentIntent ID 로 호출한다. 카드 거절 등은 Stripe 가 준 문구를 카드 입력 아래에 표시한다. 타이머·만료·이탈 처리·새로고침 복원은 PayPal 과 같다(`clientSecret` 은 `sessionStorage` 의 결제 대기 정보에 함께 둔다).
> - **Stripe 카드 등록 후 나중에 가승인 (2026.12.14):** 응답의 `stripe.holdAt` 이 있으면(방문이 3일보다 많이 남은 예약) 예약 시점에는 카드만 등록하고 금액은 잡지 않는다. 이때 `stripe.paymentIntentId`·`clientSecret` 은 SetupIntent(`seti_…`) 값이므로 `StripeCardForm` 은 `clientSecret` 이 `seti_` 로 시작하면 `confirmPayment` 대신 `confirmSetup` 을 호출하고(성공 상태 `succeeded`), 같은 authorize 엔드포인트를 `orderId` = SetupIntent ID 로 부른다(응답 `depositStatus: "CARD_SAVED"`, `depositHoldAt`). PayPal 은 그대로다.
>   - Step 4: 회색 안내 상자(`card-saved-notice`)로 "오늘은 카드에 아무 금액도 잡히지 않으며, 방문 3일 전 `{holdAt}`(화면 공통 날짜·시각 형식, 한국 시간)에 예약금 금액이 가승인되고, 취소·노쇼 정책에 해당할 때만 청구된다"를 알린다. 동의 문구에 가승인 예정 일시를 넣고, 결제 버튼은 `Save Card`(카드 등록하기), 처리 중 문구는 `Saving card...` 로 바꾼다. 지금 가승인한다는 표현이 남지 않도록 제목은 `Group Deposit`, 금액 줄은 `Save your card for the $X USD deposit`, 타이머 읽기 문구는 `Time remaining to save your card`(5·2·1분 안내 포함), 이탈 확인 창의 머무르기 버튼은 `Stay and Save Card` 로 바꾼다(즉시 가승인 예약의 문구는 그대로). 결제사 이름·로고는 보여 주지 않는다.
>   - 완료 화면: 예약금 카드 제목을 `Card Saved — $X USD hold on {일시}` 로, 본문을 "아직 잡힌 금액 없음 · 방문 3일 전 가승인 · 가승인 실패 시 카드 재입력 링크 메일 발송" 안내로 바꾼다(`ConfirmedSummary.depositHoldAt`).
>   - 서버가 방문 3일 전 12:00(한국 시간)에 직접 가승인한다. 거절되면 예약은 확정으로 유지되고 `depositStatus` 가 `AUTH_FAILED` 가 되며, 고객은 메일의 예약 관리 링크에서 카드를 다시 입력한다(4.1절·4.2절). 무료 취소 기간이 끝나는 방문 3일 전 23:59(한국 시간)까지 가승인이 걸리지 않으면 서버가 예약을 위약금 없이 자동 취소한다.
> - **고객 변경 재가승인:** 선택 화면 없이 서버가 정한 결제사(현재 예약금을 잡고 있는 결제사)의 폼을 같은 모달에 띄운다.
> - **가승인은 됐는데 예약 확정 호출이 실패할 때 (v0.9.0):** Stripe 가 카드 가승인(또는 카드 등록)을 마친 뒤 `payment/authorize` 호출이 실패하면(네트워크·서버 오류) 카드 입력 폼을 숨기고 주황 안내 상자(`held-confirm-failed`)에 "카드 승인은 완료됐지만 예약 확정 처리를 마치지 못했습니다. 카드를 다시 입력하지 마세요." · "먼저 예약 확정 메일이 왔는지 확인해 주세요. 메일이 없으면 '다시 확인'을 눌러 주세요." 와 `다시 확인` 버튼을 보여 준다(5개 언어). 버튼은 같은 PaymentIntent/SetupIntent ID·같은 `Idempotency-Key` 로 확정을 다시 부른다. 홀드가 이미 있으므로 이때부터는 탭 닫기·새로고침(`pagehide`)에도 홀드를 해제하지 않는다(서버 웹훅이 확정할 수 있음). PayPal 은 승인 전 실패라 기존처럼 해제한다.
> - **Stripe 카드 입력 언어:** `zh-Hans` → `zh`, `zh-Hant` → `zh-TW` 로 바꿔 넘기고(Stripe Elements 로케일 이름), 나머지는 화면 언어 그대로다.
> - CSP 에 `js.stripe.com`·`*.js.stripe.com`(script·frame, Stripe CSP 문서 권장 — Stripe.js 가 다른 출처에서 프레임을 띄울 수 있음), `hooks.stripe.com`(frame), `api.stripe.com`(connect) 을 추가했다.

예약금 대상 예약(`PENDING_PAYMENT`, 기본 5인 이상 — 모든 구간이 같은 결제 대기·카드 등록·가승인 흐름)에서만 진입한다.

#### 아키텍처 및 견고성 원칙
1. **결제 SDK 지연 로딩(Lazy Load):**
   - PayPal JS SDK는 초기 번들에 포함하지 않고 **Step 4 진입 시 스크립트 태그로 동적 지연 로딩(Lazy Load)** 한 뒤 `window.paypal.Buttons` 를 직접 사용하여(`src/features/booking/Step4Deposit.tsx`, 재승인 모달도 같은 컴포넌트 재사용) 예약금 없는 소인원 예약자의 초기 로딩 성능을 보호한다.
   - **카드 버튼만 표시(구체화):** PayPal 버튼 묶음 대신 `fundingSource: 'card'` 로 `Debit or Credit Card` 버튼 하나만 렌더링한다(PayPal 로그인 버튼 없음, 버튼 높이 `48px` 고정). 누르면 같은 페이지 안에서 PayPal 카드 폼이 펼쳐진다. 폼을 처음부터 펼치는 `expandCardForm` 은 공식 문서에만 있고 배포된 SDK(`5.0.585`)에는 없어 적용하지 않았다.
   - **자체 결제 버튼(구체화):** 카드 폼 안의 PayPal 파란 `Pay` 버튼은 `hideSubmitButtonForCardForm: true` 로 숨기고, 폼이 펼쳐져 있는 동안(iframe 컨테이너 높이 `450px` 초과를 `ResizeObserver` 로 감지 — 운영 폼 실측: 로딩 스피너 `386px`, 입력칸 표시 후 `538px` 이상) 폼 바로 아래에 브랜드색 자체 버튼(`card-submit-btn`, 문구 `booking:authorizeHoldButton` — en `Place Deposit Hold ($100 USD)` · ko `예약금 결제하기 ($100 USD)`, Step 3 제출 버튼 `Continue to Deposit Hold ($100 USD)` 와 같은 형식, PayPal 표기 없음)을 둔다. 누르면 위약금 동의를 확인한 뒤 `paypal.Buttons()` 반환 객체의 `submitCardForm()` 을 호출한다(입력 오류는 PayPal 폼이 칸마다 표시, 승인되면 기존 `onApprove` 흐름). `submitCardForm()` 은 검증 직후 값 없이 끝나므로 버튼의 처리 중 표시(스피너)는 3초 고정이다. SDK에 `submitCardForm` 이 없으면 자체 버튼을 그리지 않는다(그 경우 SDK가 숨김 옵션도 무시해 PayPal 버튼이 다시 보인다). `Debit or Credit Card` 버튼 자체는 PayPal이 검정·흰색만 허용해 브랜드색으로 바꿀 수 없다. 샌드박스에서 테스트 카드로 자체 버튼 제출 → `onApprove` 까지 확인했다(2026.12.07).
   - **카드 폼 기본 국가:** 카드 폼의 국가 선택(`Billing address` 줄 오른쪽 작은 국기)은 api가 PayPal 주문을 만들 때 넣는 결제자 국가(Step 3 전화번호의 국가, api `payer.address.country_code`)로 열린다. 국가를 넣지 않으면 접속 IP 기준이라 한국 여행 중인 고객은 `South Korea` 가 기본이 된다. 2026.12.08 운영 폼 실측(203개국)에서 국가에 따라 폼 위쪽 구성이 달라(미국은 Email 칸, 브라질은 Email·전화번호 칸이 맨 위) 국기 위치가 `253px`·`313px`·`373px` 로 바뀌고, 폼은 PayPal iframe(교차 출처)이라 위치를 읽을 수 없어 국기 옆 플로팅 안내(`card-country-hint`)는 삭제했다.
   - 현재 결제사는 PayPal·Stripe 두 곳이며, Step 4(`Step4Deposit`)와 재가승인 모달(`AdditionalDepositModal`)이 결제 대기 정보의 `stripeClientSecret` 유무로 PayPal 버튼 / `StripeCardForm` 을 나눠 그린다(결제사별 분기). 공통 결제사 어댑터 인터페이스(`DepositPaymentAdapter`)는 구현 예정이다. 향후 **WeChat Pay · Alipay · Line Pay** 등 아시아권 결제 수단 추가·교체 시 위저드 코어 수정 없이 확장하기 위한 것이다.
2. **`sessionStorage` 결제 상태 영속화 (새로고침 · 3DS 복구):**
   - `wbj_pending_payment` 키로 `reservationCode`, `paymentExpiresAt`, `orderId`, `depositAmountUsd`, `clockOffsetMs`, 예약 요약 정보, 홀드 재사용·해제용 `pendingToken`(api 생성 응답, 예약금 대상 `PENDING_PAYMENT` 만), Step 3 입력값(`guestDraft`)을 `sessionStorage`에 저장하고, 결제 대기 상태가 지워질 때 함께 지운다.
   - 저장 항목에 `branchSlug`도 포함한다(구체화). 복구 시 지점 목록에서 `branchSlug`로 지점을 찾아 위저드 상태(지점·날짜·시간·인원, Step 3 입력값)를 다시 구성해, 뒤로가기·만료 시 올바른 단계로 이동하게 한다.
   - **Step 4 이탈 시 홀드 해제(`pagehide`):** Step 4에서 탭을 닫거나 새로고침·다른 사이트로 이동하면(`pagehide`, `persisted = false`) `POST /public/reservations/:code/release` 를 `fetch(..., { keepalive: true })` 로 보내 좌석을 즉시 반환하고(오류 무시), 저장 기록에 해제 표시를 남긴다. 따라서 Step 4에서 새로고침하면 Step 4가 아니라 **Step 3** 으로 다시 열리며(지점·날짜·시간·인원·입력값 유지, 동의 체크만 다시 받음), 다시 제출하면 새 홀드가 만들어진다. 단, PayPal 승인을 받아 `authorize` 를 처리하는 중에는 해제하지 않는다(아래 "승인 후 호출 유실 대비"가 서버에서 확정). 해제 표시가 없는 기록(승인 처리 중 새로고침 등)은 TTL이 남아 있으면 Step 4를 복구한다. 확정(`CONFIRMED`), 만료(`00:00`), 또는 사용자의 새 예약 전환 시 `sessionStorage`를 즉시 정리한다.
3. **서버 `Date` 헤더 기반 10분 카운트다운 타이머 오차 보정:**
   - 해외 여행객 단말기의 로컬 시계 오차(Clock Skew)로 남은 시간이 잘못 계산되는 문제를 막기 위해, `POST /public/reservations` 응답의 HTTP `Date` 헤더와 `Date.now()`의 차분(`clockOffsetMs`)을 저장해 `remainingMs = Date.parse(paymentExpiresAt) - (Date.now() + clockOffsetMs)`로 보정 표시한다.
   - **API 전제(구체화):** 예약 페이지와 API가 다른 출처(origin)이므로 브라우저는 `Date` 헤더를 기본적으로 읽을 수 없다. API는 CORS 응답에 `Access-Control-Expose-Headers: Date`를 포함해야 하며, 헤더를 읽지 못하면 `clockOffsetMs = 0`(단말기 시계 기준)으로 표시한다.
   - 결제 대기 시간은 10분(API 상수)이며, 화면은 생성 응답의 `paymentExpiresAt` 기준 남은 시간을 **Step 2·3과 같은 하단 선택 요약 바(`SelectionBar`) 안의 카운트다운** 으로 표시한다(모든 화면 폭, Step 4 진행 중이고 만료·완료 전일 때만, 바를 두 개 쌓지 않음). 바 왼쪽은 선택 요약(지점·날짜·시각·인원), 오른쪽은 연한 호박색(`amber-100` · 글자 `amber-900`, 브랜드색 남용 방지) 칸에 타이머 아이콘·"남은 시간"·큰 `mm:ss`이며, 1분 이하에서는 빨간 칸(`red-600`) + 아이콘 깜빡임으로 바뀐다. sticky 바라 페이지 끝에서는 PayPal 버튼 아래·푸터 위에 자리 잡아 둘 다 가리지 않는다. PayPal 버튼은 본문에 둔다. PayPal SDK iframe(펼쳐지는 카드 입력 폼 포함)은 `z-index: 100` 을 쓰므로 PayPal 버튼 컨테이너에 `isolation: isolate`(새 쌓임 맥락)를 주어 그 안에 가두고, 하단 바가 항상 그 위에 보이게 한다. 바는 `z-20` 그대로라 확인 모달 등 `Modal`(`z-50`)은 바 위에 뜬다. 헤더의 작은 타이머는 제거했다. 재승인 모달(`AdditionalDepositModal`)은 고정 바 대신 모달 헤더 우측에 작은 타이머를 유지한다.
   - `00:00` 도달(또는 승인 요청이 `409 PAYMENT_TTL_EXPIRED`) 시 위약금 동의 체크와 PayPal/스텁 버튼을 숨기고 `role="alert"` 안내(제목 "결제 시간이 지났습니다", 본문: "예약금 결제 시간(10분)이 지나 예약이 완료되지 않았습니다. 청구된 금액은 없습니다. 입력하신 정보는 저장되어 있으니 예약 시간을 다시 확인해 주세요.")와 **예약 시간 다시 확인하기** (`Check the time slot`) 버튼을 표시한다. 자동 화면 전환은 하지 않는다.
   - 버튼을 누르면 결제 대기 상태(`sessionStorage`)를 지우고 새 `Idempotency-Key` 를 쓰도록 한 뒤 **Step 2** 로 돌아가 `['public-availability']` 쿼리를 무효화해 슬롯을 다시 불러온다. 새 슬롯 목록에서 이전에 고른 시간(같은 날짜·인원)이 아직 `AVAILABLE` 이면 그대로 선택된 채 배너 없이 두고, 마감·불가이면 선택을 지우고 Step 2 상단에 `SLOT_FULL` 문구("선택하신 시간대가 마감되었습니다. 다른 시간대를 선택해 주세요.")를 표시한다. Step 3 입력값(이름·이메일·전화번호·요청사항)은 위저드가 보관해 Step 3으로 다시 가면 채워져 있다(동의 체크는 다시 받는다). 사용자가 스스로 Step 4를 떠나는 경우(`Back` → 확인 모달 `Go back`)는 기존대로 Step 3으로 돌아간다. 재승인 모달(`AdditionalDepositModal`)의 만료 안내는 `reauthExpired` 문구(기존 예약·예약금 유지)와 `Continue` 버튼을 쓴다.
4. **뒤로가기(Step 4 → Step 3) 재제출 처리:**
   - `Back` 버튼은 Step 2·3과 같은 공통 `BackButton` 으로 Step 4 카드 제목 줄 우측 상단에 둔다(이전에는 카드 맨 아래). 화면 제목은 `Deposit Hold`/`예약금 가승인` 이다(PayPal 표기 없음, 2026.12.26 5~8인 예약금 도입으로 "Group"·"단체" 제거 — 예약 관리 예약금 영역 제목도 `Deposit`/`예약금`). 재승인 모달에서는 모달 맨 아래 `Close` 를 유지한다. Step 5(완료)에는 뒤로가기가 없다.
   - **Step 4 화면은 짧게(구체화):** 제목·`Back` 아래에 가장 눈에 띄는 카드 1개만 둔다: `$Y USD 가승인`(`$Y USD temporary hold`), 한 문장 "실제 결제가 아닌 가승인입니다. 방문하시면 해제되며 청구되지 않습니다.", 3줄 취소 요약(3일 전까지 취소 무료 / 2일 전 50% / 1일 전·당일·노쇼 100%). 위약금 구간이면 재가승인과 같은 짧은 경고 한 줄을 둔다. 가승인 상세 안내·위약금 전체 표는 재가승인과 공유하는 기본 닫힌 `<details>` "취소·노쇼 정책 보기" 안에 넣고(별도 표 제목 없음), 동의 문구는 재가승인과 같은 "취소·노쇼 정책과 카드 $Y 가승인에 동의합니다."를 쓴다. 예약번호·금액 중복 블록은 두지 않는다. 동의 전 결제 버튼 차단·하단 바 카운트다운·PayPal 동작은 그대로다.
   - Step 4에서 `Back` → `Go back` 으로 Step 3에 돌아가면 이름·이메일(로컬·도메인·직접 입력)·국가번호·전화번호·요청사항이 그대로 채워져 있다. 새로고침 후(위 2. `pagehide` 해제) Step 3으로 열릴 때도 같은 입력값이 채워져 있고 동의 체크만 다시 받는다.
   - Step 4에서 뒤로가기(`Back` 버튼·브라우저 뒤로) 시 확인 모달 `LeaveDepositModal` 을 노출한다: 제목 "결제를 중단하고 이전 단계로 돌아가시겠습니까?", 본문 "남은 시간 동안 좌석은 그대로 유지됩니다. 돌아가서 다시 제출하면 같은 가승인 대기로 이어집니다.", 버튼 `계속 결제하기`(Stay and Place Hold) / `이전 단계로`(Go back). `Go back` 은 Step 3으로 돌아가며 **홀드를 해제하지 않는다** (재사용을 위해 `pendingToken` 을 위저드 메모리에 유지).
   - **재제출 = 같은 홀드 이어 쓰기:** Step 3에서 다시 제출할 때는 **새 `Idempotency-Key`(새 UUID)** 와 새 `turnstileToken` 에 `resumePendingToken`(직전 응답의 `pendingToken`)을 함께 보낸다. 지점·날짜·시간·인원이 같으면 서버가 **같은 예약번호·같은 `paypal.orderId`·같은 `paymentExpiresAt`** 을 돌려주므로(TTL 연장 없음) Step 4 카운트다운은 처음부터가 아니라 남은 시간부터 이어진다. 날짜·시간·인원을 바꾸면 서버가 같은 홀드를 옮기며(예약금액이 바뀌면 새 주문), 정원이 없으면 `409 SLOT_FULL` 로 기존 Step 3 슬롯 충돌 처리(Step 2 복귀·재조회)를 따르고 홀드는 원래 슬롯에 남는다. 지점 변경이나 예약금이 없는 인원으로 바꾸면 서버가 기존 홀드를 만료시키고 새로 만든다. 그래서 Step 3에서 Step 1·2로 돌아가 조건을 바꿀 때도 따로 해제하지 않고 재사용 규칙에 맡긴다(그대로 떠나면 10분 TTL로 만료). 항상 마지막 응답의 `orderId`·`paymentExpiresAt` 을 쓴다. 토큰이 무효·해제된 경우(또는 이 필드를 모르는 이전 API)는 서버가 일반 생성으로 처리하므로 무해하다.
   - **명시적 해제:** Step 4(또는 홀드가 남은 Step 3)에서 로고·`Reservations` 로 처음부터 다시 시작하면 `POST /public/reservations/:code/release`(`{ pendingToken }`, 세션·Turnstile·멱등키 없음, `204` 멱등)를 일반 `fetch` 로 보내고 오류(`404 INVALID_PENDING_TOKEN`, `409 RESERVATION_ALREADY_CONFIRMED`, 엔드포인트 없음 등)는 무시한다.
   - 재제출 시 같은 고객의 다른 `PENDING_PAYMENT` 예약은 서버가 자동 만료 처리(슬롯 반환, 카드 홀드 없음)하므로 `409 ACTIVE_RESERVATION_EXISTS`가 발생하지 않는다. 방문 예정 `CONFIRMED` 예약이 있으면 기존대로 `409 ACTIVE_RESERVATION_EXISTS`가 반환된다.
5. **`payment/authorize` 멱등성(`Idempotency-Key`) 및 승인 흐름:**
   - **경로 이름 (v1.0.3, API 1.4.0 필요):** 가승인 확정은 PayPal·Stripe 공용이므로 결제사 중립 경로 `POST /public/reservations/:code/payment/authorize` · `POST /public/manage/:token/payment/authorize-additional` 을 쓴다. 예전 `.../paypal/authorize` · `.../paypal/authorize-additional` 은 API 가 다음 릴리스까지 사용 중단 예정 별칭으로 남겨 둔다.
   - `createOrder`: Step 3에서 백엔드가 생성한 `paypal.orderId`를 그대로 반환한다(프론트엔드에서 금액 임의 생성 금지).
   - `onApprove`: `POST /public/reservations/:code/payment/authorize`에 `{ orderId }`와 **`Idempotency-Key` 헤더** 를 전달해 네트워크 재시도·이중 콜백 시에도 안전하게 1회만 처리되도록 보장한다. `200 OK` (`status: "CONFIRMED"`, `depositStatus: "AUTHORIZED"`) 수신 시 `wbj_pending_payment`를 제거하고 완료 요약을 저장한 뒤 `/confirmed/:code`로 이동한다.
   - **교체된 주문(`409 PAYMENT_ORDER_SUPERSEDED`):** 다른 탭 등에서 재제출해 주문이 바뀐 뒤 이전 주문으로 승인하면 "더 최근의 결제로 교체되었습니다(예: 다른 탭). 이전 버튼을 눌러 정보를 다시 확인해 주세요." 를 표시한다. `Back` → 재제출하면 같은 홀드의 최신 주문으로 이어진다. 해제·만료된 홀드의 승인은 `409 PAYMENT_TTL_EXPIRED` 로 만료 처리(Step 2 복귀)와 같다.
   - **승인 후 호출 유실 대비:** 고객이 PayPal 승인 직후 탭을 닫거나 네트워크가 끊겨도 백엔드가 `CHECKOUT.ORDER.APPROVED` Webhook으로 예약을 서버 측에서 확정하고 확인 메일을 발송한다. `sessionStorage` 복구로 Step 4에 돌아온 경우 같은 `orderId`로 `authorize`를 다시 호출하면 이미 확정된 결과(`200 OK`)가 반환되므로 그대로 완료 화면으로 이동한다.
6. **SDK 로드 실패 / `onCancel` / `onError` 복구 UI:**
   - **SDK 로드 실패** (네트워크 단절, 광고차단기·인앱 브라우저 스크립트 차단): "결제 모듈을 불러오지 못했습니다. 광고 차단 기능을 해제하거나 네트워크를 확인한 뒤 다시 시도해 주세요." 안내 + `Retry Loading Payment Form` 버튼 제공.
   - **`onCancel`** (사용자가 팝업/3DS 창을 닫음): `PENDING_PAYMENT` 세션을 유지한 채 "결제가 취소되었습니다. 남은 시간 내에 다시 시도할 수 있습니다." 비차단 배너 표시 및 결제 폼 즉시 재사용 허용.
   - **`onError`** (PayPal SDK 내부 오류): 상세 기술 에러 노출 없이 다국어 오류 배너 + 재시도 UI(남은 TTL 내) 제공.

#### 화면 구성 및 안내
- **예약금 요약:**
  - 금액: `${depositAmountUsd} USD temporary hold` (ko `${depositAmountUsd} USD 가승인`)
- **4단계 취소·노쇼 위약금 표 (기본 닫힌 "취소·노쇼 정책 보기" 안):**
  - KST 달력 일수 기준(`daysUntilVisit = reserved_date_kst - today_kst`)의 4단계 취소·노쇼 정책 표는 기본 닫힌 `<details>` "취소·노쇼 정책 보기" 안에 두고, 동의 체크박스는 그 아래에 둔다.

  | 구간 (`Asia/Seoul, KST` 달력 일수) | 청구 | 해제 (청구 안 됨) | PayPal 처리 | 표준 영문 고지 문구 (`en`) |
  |---|---:|---:|---|---|
  | 방문 3일 전 이전 (`D-3 23:59 KST`까지) | **0%** | **100%** | `Void` (`$0` 청구) | `Cancellation 3+ days before reservation (KST): 100% release (No charge)` |
  | 방문 2일 전 (`D-2 00:00~23:59 KST`) | **50%** | **50%** | `Partial Capture` (`50%` + `final_capture: true`) | `Cancellation 2 days before reservation (KST): 50% charge / 50% release` |
  | 방문 1일 전 (`D-1 00:00~23:59 KST`) | **100%** | **0%** | `Full Capture` (`100%` 승인) | `Cancellation 1 day before reservation (KST): 100% charge (No refund)` |
  | 방문 당일 (`방문 1분 전`까지) 또는 노쇼 (`NO_SHOW`) | **100%** | **0%** | `Full Capture` (`100%` 승인) | `Cancellation on the reservation day or No-show: 100% charge (No refund)` |
  | 정상 방문 | **0%** | **100%** | `Void` / `D+2` `Auto-Void` (`$0` 청구) | `Normal visit: Released by the restaurant or automatically voided within 2 days after the visit date ($0 charge; card issuer release may take 3–7 business days)` |

  - **화면 표 머리글(구체화):** en `When`·`Charged`·`Released (not charged)`, ko `구간`·`청구`·`해제 (청구 안 됨)`. 고객에게 보이는 문구에는 `Void` 를 쓰지 않고 `해제`/`released` 로 쓴다(위 `PayPal 처리` 열은 내부 처리 설명).
  - **`D-2` ~ 방문 당일 신규 예약 경고:** 현재 KST 기준 `daysUntilVisit <= 2`에 해당하는 날짜로 신규 예약하는 경우, 정책 접이식 위에 빨간 한 줄 경고(`booking:penaltyWindowWarning`, `role="alert"`) **"방문 2일 이내라 지금 취소하면 50–100%가 청구되며, 날짜는 온라인에서 변경할 수 없습니다."** 를 표시한다.
  - **예약금 위약금 최종 동의 체크박스:** 정책 접이식 아래에 필수 확인 체크박스를 배치하고, 체크 완료 시에만 PayPal 카드 가승인 버튼을 활성화한다. 체크 전에는 PayPal SDK 버튼을 `onInit` 의 `actions.disable()` 로 막고(체크하면 `actions.enable()`) 버튼 영역을 흐리게(투명도·회색) 표시한다. 체크 전에 버튼을 누르면(`onClick`) 결제 창은 열리지 않고 "위 내용에 동의해야 계속할 수 있습니다."(`Please agree to the terms above to continue.`, `role="alert"`) 안내와 함께 체크박스 영역을 입력칸과 같은 빨간 테두리·그림자로 강조하고 체크박스로 포커스를 옮긴다(`aria-invalid`).
  - **승인 처리 중 → 완료 화면:** PayPal 승인(`onApprove`) 후 서버 승인 요청 동안 결제 버튼 대신 "가승인 처리 중..." 로딩 표시(`role="status"`)를 두고, 성공하면 결제 대기 상태를 지운 뒤 바로 `/confirmed/:code` 로 이동한다. 위저드의 Step 4 상태는 이동 전에 지우지 않는다(지우면 경로가 바뀌기 전 한 프레임 동안 숨겨 둔 Step 3 화면이 보였다).
    - 스텁 버튼(`VITE_PAYPAL_CLIENT_ID` 미설정)도 체크 전에는 `aria-disabled` + 흐림으로 표시하고, 누르면 같은 동의 안내·강조를 보여 줄 뿐 승인 요청을 보내지 않는다(구체화 — 이전의 `inert` 처리는 클릭 안내를 막아 제거). `onCancel` 시 비차단 안내 배너, SDK 스크립트 로드 실패 시 `Retry Loading Payment Form` 버튼으로 스크립트를 다시 로드한다.
- **카드사 한도 반영 및 해제(`Void` · `D+2` 자동 릴리즈) 고지:** "가승인은 실제 청구가 아니나 카드사 정책에 따라 이용 한도에 일시 반영될 수 있습니다. 정상 방문한 경우 매장에서 수동으로 즉시 해제(`Void`)하거나, **방문 예정일 후 2일 이내 노쇼 처리가 없으면 시스템이 정상 방문으로 판단해 자동으로 전액 해제(`Auto-Void`, 청구 `$0`)** 합니다. 정상 방문 또는 `D-3` 이전 취소로 해제 시 당사·PayPal 수수료는 `$0`이며, 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 **영업일 기준 3~7일(최대 7일)** 이 소요될 수 있습니다."
- **가승인 최대 유효기간은 안내하지 않는다 (v0.12.0, 결제사 무관):** 가승인은 노쇼 처리 기간(방문일 다음 날)까지만 유지되면 되므로 최대 유지 기간(PayPal 29일) 안내는 불필요하다. 이전의 "카드 가승인은 최대 29일간 유지되며…" 문장은 PayPal·Stripe 모두에서 삭제했다.
- **주요 API 에러 처리:**
  - `409 PAYMENT_TTL_EXPIRED`: 만료 후 승인 요청이면 서버가 PayPal authorize를 호출하지 않아 카드 홀드가 생기지 않는다. Step 4는 `00:00` 도달과 같은 만료 안내(청구 없음) + **예약 시간 다시 확인하기** (Step 2 슬롯 재확인, 입력 유지)를 표시한다.
  - `409 IDEMPOTENCY_IN_PROGRESS`: 이중 콜백 등으로 같은 키의 승인 요청이 처리 중인 경우 잠시 대기 후 같은 `Idempotency-Key`로 재시도.
  - `422 PAYMENT_AUTHORIZATION_FAILED`: 카드 승인 거절 안내 + 다른 해외 발급 Visa/Master 카드로 재시도(남은 TTL 내).
  - `502 PAYMENT_PROVIDER_ERROR`: 결제 대행사 일시 오류 안내 + 남은 TTL 내 재시도 버튼 제공.

---

### Step 5: 예약 확정 화면 (`/confirmed/:code`)

- **헤더:** 체크 아이콘 + `Reservation Confirmed` + 예약번호(`reservationCode`, 예: `WBJ-8K3P2M`, 원클릭 복사 버튼). 공통 `CopyButton`: 처음 `복사`(Copy), 한 번 복사한 뒤에는 `다시 복사`(Copy again)로 바뀌고 되돌아가지 않는다. 두 문구를 같은 칸에 겹쳐(보이지 않게) 두어 버튼 폭은 언제나 긴 쪽에 맞춰 고정되므로, 문구가 바뀌어도 옆의 예약번호가 움직이지 않는다(5개 언어 공통, 화면 낭독기는 보이는 문구만 읽음). 결과는 화면 위 가운데 토스트(약 2초, 하단 선택 바와 겹치지 않음, `role="status"`/`aria-live`)로 "클립보드에 복사되었습니다"를, 실패하면 빨간 토스트로 "복사하지 못했습니다. 직접 복사해 주세요."를 알린다.
- **예약번호 보관 강조:** 예약번호를 큰 글꼴·강조 박스로 표시하고 "예약번호를 꼭 보관해 주세요. 예약 조회(`/manage/find`)에서 예약번호와 이메일 또는 전화번호로 언제든 예약을 확인·변경·취소할 수 있습니다." 안내를 함께 노출한다.
- **예약 상세 카드:** 지점명, 방문 일시(`12월 9일 (수) · 6:30 PM` 형식, 시각 뒤 `KST` 없음), 인원, 예약자명·이메일·연락처, `googleMapLink`가 있으면 Google 지도 링크(주소·요청사항은 표시하지 않음).
- **예약금 카드 (예약금 대상):** `${depositAmountUsd} USD — Card Hold Active` + "정상 방문 시 매장에서 수동 즉시 해제(`Void`)하거나, **방문 예정일 후 2일 이내 노쇼 처리가 없으면 시스템이 자동 해제(`Auto-Void`, 청구 `$0`)** 합니다. 방문 3일 전(`D-3 23:59 KST`) 이전 취소 시에도 100% 해제(`Void`, 수수료 `$0`)되며, 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 영업일 3~7일 소요될 수 있습니다. `D-2` 취소 시 50% 청구(`Partial Capture`), `D-1`·당일 취소 및 노쇼 시 100% 청구(`Full Capture`). `D-2` 이후 날짜 변경은 고객이 직접 할 수 없음(인원 축소 시 기존 예약금 변동 없이 유지, 인원 증가로 구간 상승 시 새 전체 예약금으로 재가승인 가능)." 안내.
- **관리 링크 이메일 안내:** "`{guestEmail}`로 관리 링크가 포함된 확인 메일을 발송했습니다. 보이지 않으면 스팸함을 확인해 주세요." (`booking:emailSentNotice`). 예약 조회 안내는 위 예약번호 보관 문구가 맡는다.
- **하단 액션:** 캘린더 추가(`.ics` 파일 다운로드, `TZID=Asia/Seoul` + 같은 파일 안의 `VTIMEZONE`(+09:00, 서머타임 없음) 정의 — RFC 5545 규칙, 자정을 넘으면 종료 날짜를 다음 날로, 다운로드 URL은 Safari·인앱 브라우저가 읽을 수 있게 60초 뒤 해제), `View My Reservation`(예약 관리 화면 `/r/:token` 을 바로 연다 — 확인 메일의 **Manage Reservation** 링크와 같은 화면. 토큰이 없으면 `/manage/find` 예약 조회로 이동), `Back to Official Website`. *(고객당 방문 예정 예약 1건 제한 때문에 추가 예약 버튼은 두지 않는다.)* 관리 토큰은 예약 생성(`POST /public/reservations`, `CONFIRMED` 일 때 `manageToken`, 결제 대기면 `null`)·가승인(`POST /public/reservations/{code}/payment/authorize`, PayPal·Stripe 가승인·Stripe 카드 저장 모두 `manageToken`) 응답에서 받아 확정 요약(`sessionStorage` `wbj_confirmed_summary`)에 함께 저장한다. 토큰이 없으면(예전 응답으로 저장된 요약, 새 탭 등 요약 없는 진입) `/manage/find` 로 보낸다.

---

## 4. 비회원 예약 조회·변경·취소 플로우

### 4.1 전용 관리 링크 조회 (`/r/:token`)
- 진입 시 `GET /public/manage/:token` 호출.
- **프로모션 (v0.11.0):** 응답 `promoText`(예약할 때 적용된 지점 프로모션, 영문)가 있고 `CONFIRMED` 이면 예약 상세 카드 맨 아래에 주황 굵은 글씨 한 줄로 표시한다. 화면 언어와 관계없이 영문 그대로 쓴다(메일과 같음, `translate="no"`). 지점 문구가 나중에 바뀌어도 예약에 저장된 값을 보여 준다.
- `404 INVALID_MANAGE_TOKEN`: "유효하지 않거나 만료된 링크입니다. 이메일 주소가 수정된 경우 새 주소로 받은 최신 이메일의 링크를 이용하거나, 예약 조회에서 예약번호와 이메일 또는 전화번호로 조회해 주세요." 화면 + `/manage/find` 이동 버튼. 이 화면은 `404` 응답에만 표시하고, 네트워크 오류·`5xx`·`429 RATE_LIMITED`는 링크를 무효로 단정하지 않고 "예약 정보를 불러올 수 없습니다" 안내와 `다시 시도` 버튼을 표시한다.
- **표시 항목:**
  - **예약 상태 배지:**
    - `PENDING_PAYMENT`: 노랑 (`Payment Pending`)
    - `CONFIRMED`: 초록 (`Confirmed`) — *정상 방문 시 별도 체크인 상태로 전환하지 않고 유지*
    - `NO_SHOW`: 빨강 (`No-Show`)
    - `CANCELLED`: 회색 (`Cancelled`)
    - `EXPIRED`: 회색/주황 (`Expired`)
  - **예약금 상태 배지 (API `depositStatus` Enum 1:1 매핑):**
    - `NA`: 예약금 없음 (예약금 대상 인원 미만 일반 예약, 또는 5~8인 구간 도입 전에 만든 5~8인 예약 — 예약금 카드·배지 미노출)
    - `PENDING`: 노랑 (`Payment Pending` — 결제 대기 중)
    - `AUTHORIZED`: 주황 (`Hold Active`)
    - `VOIDED`: 회색 (`Hold Released`)
    - `CAPTURED`: 빨강 (`Charged` — 50% 부분 승인 / 100% 전액 승인 모두 포함하며 실제 승인·해제 금액 병기)
    - `PARTIALLY_REFUNDED`: 하늘 (`Partially Refunded` — 승인 완료 예약금에 대한 관리자 50% 부분 환불 완료, 실제 환불·잔여 청구 금액 병기)
    - `REFUNDED`: 파랑 (`Refunded` — 승인 완료 예약금 전액 환불)
    - `EXPIRED`: 노랑 (`Hold Expired`)
  - **가승인 금액 행 (`totalAuthorizedAmountUsd`):** 활성 홀드가 있는 `AUTHORIZED` 상태에서만 표시한다. 해제·청구·환불·만료 후에는 `$0 USD` 행을 숨기고 배지와 결제 이력(`payments[]`)의 실제 금액으로 안내한다(QA 실스택에서 해제 후 "가승인 금액 $0 USD"가 남던 문제).
    - `CAPTURE_DECLINED`: 회색 (`No Charge` — 위약금 승인이 카드사에서 거절되어 청구되지 않음)
    - `TRANSFERRED`: 회색 (`Moved to new booking` — 지점 이동으로 예약금 홀드가 새 예약으로 그대로 옮겨짐, 청구·해제 없음)
    - `CARD_SAVED`: 회색 (`Card Saved` — Stripe 카드만 등록되고 아직 잡힌 금액 없음). 가승인 예정 금액(`depositHoldAmountUsd`)과 예정 일시(`depositHoldAt`, 한국 시간), "아직 잡힌 금액 없음 · 방문 3일 전 가승인 · 그 전 취소는 무료" 안내를 표시한다. `cancellationPreview` 가 `null` 이므로 취소 모달은 위약금 안내 없는 단순 확인이다. 인원 증가는 새 결제 없이 바로 반영되므로 변경 폼의 새 가승인 사전 안내(`pax-reauth-notice`)를 띄우지 않는다.
    - `AUTH_FAILED`: 빨강 (`Hold Failed` — 등록한 카드로 가승인하지 못함). 변경 가능(`canModify`)한 확정 예약이면 예약금 영역에 빨간 `role="alert"` 안내("We could not place the deposit hold on your saved card. Please enter your card details again by {날짜} (Korea time). If the hold is not placed by then, your reservation will be cancelled automatically, free of charge." — 날짜는 `depositRetryDeadline`(방문 2일 전 00:00)에서 1분을 뺀 "방문 3일 전 11:59 PM" 으로 표시)와 버튼 하나(`Enter Card Details Again`)를 표시한다. 버튼은 `PATCH /public/manage/:token` 을 `{ version }` 만 담아 보내고, 응답(`requiresAdditionalDeposit: true`, `reauthorizationReason: "DEPOSIT_RETRY"`)으로 4.2절의 재가승인 결제 창을 연다. 변경 마감 후에는 배지만 보인다.
    - `DEPOSIT_PENDING` (v0.10.0 `LEGACY_PENDING`, v1.0.2 에서 이름 변경 — API 와 함께): 빨강 (`Deposit Due` / 예약금 결제 대기 — 예약금을 아직 내지 않은 예약금 대상 예약. 이전 홈페이지에서 옮겨 온 예약과 직원이 만든 예약금 대상 예약이 해당). `depositRetryDeadline`(결제 기한(직원 생성 예약금 예약은 생성 1시간 후, 리마인더 없음, 미결제 시 자동 취소). 이전 홈페이지 예약은 이전 기한) 이 있고 변경 가능한 확정 예약이면 `AUTH_FAILED` 와 같은 자리·같은 흐름(`deposit-pending`)으로 안내 "Thank you for your reservation. The deposit for this reservation has not been paid yet. Please pay the deposit with the button below by {날짜} (Korea time). If it is not paid by then, your reservation will be cancelled automatically, free of charge." (날짜는 날짜와 시각, 예: `Dec 18, 2026 1:46 PM` — 기한에서 1분을 뺀 값) 와 버튼 `Pay Deposit` 을 표시하고, 결제 창의 회색 안내(`reauth-retry-notice`)는 "This places a hold of $X USD on your card for the deposit of your reservation. This is a hold, not a charge." 로 바뀐다. 결제 후에는 일반 예약과 같다(`AUTHORIZED` / `CARD_SAVED`). 기한이 지나 `depositRetryDeadline` 이 `null` 이면 버튼 없이 매장 문의 안내(`deposit-pending-contact`, "Thank you for your reservation. The deposit for this reservation has not been paid yet. …" + `wangbijib@gmail.com` 링크)만 보인다. 안내는 예약 경로(이전 홈페이지·직원 생성)와 관계없이 한 가지 문구로 통일한다(사용자 결정 2026.12.18 — 이전 홈페이지 결제 메일은 더 나가지 않음). 5개 언어. 결제 안내 메일의 버튼이 이 화면으로 온다.
  - **예약금 가승인액(`totalAuthorizedAmountUsd`) 및 만료일(`depositExpiresAt`) 표시:**
    - 구체화: `depositStatus !== "NA"`이면 상세 카드 아래에 예약금 영역(상태 배지, 가승인액, `AUTHORIZED`일 때 만료일 KST, `payments[].capturedAmountUsd` 합계가 0보다 크면 청구 금액)을 표시한다. 인원 축소 유지 안내는 `depositStatus === "AUTHORIZED"`이고 현재 인원 기준 예약금(차등 공식)이 `totalAuthorizedAmountUsd`보다 작을 때 표시한다.
    - 예약당 활성 가승인은 항상 1건이며, 예약금 영역 상단에 그 가승인액(`${totalAuthorizedAmountUsd} USD`)을 대표 금액으로, 가승인 만료 예정일(`depositExpiresAt`, KST)을 보조 정보로 표시한다.
    - 재가승인(교체 — 인원 증원 또는 예약금 유효기간을 넘는 날짜 연기, `authorize-additional` 성공)이 이루어진 직후에는 *"이전 예약금 홀드는 해제 요청되었습니다. 카드사에 따라 해제 반영까지 영업일 3~7일이 걸릴 수 있어 잠시 두 건의 홀드가 보일 수 있습니다."* 안내를 함께 표시한다(이전 홀드는 해제 처리 대상이며 청구되지 않음).
    - 인원 축소(같은 구간 내 축소 또는 낮은 구간·예약금 없는 인원으로 축소)로 기존 가승인액이 유지 중인 경우, *"기존 예약금 가승인 금액(`${totalAuthorizedAmountUsd} USD`)은 변동 없이 유지되며, 정상 방문 시 전액 해제(청구 없음)됩니다."* 안내 문구를 함께 표시한다.
  - **정상 방문 후 예약금 해제 안내:** `depositStatus === "AUTHORIZED"`인 `CONFIRMED` 예약의 예약금 영역에 *"정상 방문 후 매장에서 수동 즉시 해제(`Void`)하거나, 방문 예정일 후 2일 이내 노쇼 처리가 없으면 시스템이 자동으로 전액 해제(`Auto-Void`, 청구 `$0`)합니다. 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 영업일 3~7일이 소요될 수 있습니다."* 안내를 표시하며, `VOIDED` 상태 전환 후에도 카드 한도 복구 소요(영업일 3~7일) 안내를 함께 노출한다.
  - **지점 확장 정보 (`branch`):** 응답의 `branch` 확장 필드(`slug`, `nameI18n`, `address`, `googleMapLink`, `maxPax`, `bookingCutoffHours`, `modifyCutoffMinutes`, `cancelCutoffMinutes`, `maxAdvanceDays`)를 활용해 추가 API 호출 없이 지점 주소·Google Maps 링크·최대 인원·마감 기준을 렌더링한다(마감 4개 값은 전 지점 공통 값, 마감 경과 안내 문구에 사용).
  - 예약번호, 방문 일시(KST), 인원, 예약자 정보, 요청사항.
  - **지점 이동된 원래 예약 (`transferredTo !== null`):** 매장이 다른 지점으로 이동 처리한 원래 예약(`status = "CANCELLED"`, `depositStatus = "TRANSFERRED"`)은 일반 취소 화면 대신 *"이 예약은 {transferredTo.branchNameI18n.en}으로 이동되었습니다 — 새 예약 확인 메일을 확인하세요."* (`This reservation has been moved to {branch}. Please check the new confirmation email.`) 안내 카드를 표시한다. 새 예약번호·새 관리 링크는 이 화면에 노출하지 않으며(`BOOKING_TRANSFERRED` 메일로만 전달), 변경·취소 버튼은 숨긴다. 메일을 찾지 못한 고객을 위해 `/manage/find`(예약 조회·링크 재발송) 이동 버튼만 둔다.
  - **지점 변경 안내 (조회 화면 상시 표시, `CONFIRMED` 예약 — 일반·단체 공통):** 변경·취소 마감 박스 아래, 버튼 위에 눈에 띄는 파란 안내 상자(지도 핀 아이콘, 14px)로 제목 *"지점을 바꾸고 싶으신가요?"* (`Want a different branch?`)와 *"예약 지점은 변경할 수 없습니다. 이 예약을 취소한 뒤 새로 예약해 주세요."* (`A reservation's branch can't be changed. Please cancel this reservation and make a new booking.` — "온라인으로"를 빼 유선·오프라인 변경이 가능한 것처럼 읽히지 않게 함)를 표시한다(고객당 방문 예정 예약 1건 제한 때문에 취소가 먼저여야 새 예약이 가능하다). 지금 취소하면 위약금이 발생하는 경우(`cancellationPreview.penaltyAmountUsd > 0`)에는 같은 상자 안에 빨간 줄로 *"지금 취소하면 위약금이 발생합니다. 위약금 없이 지점을 바꾸려면 취소하지 말고 예약번호와 함께 wangbijib@gmail.com으로 문의해 주세요."* 와 `mailto:` 링크(제목에 예약번호 자동 입력)를 **추가** 한다. 희망하는 새 날짜가 현재 예약금 가승인 유효기간을 넘으면 매장이 바로 이동할 수 없으며(`409 REAUTHORIZATION_REQUIRED`), 고객에게 관리 링크에서 날짜 변경(카드 재승인)을 먼저 하도록 안내한다.
  - 변경·취소 가능 마감 시각 안내: 변경 마감(`Modify available until {modifyCutoffAt in KST}`, 기존 방문 시각 **30분 전** ) 및 취소 마감(`Cancel available until {cancelCutoffAt in KST}`, 기존 방문 시각 **1분 전** )을 각각 표시한다. 상세 화면에는 이 마감 시각과 지점 변경 안내(위약금 발생 시 문의 줄)만 두고, 현재 취소 위약금 구간(`0%` / `50%` / `100%`, `cancellationPreview` 기준)은 취소 모달에서, `D-2` 이후 **날짜 변경 제한** 은 변경 폼에서 안내한다.

### 4.2 고객 예약 변경 (`PATCH /public/manage/:token`)
- `canModify === true`인 `CONFIRMED` 예약(기존 방문 시각 **30분 전** 이전)에서만 `Modify Reservation` 버튼 활성화.
- 변경 요청에는 마지막으로 조회한 `version`을 포함한다. `409 VERSION_CONFLICT`(다른 탭·매장에서 먼저 변경됨, 또는 증원 재가승인 대기 중 다른 변경 발생) 시 최신 예약을 재조회해 변경 폼을 다시 채우고 재시도를 안내한다. 대기 중이던 재가승인 주문은 서버에서 자동 만료되며 새 카드 홀드는 남지 않는다.
- 동일 지점 내에서 날짜·시간(해당 지점 `availability` 실시간 재조회)·인원(`1..min(branch.maxPax, 79)`)·요청사항 수정 가능. **지점 변경은 고객이 직접 할 수 없으며** 변경 폼 상단에도 4.1절과 같은 지점 변경 안내 상자(공통: 취소 후 새로 예약 / 위약금 발생 시 이메일 문의 줄 추가)를 표시한다. 이메일 문의 시 매장 직원이 위약금 없이 지점 이동을 처리한다(새 예약번호와 새 관리 링크가 담긴 이동 안내 메일 1통이 발송되고 예약금 홀드는 그대로 옮겨짐). 단, 새 날짜가 현재 예약금 가승인 유효기간을 넘으면 매장이 바로 이동할 수 없어(`409 REAUTHORIZATION_REQUIRED`) 고객에게 관리 링크에서 날짜 변경(카드 재승인)을 먼저 요청한다.
- **이메일 주소 수정 (`guestEmail`):** `Modify Reservation` 버튼(`canModify`·30분 마감 적용)과 분리된 별도 `이메일 주소 수정` 버튼을 관리 화면에 두어, `CONFIRMED` 예약이면 방문 시각 전까지 고객이 직접 이메일 오타 등을 고칠 수 있다(이메일 링크·예약 조회 어느 경로로 들어와도 가능, 이메일만 바꾸는 요청은 30분 변경 마감과 무관하게 허용). 이름·전화번호는 고객이 수정할 수 없으며 매장 문의로 안내한다.
  - 이메일 수정 모달 1개에 입력칸(브라우저 `type="email"` 형식 검증 + Step 3과 같은 도메인 오타 감지)과 "이메일을 변경하면 기존 관리 링크는 모두 무효화되고 새 주소로 새 확인 메일이 발송됩니다." 안내를 함께 두며, 별도의 저장 전 확인 단계는 없다.
  - 성공 시 응답의 새 `manageToken`으로 현재 URL을 `/r/:newToken`으로 교체(`history.replace`)해 세션을 이어가고, "이메일 주소가 변경되었습니다. 이전 링크는 더 이상 사용할 수 없으며, 새 주소로 새 확인 메일을 보냈습니다." 안내를 표시한다.
- **이전 홈페이지 예약의 변경 제한 (v0.9.0, API 0.14.0):** 이전 홈페이지에서 옮겨 온 예약이 새 예약금이 필요한 변경(인원 증가, 재가승인이 필요한 날짜 변경)을 저장하면 서버가 `409 LEGACY_CHANGE_CONTACT_STORE` 를 돌려준다. 변경 폼의 날짜·시간·인원을 원래 값으로 되돌리고(요청사항 입력은 유지) 예약을 다시 불러온 뒤 "이전 홈페이지에서 하신 예약이라 이 변경은 온라인으로 할 수 없습니다. 인원·날짜 변경은 wangbijib@gmail.com 으로 문의해 주세요." 를 표시한다(5개 언어).
- **직원 증원 결제 요청 (v1.1.0, API 1.12.0):** 직원이 콘솔에서 인원을 예약금 구간이 오르도록 늘리면(4인 → 6인, 8인 → 9인, 11인 → 21인 등 — 기본 설정 기준) 예약 인원은 그대로이고 `GET /public/manage/:token` 이 `staffPaxRequest: { pax, newDepositAmountUsd, expiresAt }` 를 내려 준다(없으면 `null`). 확정 예약에 `staffPaxRequest` 가 있으면 예약 정보 카드 아래(예약금 영역 위 — 예약금 없는 예약은 예약금 영역이 없음)에 빨간 `role="alert"` 안내(`staff-pax-request`) "The restaurant has updated your party to {pax} guests. Please pay the $X USD deposit by {기한} (Korea time) to confirm the new party size. If it is not paid, your reservation stays as it is for {현재 인원} guests." (기한은 `expiresAt` 을 날짜와 시각으로, 예: `Dec 31, 2026 12:30 PM`)와 버튼 `Pay Deposit` 을 표시한다(5개 언어). 버튼은 `PATCH /public/manage/:token` 을 `{ version, pax: staffPaxRequest.pax }` 로 보내고, 응답(`requiresAdditionalDeposit: true`, `reauthorizationReason: "PAX_INCREASE"`, `paymentExpiresAt` = 직원 요청 기한)으로 고객이 직접 인원을 늘릴 때와 같은 4.2절 재가승인 결제 창을 연다. 결제가 끝나면 예약을 다시 불러와 새 인원이 반영되고 안내가 사라진다. 기한 안에 결제하지 않으면 서버가 요청을 지우고 예약은 기존 인원 그대로다(자동 취소 없음). **미납 예약 (결제 대기·가승인 실패, 2026.12.26):** 같은 `staffPaxRequest`(기한 = 원래 결제 기한)가 `cancelsIfUnpaid: true`(API 1.13.0 — 기한에 자동 취소되는 미납 예약)로 오면 같은 안내 영역에 문구 `staffPaxRequestAlertOwed` "The restaurant has asked to change your party size to {pax} guests. The deposit for the new party size is $X USD, and the change is confirmed once it is paid. Please pay by {기한} (Korea time). If it is not paid by then, your reservation will be cancelled automatically, free of charge."(5개 언어)를 쓰고, 버튼 응답은 `reauthorizationReason: "DEPOSIT_RETRY"` 다. 요청이 열려 있는 동안 예약금 영역의 이전 금액 결제 안내·버튼(`deposit-pending`·`deposit-auth-failed`, `deposit-retry-btn`)은 숨긴다(서버도 이전 금액 재결제를 `409 STAFF_PAX_REQUEST_OPEN` 으로 거부, 에러 문구 5개 언어). 자동 취소되지 않는 미납 예약(결제 링크 메일을 못 받은 이관 예약 등, `cancelsIfUnpaid: false`)은 기본 문구 `staffPaxRequestAlert`(기존 인원 유지)를 쓴다. 결제가 실패해도 요청은 기한까지 남아 같은 버튼으로 다시 결제할 수 있다. 회귀: `tests/e2e/booking-flow.spec.ts` "DEPOSIT_PENDING with a staff pax request", "unpaid deposit the deadline does not cancel".
- **먼 날짜 예약금 변경 제한 (v0.12.0, API 0.26.0):** PayPal 사용 중 (새) 방문일이 21일보다 많이 남은 경우 새 예약금 가승인이 필요한 변경(예약금 구간이 오르는 인원 증가, 예약금 재결제(`DEPOSIT_RETRY`, 예: 거절된 저장 카드·`DEPOSIT_PENDING` 의 예약금 결제), 기존 가승인 만료 범위를 넘는 날짜 연기(`DATE_EXPIRY`·`BOTH`))을 저장하면 서버가 `409 DEPOSIT_CHANGE_CONTACT_STORE` 를 돌려준다. 사전 예약 일수 범위 밖 날짜로 옮기면 이 검사 전에 `400 DATE_OUT_OF_RANGE` 가 먼저 온다. `LEGACY_CHANGE_CONTACT_STORE` 와 같이 변경 폼을 원래 값으로 되돌리고 예약을 다시 불러온 뒤 "방문일까지 기간이 길어 이 변경이나 예약금 결제를 온라인으로 진행할 수 없습니다. wangbijib@gmail.com 으로 문의해 주세요." 를 표시한다(5개 언어).
- **방문 2시간 전 예약금 증가 인원 변경 제한 (v1.0.2, 사용자 결정 2026.12.18):** (새) 방문 시각(날짜 + 슬롯, KST)까지 2시간 미만이면 예약금 금액이 늘어나는 인원 변경(예약금 없음 → 구간 진입(기본 4 → 5), 8 → 9, 19 → 20·29 → 30 같은 구간 상승)을 할 수 없다(예약금 결제 시간이 없음, 콘솔 직원 생성과 같은 기준). 거절 조건은 `새 인원 > 현재 인원 && 새 인원의 구간 금액 > 잡혀 있거나 내야 할 예약금` 뿐이다(잡힌 금액은 `totalAuthorizedAmountUsd`·`depositHoldAmountUsd`, 내야 할 금액은 관리 조회의 저장된 예약금 `depositAmountUsd` — 화면에서 다시 계산하지 않음, 2026.12.26). 인원 칸 최대값을 허용되는 가장 큰 인원(기본 표에서 4·8·19·29 …, `GET /public/booking-policy` 구간 표 기준)으로 낮추고(입력값도 그 값으로 맞추고, 넘으면 저장 비활성), 구간 사이 빈 인원 때문에 그 아래에서도 막히는 인원은 저장을 비활성한다. 칸 아래에 "예약금이 늘어나는 인원 변경은 방문 2시간 전까지만 가능합니다. 매장에 문의해 주세요." (`pax-deposit-too-late`, 5개 언어)를 표시한다. 서버도 `422 DEPOSIT_REQUEST_TOO_LATE` 로 거절하며, 이때 같은 문구를 띄우고 변경 폼을 원래 값으로 되돌린다. 예약금이 같은 변경(9 → 11 등)과 인원 축소는 일반 변경 마감(`{{modifyCutoff}}`, 기본 30분)까지 그대로 가능. Step 1 마감 안내(`booking:policyDeadlines`)에도 이 예외를 한 문장 덧붙였다(약관 전문 모달 2항은 `policyVersion` 이 걸려 있어 바꾸지 않음).
- **위약금 구간 진입 후 날짜 변경(연기) 우회 차단 (`D-2 00:00 KST` 이후, `daysUntilVisit <= 2`):**
  - 인원 축소로 예약금이 줄어들지 않으므로 `D-2` 이후 위약금 구간 차단(`409 MODIFY_RESTRICTED_PENALTY_WINDOW`)은 **날짜 변경(연기)에만 적용** 된다.
  - 예약금 예약(`depositStatus === "AUTHORIZED"`)이 `D-2 00:00 KST` 이후(`daysUntilVisit <= 2`)에 진입하면 변경 폼에서 **날짜 선택기만 비활성화** 하고, **동일 날짜 내 시간 변경** (새 대상 슬롯이 방문 6시간 전 마감 충족 시), **인원 증감** (구간 상승 시 새 전체 금액 재가승인 포함, 인원 축소 시 기존 예약금 유지), **요청사항(`notes`) 수정** 은 변경 마감(30분 전)까지 모두 고객에게 허용한다.
  - 변경 폼 맨 위에 눈에 띄는 주황 안내 상자(달력 아이콘, 14px)로 굵은 제목 "방문 2일 전부터는 날짜를 변경할 수 없습니다"와 짧은 본문 "시간·인원·요청사항은 변경할 수 있습니다. 날짜 변경은 `wangbijib@gmail.com`으로 문의해 주세요."를 노출하며, 서버가 `409 MODIFY_RESTRICTED_PENALTY_WINDOW`를 반환할 때도 동일한 안내와 문의 링크를 표시한다.
- **일시 변경 시 대상 슬롯 제약:**
  - 새로 선택하는 대상 슬롯은 **신규 예약 마감(방문 6시간 전, `bookingCutoffHours = 6`)** 및 **`maxAdvanceDays` 이내(전 지점 공통, 기본 21일)** 조건을 충족해야 한다. 단, 기간이 줄어 기존 방문일이 범위 밖이 된 예약은 **같은 날짜 안에서** 시간·인원을 바꿀 수 있다: 날짜 선택기 최대값은 `max(오늘 + maxAdvanceDays, 기존 방문일)` 이고 범위 밖 날짜는 기존 방문일만 받으며(그 사이 날짜를 고르면 값을 되돌리고 `DATE_OUT_OF_RANGE` 문구를 날짜 아래에 표시), 슬롯 조회에 관리 토큰(`X-Manage-Token`)을 함께 보내 서버가 그 예약의 방문일만 허용한다(API 0.26.0).
  - **예약금 예약 날짜 연기 시 필요할 때만 카드 재승인 (`D-3 23:59 KST`까지 가능):** 새 방문일 + 2일이 기존 활성 가승인 만료일(`depositExpiresAt`) 이내이면 결제 없이 바로 변경한다. 넘으면 저장 전 "선택한 날짜는 기존 예약금 승인 유효기간을 넘어 새 카드 승인이 필요합니다. 승인 후 기존 홀드는 해제됩니다." 안내를 미리 보여 주고, 서버가 `requiresAdditionalDeposit: true` + `reauthorizationReason: "DATE_EXPIRY"`(인원 증가 동반 시 `"BOTH"`)를 반환하면 아래 인원 증가와 **같은 인라인 재가승인 흐름(`AdditionalDepositModal` → `authorize-additional`)** 으로 `MAX(새 인원 기준 예약금, 현재 활성 가승인액)`을 승인받는다(재승인으로 가승인액이 줄어들지 않음). 승인 취소·이탈·10분 만료 시 기존 예약과 기존 예약금은 그대로 유지된다. 새 승인은 29일 유효기간을 새로 시작한다.
- **인원 증감에 따른 예약금 분기 (증원 재가승인(교체) · 축소 시 기존 예약금 유지):** 기준은 `booking-policy.md` 4.6절 **인원 변경 예약금 기준** (결정 2026.12.26 — 변경 시점의 현재 구간 표, 증가 시 새 금액이 낸 예약금보다 클 때만 전체 금액 재가승인, 감소 시 유지·환불 없음, 인원 외 변경은 재계산 없음, 구간 표 변경 소급 없음, 방문 2시간 전은 예약금 증가만 차단)을 따른다.
  1. **인원 증가로 예약금 구간 상승 (예약금 없음→예약금 대상 및 상위 구간, 예: 4인 `$0`→6인 `$50` / 6인 `$50`→12인 `$100` / 15인 `$100`→25인 `$200`) — 고객 직접 증원 재가승인(교체):**
     - 취소 후 재예약할 필요 없이, 변경 마감(30분 전)까지 지점 `maxPax`·`79인` 이하 범위에서 `/r/:token` 화면 내 고객 직접 증원을 지원한다.
     - 변경 폼에서 인원을 상위 예약금 구간으로 올리면 **새 전체 예약금(`newDepositAmountUsd`, 차액이 아님)** 을 즉시 사전 안내하고, "새 금액으로 카드 가승인을 새로 받은 뒤 기존 홀드는 해제됩니다(해제 반영까지 카드사에 따라 영업일 3~7일, 그동안 두 건의 홀드가 보일 수 있음)"를 함께 고지한다.
     - **인라인 재가승인 UX 흐름:**
       1. 사용자가 변경 저장(`PATCH /public/manage/:token`)을 요청하면 서버가 `requiresAdditionalDeposit: true`, `reauthorizationReason`(`"PAX_INCREASE"` \| `"DATE_EXPIRY"` \| `"BOTH"`), `currentAuthorizedTotalUsd`(현재 활성 가승인액), `newDepositAmountUsd`(= `MAX(새 인원 기준 예약금, currentAuthorizedTotalUsd)`, 감액 없음), `paypal.orderId`(새 전체 금액 주문), `paymentExpiresAt`(10분 TTL)를 반환한다. 모달에는 사유 문구를 따로 표시하지 않는다.
       2. 프론트엔드는 **인라인 PayPal 재가승인 모달/스텝(`AdditionalDepositModal`)** 을 표시해 **새 전체 금액(`newDepositAmountUsd`)** 을 승인받는다.
          - Step 4와 동일한 결제 견고성 아키텍처 적용: PayPal SDK **Lazy Load**, `sessionStorage` 상태 영속화(3DS 리다이렉트·새로고침 복구), 서버 `Date` 헤더 기반 10분 타이머 오차 보정, 4단계 취소·노쇼 위약금 표 및 동의 체크박스(현재 `D-2`~당일인 경우 즉시 위약금 경고 배너 포함), SDK 로드 실패 / `onCancel` / `onError` 복구 UI.
          - **기존 확정 예약 안전 유지 안내:** 모달 상단 별도 배너 없이 작은 메모("10분 안에 완료하지 않으면 기존 예약은 그대로 유지됩니다.")와 닫기·만료 뒤 화면 안내("새 예약금 승인이 완료되지 않았습니다. 기존 예약과 예약금 가승인은 그대로 유지됩니다." 등)로 알린다.
       3. PayPal 승인 콜백(`onApprove`) 시 **`Idempotency-Key` 헤더** 와 함께 `POST /public/manage/:token/payment/authorize-additional`을 호출한다. 새로고침·3DS 복구 후 다시 호출했는데 Webhook이 먼저 재가승인을 완료한 경우에도 서버가 확정 결과로 `200 OK`를 반환하므로, 성공으로 처리하고 예약을 재조회해 화면을 갱신한다.
       4. 완료(`200 OK`) 시 서버는 같은 트랜잭션에서 새 가승인을 활성화하고 예약 변경을 반영하며, 기존 가승인은 해제 대기열로 넘긴다. 프론트엔드는 `sessionStorage`의 임시 결제 상태를 정리하고, 갱신된 새 인원·예약금(`totalAuthorizedAmountUsd` = 새 가승인액)·만료일(`depositExpiresAt`, 새 29일 기준)을 `/r/:token` 화면에 즉시 반영하며 이전 홀드 해제 안내(영업일 3~7일)와 변경 확인 메일 발송 토스트를 표시한다.
       5. 재가승인 10분 TTL 만료(`00:00` 또는 `409 PAYMENT_TTL_EXPIRED`) 시 모달 안에 만료 안내와 **Continue** 버튼을 표시하고, 버튼을 누르면 모달을 닫고 새 홀드는 생기지 않았으며(청구 없음) **기존 확정 예약이 원래대로 유지됨** 을 안내하며 변경 폼으로 복귀한다.
       - 구체화: 변경 폼 인원 입력 범위는 `1..min(branch.maxPax, 79)`이며 라벨에 `(1–{상한})`을 표시한다. 인원이 현재보다 늘고 `calcDeposit(새 인원)`이 현재 활성 가승인액(활성 가승인이 없으면 `0`)보다 크면 폼 안에 새 전체 예약금 사전 안내를, 예약금 예약에서 날짜를 바꿔 `(새 방문일 + 2일) 04:00 KST > depositExpiresAt`이면 날짜 재승인 사전 안내를 표시한다(판정은 서버가 최종).
       - **재가승인 화면은 짧게(구체화):** 제목 `예약금 가승인 변경`(Update Deposit Hold), 변경 예정 일시·인원 한 줄, 가장 눈에 띄는 카드 1개(`현재 가승인 $X` → `새 가승인 $Y`)와 바로 아래 한 문장 "새 $Y 가승인이 완료되는 즉시 기존 $X 가승인은 해제되며, 청구되지 않습니다.", 작은 회색 메모 2줄("카드사에 따라 3–7 영업일 동안 두 건이 함께 보일 수 있습니다." / "10분 안에 완료하지 않으면 기존 예약은 그대로 유지됩니다.")만 둔다. 예약번호·가승인 금액 중복 블록, 사유 문구, "차액이 아닌 전체 금액" 긴 안내, 안전 유지 배너는 두지 않는다. 가승인 안내와 위약금 표는 기본으로 닫힌 `<details>` "취소·노쇼 정책 보기" 안에 넣고, 위약금 구간이면 짧은 경고 한 줄("방문 2일 이내라 지금 취소하면 50–100%가 청구되며, 날짜는 온라인에서 변경할 수 없습니다."), 동의 문구는 "취소·노쇼 정책과 카드 $Y 가승인에 동의합니다."로 줄인다. 동의 전 결제 버튼 차단·PayPal 버튼·타이머(모달 헤더)·만료 처리 등 동작은 신규 예약 Step 4와 같다. 아래 기존 구체화의 배너·사유·금액 표시 설명은 이 구성으로 대체한다.
       - 구체화: `AdditionalDepositModal`은 Step 4 화면 컴포넌트(위약금 표·동의 체크·`D-2` 경고(새 방문일 기준)·타이머·PayPal/스텁 버튼·SDK 재시도)를 그대로 재사용하고, 상단에 안전 유지 배너·사유(`reauthorizationReason`)·변경 예정 일시/인원·`currentAuthorizedTotalUsd`(승인 후 해제)·`newDepositAmountUsd`(새 전체 가승인액)를 표시한다. 타이머는 `PATCH` 응답 `Date` 헤더 시계 보정값을 쓰며, 대기 상태는 `sessionStorage`(`wbj_pending_reauth`, 관리 토큰 일치·TTL 내만 복구)에 저장해 새로고침 시 모달을 다시 연다. `Idempotency-Key`는 모달 1회 표시당 1개로, `IDEMPOTENCY_IN_PROGRESS`·`502 PAYMENT_PROVIDER_ERROR` 재시도 시 같은 키를 쓴다.
       - 구체화(`DEPOSIT_RETRY`, 2026.12.14): `depositStatus === "AUTH_FAILED"` 인 예약은 어떤 `PATCH` 든(버전만 보낸 요청 포함) `reauthorizationReason: "DEPOSIT_RETRY"` 로 응답한다. 같은 모달을 쓰되 잡혀 있던 금액이 없으므로 "현재 → 새 가승인" 비교 카드와 "두 건의 홀드" 안내 대신 회색 안내(`reauth-retry-notice`: 등록한 카드로 가승인하지 못했으니 카드 정보를 다시 입력하면 `$X USD` 가 가승인된다)를 보여 준다. 모달 제목은 `Place Deposit Hold` 이고, 닫기·10분 만료·오류로 모달이 닫힐 때의 안내는 "기존 예약금 유지" 대신 "예약은 그대로이며 예약금 가승인은 아직 완료되지 않았다 · 카드 정보를 다시 입력해 달라"(`reauthRetry*` 문구)로 바꾼다. 응답의 `stripe.holdAt` 이 있으면 Step 4와 같은 카드 등록 안내·버튼으로 바뀐다.
       - 구체화(오류): 모달 닫기·10분 만료·`PAYMENT_TTL_EXPIRED`는 "기존 예약·예약금 유지" 안내 후 변경 폼으로 복귀, `SLOT_FULL`(슬롯 재조회)·`PAYMENT_AUTHORIZATION_FAILED`(주문 실패 — 다시 저장하면 새 주문)도 모달을 닫고 유지 안내를 붙인다. `VERSION_CONFLICT`는 재조회 후 폼을 다시 채우고, `CUTOFF_EXCEEDED`·`INVALID_MANAGE_TOKEN`·`NOT_FOUND`는 폼까지 닫고 재조회한다. `PAYMENT_PROVIDER_ERROR` 등 그 밖의 오류는 모달 안에 표시하고 재시도할 수 있다. `PATCH`의 `409 MODIFY_RESTRICTED_PENALTY_WINDOW`는 날짜 잠금 배너와 같은 문구·`mailto:` 링크를 표시하고 폼 날짜를 원래 값으로 되돌린다.
       - 구체화: "두 건의 홀드" 안내(4.1절)는 재가승인 성공 직후, 그리고 `payments[]`에 `VOID_PENDING` 건이 남아 있는 동안 예약금 영역에 표시한다. 이메일 변경은 별도 버튼·요청으로만 보내므로 재가승인 요청과 섞이지 않는다(`400 VALIDATION_ERROR` `details.field = "guestEmail"` 방지).
  2. **인원 축소 (같은 구간 내 축소 및 낮은 구간·예약금 없는 인원으로 축소 모두, 예: 25인 `$200`→12인 / 12인 `$100`→6인 / 6인 `$50`→3인) — 예약금 변동 없이 원래 가승인 유지:**
     - **예약금 감액 없음, 자동 `Void` 없음.** `D-2` 이후 위약금 구간에서도 변경 마감(30분 전)까지 고객의 인원 축소를 허용한다.
     - 인원 축소 저장 전 확인 창에 아래 안내 배너를 필수로 표시한다:
       - 구체화: 예약금 예약(`AUTHORIZED`)에서 변경 폼의 인원을 현재 인원보다 줄이면 폼 안에 같은 안내를 즉시 표시하고, 저장을 누르면 같은 문구가 들어간 변경 최종 확인 창(`[변경]`/`[취소]`, 아래 "변경 최종 확인 창")을 거친 뒤에만 `PATCH`를 보낸다.
       > *"인원을 줄여도 기존 예약금 가승인 금액(`${totalAuthorizedAmountUsd} USD`)은 변동 없이 유지되며, 정상 방문 시 전액 해제(청구 없음)됩니다. 단, `D-2` 이후 늦은 취소(`D-2` 50% / `D-1`·당일 100%) 또는 노쇼(100%) 시 원래 총 가승인액(`${totalAuthorizedAmountUsd} USD`)을 기준으로 위약금이 계산됩니다."*
- **변경 최종 확인 창 (2026.12.15):** 변경 폼에서 `저장` 을 누르면 바로 `PATCH` 를 보내지 않고 공통 `Modal` 로 최종 확인 창을 띄운다. 제목 "예약을 변경하시겠습니까?"(Change your reservation?), 본문 "아래 내용으로 예약을 변경합니다." 아래에 **고객이 바꾼 항목만** (방문 일시 · 방문 인원 · 요청사항) 이전 값(취소선, 회색) → 새 값(굵게)으로 나열한다(빈 값은 `—`, 변경 확인 메일의 변경 요약과 같은 방식). 폼에 나오는 예약금 안내(인원 축소 시 기존 가승인 유지 · 인원 증가 새 전체 예약금 · 날짜 재승인 사전 안내)는 해당할 때 확인 창에도 같은 문구로 보여 준다. 버튼은 테마색 `변경`(Change, 요청 전송) / 테두리 `취소`(Cancel, 창만 닫고 입력값 유지)이며, 처음 초점은 `취소` 에 두고 `Esc` · `취소` 는 창을 닫고 `저장` 버튼으로 초점을 돌려준다. 요청 중에는 `변경` 이 로딩 문구로 바뀌고 비활성(중복 전송 방지, 이때 `Esc` 로도 닫히지 않음)이며, 응답 뒤(성공 · 재가승인 창 열림 · 오류) 확인 창을 닫고 오류는 기존처럼 화면 위 배너로 안내한다. 바뀐 항목이 없으면 확인 창 없이 예전처럼 바로 저장한다. 이름 · 전화번호는 폼에서 바꿀 수 없어 목록에 나오지 않는다. 이 확인 창이 예전의 인원 축소 전용 확인 모달(`[변경 저장]`/`[돌아가기]`)을 대체한다.
- 재가승인이 필요 없는 일반 변경 성공 시 갱신된 예약 상세를 즉시 반영하고 변경 확인 메일 발송 토스트를 표시한다.

### 4.3 고객 예약 취소 (`POST /public/manage/:token/cancel`)
- `canCancel === true`(기존 방문 시각 **1분 전** 이전)인 경우 `Cancel Reservation` 버튼 활성화.
- 취소 요청 헤더에 UUID 기반 `Idempotency-Key`를 포함한다(취소 모달 오픈 시 생성, 재시도 시 같은 키 재사용). `409 IDEMPOTENCY_IN_PROGRESS`는 잠시 대기 후 같은 키로 자동 재시도하고, `409 IDEMPOTENCY_MISMATCH`는 새 UUID로 키를 교체한 뒤 예약을 재조회해 재시도를 안내한다.
- **취소 확인 모달 (`cancellationPreview` 연동):**
  - `GET /public/manage/:token` 응답(및 취소 모달 오픈 시 최신 상태 재조회)의 `cancellationPreview` (`tier`, `penaltyRate`, `penaltyAmountUsd`, `releaseAmountUsd`)를 읽어 현재 `Asia/Seoul (KST)` 달력 일수 기준 위약금과 해제 금액을 명확히 표시한다. *(위약금·해제 금액은 인원 축소 여부와 무관하게 **현재 활성 가승인액 `totalAuthorizedAmountUsd`** 기준으로 산출된다.)*
  - **예약금 없는 예약 또는 무료 취소 구간 (`D-3 23:59 KST`까지, `penaltyRate === 0`):** 선택 사유 입력(선택) + `depositStatus === "AUTHORIZED"`인 경우 **"방문 3일 전 이전 취소로 위약금은 `$0`이며, 총 `${releaseAmountUsd} USD` 카드 가승인 홀드가 즉시 자동 해제(`Void`)됩니다. 해제 처리 후 실제 카드 한도 복구까지는 카드사 정책에 따라 영업일 3~7일이 소요될 수 있습니다."** 안내.
  - **위약금 구간 (`D-2`: `50%` / `D-1`·당일: `100%`, `penaltyRate > 0`):**
    - **빨간 경고 배너(`role="alert"`)** 로 적용 구간(`tier`), 원래 총 가승인액(`totalAuthorizedAmountUsd`) 기준 **실제 청구될 위약금(`${penaltyAmountUsd} USD`, 예: `$50` / `$100` 등)**, **해제될 금액(`${releaseAmountUsd} USD`, 예: `$50` / `$0`)** 을 강조 표시한다(`D-2`: PayPal `Partial Capture` + `final_capture: true`로 50% 승인 및 잔여 50% 자동 해제 / `D-1`·당일: `Full Capture` 100% 승인, 환불 불가).
    - **지점 변경 안내 (위약금 구간 전용):** 경고 배너 바로 아래에 *"Want to move to a different branch instead of cancelling? Please don't cancel — email us at wangbijib@gmail.com with your reservation code. Our staff can move your booking without a cancellation penalty."* 안내와 `mailto:` 링크(제목에 예약번호 자동 입력)를 표시한다. (고객은 지점을 직접 변경할 수 없으며, 위약금 구간에서 취소 후 재예약하면 위약금이 발생하므로 매장 처리로 유도한다.)
    - **필수 확인 체크박스** (예: *"I acknowledge that `${penaltyAmountUsd} USD` will be charged as a cancellation penalty and `${releaseAmountUsd} USD` will be released."*)를 체크해야만 최종 취소 실행 버튼이 활성화된다.
- 성공 시 예약 상태를 `CANCELLED`로 갱신하고, 예약금 상태를 위약금 구간에 따라 `VOIDED`(0% 무료 해제) 또는 `CAPTURED`(50% 부분 승인 / 100% 전액 승인)로 반영하며 청구/해제 금액 요약을 표시한다. 취소는 응답 시점에 이미 확정되며, 응답의 `depositProcessing === "RETRYING"`이면 "취소가 완료되었습니다. 카드 예약금 처리(해제/청구)는 결제사 응답 지연으로 자동 재시도 중이며 완료되면 이메일로 안내합니다." 안내를 함께 표시한다(고객 재시도 불필요).
- 구체화: 취소 모달은 열 때마다 예약을 재조회하고 확인 체크를 해제한다. 예약금 영역·위약금 표시는 `depositStatus === "AUTHORIZED"`이고 `cancellationPreview`가 있을 때만 나타나며(예약금 없는 예약·`null`이면 기존 단순 확인 모달), `penaltyRate === 0`이면 무료 해제 안내(`releaseAmountUsd`), `penaltyRate > 0`이면 빨간 `role="alert"` 배너(구간·비율, 가승인액, 청구 위약금, 해제 금액) + 지점 이동 `mailto:`(제목에 예약번호) + 필수 확인 체크박스(체크 전 `Confirm Cancellation` 비활성)를 표시한다. 취소 응답의 `depositStatus !== "NA"`이면 화면 상단에 예약금 처리 결과(청구 `capturedAmountUsd`·위약금 비율, 해제 `releasedAmountUsd`)를 표시하고, `depositProcessing === "RETRYING"`이면 자동 재시도 안내만(이때 응답 `depositStatus`는 아직 `AUTHORIZED`), `CAPTURE_DECLINED`이면 미청구 안내, 해제 금액이 있으면 카드 한도 복구 안내를 덧붙인다. 이 안내는 청구 금액이 있으면(`D-2` 50% 부분 승인) *"취소 위약금 `${capturedAmountUsd} USD`가 청구되었고, 나머지 가승인 `${releasedAmountUsd} USD`는 해제되었습니다."* (en: *"`${charged} USD` was charged as the cancellation penalty and the remaining `${released} USD` of the hold has been released."*)로, 청구 금액이 `0`이면(무료 해제) *"가승인이 해제되었습니다."* 로 표시한다(부분 승인 후 전액 해제로 오해하지 않도록 구분).
- 마감 경과(`canModify === false` / `canCancel === false` 또는 `409 CUTOFF_EXCEEDED`): 해당 버튼을 개별 비활성화하고, 변경 마감(방문 30분 전) 경과 시 "온라인 변경 마감 시간(방문 30분 전)이 지났습니다(취소는 방문 1분 전까지 가능).", 취소 마감(방문 1분 전) 경과 시 "온라인 변경·취소 마감 시간이 지났습니다. 매장으로 직접 문의해 주세요 (`wangbijib@gmail.com`)." 문구를 표시한다.

### 4.4 예약 조회 (`/manage/find`)
페이지 제목은 `예약 조회`(`Find My Reservation`)이며 2개 탭으로 구성한다. 두 탭 모두 Cloudflare Turnstile 토큰(`turnstileToken`)을 함께 전송한다. 버튼은 토큰을 받기 전까지 비활성(`불러오는 중...`)이고 임의 토큰으로 대신 보내지 않으며, 요청이 끝나면(성공·실패 모두) 토큰을 비우고 위젯을 초기화해 다음 요청은 새 토큰으로 보낸다(v0.9.0). 입력칸 글자는 모바일에서 16px(iOS 자동 확대 방지, `sm` 이상 14px) — `/r/:token` 변경·이메일 수정·취소 폼 입력칸도 같다.

- **탭 ① 예약번호로 조회 (기본 탭):**
  - 입력: 예약번호(`reservationCode`, 예: `WBJ-8K3P2M`, 대문자 자동 변환·앞뒤 공백 제거) + **이메일(`guestEmail`) 또는 전화번호(`guestPhone`, E.164)** 중 하나(라디오/토글로 선택, Step 3과 같은 국가코드 선택기 사용).
  - `POST /public/manage/lookup` 호출 → `200 { manageToken, manageUrl }` 수신 시 이메일 확인 없이 바로 `/r/:token`으로 이동한다.
  - `404 RESERVATION_LOOKUP_FAILED`: 어떤 값이 틀렸는지 구분하지 않는 일반 안내("예약 정보가 없습니다. 입력하신 정보를 다시 확인해 주세요.")만 표시한다(이메일 탭 전환 링크는 구현 예정 — 상단 탭으로 직접 전환). v0.8.1(API 0.12.0)부터 값이 맞아도 방문이 지난 예약(방문 시각 + 10분 경과 — 콘솔 `방문완료` 와 같은 규칙)·노쇼·만료 예약은 같은 안내다. 방문 전 확정·취소 예약만 관리 화면으로 이동한다.
  - `409 RESERVATION_PAYMENT_INCOMPLETE`(v0.8.1): 결제 도중 이탈한 결제 대기 예약 — "예약 도중 이탈되어 확정된 예약이 없습니다. 약 10분 뒤 새 예약을 진행해 주세요." 를 표시하고 이동하지 않는다.
  - 이메일 또는 전화번호만으로는 조회할 수 없다(예약번호 필수).
- **탭 ② 이메일로 링크 받기 (예약번호 분실 시):**
  - 입력: 예약 시 이메일(`guestEmail`)만.
  - `POST /public/manage/resend-link` 호출 → 서버가 해당 이메일 주소로만 그 이메일의 방문 전 확정 예약(방문 시각 + 10분 전 `CONFIRMED`, 고객당 1건 — 예약번호 + 현재 관리 링크)을 발송한다. 기존 링크는 그대로 유지된다. 성공하면 완료 상자에 화면 언어의 안내 `manage:resendSent`("이 이메일 주소로 예약 관리 링크를 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.")를 표시한다(v0.9.0 — 이전에는 서버의 영어 문구 `data.message` 를 그대로 보여 줌).
  - **대상 예약이 없으면 (v0.8.1, API 0.12.0):** 서버가 메일 없이 `404 RESERVATION_LOOKUP_FAILED` 를 돌려주고, 탭 ①과 같은 "예약 정보가 없습니다. 입력하신 정보를 다시 확인해 주세요." 를 표시한다(결제 대기·만료·취소·노쇼·방문이 지난 예약 포함). 이전의 "일치 여부와 무관한 중립 완료 화면"은 2026.12.15 사용자 결정으로 없앴다.
  - 이메일 오타 등으로 메일을 받을 수 없으면 탭 ①에서 예약번호 + 전화번호로 조회한 뒤 `/r/:token`에서 이메일 주소를 수정할 수 있다(이 경로를 알리는 화면 안내 문구는 구현 예정).
- `429 RATE_LIMITED` 시 잠시 후 재시도 안내.

---

## 5. 다국어(i18n) 및 타임존 정책

### 5.1 다국어(i18n) 설계
- **지원 언어 및 폴백 정책:** `en`(기본값) · `ko` · `ja` · `zh-Hans`(간체, 중국 본토 표기) · `zh-Hant`(번체, 대만 표기) 화면(UI) 번역을 지원한다(메일은 언어 개념 없이 영문). 로케일 파일은 `src/i18n/locales/{en,ko,ja,zh-Hans,zh-Hant}.ts` 이며 모든 언어의 키·보간 토큰(`{{x}}`)·Trans 태그(`<mail>`)가 `en`과 같은지 단위 테스트로 확인한다. 미지원 언어 또는 일부 번역 키 누락 시 자동으로 `en`으로 안전 폴백(`fallbackLng: 'en'`)한다.
- **언어 결정 우선순위:**
  1. URL 쿼리 `?lang=en|ko|ja|zh-Hans|zh-Hant` (대소문자 무관)
  2. `localStorage.getItem('wbj_locale')`
  3. 브라우저 `navigator.languages` 순서대로 매핑 (`ko*`→`ko`, `ja*`→`ja`, `zh-TW`·`zh-HK`·`zh-MO`·`zh-Hant*`→`zh-Hant`, `zh`·`zh-CN`·`zh-SG`·`zh-Hans*` 등 그 밖의 `zh*`→`zh-Hans`, `en*`→`en`; 지원 언어가 없으면 다음 단계)
  4. 기본값 `en`
- **구조:** `react-i18next` 네임스페이스 분리 (`common`, `booking`, `manage`, `errors`).
- **해석 기준:** 다국어 약관·정책 표현 간 해석 차이가 있을 경우 영문(`en`) 원문을 우선 기준으로 한다.
- **API 연동:** 지점명은 번역하지 않고 항상 `nameI18n.en` 을 쓰며, 설명·프로모션은 API의 통합 다국어 JSONB 맵(`descriptionI18n`, `promoTextI18n`에서 `ko` 화면만 `ko`, 그 외 `en` 폴백 — API에 `ja`/`zh` 값이 없음)을 사용하고, `operatingHours` 요일별 운영시간·브레이크타임 포맷 및 `BREAK_TIME` 상태 라벨(`Break Time` / `브레이크타임` / `ブレイクタイム` / `休息时间` / `休息時間`)은 프론트엔드 `i18n` 리소스로 현지화한다. `POST /public/reservations` 요청에는 `locale`을 보내지 않는다(메일은 영문 고정, Step 3 제출 동작 참조).
- **언어별 표시 형식:** 요일 약칭은 로케일 리소스(`common.days`), 관리 화면 마감·유효기한 시각은 `Intl.DateTimeFormat(<활성 코드>, Asia/Seoul)`(en은 `en-US`), 전화 국가 목록 이름은 `Intl.DisplayNames`(ja/zh는 화면 언어, en/ko는 기존 이름), 위치 보기 지도는 `hl` = `ko`/`ja`/`zh-CN`/`zh-TW`/`en` 이다. 날짜 칩(요일·일·월 이름)은 화면 언어를 따르고, 슬롯 시각(12시간제 `h:mm AM/PM`)·금액(`$… USD`)은 언어와 무관하게 같은 형식이다. PayPal SDK·Turnstile에는 언어 파라미터를 넘기지 않고 각 서비스의 브라우저 언어 자동 감지를 따른다.
- **브라우저 번역 충돌 방지:** React 상태 기반으로 데이터를 직접 관리하므로 브라우저 자동 번역 시에도 UI 동작이나 데이터 파싱 오류가 발생하지 않는다. 다만 번역기가 바꾸면 안 되는 값(전화번호 입력, 슬롯 시각, 지점명, 예약번호)에는 `translate="no"` 를 붙인다(기존 Elfsight `CustomJs.js` 패치와 같은 대상).

### 5.2 타임존 정책 (`Asia/Seoul, KST`)
- 모든 예약 날짜(`reservedDate`), 시간 슬롯(`slotTime`), 변경·취소 마감 시각(`modifyCutoffAt`, `cancelCutoffAt`), 사전 예약 가능 기간(`todayKST ~ todayKST + maxAdvanceDays일`), **예약금 예약 4단계 취소 위약금 및 변경 제한 D-Day 달력 일수(`daysUntilVisit = reserved_date_kst - today_kst`)** 는 **항상 `Asia/Seoul (KST, UTC+9)` 기준** 으로 계산·표시한다.
- 해외 고객의 브라우저 로컬 타임존(예: 미국 PST, 유럽 CET)으로 자동 변환하면 방문 날짜가 하루 어긋나는 치명적 혼동이 발생하므로, `Intl.DateTimeFormat(..., { timeZone: 'Asia/Seoul' })`으로 강제 고정한다.
- **시간대 표기 (2026.12.06 사용자 피드백 — 일반 고객에게 `KST` 약어가 낯섦):** 모든 화면 상단(예약 조회·언어 선택 줄, 모바일은 그 아래 한 줄)에 `LiveKstClock` 안내 "모든 시간은 한국 표준시(서울) 기준입니다"(`All times are Korea Standard Time (Seoul)`)와 현재 서울 날짜·시각 칩("현재 시각 12월 7일 (월) 2:37 AM", en `Current time Mon, Dec 7, 2:37 AM`, 1초마다 확인)을 표시한다. 개별 시각·날짜 라벨·안내 문구에는 `KST`를 붙이지 않는다(선택 바, Step 5, 관리 화면 방문 일시·가승인 만료·변경/취소 마감, 변경 폼 시간 목록, 추가 예약금 모달).

---

## 6. 프론트엔드 기술 스택, 폴더 구조, API 계약 연동

### 6.1 기술 스택

| 영역 | 기술 | 선정 사유 |
|---|---|---|
| 프레임워크 / 번들러 | React 19 + TypeScript + Vite | 경량 SPA, Cloudflare Pages 빠른 빌드·배포 |
| 스타일링 | Tailwind CSS v4 | 모바일 우선 반응형, 브랜드 토큰 일관 관리 |
| 라우팅 | React Router v7 | 선언적 SPA 라우팅 (`/`, `/r/:token`, `/manage/find`, `/confirmed/:code`) |
| 서버 상태 관리 | TanStack Query v5 | 지점/실시간 슬롯 조회 캐싱, `placeholderData: keepPreviousData`로 깜빡임 방지 |
| 폼 / 검증 | React 상태 + 자체 검증(정규식·E.164) | 클라이언트 입력 검증, E.164 전화번호·에러 바인딩 (`react-hook-form` 은 설치만 되어 있고 사용하지 않음) |
| 다국어 | `i18next` + `react-i18next` | `en`/`ko`/`ja`/`zh-Hans`/`zh-Hant`, `en` 폴백 |
| 결제 / 봇 방지 | PayPal JS SDK(스크립트 태그 Lazy Load, `window.paypal.Buttons` 직접 사용), Stripe.js(`https://js.stripe.com/v3/` 지연 로딩, `StripeCardForm`), `@marsidev/react-turnstile` | 예약금 대상(기본 5인 이상) 인라인 카드 가승인(콘솔에서 켠 한 곳, 결제사별 분기 — 공통 어댑터 인터페이스는 구현 예정), 예약/예약 조회/링크재발송 봇 차단 |
| API 계약 타입 | `openapi-typescript` + `openapi-fetch` | `wangbijib-rms-api` OpenAPI 3.1 스펙 단일 기준 동기화 + 드리프트 검증(`pnpm api:check`, 로컬·CI `check` 잡) |
| 테스트 | Vitest + React Testing Library + Playwright | 단위(유틸·컴포넌트) 및 Playwright(`page.route` 목) 모바일·데스크톱 chromium E2E 검증 |

### 6.2 환경변수 (`.env.example` 및 Cloudflare Pages 빌드 타임 주입)
- 정적 SPA(Vite)는 `VITE_*` 환경변수를 **빌드 타임(Build Time)** 에 클라이언트 번들로 주입한다(서버처럼 런타임 `.env` 파일을 배포하지 않음).
- **로컬 개발:** 저장소 루트의 [`.env.example`](../.env.example)을 `.env`(Git 무시 대상)로 복사해 사용한다.
- **코드에 기본값 없음 (2026.12.14):** 설정값은 `.env`(배포는 GitHub Actions 환경 변수)에서만 온다. `.env.example` 에 예시 값이 적힌 항목은 필수, 비어 있는 항목은 선택(기능 꺼짐)이며, 필수 값이 없으면 개발 서버·빌드·단위 테스트가 `Missing env: …` 로 바로 멈춘다(`vite.config.ts` 의 `checkEnv` — 필수 목록을 코드에 따로 두지 않고 `.env.example` 을 읽는다). CI 는 `.env.example` 을 `.env` 로 복사해 쓴다.
- **`dev` / `prod` 배포:** **Cloudflare Pages → Settings → Environment variables** (`Preview` / `Production`)에 `VITE_*` 값을 설정한다(GitHub Actions로 빌드·배포하는 경우 GitHub Actions Environments 시크릿/변수 사용).
- **보안 원칙 (시크릿 금지):** 모든 `VITE_*` 변수는 브라우저 번들에 공개되므로 **비밀 키(PayPal Secret, Turnstile Secret Key, API/SMTP 키 등)를 절대 `VITE_*`에 넣지 않는다.** 모든 시크릿은 `wangbijib-rms-api` 백엔드에만 보관한다.

| 변수명 | 예시 / 환경별 값 | 설명 |
|---|---|---|
| `VITE_APP_ENV` | `local` / `dev` / `prod` | 실행 환경 식별자 |
| `VITE_API_BASE_URL` | 로컬: `http://localhost:3000/api/v1`<br>개발: `https://dev-api.wangbijib-restaurant.com/api/v1`<br>운영: `https://api.wangbijib-restaurant.com/api/v1` | **`/api/v1` 포함 규약 통일** (클라이언트는 뒤에 `/public/branches` 등 상대 경로 결합) |
| `VITE_PAYPAL_CLIENT_ID` | PayPal Business Client ID (Sandbox / Live 분리) | 예약금 결제 JS SDK 로드용 공개 클라이언트 ID (Secret 금지) |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Stripe Publishable Key (`pk_test_…` / `pk_live_…`) | Stripe 로 예약금을 받을 때 Stripe.js 카드 입력용 공개 키 (Secret Key 금지). 비어 있으면 Stripe 결제 단계는 `payment-config-error` 오류 안내. 운영(`prod`) 빌드는 `pk_live_…` 필수 |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile Site Key | 위젯 렌더링용 공개 사이트 키 (Secret Key 금지). 운영(`prod`) 빌드는 필수이며 Cloudflare 테스트 키 불가 |
| `VITE_OFFICIAL_SITE_URL` | `https://www.wangbijib-restaurant.com` | 공식 홈페이지 복귀 링크 |

### 6.3 폴더 구조

```text
wangbijib-rms-booking/
├── .env.example                        # Vite 공개 환경변수 템플릿 (로컬 .env 복사, CF Pages 빌드 타임 주입)
├── public/
│   ├── _redirects                      # Cloudflare Pages SPA fallback (/* /index.html 200)
│   ├── brand/wangbijib-logo.png        # 공식 사이트 로고(소유주 브랜드 자산). api 고객 메일 헤더가 이 주소를 참조하므로 경로 변경 시 api brandLogoUrl()도 수정
│   ├── favicon.png, apple-touch-icon.png # 공식 사이트 파비콘에서 생성
│   └── _headers                        # 보안 헤더 (Referrer-Policy: no-referrer, CSP 등)
├── src/
│   ├── api/
│   │   ├── schema.d.ts                 # openapi-typescript 자동 생성 (직접 수정 금지)
│   │   ├── client.ts                   # openapi-fetch 클라이언트 + 에러 정규화 + 예약 세션 토큰 보관
│   │   ├── queries.ts                  # branches, availability(keepPreviousData), manage 쿼리 훅, Date 헤더 오프셋(clockOffsetFrom), 홀드 해제
│   │   ├── useBookingSession.ts        # Turnstile → 예약 세션 공통 훅
│   │   └── idempotency.ts              # IDEMPOTENCY_IN_PROGRESS 같은 키 재시도
│   ├── config/
│   │   └── env.ts                      # VITE_* 환경변수 읽기
│   ├── components/
│   │   ├── ErrorBoundary.tsx           # 루트 전역 ErrorBoundary + 복구 UI, fallback prop(Step 4 결제 영역용)
│   │   ├── StatusPage.tsx              # 공통 404 / 오류 / 새 버전 화면
│   │   ├── layout/                     # BrandHeader(공식 GNB 미러 + 모바일 메뉴), BrandFooter(로고만), BookingHelpNote(예약 단계 하단 문의 안내), LocaleBar(예약 조회·언어 선택 바), EnvBanner(local·dev 환경 표시), Stepper
│   │   └── ui/                         # BackButton, Combobox, CopyButton, EmailInput, LiveKstClock, Modal, PhoneInput, SelectionBar, TurnstileBox
│   ├── features/
│   │   ├── booking/                    # BookingWizard, Step1Branch, Step2DateTimePax, Step3GuestForm, Step4Deposit(PayPal·Stripe 공용 Step 4, 결제사 SDK 지연 로딩 포함), StripeCardForm, Step5Confirmed
│   │   └── manage/                     # ManageDetailPage(변경 폼·취소 모달 포함), AdditionalDepositModal, FindReservationPage
│   ├── i18n/
│   │   ├── index.ts
│   │   └── locales/                    # en, ko, ja, zh-Hans, zh-Hant (.ts)
│   ├── utils/
│   │   ├── kst.ts                      # Asia/Seoul 포맷·오늘 날짜·날짜 더하기·12시간제 표기·점심/저녁 묶기
│   │   ├── emailTypo.ts                # Damerau-Levenshtein(거리≤2) 기반 15개 글로벌·아시아 도메인 오타 감지·교정 제안
│   │   ├── phone.ts                    # 전 세계 국가코드 검색 목록(+886 포함) 및 E.164 정규화
│   │   ├── policy.ts                   # POLICY_VERSION 상수, 예약금 계산, 날짜 연기 재승인 판정
│   │   └── ics.ts                      # 캘린더(.ics) 생성 (TZID=Asia/Seoul)
│   ├── App.tsx
│   └── main.tsx
├── tests/
│   ├── unit/                           # Vitest + RTL 단위 테스트
│   ├── e2e/                            # Playwright E2E 시나리오 (API는 page.route 목)
│   └── e2e-live/                       # 실제 스택 Live E2E (CI 제외)
└── docs/
    ├── booking-spec.md
    ├── checklists/
    │   └── dev-checklist.md
    └── policies/
        └── booking-policy.md
```

### 6.4 OpenAPI 계약 연동, CI 드리프트 검증 및 표준 에러 코드 i18n 매핑
- **타입 생성 및 CI 드리프트 검증:**
  - `wangbijib-rms-api` 저장소에 커밋된 `openapi.json` 스냅샷을 기준으로 `pnpm generate:api`(`openapi-typescript`)를 실행해 `src/api/schema.d.ts`를 갱신한다. 운영 서버는 `/openapi.json`을 비활성화하므로 운영 API에서 스펙을 받아오지 않는다.
  - 스펙 위치는 `OPENAPI_SPEC_URL`(경로 또는 URL)로 정하며, 없으면 형제 폴더 `../wangbijib-rms-api/openapi.json` 을 읽는다.
  - 드리프트 검증은 `pnpm api:check`(스펙 기준 재생성 후 `git diff --exit-code src/api/schema.d.ts`)로 로컬과 CI 모두에서 수행한다. CI(`ci.yml` `check` 잡)는 api 저장소를 체크아웃하지 않고 `OPENAPI_SPEC_URL` 에 api 저장소 `dev` 브랜치 `openapi.json` 의 raw GitHub URL을 넣는다(CI는 `dev` 대상 PR·`dev` 배포에서만 돌므로 같은 브랜치 기준). api `dev` 스펙이 바뀌었는데 이 레포 타입을 다시 생성하지 않으면 CI가 실패한다.
- **표준 에러 코드 1:1 i18n 매핑 (`errors` 네임스페이스):**

| HTTP | 표준 에러 코드 | 사용자 안내 및 프론트엔드 복구 동작 |
|---|---|---|
| `400` | `VALIDATION_ERROR` | 입력 필드 검증 오류 메시지 바인딩 |
| `400` | `MAX_PAX_EXCEEDED` | 지점 최대 인원 초과 안내 문구 (Step 2 스테퍼가 상한을 넘는 입력을 막으므로 예비) |
| `400` | `DATE_OUT_OF_RANGE` | 예약 가능 기간을 벗어난 날짜이니 화면에 표시된 날짜 중에서 고르라는 안내(숫자 없음 — 화면이 아는 기간과 서버 기간이 어긋날 때 나는 오류라서) (Step 2 날짜 칩이 범위 밖 날짜를 표시하지 않으므로 예비) |
| `400` | `TURNSTILE_FAILED` | 봇 검증 만료/실패 안내 + Turnstile 위젯 자동 리셋 |
| `401` | `BOOKING_SESSION_REQUIRED` | 사용자 안내 없이 Turnstile 재실행 → 예약 세션 토큰 재발급 → 원래 요청 1회 재시도 (재실패 시 Step 2 상단 Turnstile 위젯 노출) |
| `404` | `NOT_FOUND` | 요청한 지점 또는 예약을 찾을 수 없음 안내 |
| `404` | `INVALID_MANAGE_TOKEN` | 무효화된 링크(고객 또는 매장의 이메일 주소 수정으로 새 링크가 발급된 경우 포함) 안내 + `/manage/find` 이동 버튼 |
| `404` | `RESERVATION_LOOKUP_FAILED` | 예약 조회 불일치·조회 불가 상태(방문이 지남·노쇼·만료), 링크 재발송 대상 없음 — `예약 정보가 없습니다` 일반 안내 |
| `409` | `RESERVATION_PAYMENT_INCOMPLETE` | 예약 조회 대상이 결제 대기 — 확정된 예약 없음, 약 10분 뒤 새 예약 안내 |
| `409` | `ACTIVE_RESERVATION_EXISTS` | 고객당 방문 예정 예약 1건 제한 — 기존 예약 상세 없이 차단 안내 + `[예약 조회]` · `[이메일로 링크 받기]` 버튼(`/manage/find`) |
| `409` | `SLOT_FULL` | 선택 시간대 마감 안내 + Step 2(또는 변경 모달) 슬롯 자동 재조회 |
| `409` | `BRANCH_CLOSED` | 해당 일시 영업 종료/휴무 안내 + Step 2 슬롯 자동 재조회 |
| `409` | `CUTOFF_EXCEEDED` | 신규(6시간 전)·변경(30분 전)·취소(1분 전) 마감 경과 안내 + `wangbijib@gmail.com` 안내 |
| `409` | `VERSION_CONFLICT` | 다른 곳에서 예약이 먼저 변경됨 안내 + 최신 예약 재조회 후 변경 폼 재입력 |
| `409` | `IDEMPOTENCY_MISMATCH` | 동일 `Idempotency-Key`에 서로 다른 요청 본문 전송 시 충돌 안내 + 새 UUID `Idempotency-Key` 생성 후 재시도 유도 |
| `409` | `IDEMPOTENCY_IN_PROGRESS` | 동일 `Idempotency-Key` 최초 요청 처리 중 — 사용자 안내 없이 잠시 대기 후 **같은 키** 로 자동 재시도 (키 교체 금지) |
| `409` | `MODIFY_RESTRICTED_PENALTY_WINDOW` | 예약금 예약 위약금 구간(`D-2 00:00 KST` 이후, `daysUntilVisit <= 2`) **날짜 변경(연기)** 고객 직접 변경 불가 안내(동일 날짜 시간·인원 증감·요청사항은 변경 마감 30분 전까지 수정 가능) + `wangbijib@gmail.com` 문의 링크 |
| `409` | `LEGACY_CHANGE_CONTACT_STORE` | 이전 홈페이지 예약의 새 예약금이 필요한 고객 변경(인원 증가·재가승인 날짜 변경, API 0.14.0) — 폼 날짜·시간·인원 원복 + `wangbijib@gmail.com` 문의 안내 |
| `409` | `DEPOSIT_CHANGE_CONTACT_STORE` | PayPal 사용 중 (새) 방문일이 21일보다 많이 남은 경우의 새 예약금 가승인이 필요한 변경(인원 증가·예약금 재결제·만료 범위를 넘는 날짜 연기, API 0.26.0) — 폼 원복 + `wangbijib@gmail.com` 문의 안내 |
| `422` | `DEPOSIT_REQUEST_TOO_LATE` | (새) 방문 2시간 전부터 예약금이 늘어나는 인원 변경(예약금 없음 → 구간 진입, 8 → 9, 19 → 20 등, v1.0.2, 예약금 결제 시간 부족) — 폼 날짜·시간·인원 원복 + 인원 칸과 같은 안내 |
| `409` | `PAYMENT_TTL_EXPIRED` | 10분 결제 대기 만료(서버가 PayPal authorize를 호출하지 않아 청구·홀드 없음) — 신규 예약금 예약은 Step 4 만료 안내 + 예약 시간 다시 확인하기(Step 2 슬롯 재확인, 입력 유지), 인원 증원 재가승인은 기존 확정 예약(원래 인원·원래 가승인) 무변경 안전 유지 안내 후 변경 폼 복귀 |
| `409` | `PAYMENT_ORDER_SUPERSEDED` | 더 최근 결제로 교체됨(예: 다른 탭) 안내 + `Back` 후 재제출 유도 |
| `409` | `RESERVATION_NOT_MODIFIABLE` | `CONFIRMED`가 아닌 예약(취소·노쇼·만료 등)의 고객 변경 시도 — 온라인 변경 불가 안내 + `wangbijib@gmail.com` 문의, 예약 재조회 |
| `409` | `RESERVATION_NOT_CANCELLABLE` | 고객이 직접 취소할 수 없는 상태의 예약 — 온라인 취소 불가 안내 + `wangbijib@gmail.com` 문의, 예약 재조회 |
| `409` | `ALREADY_CANCELLED` | 이미 취소된 예약 안내 + 예약 재조회(취소 상태 표시) |
| `409` | `CONFLICT` | (예비 처리 — 고객 API는 반환하지 않음) 상태 충돌 안내 + 최신 상태 자동 재조회 |
| `422` | `PAYMENT_AUTHORIZATION_FAILED` | 카드 승인 거절 안내 + 다른 카드 재시도(남은 TTL 내) |
| `429` | `RATE_LIMITED` | 요청 횟수 초과 안내 + 잠시 후 재시도 유도 |
| `500` | `INTERNAL_ERROR` | 일시적 서버 오류 안내 + 재시도 및 `wangbijib@gmail.com` 문의 안내 |
| `501` | `NOT_IMPLEMENTED` | 아직 지원하지 않는 기능 안내 + `wangbijib@gmail.com` 문의 (현재 고객 화면에서 발생하는 경로 없음, 예비) |
| `502` | `PAYMENT_PROVIDER_ERROR` | 결제 화면을 불러오지 못했다는 안내(결제사 이름 없음) + 남은 TTL 내 재시도 유도(Step 3 예약금 대상 제출 시 PayPal 주문 생성 실패는 잠시 후 다시 제출) |

### 6.5 공개 API 통신 보안 및 보안 헤더(`public/_headers`)

`wangbijib-rms-booking`은 브라우저에서 실행되는 비회원 공개 SPA이므로 클라이언트에 비밀 API 키나 OAuth 시크릿을 저장하지 않는다. 대신 엔드포인트별 다계층 방어와 Cloudflare Pages 응답 헤더를 적용한다.

```text
# public/_headers
/*
  Strict-Transport-Security: max-age=31536000
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  X-Robots-Tag: noindex, nofollow
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' https://js.stripe.com https://*.js.stripe.com https://challenges.cloudflare.com https://www.paypal.com https://www.sandbox.paypal.com; frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com https://challenges.cloudflare.com https://www.paypal.com https://www.sandbox.paypal.com https://maps.google.com https://www.google.com; connect-src 'self' https://api.stripe.com https://api.wangbijib-restaurant.com https://dev-api.wangbijib-restaurant.com https://www.paypal.com https://www.sandbox.paypal.com https://challenges.cloudflare.com; img-src 'self' data: https://www.paypalobjects.com; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
```

- **환경별 CSP (v0.9.0):** `public/_headers` 하나가 dev·운영 두 Pages 프로젝트에 함께 쓰이므로 위 원본에는 dev용 호스트(`dev-api.wangbijib-restaurant.com`, `www.sandbox.paypal.com`)가 있다. `VITE_APP_ENV=prod` 빌드는 `vite.config.ts` 의 빌드 후처리(`prodHeaders`)가 `dist/_headers` 에서 이 두 호스트를 지운다(dev 빌드는 원본 그대로).
- **운영 빌드 키 검사 (v0.9.0):** `VITE_APP_ENV=prod` 빌드는 `VITE_STRIPE_PUBLISHABLE_KEY` 가 `pk_live_…` 가 아니거나 `VITE_TURNSTILE_SITE_KEY` 가 비었거나 Cloudflare 테스트 키(`1x…AA`·`2x…AB`·`3x…FF` 등)면 실패한다. `VITE_PAYPAL_CLIENT_ID` 는 검사하지 않는다(콘솔에서 PayPal 을 켤 때만 필요하고, 없으면 Step 3 에서 예약을 잡기 전에 `paymentUnavailable` 로 막힘). CI·dev 빌드는 검사하지 않는다.

| 대상 구간 | 방어 방식 | 목적 / 구현 원칙 |
|---|---|---|
| **전 구간 공통** | HTTPS (TLS 1.3) + CORS 화이트리스트 + `public/_headers` | `Referrer-Policy: no-referrer`로 `/r/:token` 외부 링크 클릭 시 토큰 리퍼러 유출 원천 차단, CSP로 허용 스크립트·프레임 최소화. 검색 엔진 비노출: `X-Robots-Tag: noindex, nofollow` + `index.html` `<meta name="robots">` (공식 홈페이지 링크·메일 링크로만 진입, `robots.txt` 차단은 noindex를 못 읽게 하므로 쓰지 않음) |
| **지점 목록 (`GET /public/branches`)** | IP 기반 Rate Limit | 과도한 크롤링 차단 |
| **슬롯 조회 (`availability`)** | **Step 2 진입 시 Turnstile → 30분 예약 세션 토큰(`X-Booking-Session`)** + IP·토큰 단위 Rate Limit | 봇의 슬롯 수집·조회 폭주를 예약 흐름 입구에서 차단 |
| **예약 생성 (`POST /public/reservations`)** | **Cloudflare Turnstile** + 강한 Rate Limit + **`Idempotency-Key` 헤더** + 고객당 방문 예정 예약 1건 제한(`409 ACTIVE_RESERVATION_EXISTS`) | Turnstile 1회성 토큰 검증으로 봇/매크로 차단, UUID `Idempotency-Key`로 더블클릭·재시도 중복 예약 방지 |
| **예약 조회 · 링크 재발송 (`POST /public/manage/lookup`, `resend-link`)** | **Cloudflare Turnstile** + Rate Limit(조회: IP·예약번호당 15분 5회 / 재발송: IP·이메일당 15분 5회 + 이메일당 3분 쿨다운) | 조회는 예약번호 + 이메일 또는 전화번호 2요소 필수(단일 요소 조회 불가), 불일치 사유를 구분하지 않는 `404 RESERVATION_LOOKUP_FAILED`, 재발송은 입력 이메일로만 목록 발송·중립 응답으로 열거 방지 |
| **비회원 예약 관리 (`/public/manage/:token`)** | **HMAC-SHA256 서명 관리 토큰** (DB 미저장, 토큰 버전으로 무효화) + 취소(`POST /public/manage/:token/cancel`) **`Idempotency-Key` 헤더** | 링크 보유자(또는 2요소 조회 통과자)만 접근 가능, 재발송은 기존 링크 유지, 이메일 주소 수정(고객 직접 수정 또는 관리자 교정) 시에만 새 링크 발급 및 기존 링크 무효화 |
| **단체 예약금 결제 (`POST .../payment/authorize`, `POST /public/manage/:token/payment/authorize-additional`)** | **PayPal 서버측 직접 검증** + **`Idempotency-Key` 헤더** | 백엔드가 `orderId`를 PayPal REST API로 직접 검증(금액·통화 위변조 차단) 및 최초·증원 재가승인 중복 콜백 멱등 처리 |

### 6.6 UX 견고성, 접근성(a11y), 테스트 전략
- **History 연동 모바일 뒤로가기:** 위저드 Step 1~4 전환 시 브라우저 History 상태(`history.pushState` / 쿼리 또는 라우터 state)를 동기화해 모바일 뒤로가기 제스처 시 앱을 벗어나지 않고 직전 스텝으로 이동한다. Step 4에서는 확인 모달로 의도치 않은 결제 이탈을 방지한다.
- **접근성(a11y) 및 `ErrorBoundary`:**
  - 모든 폼 입력·슬롯 버튼·모달에 시맨틱 태그, `aria-label`, 포커스 트랩(모달), 44×44px 이상 터치 타깃, WCAG AA 명도 대비를 적용한다.
  - 에러 배너, 슬롯 상태 갱신, 10분 결제 타이머 경고에는 `aria-live="polite"`/`role="alert"`를 적용해 스크린리더에 전달한다.
  - **공통 드롭다운 `Combobox`(`src/components/ui/Combobox.tsx`, 구체화):** 네이티브 `<select>` 대신 쓰는 스타일 드롭다운 1종으로 언어 선택(선택 전용·컴팩트), 이메일 도메인·전화 국가 번호(검색형)에 공통 사용한다. WAI-ARIA combobox + listbox 패턴(`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `role="option"`·`aria-selected`), 키보드 `↑`/`↓`·`Home`/`End`·`Enter`·`Esc`·`Tab`(닫기), 선택 전용 모드의 글자 입력 이동(typeahead), 바깥 클릭(포인터) 시 닫기, 옵션 최소 높이 40px, 포커스 링을 지원한다. 검색형은 입력하면 목록을 필터링하고, `pinnedOption`(예: 이메일 `직접 입력`)은 필터와 무관하게 목록 맨 아래에 고정한다.
  - 10분 타이머는 `role="timer"`로 표시하고, 매초 낭독을 피하기 위해 남은 시간 5분·2분·1분 시점에만 `aria-live="polite"` 영역으로 경고 문구를 알린다. 만료 시점은 만료 안내의 `role="alert"`로 알린다(구체화).
  - 루트 전역 `ErrorBoundary` 1개를 두어 예기치 않은 런타임 예외 발생 시 백지 화면 대신 안전한 복구 UI(공통 `StatusPage`: 새로고침 / 새 예약 시작, `wangbijib@gmail.com` 안내)를 노출한다.
  - **Step 4 결제 전용 `ErrorBoundary` (2026.12.15):** `Step4Deposit`(신규 Step 4와 `/r/:token` 재가승인 모달 공용)은 같은 `ErrorBoundary` 컴포넌트를 `fallback` prop으로 감싼다. PayPal 버튼·Stripe 카드 폼 또는 지연 로드한 SDK가 예외를 던지면 결제 영역만 `role="alert"` 안내(`errors:PAYMENT_PROVIDER_ERROR` — 잠시 후 다시 시도 또는 `wangbijib@gmail.com` 문의)와 `결제 폼 다시 불러오기`(`booking:paymentFormRetry`, 경계 초기화 후 다시 마운트), 뒤로(모달은 닫기) 버튼으로 바뀐다. 재가승인 모달에서는 안내 위에 모달 제목(`aria-labelledby` 대상 id)을 그대로 두어 대화상자 이름이 유지된다. 헤더·스텝 표시기 등 나머지 화면과 위저드가 가진 결제 대기 예약(예약번호·`orderId`/Stripe client secret·타이머 기준 시각)은 그대로 유지된다. SDK `script.onload` 안의 오류는 React 밖에서 나므로 상태 갱신으로 다시 던져 이 경계로 전달한다.
- **테스트 전략 (Vitest · Playwright):**
  - **단위 테스트 (`Vitest` + `React Testing Library`, 유틸·컴포넌트) 및 흐름 검증 범위:**
    - KST 날짜/`maxAdvanceDays` 범위 계산, 신규·변경·취소 마감 경계(서버 공통 값, 기본 6시간/30분/1분), 서버 `Date` 헤더 시계 오프셋 보정, `Lunch (~4:50 PM)` / `Dinner (5:00 PM~)` 슬롯 그룹핑 및 `BREAK_TIME` 다국어 배지 표시.
    - Damerau-Levenshtein(거리 ≤ 2) 기반 15개 글로벌·아시아 도메인 이메일 오타 교정 제안, 전체 국가코드 검색(`+886` 포함) 및 E.164 정규화, `policyAgreed`/`policyVersion`(`"2026-12-v3"`) 필수 제출 검증.
    - 아래 흐름은 MSW 단위 통합 테스트가 아니라 Playwright(`page.route` 목) E2E로 검증한다(MSW 미사용): Step 1→4 플로우(Step 4 4단계 위약금 표·`D-2`~당일 신규 예약 경고 배너·동의 체크박스 포함), `sessionStorage` 새로고침 복구, `onCancel`/`onError`/SDK 로드 실패 복구, `/r/:token` 인원 증가 재가승인(`requiresAdditionalDeposit: true`·`newDepositAmountUsd` 전체 금액 → `AdditionalDepositModal` Lazy Load·`sessionStorage` 복구·`Idempotency-Key` → `authorize-additional` 완료 및 취소·이탈·10분 만료 시 기존 확정 예약 안전 유지 안내), 인원 축소(같은 구간 내 및 낮은 구간·예약금 없는 인원으로 축소) 예약금 유지 배너(감액·자동 `Void` 없음), `totalAuthorizedAmountUsd`·`depositExpiresAt` 표시 및 재가승인 후 이전 홀드 해제 안내, 날짜 연기 만료 범위 초과 재가승인(`reauthorizationReason: "DATE_EXPIRY"`·증원 동반 `"BOTH"`, 범위 내 연기는 결제 없이 즉시 반영), `D-2` 이후 날짜 변경만 `MODIFY_RESTRICTED_PENALTY_WINDOW` 잠금(인원 증감 허용), 취소 모달 `cancellationPreview`(원래 `totalAuthorizedAmountUsd` 기준) 빨간 경고 배너 + 필수 확인 체크박스 분기 검증.
  - **E2E 테스트 (`Playwright`):**
    - 모바일 뷰포트(390×844) 중심 핵심 여정: 딥링크(`?store=&lang=`) 진입, 예약금 없는 인원 즉시 확정, 예약금 대상(5~8인·9인 이상) 스텁 가승인 완료(실제 Sandbox 카드 입력은 수동 확인), `/r/:token` 변경·취소·이메일 주소 수정(URL 토큰 교체), `/manage/find` 예약번호 조회·이메일 목록 재발송, Step 3 `409 ACTIVE_RESERVATION_EXISTS` 차단 안내, History 뒤로가기 동작 검증.

---

## 7. 기존 Elfsight + `CustomJs.js` 대비 개선·대체 매핑표

| 기존 기능 / 문제점 (Elfsight + `CustomJs.js`) | 신규 `wangbijib-rms-booking` + `wangbijib-rms-api` 대체 방식 | 개선 효과 |
|---|---|---|
| **[기능 1] DOM 감시 기반 `maxPax` · 필수값 검증** (`MutationObserver` + 해시 클래스 우회) | 상한 초과 입력을 막는 인원 스테퍼·React 상태 기반 클라이언트 검증 + API `400 MAX_PAX_EXCEEDED` 이중 검증 + 80인+ 문의 안내 | DOM 구조 변경에 취약한 스크립트 제거, 정확한 실시간 피드백 |
| **[기능 2] 9인 이상 제출 직전 경고 모달 → 수동 메일 결제 링크 발송** | Step 2 예약금 사전 산출 표시 + Step 4 결제사(PayPal·Stripe 중 콘솔에서 켠 한 곳) SDK 지연 로드 인라인 카드 가승인(`AUTHORIZE`, Stripe 는 방문 3일보다 멀면 카드 등록 후 3일 전 가승인) | 예약 즉시 확정, 정상 방문 시 수동 `Void` 또는 `D+2` `Auto-Void`로 결제 수수료 0원 |
| **[기능 3] 본점(`Main Store`) 버튼 DOM 비활성화** | DB `branches.booking_mode = "WALK_IN_ONLY"` 기반 네이티브 워크인 전용 카드(`Not Available` 비활성 버튼) 렌더링 (`HIDDEN` 지점은 API 응답에서 자동 제외) | 코드 수정 없이 관리자 콘솔에서 지점 예약 모드(`ONLINE` / `WALK_IN_ONLY` / `HIDDEN`) 즉시 제어 |
| **[기능 4] `Read more`/`more` 자동 클릭 펼치기** | `descriptionI18n` 기반 지점 설명 기본 전체 렌더링 | 화면 깜빡임 및 접힘 이슈 제거 |
| **[기능 5] 하드코딩된 `STORE_CONFIGS.rules` & 휴무 배열로 시간 버튼 숨김/비활성** | DB `branch_operating_hours`(`operatingHours`: 요일별 영업시간·휴무·브레이크타임) + 날짜 지정 `slot_overrides` + `bookingCutoffHours(6h)` + 실시간 슬롯 정원을 서버 `availability` API에서 통합 평가, 프론트엔드 `Lunch (~4:50 PM)` / `Dinner (5:00 PM~)` 2개 탭 그룹핑 및 `BREAK_TIME` 다국어 배지 렌더링 | 지점 카드 실제 운영시간 표시, 영업시간 외 자동 미노출·레스토랑 맥락에 맞는 시간 그룹핑·다국어 브레이크타임 안내, 특정일 휴무/단축 즉시 반영 및 오버부킹 원천 차단 |
| **[기능 6] 모바일 지점 설명 `<br>/<b>/<i>` 문자열 파싱 복구** | `descriptionI18n` 기반 네이티브 React 컴포넌트 구조화 렌더링 | 모바일·데스크톱 동일 레이아웃, XSS 안전 |
| **[기능 7] CSS 가상요소(`::before`/`::after`)로 `✨ Newly Opened` 배지 삽입** | 지점 데이터 기반 네이티브 Badge 컴포넌트 | 지점명 텍스트 파싱 의존성 제거, 유지보수 단순화 |
| **[기능 8] DOM 형제 삽입으로 `🧀 Free Grilling Cheese...` 프로모션 줄 추가** | DB `branches.promo_text_i18n`(`promoTextI18n`) 기반 카드 내 프로모션 컴포넌트 | 관리자 콘솔에서 프로모션 문구 즉시 수정·통합 JSONB 다국어 지원 |
| **브라우저 번역 시 스크립트 파싱 깨짐 (`translate="no"` 임시 패치)** | 자체 다국어(`react-i18next`: `en`/`ko`/`ja`/`zh-Hans`/`zh-Hant`, `en` 폴백) 및 통합 JSONB 지점 다국어(`descriptionI18n`, `promoTextI18n`; 지점명은 영문 고정) | 브라우저 번역 없이 네이티브 다국어 제공, 파싱 오류 0건 |
| **이메일 오타 미검증 → 바운스·확인 메일 미수신 다발** | Step 3 Damerau-Levenshtein(거리 ≤ 2) 기반 15개 글로벌·아시아 도메인 실시간 오타 감지 + 원클릭 교정 제안 | 일본·대만·홍콩·싱가포르·서구권 고객의 잘못된 이메일 입력 사전 차단 |
| **Step 3 하단 인원 자유입력 & `30 minutes` 종료시각 오해 유발** | Step 2 숫자 스테퍼로 인원 선택 이동 + 시작 시각만 단독 표시 + Live KST 시계 | 전화번호 오입력·시차/종료시각 혼동 제거, 예약금 사전 인지 |
| **예약 후 고객 조회·변경·취소 불가** | 비회원 토큰 기반 `/r/:token` 조회·변경(방문 30분 전 마감)·취소(방문 1분 전 마감)·고객 이메일 주소 수정 + `/manage/find` 예약 조회(예약번호 + 이메일 또는 전화번호) 및 이메일 예약 목록·동일 링크 재발송 | 매장 직원의 반복 이메일 응대 대폭 절감, 보안 강화 |
