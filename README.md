# 청구범위 감축 분석기

OpenAI-compatible `/v1` 또는 OpenWebUI `/api` API 루트를 이용해 특허 청구범위 감축률을 분석하는 풀페이지 크롬 확장 프로그램입니다.

## 설치

1. Chrome에서 `chrome://extensions`를 엽니다.
2. 개발자 모드를 켭니다.
3. `압축해제된 확장 프로그램 로드`를 클릭합니다.
4. 이 프로젝트 폴더를 선택합니다.
5. 확장 아이콘을 클릭해 분석 화면을 엽니다.

## 입력 파일

엑셀 파일은 다음 3개 컬럼을 포함해야 합니다.

- `출원번호`
- `최초범위`
- `최종범위`

## 주요 기능

- Base URL, API Key, 모델 설정
- 모델 목록 API 조회
- 엑셀 업로드 및 출원별 분석
- Layer 1, Layer 2, Layer 3 순차 분석
- 감축률 요약 및 상세 리포트
- 결과 엑셀 내보내기

## Base URL 규칙

Base URL은 실제 API prefix까지 포함해 입력합니다.

- OpenAI: `https://api.openai.com/v1`
- OpenWebUI: `https://llm.moip.go.kr/api`

앱은 위 Base URL 뒤에 `/models`, `/chat/completions`만 붙여 호출합니다.
