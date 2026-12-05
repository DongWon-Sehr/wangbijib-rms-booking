# Wangbijib RMS Booking — 개발 진행 체크리스트

**프로젝트명:** wangbijib-rms-booking  
**문서 유형:** 개발 진행 체크리스트  
**버전:** Draft 0.6  
**최근작성일:** 2026.12.05 15:01:00  
**상위 문서:** [전체 개발 체크리스트 (wangbijib-rms-api)](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/docs/checklists/dev-checklist.md)

> 단계 번호는 전체 체크리스트와 같다. 각 단계는 api의 해당 API가 준비된 뒤(`openapi.json` 갱신 후) 시작한다. 이 레포가 쓰지 않는 단계(2·3·5)는 생략한다.
>
> **현재 상태 (2026.12.05):** 0단계(Cloudflare Pages · `dev-booking.` CNAME), **1단계 고객 예약(8인 이하) + 셀프 관리**, **4단계 신규 9인+ PayPal 가승인(`Step4DepositPayPal` · 5단계 스텝바 반영)** 완료 및 `https://dev-booking.wangbijib-restaurant.com` 배포 완료(`VITE_PAYPAL_CLIENT_ID` Sandbox 반영). 남은 작업: 관리 페이지(`/r/:token`) 새 탭/메일 링크 진입 시 슬롯 조회 Turnstile 세션 오류 수정, 9인+ 단체 예약 셀프 수정(1–8 제한 해제 · 증원 재승인 모달 `authorize-additional`) 및 6단계 운영(`prod`) 배포·컷오버. 전체 진행·인수인계는 [api dev-checklist](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/dev/docs/checklists/dev-checklist.md) "현재 상태 및 인수인계" 절.
> 브랜치 규칙: `main`·`dev` 직접 push 금지. `dev`에서 작업 브랜치 → PR(base `dev`) → 머지(`dev` = Cloudflare Pages dev 배포, `main` = 운영).

---

## 0. 뼈대

- [x] Vite + React + TypeScript 프로젝트 생성, 폴더 구조 ([booking-spec.md](../booking-spec.md) 6.1·6.3절)
- [ ] `.env.example` 기준 로컬 `.env` 설정 (6.2절)
- [x] `openapi.json` 기반 API 타입 생성, CI 드리프트 검증 (6.4절)
- [x] 표준 에러 코드 → i18n 문구 매핑 골격 (6.4절)
- [x] 다국어(i18n)·KST 타임존 처리 (5절)
- [x] 보안 헤더 `public/_headers` (6.5절)
- [x] Cloudflare Pages 프로젝트 생성·GitHub 연결, `dev-booking.` CNAME (setup-checklist)

## 1. 고객 예약 (보증금 없는 8인 이하)

- [x] 라우팅·딥링크 (1.2절, 2절)
- [x] Step 1 지점 선택 (3절)
- [x] Step 2 날짜·시간·인원 — 빈 시간 조회, 마감·최대 인원·`maxAdvanceDays`
- [x] 예약 세션: Turnstile → `X-Booking-Session`
- [x] Step 3 고객 정보 입력·확인 — 영문 이름 규칙 안내·검증
- [x] Step 5 예약 확정 화면, "View My Reservation"
- [x] 관리 링크 조회 `/r/:token` (4.1절) — 지점 변경 안내 문구
- [x] 셀프 변경 (4.2절, 보증금 재승인 모달은 4단계)
- [x] 셀프 취소 — `Idempotency-Key` (4.3절)
- [x] 이메일 주소 셀프 수정
- [x] 예약 조회 `/manage/find` (4.4절)
- [x] UX 견고성·접근성·테스트 (6.6절)

## 4. 9인 이상 보증금 (PayPal)

- [x] Step 4 PayPal 카드 가승인 폼(지연 로딩), 15분 TTL 처리 (3절 Step 4)
- [ ] 재승인 모달(`AdditionalDepositModal`) — 증원·날짜 연기, `currentAuthorizedTotalUsd`·`newDepositAmountUsd` 표시 (4.2절)
- [ ] 재승인 후 "홀드 2건" 안내, 위약금 구간 안내

## 6. 전환

- [ ] prod Pages 배포, `booking.` CNAME
- [ ] Squarespace `/reservations`에서 Elfsight 제거 → 새 예약 페이지로 교체 (7절 대체 매핑표 확인)
