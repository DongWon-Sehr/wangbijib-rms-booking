# Wangbijib RMS Booking

**버전:** Draft 0.1  
**최근작성일:** 2026.11.30 15:23:30  
**전체 프로젝트 개요:** [wangbijib-rms-api/README.md](https://github.com/DongWon-Sehr/wangbijib-rms-api/blob/main/README.md)

왕비집(Wangbijib) 및 한식 왕비집(Hansik Wangbijib) 국내외 고객을 위한 온라인 예약 웹 애플리케이션입니다. 기존 Elfsight 예약 위젯을 대체하며, Cloudflare Pages(`https://booking.wangbijib-restaurant.com`)에 배포됩니다.

## 주요 기능

- **실시간 온라인 예약:** 지점별 운영시간·브레이크타임·공휴일·최대 인원 및 잔여 팀 슬롯 실시간 조회
- **단체 예약 보증금 가승인 (9인 이상):** PayPal JS SDK 인라인 카드 폼을 통한 게스트 카드 가승인(`AUTHORIZE`)
- **비회원 셀프 예약 관리:** 확인 이메일 전용 보안 링크(`/r/:token`)로 예약 조회·변경·취소 및 링크 재발송(`/manage/find`)
- **다국어 및 한국 표준시(KST):** 영어 기본·한국어 우선 지원(일본어·중국어 확장), 전 구간 `Asia/Seoul (KST)` 표기

## 기술 스택

- **Frontend:** React + TypeScript + Vite + Tailwind CSS
- **Hosting:** Cloudflare Pages (`booking.wangbijib-restaurant.com`)
- **API 연동:** `wangbijib-rms-api` (`https://api.wangbijib-restaurant.com/api/v1`, OpenAPI 3.1 기반 타입 생성)

## 관련 문서

- [고객 예약 프론트엔드 설계서 (booking-spec.md)](docs/booking-spec.md)
- [전체 프로젝트 개요 (wangbijib-rms-api)](https://github.com/DongWon-Sehr/wangbijib-rms-api)
- [관리자 대시보드 (wangbijib-rms-console)](https://github.com/DongWon-Sehr/wangbijib-rms-console)
