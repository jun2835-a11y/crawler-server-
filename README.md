# 크롤링 서버 (수동 트리거 · 범용 · Render 무료)

환경변수에 API 키만 넣으면 동작하는 **수동 트리거식 범용 크롤링 서버**입니다.
자동 실행(cron) 없음 — 웹 UI 버튼이나 URL로 **매번 직접 실행**합니다.
KIPRIS 전용이 아니라, `providers/` 에 파일 하나 추가하면 다른 소스도 붙습니다.

## 구조

```
crawler-server/
├─ server.js            # Express 서버 + 웹 UI + 라우트
├─ providers/
│  ├─ index.js          # 프로바이더 레지스트리 (여기에 등록)
│  ├─ kipris.js         # KIPRIS 국내특허 출원인 검색
│  └─ _template.js      # 새 소스 만들 때 복사용 템플릿
├─ package.json
└─ render.yaml          # Render 배포 설정
```

## 로컬 실행

```powershell
cd crawler-server
npm install
$env:KIPRIS_KEY="발급받은_인증키"
npm start
# → http://localhost:3000 접속
```

## Render 무료 플랜 배포

1. 이 저장소를 GitHub에 push
2. [render.com](https://render.com) → **New → Blueprint** (또는 New → Web Service)
   - Root Directory: `crawler-server`
   - Build: `npm install` / Start: `node server.js`
   - Instance Type: **Free**
3. **Environment** 탭에서 환경변수 입력:
   - `KIPRIS_KEY` = KIPRIS Plus 인증키
   - `ACCESS_TOKEN` = (선택) 아무 문자열. 넣으면 이 토큰 없이는 호출 불가
4. 배포 완료 후 `https://<이름>.onrender.com` 접속 → UI에서 크롤링

> ⚠️ **무료 플랜 특성**: 15분 미사용 시 슬립 → 첫 요청은 30~60초 콜드스타트가 걸립니다(정상). 디스크가 휘발성이라 결과는 파일로 저장하지 않고 **응답(JSON/CSV)으로 즉시 반환**합니다.

## 사용법

**웹 UI**: 접속 → 소스 선택 → 값 입력 → `크롤링 실행`(미리보기) 또는 `CSV 다운로드`

**URL / curl** (자동화하고 싶을 때):
```bash
# JSON
curl "https://<앱>.onrender.com/api/crawl/kipris?applicant=카카오&token=<TOKEN>"
# CSV 다운로드
curl -o kakao.csv "https://<앱>.onrender.com/api/crawl/kipris?applicant=카카오&format=csv&token=<TOKEN>"
```
`ACCESS_TOKEN`을 설정하지 않았다면 `token` 파라미터는 생략합니다.

## 새 크롤링 소스 추가 (3단계)

1. `providers/_template.js` 를 복사해 `providers/mysource.js` 로 만들기
2. `id` / `title` / `envKey` / `params` / `crawl()` 채우기
3. `providers/index.js` 의 `list` 에 `import` 후 추가

서버 코드는 건드릴 필요 없습니다. `envKey`에 지정한 이름으로 Render에 환경변수만 추가하면 그 소스가 바로 동작합니다.

## API 요약

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/` | 웹 UI |
| GET | `/api/providers` | 등록된 소스 목록 + 파라미터 스펙 (키 값은 노출 안 함) |
| POST | `/api/crawl` | `{provider, params}` → `{total, items, logs}` |
| GET | `/api/crawl/:provider?...` | 쿼리로 실행. `format=csv` 시 CSV 다운로드 |