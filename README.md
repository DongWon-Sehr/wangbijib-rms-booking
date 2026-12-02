# Wangbijib RMS Booking

**버전:** Draft 0.6  
**최근작성일:** 2026.12.02 22:00:00  
**전체 프로젝트 개요:** [wangbijib-rms-api/README.md](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/README.md)

왕비집(Wangbijib) 및 한식 왕비집(Hansik Wangbijib) **해외(외국인) 고객** 을 위한 온라인 예약 웹 애플리케이션입니다. *(국내 고객은 캐치테이블·네이버예약 별도 운영)* 기존 Elfsight 예약 위젯을 대체하며, Cloudflare Pages(`https://booking.wangbijib-restaurant.com`)에 배포됩니다.

## 주요 기능

- **실시간 온라인 예약:** 지점별 예약 모드(`bookingMode`: `ONLINE` / `WALK_IN_ONLY`)·요일 운영시간·브레이크타임(`branch_operating_hours`)·일자별 슬롯 오버라이드(`slot_overrides`)·최대 인원(1~79인, 최대 21일 전, 신규 예약 방문 **6시간 전** 마감) 및 **Lunch (~16:30) / Dinner (17:00~)** 2섹션 잔여 팀 슬롯 실시간 조회
- **단체 예약 보증금 가승인 (9인 이상):** PayPal JS SDK 지연 로딩 및 어댑터(`DepositPaymentAdapter`) 기반 인라인 게스트 카드 가승인(`AUTHORIZE`, `totalAuthorizedAmountUsd` 기준, 15분 결제 TTL)
- **비회원 셀프 예약 관리:** 확인 이메일 전용 보안 링크(`/r/:token`)로 예약 조회 및 셀프 **변경(방문 30분 전 마감, 일시 변경 대상 슬롯은 신규 6시간 전 기준 적용)** · **취소(방문 1분 전 마감)**, 링크 재발송(`/manage/find`, 토큰 회전)
- **다국어 · 글로벌 입력 보조 · 한국 표준시(KST):** 통합 JSONB 지점 다국어(`nameI18n`, `descriptionI18n`, `promoTextI18n`) 및 영어 기본·한국어 우선 지원(일본어·중국어 확장 및 `en` 폴백), Damerau-Levenshtein 기반 글로벌·아시아 15개 도메인 이메일 오타 감지, 전 구간 `Asia/Seoul (KST)` 표기 및 Step 2 Live KST 시계 제공

## 기술 스택

- **Frontend:** React + TypeScript + Vite + Tailwind CSS
- **Hosting:** Cloudflare Pages (`booking.wangbijib-restaurant.com`)
- **API 연동:** `wangbijib-rms-api` (`https://api.wangbijib-restaurant.com/api/v1`, OpenAPI 3.1 기반 타입 생성 및 CI 드리프트 검증)

## 관련 문서

- [고객 예약 및 서비스 정책서 (booking-policy.md)](docs/policies/booking-policy.md)
- [고객 예약 프론트엔드 설계서 (booking-spec.md)](docs/booking-spec.md)
- [전체 프로젝트 개요 (wangbijib-rms-api)](https://github.com/DongWon-Sehr/wangbijib-rms-api)
- [관리자 대시보드 (wangbijib-rms-console)](https://github.com/DongWon-Sehr/wangbijib-rms-console)
