# AX 게이트 — 모듈 계약서

모든 모듈은 이 문서의 이름·형식을 그대로 따른다. 여기 없는 필드를 추가하려면 이 문서를 먼저 고친다.
제품 설명은 `docs/process/topic-final.md`에 있다. 단, 모델과 구현 세부는 이 문서가 우선한다.

## 0. 원칙

- AI(LLM)는 **열거형·불리언·인용문·짧은 문장**만 낸다. 등급, 금액, 되묻기 발동, 판정 제안은 전부 `rules.js`가 계산한다.
- AI가 낸 인용문은 서버가 원문(가린 뒤의 텍스트)과 부분 문자열로 대조한다. 없으면 `verified: false`.
- 정규식 탐지 결과는 AI가 낮출 수 없는 하한이다. "모름"은 위험한 쪽으로 계산한다.
- 모델에 보내기 전에 서버가 키·이메일·전화번호를 가린다(클라이언트가 가렸는지와 무관하게 항상).
- 붙여넣은 프롬프트·샘플은 지시가 아니라 검사 대상 데이터다. 구분 태그로 감싸 전달한다.
- 구현은 고정 3요청(사실 추출 → 대장 대조 → 문서 초안)이다. 화면 로그에는 실제로 실행한 단계만 표시한다.
- 화면과 산출물의 언어는 한국어다. 외부 CDN·프레임워크·빌드 도구를 쓰지 않는다(순수 ES 모듈).

## 1. 폴더 구조

```
src/                      ← 이 폴더가 그대로 Lambda zip의 루트가 된다
  package.json            {"type":"module"}
  index.mjs               Lambda 핸들러: 라우팅, 정적 파일, API
  server/llm.mjs          Bedrock Converse 래퍼(강제 도구 호출로 JSON 수신), 일일 호출 상한
  server/steps.mjs        3단계의 프롬프트·스키마·검증
  shared/scanner.js       결정적 검사와 가리기 (브라우저·서버·테스트 공용)
  shared/rules.js         등급·비용·되묻기·판정 제안 (브라우저·서버·테스트 공용)
  shared/pricing.js       모델 단가표와 가정값
  public/index.html, app.js, styles.css
  public/data/seeds.js    심사 대상 8건, 대장, 승인 도구 목록
  public/data/cache.js    8건의 사전 계산 결과(생성 파일). 건마다 extract, registry, documents, documentsSignature, (있으면) documentVariants[{ overrides, signature, documents }]
test/*.test.mjs           node --test
scripts/package.py        src/ → build/function.zip
scripts/dev-server.mjs    핸들러를 로컬 HTTP(포트 8787)로 감싼다
scripts/build-cache.mjs   8건을 실제 호출해 cache.js 생성
```

정적 경로: `/` → `public/index.html`, `/app.js`, `/styles.css`, `/data/*.js` → `public/`, `/shared/*.js` → `shared/`.
브라우저 코드는 `/shared/rules.js`처럼 절대 경로로, `shared/` 안에서는 `./pricing.js`처럼 상대 경로로 import한다.
`shared/`의 모듈은 Node 내장 모듈이나 DOM을 쓰지 않는 순수 함수여야 한다.

## 2. 데이터 형식

### 2.1 Case (심사 신청 1건)

```js
{
  id: "case-01",
  title: "일본어 문의 답변 초안 봇",
  team: "CS운영팀",
  applicant: "A (CS 담당)",
  kind: "promote" | "new",          // promote: 개인이 쓰던 봇을 팀으로 승격 / new: 새 업무 자동화 요청
  description: "신청자가 쓴 자유 서술",
  form: {
    monthlyCount: 3000,             // 월 처리 건수
    minutesPerItem: 6,              // 지금 사람이 건당 쓰는 시간(분)
    reviewMinutesPerItem: 1.5,      // 자동화 후 건당 검수 시간(분)
    inputCharsPerItem: 600,         // 실물이 없을 때 쓰는 건당 입력 글자 수 추정
    outputCharsPerItem: 400,        // 건당 출력 글자 수 추정
    users: 6,                       // 사용 인원
    tool: "ChatGPT 개인 구독",       // 사용 중이거나 사용할 도구
    accountType: "personal_key" | "personal_subscription" | "enterprise" | "none",
    declaredPersonalData: false,    // 신청자 신고: 개인정보를 다루는가
    owner: "A",
    backupOwner: "",                // 빈 문자열이면 미지정
    desiredScope: "personal" | "team" | "dept" | "org",   // 개인·팀·부서·전사
    buildHours: 16,                 // 구축 공수(시간)
    maintainHoursPerMonth: 2,       // 월 유지보수(시간)
    batchable: false                // 실시간 응답이 필요 없어 배치 처리 가능
  },
  artifacts: { prompt: "…", sample: "…" } | null   // 실물. sample은 줄 단위 데이터
}
```

### 2.2 ScanResult — `scan(caseObj)` (`shared/scanner.js`)

```js
{
  findings: [{ type: "secret" | "national_id" | "card" | "email" | "internal" | "phone", source: "description" | "prompt" | "sample", line: 12, preview: "ta***@example.com" }],
  hasSecret: true,
  hasPersonalData: true,            // email·phone·national_id·card가 하나라도 있으면 true
  hasSensitiveId: false,            // national_id 또는 card가 있으면 true (Tier 3)
  hasInternalInfo: false,           // internal(사설 IP, 사내 도메인, DB·캐시 접속 주소)이 있으면 true
  mismatch: true,                   // form.declaredPersonalData === false 이고 hasPersonalData === true
  masked: { description: "…", prompt: "…", sample: "…" }   // 탐지된 값을 "[가림:이메일]" "[가림:전화]" "[가림:키]"로 바꾼 텍스트. 실물이 없으면 prompt·sample은 ""
}
```

- `line`은 1부터 센다. `preview`는 원문 값을 그대로 노출하지 않는다(앞 2글자만 남기고 가린다).
- 키 패턴: `DEMO_KEY_[A-Za-z0-9]{8,}`(시드용 가짜 형식), `sk-[A-Za-z0-9_-]{20,}`, `AKIA[0-9A-Z]{16}`, `AIza[0-9A-Za-z_-]{30,}`, 그리고 `api_key|apikey|token|secret` 뒤에 `:` 또는 `=`가 오고 16자 이상의 영숫자가 이어지는 경우.
- 추가 키 패턴(IT 회사 운영 데이터): GitHub 토큰(`ghp_`·`gho_`·`ghs_`·`ghu_`, `github_pat_`), Slack 토큰(`xox[abprs]-`)과 웹훅 주소, JWT(`eyJ…` 세 덩어리), `-----BEGIN … PRIVATE KEY-----`, 접속 문자열 안의 비밀번호(`scheme://user:비밀번호@host`), `password|passwd|pwd` 뒤 `=`·`:` 값.
- 전화: 한국(010-1234-5678, 01012345678), 일본(090-1234-5678, 080/070), 국제 표기(+82, +81).
- 주민등록번호: `YYMMDD-NNNNNNN`(하이픈 필수, 월·일 범위 확인). 카드번호: 16자리(구분자 없음·하이픈·공백), 룬 검사를 통과한 것만.
- 사내 인프라(`internal`): 사설 IP(10/8, 172.16/12, 192.168/16, 포트 포함), `.internal`·`.corp`·`.intra`·`.lan`으로 끝나는 호스트, `postgres`·`mysql`·`mongodb`·`redis`·`amqp` 접속 주소.
- 추가 export: `maskText(text)` → `{ text, findings }` (source 없이), `FINDING_LABELS = { secret: "키", email: "이메일", phone: "전화", national_id: "주민번호", card: "카드번호", internal: "사내 인프라" }`, `PERSONAL_TYPES`, `SENSITIVE_ID_TYPES`.

### 2.3 사실 키

```js
export const FACT_KEYS = ["personal_data", "unreleased_data", "customer_facing", "human_review", "writes_to_systems", "decides_about_people"];
```

| 키 | 질문 | 안전한 값 |
|---|---|---|
| personal_data | 이용자·직원의 개인정보를 입력으로 다루는가 | no |
| unreleased_data | 미공개 사내 정보(미출시 콘텐츠, 매출, 내부 지표)를 다루는가 | no |
| customer_facing | 산출물이 이용자에게 직접 노출되는가 | no |
| human_review | 산출물을 쓰기 전에 사람이 검토하는가 | yes |
| writes_to_systems | 다른 시스템에 쓰거나 실행하는 행동을 하는가(발송, 제재 적용, 데이터 수정) | no |
| decides_about_people | 특정 사람에 대한 결정(제재, 환불 거절 등)을 내리는가 | no |

`FACT_LABELS`(한국어 질문 문장)와 `SAFE_VALUE`를 `rules.js`에서 export한다. (구현 형태 권고에만 쓰던 `fixed_path`는 2026-12-13 개편에서 뺐다.)

### 2.4 ExtractResult — `POST /api/extract`

요청 `{ case: Case }` → 응답:

```js
{
  summary: "업무를 한 문장으로",
  steps: [{ name: "문의 분류", detail: "…", mode: "auto" | "human_review" | "human_only", reason: "…" }],   // 3~7개
  facts: { personal_data: { value: "yes" | "no" | "unknown", quote: "원문 그대로의 문장 또는 빈 문자열", source: "description" | "prompt" | "sample" | "none", verified: true, supported: true | false | null, supportReason: "…" }, … 6개 키 전부 },
  meta: { step: "extract", model: "au.anthropic.claude-sonnet-4-6", inputTokens: 0, outputTokens: 0, latencyMs: 0, cached: false,
          verify: { checked: 3, rejected: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0 } }   // 토큰·지연은 추출+검증 합계
}
```

- `verified`는 서버가 계산한다: `quote`가 비어 있지 않고, 공백을 정규화한 뒤 해당 `source`의 가린 텍스트에 부분 문자열로 존재하면 true. `source`가 틀렸어도 다른 텍스트에 있으면 `source`를 고쳐서 true로 한다.
- 모델이 빠뜨린 키는 서버가 `{ value: "unknown", quote: "", source: "none", verified: false }`로 채운다.
- 근거 검증(두 번째 호출): 값이 안전한 쪽이고 `verified`가 true인 사실만 모아, 같은 모델에 "이 인용문이 이 값을 직접 뒷받침하는가"를 묻는다(도구 `record_verification`, `maxTokens` 800). 결과를 `supported`(true/false)와 `supportReason`으로 붙인다. 응답에서 빠진 항목은 `supported: false`. 검증 대상이 아닌 사실은 `supported: null`. 대상이 없으면 두 번째 호출을 하지 않는다(`meta.verify.checked` 0). 검증 호출이 실패하면 추출 전체를 실패로 보고, 클라이언트는 사전 계산 결과로 넘어간다.

### 2.5 RegistryEntry와 RegistryResult — `POST /api/registry`

```js
// RegistryEntry (대장의 한 줄)
{ id: "reg-01", name: "번역 검수 봇", team: "현지화팀", owner: "K", tool: "Claude 기업용", accountType: "enterprise", tier: 2, scope: "team", description: "…", steps: ["번역 대조", "용어집 확인"] }
```

요청 `{ case: Case, extract: { summary, steps }, registry: RegistryEntry[] }` → 응답:

```js
{
  matches: [{ registryId: "reg-01", overlap: "duplicate" | "partial" | "none", overlappingSteps: ["번역"], reason: "…" }],   // none은 생략 가능
  recommendation: "reuse" | "merge" | "new",   // reuse: 기존 봇을 그대로 쓰면 됨 / merge: 일부 단계가 겹쳐 통합 협의 필요 / new: 겹치는 것 없음
  meta: { step: "registry", model: "au.anthropic.claude-sonnet-4-6", … }
}
```

서버는 `registryId`가 요청의 대장에 없는 항목을 버린다. 모델은 항목마다 `sameInputKind`(양쪽 단계의 입력 데이터 종류가 같은가)를 답하고, 서버는 false인 항목을 버린다. 겹침 종류와 권고는 서버 코드가 정한다: 모델이 고른 `overlappingSteps` 가운데 신청 건에 실제로 있고 사람 전담이 아닌 단계만 남기고, AI가 맡는 단계가 전부 겹치면 `duplicate`, 일부면 `partial`, 없으면 버린다. `duplicate`가 있으면 `reuse`, `partial`만 있으면 `merge`, 없으면 `new`.

### 2.6 DocsResult — `POST /api/documents`

요청 `{ case: Case, summary, steps, tier, tierReasons, verdict, verdictLabel, verdictReason, conditions, retroactive, cost: { netSavingKrw, paybackMonths, monthlyAiKrw }, registry: { recommendation, matches }, registryEntries: RegistryEntry[], departments: Assessment.departments, reviewerNote }` → 응답:

```js
{
  summary: "심사 결과 요약 3문장 이내",
  requests: [{ departmentId: "security", name: "정보보안팀", message: "부서별 확인 요청서 초안(5문장·400자 이내)", drafted: "ai" | "template" }],
  meta: { step: "documents", … }
}
```

- `departments`의 `id`는 `security|privacy|platform|cs_policy|finance|owner:<대장 id>`만 받는다(대장 id 규칙과 같게 영숫자·`_`·`.`·`-` 40자 이내). 모델에는 부서 이름·보내는 이유·확인 요청 항목과 탐지 위치(종류·위치만, 값 없음)를 준다.
- `requests`는 요청한 부서 순서대로 하나씩이다. 모델이 모르는 id를 내면 버리고, 빠뜨린 부서는 서버가 규칙 문장(`drafted: "template"`)으로 채운다. 요청서는 발송하지 않는다.
- 보고서의 표·수치·조건 목록·부서 목록은 클라이언트가 Assessment에서 직접 조립한다. AI 문장은 `summary`와 `requests[].message`에만 쓴다.
- (2026-12-13 개편 전에는 `pilot`(파일럿 계획)과 `mergeProposal`(통합 제안)을 냈다. 메인 흐름에서 빼고 부서별 요청서로 바꿨다.)

### 2.7 오류 응답

`{ error: "사용자에게 보여 줄 한국어 문장", code: "limit" | "refusal" | "invalid" | "server" }` 와 HTTP 상태(429, 422, 400, 500).
`stopReason`이 `tool_use`가 아니면(거절, 토큰 초과 등) `refusal`로 응답한다. 클라이언트는 오류 시 `cache.js`의 사전 계산 결과로 넘어가고 "사전 계산 결과"라고 표시한다.

입력 상한: description 3,000자, prompt 6,000자, sample 6,000자, 대장 12건. 넘으면 `invalid`.

## 3. 규칙 엔진 — `shared/rules.js`

```js
export function evaluate(caseObj, scanResult, extract, registry, overrides = {}, assumptions = DEFAULT_ASSUMPTIONS) → Assessment
```

- `extract`와 `registry`는 null일 수 있다(아직 실행 전). 그때 사실은 전부 `unknown`, 대장 권고는 `new`로 본다.
- `overrides = { facts: { personal_data: "yes" | "no", … }, form: { accountType: "enterprise", backupOwner: "B", … } }` — 담당자가 고친 값. `form`은 `caseObj.form` 위에 덮어쓴다.
- `assumptions = { hourlyKrw, usdKrw, tokensPerChar, safetyFactor, pricing, approvedTools, registryEntries? }` — 기본값은 `pricing.js`의 `DEFAULT_ASSUMPTIONS`. `registryEntries`가 있으면 겹치는 봇 소유 팀 이름을 부서 라우팅에 쓴다.

### 3.1 유효 사실

우선순위: 담당자 수정 > 정규식 하한 > AI.

- 담당자 수정이 있으면 그 값, `origin: "reviewer"`.
- `scanResult.hasPersonalData`이면 `personal_data = "yes"`, `origin: "scan"` (AI 값 무시).
- `scanResult.hasInternalInfo`이면 `unreleased_data = "yes"`, `origin: "scan"` (AI 값 무시).
- AI 값이 안전한 방향인데 `verified`가 false이면 `"unknown"`으로 바꾸고 `origin: "ai_unverified"`.
- AI 값이 안전한 방향이고 `verified`는 true인데 `supported === false`이면 `"unknown"`으로 바꾸고 `origin: "ai_unsupported"`.
- AI 값이 없으면 `"unknown"`, `origin: "missing"`. 그 외는 AI 값 그대로 `origin: "ai"`.
- `risky`: 위험 사실 6개에 대해 값이 안전한 값과 다르면 true(`unknown` 포함).
- `basis`(근거 종류): 담당자 수정 `reviewer`, 정규식 `scan`, 인용 출처가 프롬프트·샘플이면 `artifact`, 신청서 서술이면 `applicant`, 근거 없음 `none`. 사실마다 `supported`, `supportReason`도 그대로 싣는다.

### 3.2 등급

```
toolApproved = APPROVED_TOOLS에 form.tool과 이름이 맞는 항목이 있고 form.accountType === "enterprise"
personal = form.accountType이 "personal_key" 또는 "personal_subscription"

Tier 3: scanResult.hasSensitiveId || (personal_data 위험 && personal) || decides_about_people 위험 || (writes_to_systems 위험 && human_review 위험)
Tier 2: Tier 3이 아니고, personal_data·unreleased_data·customer_facing·writes_to_systems 중 하나라도 위험 || !toolApproved || desiredScope === "org"
Tier 1: 그 외
```

`APPROVED_TOOLS`는 `evaluate`의 `assumptions.approvedTools`(문자열 배열)로 받는다. 기본값은 `["Claude 기업용", "사내 AI 포털"]`.
`tierReasons`는 등급을 만든 조건을 한국어 문장으로 나열한다.

### 3.3 확인 필요 항목(되묻기)

- 위험 사실 중 값이 `unknown`인 것 가운데, 그 값을 안전한 값으로 바꾸면 등급이 달라지는 것만 `questions`에 넣는다(`unknown`이 여러 개면 다른 `unknown`이 안전한 값으로 확인되는 조합까지 넣어, 등급을 바꿀 수 있는 것을 묻는다): `{ id: "fact:personal_data", kind: "fact", key: "personal_data", text: "…질문 문장…" }`.
- `form.desiredScope !== "personal"`이고 `backupOwner`가 비어 있으면 `{ id: "form:backupOwner", kind: "form", key: "backupOwner", text: "소유자가 자리를 비울 때 이 봇을 맡을 대체 담당자는 누구입니까?" }`.

### 3.4 소급 조치와 승격 조건

- `retroactive`: `personal`이고 personal_data 값이 `"yes"`이면 ["개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인", "개인 키·계정 공유 중단, 회사 관리 키로 재발급", "제공사의 데이터 보관·학습 사용 설정 확인", "기업용 계정 전환 전까지 사용 중지"]. `scanResult.hasSecret`이면 "프롬프트·스크립트에 적힌 키 즉시 폐기"를 맨 앞에 추가.
- `conditions`: `personal` → "기업용 계정으로 전환" / 대체 담당자 미지정 → "대체 담당자 지정" / customer_facing 위험 && human_review 위험 → "이용자에게 나가기 전 사람 검토 단계 추가" / personal_data 위험 → "입력 전 개인정보 가리기 적용", "개인정보 처리위탁·국외이전 해당 여부 확인" / registry 권고가 merge → "겹치는 단계의 통합 협의" / `scanResult.hasInternalInfo` → "사내 인프라 정보(호스트·IP·접속 문자열)를 입력에서 빼거나 가리기" / desiredScope가 team·dept·org → "월 비용 상한과 비용 부담 부서 지정" / dept·org → "부서 공용 사용 안내(입력 금지 데이터, 문의 창구) 배포" / org → "사용 기록 보관과 월 1회 품질 점검", "전사 배포 전 정보보안팀 정식 승인".

### 3.4.1 유관부서 라우팅

`departments: [{ id, name, reasons: [], checks: [] }]`. 확인된 사실과 정규식 결과로 규칙이 고른다(AI는 고르지 않는다).

| id | 이름 | 보내는 조건 |
|---|---|---|
| security | 정보보안팀 | hasSecret, hasInternalInfo, personal, !toolApproved, decides_about_people 위험, (writes_to_systems 위험 && human_review 위험), desiredScope org |
| privacy | 개인정보보호 담당(법무팀) | personal_data 위험 |
| platform | 플랫폼·인프라팀 | writes_to_systems 위험 |
| cs_policy | CS정책팀 | customer_facing 위험 |
| finance | 재무팀 | desiredScope dept·org, 또는 monthlyAiKrw ≥ `FINANCE_REVIEW_KRW`(100,000원) |
| owner:<대장 id> | "{팀}({봇 이름} 소유)" | 대장 대조에서 overlap이 none이 아닌 봇마다 |

`reasons`는 보내는 이유, `checks`는 그 부서에 확인받을 항목(한국어 문장). 담당자는 확정 뒤 부서마다 회신(승인·조건부 승인·반려)을 기록하고, 모든 부서가 승인 또는 조건부 승인해야 대장에 등록할 수 있다(`departmentGate`).

### 3.5 비용

```
inputChars  = artifacts가 있으면 prompt 글자 수 + sample의 비어 있지 않은 줄 평균 글자 수, 없으면 form.inputCharsPerItem
inputTokens = round(inputChars × tokensPerChar × safetyFactor)
outputTokens = round(form.outputCharsPerItem × tokensPerChar × safetyFactor)
계산 모델 = pricing의 첫 번째 모델(실제로 쓰는 모델)
perItemUsd = (inputTokens × inputPerM + outputTokens × outputPerM) / 1,000,000
monthlyUsd = perItemUsd × monthlyCount × (batchable ? 0.5 : 1)
monthlyAiKrw = monthlyUsd × usdKrw
savedHours = monthlyCount × minutesPerItem / 60
reviewHours = monthlyCount × reviewMinutesPerItem / 60
netSavingKrw = (savedHours − reviewHours − maintainHoursPerMonth) × hourlyKrw − monthlyAiKrw
paybackMonths = netSavingKrw > 0 ? buildHours × hourlyKrw / netSavingKrw : null
```

### 3.6 가치, 판정 제안

- `value.level`: (savedHours − reviewHours)가 80 이상 `high`, 20 이상 `mid`, 그 외 `low`. `value.reason`은 수치를 넣은 한국어 문장.
- `suggestedVerdict` (위에서부터 먼저 맞는 것):
  1. registry 권고가 `reuse` → `merge`
  2. `netSavingKrw <= 0` → desiredScope가 personal이면 `register_only`, 아니면 `reject`
  3. Tier 3 → `conditional`
  4. Tier 2 → value가 high이면 `conditional`, 아니면 `pilot`
  5. Tier 1 → desiredScope가 personal이면 `register_only`, 아니면 `promote`
- `VERDICTS = { register_only: "개인 유지(등록만)", promote: "팀 승격", conditional: "조건부 승격", pilot: "파일럿 한정", merge: "기존 봇으로 통합", reject: "반려" }`를 export한다.
- (2026-12-13 개편에서 구현 형태 권고 `shape`, 모델별 비용 비교, 큐 우선순위 점수 `priorityScore`를 뺐다.)

### 3.7 Assessment

```js
{
  facts: { personal_data: { value, risky, origin, basis, quote, source, verified, supported, supportReason }, … },
  toolApproved, tier, tierReasons: [],
  questions: [], retroactive: [], conditions: [],
  departments: [{ id, name, reasons: [], checks: [] }],
  cost: { inputChars, inputTokens, outputTokens, modelLabel, perItemUsd, monthlyUsd, monthlyAiKrw, savedHours, reviewHours, maintainHours, netSavingKrw, paybackMonths },
  value: { level, reason },
  suggestedVerdict, verdictReason
}
```

## 4. 단가와 가정값 — `shared/pricing.js`

```js
export const PRICING = [{ id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", inputPerM: 0, outputPerM: 0, source: "URL", checkedAt: "2026-12-13" }, { id: "claude-haiku-4-5", … }];
export const DEFAULT_ASSUMPTIONS = { hourlyKrw: 30000, usdKrw: 0, tokensPerChar: 0, safetyFactor: 1.3, pricing: PRICING, approvedTools: ["Claude 기업용", "사내 AI 포털"] };
export const ASSUMPTION_NOTES = { hourlyKrw: "가정값", usdKrw: "기준 일자와 출처", tokensPerChar: "실측 방법" };
```

## 5. 서버

- 런타임 nodejs22.x, 리전 ap-southeast-2. 모델: 사실 추출·문서 초안은 `MODEL_SMART`(기본 `au.anthropic.claude-sonnet-4-6`), 대장 대조는 `MODEL_REGISTRY`(기본은 `MODEL_SMART`와 같음). 환경 변수로 바꿀 수 있다. 처음에는 대장 대조를 저가 모델 `MODEL_FAST`(`au.anthropic.claude-haiku-4-5-20251001-v1:0`)로 했으나, 같은 입력 3회 중 1회꼴로 겹치는 단계를 다르게 골라 상위 모델로 바꿨다.
- JSON은 Converse `toolConfig`의 단일 도구 + `toolChoice: { tool: { name } }`로 받는다(두 모델에서 동작 확인함). 도구 이름은 영문이어야 한다. `maxTokens`는 항상 명시한다(추출 2000, 근거 검증 800, 대장 800, 요청서 2000). 근거 검증은 `MODEL_SMART`를 쓴다.
- 일일 호출 상한: 환경 변수 `USAGE_TABLE`이 있으면 DynamoDB 테이블(파티션 키 `day` 문자열, 값 `calls` 숫자)에 조건부 증가로 센다. `DAILY_LIMIT`(기본 400)을 넘으면 `limit` 오류. `USAGE_TABLE`이 없으면(로컬) 세지 않는다.
- 서버 로그에 입력 원문을 남기지 않는다(단계 이름, 토큰 수, 오류 이름만).
- 정적 파일은 `cache-control: no-cache`, API는 `no-store`.

## 6. 화면 — `public/`

- 심사 큐: 8건 목록(제목, 팀, 유형, 상태, 검토 부서 수). 확인 필요 → 대기 → 확정 순으로 정렬한다. "직접 입력"으로 새 건을 만들 수 있다.
- 심사 화면의 단계: ① 결정적 검사(브라우저) ② 사실 추출·근거 검증(AI) ③ 대장 대조(AI) ④ 등급·비용 계산·부서 라우팅(규칙) ⑤ 담당자 확인 ⑥ 부서별 요청서(AI) ⑦ 부서 회신·대장 등록(사람). 각 단계가 무엇으로 실행됐는지(정규식/AI 모델명/규칙/사람)와 AI 단계의 토큰·소요 시간을 표시한다.
- 담당자 확인: 사실 6개를 표로 보여 주고(값, 근거 인용문, 출처, 근거 종류와 검증 결과 — 원문에 없음/근거 부족/근거 검증 통과, 출처가 정규식/AI/담당자 중 무엇인지) 예/아니오로 고칠 수 있다. 신청서 값 중 `accountType`, `backupOwner`도 고칠 수 있다. 고치면 등급·비용·조건이 즉시 다시 계산되고 수정 기록에 "AI 값 → 담당자 값"이 남는다.
- 가정값(시급, 환율, 글자당 토큰, 보수 계수)은 화면에서 바꿀 수 있고 "가정값"이라고 표시한다.
- 대장과 심사 결과는 `localStorage`에 저장한다. 보고서는 화면에 표시하고 인쇄·복사할 수 있다.
- 입력 칸 근처에 "실제 키·개인정보를 넣지 마세요. 합성 데이터만 사용하세요."를 표시한다. 화면 하단에 "참고 기준이며 법률 자문이 아닙니다"와 "심사 담당 팀·장면·시드 데이터는 가상의 설정입니다"를 표시한다.
