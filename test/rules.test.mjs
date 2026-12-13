// 규칙 엔진 테스트. 단가·환율·계수는 여기서 직접 넣는다(pricing.js 의 현재 값에 의존하지 않는다).
// 모든 데이터는 합성이다.
import test from "node:test";
import assert from "node:assert/strict";
import { FACT_KEYS, FACT_LABELS, SAFE_VALUE, VERDICTS, SCOPES, DEPARTMENTS, FINANCE_REVIEW_KRW, evaluate } from "../src/shared/rules.js";

// ───────── 고정 가정값과 도우미 ─────────

const ASSUMPTIONS = {
  hourlyKrw: 30000,
  usdKrw: 1400,
  tokensPerChar: 1,
  safetyFactor: 1.3,
  pricing: [
    { id: "big", label: "큰 모델", inputPerM: 3, outputPerM: 15 },
    { id: "small", label: "작은 모델", inputPerM: 1, outputPerM: 5 },
  ],
  approvedTools: ["Claude 기업용", "사내 AI 포털"],
};

const BASE_FORM = {
  monthlyCount: 3000,
  minutesPerItem: 6,
  reviewMinutesPerItem: 1.5,
  inputCharsPerItem: 600,
  outputCharsPerItem: 400,
  users: 6,
  tool: "ChatGPT 개인 구독",
  accountType: "personal_key",
  declaredPersonalData: false,
  owner: "A",
  backupOwner: "B",
  desiredScope: "team",
  buildHours: 16,
  maintainHoursPerMonth: 2,
  batchable: false,
};

function makeCase(form = {}, artifacts = null) {
  return {
    id: "case-test",
    title: "일본어 문의 답변 초안 봇",
    team: "CS운영팀",
    applicant: "A (CS 담당)",
    kind: "promote",
    description: "합성 신청서",
    form: { ...BASE_FORM, ...form },
    artifacts,
  };
}

// 기업용 계정 + 승인 도구를 쓰는 건
function makeEnterpriseCase(form = {}, artifacts = null) {
  return makeCase({ tool: "Claude 기업용", accountType: "enterprise", ...form }, artifacts);
}

function fact(value, verified = true, quote = "근거 문장", source = "description") {
  return { value, quote: verified || quote !== "근거 문장" ? quote : "", source: verified ? source : "none", verified };
}

// 기본은 "모든 위험 사실이 안전한 값이고 인용문이 확인됨", 단계 3개
function makeExtract(facts = {}, stepCount = 3) {
  const base = {
    personal_data: fact("no"),
    unreleased_data: fact("no"),
    customer_facing: fact("no"),
    human_review: fact("yes"),
    writes_to_systems: fact("no"),
    decides_about_people: fact("no"),
  };
  return {
    summary: "문의에 답변 초안을 만든다",
    steps: Array.from({ length: stepCount }, (_, i) => ({ name: `단계 ${i + 1}`, detail: "", mode: "auto", reason: "" })),
    facts: { ...base, ...facts },
    meta: { step: "extract", model: "test", inputTokens: 0, outputTokens: 0, latencyMs: 0, cached: false },
  };
}

const SCAN_CLEAN = { findings: [], hasSecret: false, hasPersonalData: false, mismatch: false, masked: { description: "", prompt: "", sample: "" } };

// 개인정보 2건(이메일 1, 전화 1)과 키 1건이 잡힌 검사 결과. preview 는 이미 가려진 값이다.
const SCAN_PERSONAL = {
  findings: [
    { type: "secret", source: "prompt", line: 3, preview: "DE***" },
    { type: "email", source: "sample", line: 12, preview: "ta***@example.com" },
    { type: "phone", source: "sample", line: 14, preview: "09***" },
  ],
  hasSecret: true,
  hasPersonalData: true,
  mismatch: true,
  masked: { description: "", prompt: "", sample: "" },
};

// 사내 인프라 정보(호스트, 사설 IP) 2건만 잡힌 검사 결과
const SCAN_INTERNAL = {
  ...SCAN_CLEAN,
  findings: [
    { type: "internal", source: "sample", line: 1, preview: "ap***" },
    { type: "internal", source: "sample", line: 3, preview: "10***" },
  ],
  hasSensitiveId: false,
  hasInternalInfo: true,
};

// 주민등록번호 형식 1건이 잡힌 검사 결과
const SCAN_SENSITIVE = {
  ...SCAN_CLEAN,
  findings: [{ type: "national_id", source: "sample", line: 4, preview: "90***" }],
  hasPersonalData: true,
  hasSensitiveId: true,
  hasInternalInfo: false,
};

function run(caseObj, { scan = SCAN_CLEAN, extract = makeExtract(), registry = null, overrides = {}, assumptions = ASSUMPTIONS } = {}) {
  return evaluate(caseObj, scan, extract, registry, overrides, assumptions);
}

function assertClose(actual, expected, message) {
  const tolerance = Math.max(1e-9, Math.abs(expected) * 1e-9);
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? "값 불일치"}: 실제 ${actual}, 기대 ${expected}`);
}

// 결과 안의 모든 숫자가 유한한지 확인한다(NaN·Infinity 금지).
function assertAllFinite(value, path = "assessment") {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${path} 가 유한한 숫자가 아님: ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => assertAllFinite(item, `${path}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) assertAllFinite(item, `${path}.${key}`);
  }
}

const questionIds = (assessment) => assessment.questions.map((q) => q.id);

// ───────── 상수와 결과 형식 ─────────

test("상수: FACT_KEYS, FACT_LABELS, SAFE_VALUE, VERDICTS, SCOPES, DEPARTMENTS", () => {
  assert.deepEqual(FACT_KEYS, ["personal_data", "unreleased_data", "customer_facing", "human_review", "writes_to_systems", "decides_about_people"]);
  assert.deepEqual(Object.keys(FACT_LABELS), FACT_KEYS);
  for (const key of FACT_KEYS) {
    assert.equal(typeof FACT_LABELS[key], "string");
    assert.ok(FACT_LABELS[key].length > 0);
  }
  // 사실 6개 모두 위험 사실이고 안전한 값이 정해져 있다(null 항목 없음)
  assert.deepEqual(SAFE_VALUE, {
    personal_data: "no",
    unreleased_data: "no",
    customer_facing: "no",
    human_review: "yes",
    writes_to_systems: "no",
    decides_about_people: "no",
  });
  assert.deepEqual(SCOPES, { personal: "개인", team: "팀", dept: "부서", org: "전사" });
  assert.deepEqual(Object.keys(DEPARTMENTS), ["security", "privacy", "platform", "cs_policy", "finance"]);
  for (const name of Object.values(DEPARTMENTS)) assert.ok(typeof name === "string" && name.length > 0);
  assert.equal(FINANCE_REVIEW_KRW, 100000);
  assert.deepEqual(VERDICTS, {
    register_only: "개인 유지(등록만)",
    promote: "팀 승격",
    conditional: "조건부 승격",
    pilot: "파일럿 한정",
    merge: "기존 봇으로 통합",
    reject: "반려",
  });
});

test("Assessment 형식: 계약서 3.7 의 필드만 낸다", () => {
  const a = run(makeCase());
  assert.deepEqual(Object.keys(a).sort(), [
    "conditions", "cost", "departments", "facts", "questions", "retroactive",
    "suggestedVerdict", "tier", "tierReasons", "toolApproved", "value", "verdictReason",
  ]);
  assert.deepEqual(Object.keys(a.facts), FACT_KEYS);
  for (const key of FACT_KEYS) {
    // AI 값이 있는 사실은 근거의 종류(basis)와 근거 검증 결과(supported, supportReason)를 함께 낸다
    assert.deepEqual(Object.keys(a.facts[key]).sort(), [
      "basis", "origin", "quote", "risky", "source", "supportReason", "supported", "value", "verified",
    ]);
    assert.equal(a.facts[key].supported, null, "근거 검증을 하지 않았으면 null");
    assert.equal(a.facts[key].supportReason, "");
  }
  assert.deepEqual(Object.keys(a.cost).sort(), [
    "inputChars", "inputTokens", "maintainHours", "modelLabel", "monthlyAiKrw", "monthlyUsd",
    "netSavingKrw", "outputTokens", "paybackMonths", "perItemUsd", "reviewHours", "savedHours",
  ]);
  assert.deepEqual(Object.keys(a.value).sort(), ["level", "reason"]);
  assert.ok(Array.isArray(a.departments) && a.departments.length > 0, "개인 키 건은 정보보안팀을 거친다");
  for (const d of a.departments) {
    assert.deepEqual(Object.keys(d), ["id", "name", "reasons", "checks"]);
    assert.ok(d.reasons.length > 0 && d.checks.length > 0, d.id);
    for (const text of [d.name, ...d.reasons, ...d.checks]) assert.ok(typeof text === "string" && text.length > 0, d.id);
  }
  assert.ok(Object.hasOwn(VERDICTS, a.suggestedVerdict));
  for (const text of [...a.tierReasons, a.value.reason, a.verdictReason]) {
    assert.equal(typeof text, "string");
    assert.ok(text.length > 0);
  }
});

test("입력 객체를 바꾸지 않는다", () => {
  const caseObj = makeCase({ backupOwner: "" });
  const extract = makeExtract({ decides_about_people: fact("no", false) });
  const overrides = { facts: { personal_data: "yes" }, form: { accountType: "enterprise" } };
  const before = structuredClone({ caseObj, extract, overrides, scan: SCAN_PERSONAL, assumptions: ASSUMPTIONS });
  run(caseObj, { scan: SCAN_PERSONAL, extract, overrides });
  assert.deepEqual({ caseObj, extract, overrides, scan: SCAN_PERSONAL, assumptions: ASSUMPTIONS }, before);
});

// ───────── (a) 정규식 하한 ─────────

test("(a) 개인 키 + 정규식 개인정보 탐지 → Tier 3, AI 가 no 라고 해도 유지", () => {
  const extract = makeExtract({ personal_data: fact("no", true, "개인정보는 다루지 않습니다") });
  const a = run(makeCase(), { scan: SCAN_PERSONAL, extract });

  assert.equal(a.facts.personal_data.value, "yes");
  assert.equal(a.facts.personal_data.origin, "scan");
  assert.equal(a.facts.personal_data.risky, true);
  assert.equal(a.tier, 3);
  assert.equal(a.toolApproved, false);
  assert.equal(a.tierReasons.length, 1, "등급을 만든 조건만 적는다");
  assert.match(a.tierReasons[0], /개인정보 2건/);
  assert.match(a.tierReasons[0], /이메일 1건/);
  assert.match(a.tierReasons[0], /전화 1건/);
  assert.match(a.tierReasons[0], /개인 API 키/);

  // AI 의 "no" 근거가 아니라 정규식 탐지 내용이 근거 칸에 들어간다(가려진 preview 만)
  assert.equal(a.facts.personal_data.source, "sample");
  assert.match(a.facts.personal_data.quote, /ta\*\*\*@example\.com/);
  assert.doesNotMatch(a.facts.personal_data.quote, /다루지 않습니다/);

  assert.deepEqual(a.retroactive, [
    "프롬프트·스크립트에 적힌 키 즉시 폐기",
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "개인 키·계정 공유 중단, 회사 관리 키로 재발급",
    "제공사의 데이터 보관·학습 사용 설정 확인",
    "기업용 계정 전환 전까지 사용 중지",
  ]);
  assert.deepEqual(a.conditions, [
    "기업용 계정으로 전환",
    "입력 전 개인정보 가리기 적용",
    "개인정보 처리위탁·국외이전 해당 여부 확인",
    "월 비용 상한과 비용 부담 부서 지정",
  ]);
  assert.equal(a.suggestedVerdict, "conditional");
});

test("(a) 개인 구독 계정도 개인 계정으로 본다", () => {
  const a = run(makeCase({ accountType: "personal_subscription" }), { scan: SCAN_PERSONAL });
  assert.equal(a.tier, 3);
  assert.match(a.tierReasons[0], /개인 구독 계정/);
});

test("(a) 사내 인프라 정보가 탐지되면 unreleased_data 는 yes(정규식), AI 가 no 라고 해도 유지", () => {
  const extract = makeExtract({ unreleased_data: fact("no", true, "미공개 자료는 넣지 않는다", "prompt") });
  const a = run(makeEnterpriseCase(), { scan: SCAN_INTERNAL, extract });
  assert.equal(a.facts.unreleased_data.value, "yes");
  assert.equal(a.facts.unreleased_data.origin, "scan");
  assert.equal(a.facts.unreleased_data.basis, "scan");
  assert.equal(a.facts.unreleased_data.source, "sample");
  assert.equal(a.facts.unreleased_data.quote, "1행 ap*** 외 1건", "근거 칸에는 가려진 preview 만 들어간다");
  assert.equal(a.facts.personal_data.origin, "ai", "인프라 정보는 개인정보 하한을 건드리지 않는다");
  assert.equal(a.tier, 2);
  assert.ok(a.tierReasons.some((r) => /미공개 정보/.test(r)));

  // 담당자 수정은 정규식 하한보다 먼저다
  const reviewed = run(makeEnterpriseCase(), { scan: SCAN_INTERNAL, extract, overrides: { facts: { unreleased_data: "no" } } });
  assert.equal(reviewed.facts.unreleased_data.origin, "reviewer");
  assert.equal(reviewed.tier, 1);
});

test("(a) 고유식별·결제 정보(주민등록번호·카드번호)가 탐지되면 계정 종류와 무관하게 Tier 3", () => {
  const a = run(makeEnterpriseCase(), { scan: SCAN_SENSITIVE });
  assert.equal(a.toolApproved, true);
  assert.equal(a.facts.personal_data.value, "yes");
  assert.equal(a.facts.personal_data.origin, "scan");
  assert.equal(a.facts.personal_data.quote, "4행 90***");
  assert.equal(a.tier, 3);
  assert.equal(a.tierReasons.length, 1);
  assert.match(a.tierReasons[0], /고유식별·결제 정보/);
  // 담당자도 Tier 3 을 낮출 수 없다(탐지 자체가 등급을 정한다)
  const overridden = run(makeEnterpriseCase(), { scan: SCAN_SENSITIVE, overrides: { facts: { personal_data: "no" } } });
  assert.equal(overridden.tier, 3);
});

test("등급: 전사(org) 범위는 위험 사실이 없어도 Tier 2 이상", () => {
  const a = run(makeEnterpriseCase({ desiredScope: "org" }));
  assert.equal(a.toolApproved, true);
  assert.equal(a.tier, 2);
  assert.ok(a.tierReasons.some((r) => /전사 범위/.test(r)));
  for (const desiredScope of ["personal", "team", "dept"]) {
    assert.equal(run(makeEnterpriseCase({ desiredScope })).tier, 1, desiredScope);
  }
  // Tier 3 사유가 있으면 Tier 3 그대로
  const tier3 = run(makeEnterpriseCase({ desiredScope: "org" }), { extract: makeExtract({ decides_about_people: fact("yes") }) });
  assert.equal(tier3.tier, 3);
});

// ───────── (b) 기업용 계정 전환 ─────────

test("(b) 같은 건에서 accountType 을 enterprise 로 고치고 도구가 승인 목록에 있으면 Tier 2", () => {
  const extract = makeExtract({ personal_data: fact("no", true, "개인정보는 다루지 않습니다") });
  const overrides = { form: { accountType: "enterprise", tool: "Claude 기업용" } };
  const a = run(makeCase(), { scan: SCAN_PERSONAL, extract, overrides });

  assert.equal(a.toolApproved, true);
  assert.equal(a.facts.personal_data.value, "yes", "정규식 하한은 계정을 바꿔도 남는다");
  assert.equal(a.tier, 2);
  assert.equal(a.tierReasons.length, 1);
  assert.match(a.tierReasons[0], /개인정보/);
  assert.ok(!a.conditions.includes("기업용 계정으로 전환"));
  assert.ok(a.conditions.includes("입력 전 개인정보 가리기 적용"));
  // 개인 계정이 아니게 됐으므로 소급 조치는 키 폐기만 남는다
  // 신청 당시 개인 계정이었으므로 이미 보낸 데이터에 대한 조치는 남고, "전환 전까지 사용 중지"만 빠진다.
  assert.deepEqual(a.retroactive, [
    "프롬프트·스크립트에 적힌 키 즉시 폐기",
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "개인 키·계정 공유 중단, 회사 관리 키로 재발급",
    "제공사의 데이터 보관·학습 사용 설정 확인",
  ]);
});

test("(b) accountType 만 고치고 도구가 승인 목록에 없으면 Tier 2 이지만 toolApproved 는 false", () => {
  const a = run(makeCase(), { scan: SCAN_PERSONAL, overrides: { form: { accountType: "enterprise" } } });
  assert.equal(a.toolApproved, false);
  assert.equal(a.tier, 2);
  assert.ok(a.tierReasons.some((r) => /승인 도구 목록 2개/.test(r) && /ChatGPT 개인 구독/.test(r)));
});

test("승인 도구: 이름이 목록에 있어도 기업용 계정이 아니면 승인이 아니다", () => {
  const safeAll = makeExtract();
  const listedButPersonal = run(makeCase({ tool: "Claude 기업용", accountType: "personal_key" }), { extract: safeAll });
  assert.equal(listedButPersonal.toolApproved, false);
  assert.equal(listedButPersonal.tier, 2);
  assert.ok(listedButPersonal.tierReasons.some((r) => /승인 도구 목록에 있지만/.test(r)));

  const noAccount = run(makeCase({ tool: "사내 AI 포털", accountType: "none" }), { extract: safeAll });
  assert.equal(noAccount.toolApproved, false);
  assert.equal(noAccount.tier, 2);

  const approved = run(makeEnterpriseCase(), { extract: safeAll });
  assert.equal(approved.toolApproved, true);
  assert.equal(approved.tier, 1);
  assert.ok(approved.tierReasons.length > 0);

  // 공백·대소문자 차이는 같은 이름으로 본다
  const spaced = run(makeEnterpriseCase({ tool: "  claude  기업용 " }), { extract: safeAll });
  assert.equal(spaced.toolApproved, true);

  // 승인 목록은 assumptions.approvedTools 로 받는다
  const custom = run(makeEnterpriseCase({ tool: "사내 봇" }), { extract: safeAll, assumptions: { ...ASSUMPTIONS, approvedTools: ["사내 봇"] } });
  assert.equal(custom.toolApproved, true);
  const removed = run(makeEnterpriseCase(), { extract: safeAll, assumptions: { ...ASSUMPTIONS, approvedTools: ["사내 봇"] } });
  assert.equal(removed.toolApproved, false);
});

// ───────── (c) 검증되지 않은 안전한 값 ─────────

test("(c) 안전한 방향 값인데 verified 가 false 면 unknown 으로 취급", () => {
  const extract = makeExtract({
    decides_about_people: fact("no", false),
    human_review: fact("yes", false, "담당자가 확인 후 발송합니다"),
  });
  const a = run(makeEnterpriseCase(), { extract });

  assert.equal(a.facts.decides_about_people.value, "unknown");
  assert.equal(a.facts.decides_about_people.origin, "ai_unverified");
  assert.equal(a.facts.decides_about_people.risky, true);
  assert.equal(a.facts.human_review.value, "unknown");
  assert.equal(a.facts.human_review.origin, "ai_unverified");
  assert.equal(a.facts.human_review.risky, true);
  assert.equal(a.facts.human_review.quote, "담당자가 확인 후 발송합니다", "확인 못 한 인용문도 화면에 보여 줄 수 있게 남긴다");
  assert.equal(a.facts.human_review.verified, false);
  assert.equal(a.tier, 3, "모름은 위험한 쪽으로 계산한다");
  assert.ok(a.tierReasons.some((r) => /확인되지 않았습니다/.test(r)));
});

test("(c) 위험한 방향 값은 verified 가 false 여도 그대로 쓴다", () => {
  const extract = makeExtract({ personal_data: fact("yes", false), human_review: fact("no", false) });
  const a = run(makeEnterpriseCase(), { extract });
  assert.equal(a.facts.personal_data.value, "yes");
  assert.equal(a.facts.personal_data.origin, "ai");
  assert.equal(a.facts.human_review.value, "no");
  assert.equal(a.facts.human_review.origin, "ai");
  assert.equal(a.tier, 2);
});

test("(c) 인용문은 원문에 있지만 근거 검증에서 탈락한(supported false) 안전한 값은 unknown(ai_unsupported)", () => {
  const unsupported = { ...fact("no", true, "미공개 정보는 넣지 않는다", "prompt"), supported: false, supportReason: "질문과 다른 것을 말한다" };
  const a = run(makeEnterpriseCase(), { extract: makeExtract({ unreleased_data: unsupported }) });
  assert.equal(a.facts.unreleased_data.value, "unknown");
  assert.equal(a.facts.unreleased_data.origin, "ai_unsupported");
  assert.equal(a.facts.unreleased_data.risky, true);
  assert.equal(a.facts.unreleased_data.basis, "none");
  assert.equal(a.facts.unreleased_data.verified, true, "인용문 대조 결과는 그대로 남긴다");
  assert.equal(a.facts.unreleased_data.supported, false);
  assert.equal(a.facts.unreleased_data.supportReason, "질문과 다른 것을 말한다");
  assert.equal(a.tier, 2, "모름은 위험한 쪽으로 계산한다");
  assert.deepEqual(questionIds(a), ["fact:unreleased_data"]);

  // 검증을 통과했거나(supported true) 검증하지 않았으면(null) AI 값을 그대로 쓴다
  const supported = run(makeEnterpriseCase(), { extract: makeExtract({ unreleased_data: { ...unsupported, supported: true, supportReason: "직접 말한다" } }) });
  assert.equal(supported.facts.unreleased_data.origin, "ai");
  assert.equal(supported.facts.unreleased_data.supported, true);
  assert.equal(supported.tier, 1);

  // 위험한 방향 값은 근거 검증에서 탈락해도 그대로 쓴다
  const risky = run(makeEnterpriseCase(), { extract: makeExtract({ customer_facing: { ...fact("yes"), supported: false } }) });
  assert.equal(risky.facts.customer_facing.value, "yes");
  assert.equal(risky.facts.customer_facing.origin, "ai");
});

test("근거의 종류(basis): 실물 > 신청자 서술, 정규식·담당자는 따로 표시", () => {
  const a = run(makeCase(), {
    scan: SCAN_PERSONAL,
    extract: makeExtract({
      unreleased_data: fact("no", true, "미공개 자료는 넣지 않는다", "sample"),
      customer_facing: fact("no", true, "사내에서만 본다", "prompt"),
      decides_about_people: fact("no", false),
    }),
    overrides: { facts: { writes_to_systems: "no" } },
  });
  assert.equal(a.facts.personal_data.basis, "scan");
  assert.equal(a.facts.unreleased_data.basis, "artifact");
  assert.equal(a.facts.customer_facing.basis, "artifact");
  assert.equal(a.facts.human_review.basis, "applicant", "설명(description)에서 나온 근거는 신청자 서술");
  assert.equal(a.facts.writes_to_systems.basis, "reviewer");
  assert.equal(a.facts.decides_about_people.basis, "none", "인용문이 확인되지 않은 값");
});

test("AI 값이 없으면 unknown·missing, extract 가 null 이면 전부 unknown", () => {
  const extract = makeExtract();
  delete extract.facts.unreleased_data;
  extract.facts.customer_facing = { value: "아마도", quote: "x", source: "prompt", verified: true };
  const partial = run(makeEnterpriseCase(), { extract });
  for (const key of ["unreleased_data", "customer_facing"]) {
    const f = partial.facts[key];
    assert.deepEqual(
      { value: f.value, risky: f.risky, origin: f.origin, basis: f.basis, quote: f.quote, source: f.source, verified: f.verified },
      { value: "unknown", risky: true, origin: "missing", basis: "none", quote: "", source: "none", verified: false },
    );
  }
  assert.equal(partial.tier, 2);

  const empty = run(makeEnterpriseCase(), { extract: null, registry: null });
  for (const key of FACT_KEYS) {
    assert.equal(empty.facts[key].value, "unknown");
    assert.equal(empty.facts[key].origin, "missing");
    assert.equal(empty.facts[key].risky, true);
  }
  assert.equal(empty.tier, 3);
  assert.ok(!empty.conditions.includes("겹치는 단계의 통합 협의"), "registry 가 null 이면 권고는 new");
  assertAllFinite(empty);
});

// ───────── (d) 되묻기 ─────────

test("(d) 등급을 바꾸는 unknown 은 묻는다", () => {
  const extract = makeExtract({ decides_about_people: fact("no", false) });
  const a = run(makeEnterpriseCase(), { extract });
  assert.equal(a.tier, 3);
  assert.deepEqual(questionIds(a), ["fact:decides_about_people"]);
  const q = a.questions[0];
  assert.equal(q.kind, "fact");
  assert.equal(q.key, "decides_about_people");
  assert.match(q.text, /결정/);
  assert.match(q.text, /Tier 3에서 Tier 1/);

  // AI 가 직접 unknown 이라고 낸 값도 같다
  const direct = run(makeEnterpriseCase(), { extract: makeExtract({ unreleased_data: fact("unknown", false) }) });
  assert.equal(direct.tier, 2);
  assert.deepEqual(questionIds(direct), ["fact:unreleased_data"]);
  assert.match(direct.questions[0].text, /Tier 2에서 Tier 1/);
});

test("(d) 등급을 바꾸지 못하는 unknown 은 묻지 않는다", () => {
  // 승인되지 않은 도구라 unreleased_data 가 안전해도 Tier 2 그대로
  const unapproved = run(makeCase({ tool: "ChatGPT 개인 구독", accountType: "enterprise" }), {
    extract: makeExtract({ unreleased_data: fact("no", false), customer_facing: fact("unknown", false) }),
  });
  assert.equal(unapproved.tier, 2);
  assert.deepEqual(questionIds(unapproved), []);

  // 정규식이 개인정보를 잡은 개인 키 건: 다른 사실이 무엇이든 Tier 3 그대로
  const pinned = run(makeCase(), {
    scan: SCAN_PERSONAL,
    extract: makeExtract({ unreleased_data: fact("no", false), decides_about_people: fact("no", false), writes_to_systems: fact("no", false) }),
  });
  assert.equal(pinned.tier, 3);
  assert.deepEqual(questionIds(pinned), []);

  // 확인된 위험 값(사람에 대한 결정 = yes)이 Tier 3 을 고정하면 나머지 unknown 은 묻지 않는다
  const decided = run(makeEnterpriseCase(), {
    extract: makeExtract({ decides_about_people: fact("yes"), writes_to_systems: fact("no", false), human_review: fact("yes", false) }),
  });
  assert.equal(decided.tier, 3);
  assert.deepEqual(questionIds(decided), []);

  // unknown 이 아닌 값은 위험해도 묻지 않는다
  const known = run(makeEnterpriseCase(), { extract: makeExtract({ customer_facing: fact("yes") }) });
  assert.equal(known.tier, 2);
  assert.deepEqual(questionIds(known), []);
});

test("(d) human_review 는 writes_to_systems 가 위험할 때만 등급을 바꾼다", () => {
  const withWrites = run(makeEnterpriseCase(), { extract: makeExtract({ writes_to_systems: fact("yes"), human_review: fact("yes", false) }) });
  assert.equal(withWrites.tier, 3);
  assert.deepEqual(questionIds(withWrites), ["fact:human_review"]);
  assert.match(withWrites.questions[0].text, /"예"로 확인되면 등급이 Tier 3에서 Tier 2/);

  const withoutWrites = run(makeEnterpriseCase(), { extract: makeExtract({ human_review: fact("yes", false) }) });
  assert.equal(withoutWrites.tier, 1);
  assert.deepEqual(questionIds(withoutWrites), []);
});

test("(d) unknown 여러 개가 함께 등급을 붙잡고 있으면 서로 가리지 않고 모두 묻는다", () => {
  const extract = makeExtract({
    decides_about_people: fact("no", false),
    writes_to_systems: fact("no", false),
    human_review: fact("yes", false),
  });
  const a = run(makeEnterpriseCase(), { extract });
  assert.equal(a.tier, 3);
  assert.deepEqual(questionIds(a), ["fact:human_review", "fact:writes_to_systems", "fact:decides_about_people"]);
  for (const q of a.questions) assert.match(q.text, /다른 확인 항목과 함께/);

  // 담당자가 하나씩 답하면 질문이 줄고 등급이 내려간다
  const step1 = run(makeEnterpriseCase(), { extract, overrides: { facts: { decides_about_people: "no" } } });
  assert.equal(step1.tier, 3);
  assert.deepEqual(questionIds(step1), ["fact:human_review", "fact:writes_to_systems"]);
  const step2 = run(makeEnterpriseCase(), { extract, overrides: { facts: { decides_about_people: "no", writes_to_systems: "no" } } });
  assert.equal(step2.tier, 1);
  assert.deepEqual(questionIds(step2), []);
});

// ───────── (e) 대체 담당자 ─────────

test("(e) 팀·조직 범위인데 대체 담당자가 비어 있으면 묻는다", () => {
  const expected = {
    id: "form:backupOwner",
    kind: "form",
    key: "backupOwner",
    text: "소유자가 자리를 비울 때 이 봇을 맡을 대체 담당자는 누구입니까?",
  };
  for (const desiredScope of ["team", "org"]) {
    const a = run(makeEnterpriseCase({ desiredScope, backupOwner: "" }));
    assert.deepEqual(a.questions, [expected]);
    assert.ok(a.conditions.includes("대체 담당자 지정"));
  }
  const blank = run(makeEnterpriseCase({ backupOwner: "   " }));
  assert.deepEqual(blank.questions, [expected], "공백뿐이면 미지정으로 본다");

  // 사실 질문 뒤에 붙는다
  const mixed = run(makeEnterpriseCase({ backupOwner: "" }), { extract: makeExtract({ decides_about_people: fact("no", false) }) });
  assert.deepEqual(questionIds(mixed), ["fact:decides_about_people", "form:backupOwner"]);
});

test("(e) 개인 범위이거나 담당자가 채워 넣으면 묻지 않는다", () => {
  const personal = run(makeEnterpriseCase({ desiredScope: "personal", backupOwner: "" }));
  assert.deepEqual(personal.questions, []);

  const filled = run(makeEnterpriseCase({ backupOwner: "" }), { overrides: { form: { backupOwner: "B" } } });
  assert.deepEqual(filled.questions, []);
  assert.ok(!filled.conditions.includes("대체 담당자 지정"));
});

// ───────── (f) 비용 ─────────

test("(f) 비용식: 실물이 없을 때 신청서 추정값으로 계산", () => {
  const a = run(makeEnterpriseCase());
  const c = a.cost;
  assert.equal(c.inputChars, 600);
  assert.equal(c.inputTokens, 780); // 600 × 1 × 1.3
  assert.equal(c.outputTokens, 520); // 400 × 1 × 1.3
  assert.equal(c.modelLabel, "큰 모델", "단가표의 첫 번째 모델로 계산한다");
  assertClose(c.perItemUsd, 0.01014, "perItemUsd"); // (780×3 + 520×15) / 1e6
  assertClose(c.monthlyUsd, 30.42, "monthlyUsd");
  assertClose(c.monthlyAiKrw, 42588, "monthlyAiKrw"); // 30.42 × 1400
  assert.equal(c.savedHours, 300);
  assert.equal(c.reviewHours, 75);
  assert.equal(c.maintainHours, 2);
  assertClose(c.netSavingKrw, 6647412, "netSavingKrw"); // (300 − 75 − 2) × 30000 − 42588
  assertClose(c.paybackMonths, 480000 / 6647412, "paybackMonths"); // 16 × 30000 / 순절감액
});

test("(f) 배치 가능하면 모델 비용이 50%", () => {
  const a = run(makeEnterpriseCase({ batchable: true }));
  assertClose(a.cost.perItemUsd, 0.01014, "건당 단가는 그대로");
  assertClose(a.cost.monthlyUsd, 15.21, "monthlyUsd");
  assertClose(a.cost.monthlyAiKrw, 21294, "monthlyAiKrw"); // 15.21 × 1400
  assertClose(a.cost.netSavingKrw, 6668706, "netSavingKrw");
  assertClose(a.cost.paybackMonths, 480000 / 6668706, "paybackMonths");
});

test("(f) 비용은 단계 수와 무관하게 항상 단가표의 첫 번째 모델로 계산한다", () => {
  const base = run(makeEnterpriseCase());
  for (const stepCount of [1, 2, 7]) {
    const a = run(makeEnterpriseCase(), { extract: makeExtract({}, stepCount) });
    assert.equal(a.cost.modelLabel, "큰 모델", `단계 ${stepCount}개`);
    assert.equal(a.cost.monthlyAiKrw, base.cost.monthlyAiKrw, `단계 ${stepCount}개`);
  }

  const reversed = { ...ASSUMPTIONS, pricing: [...ASSUMPTIONS.pricing].reverse() };
  const small = run(makeEnterpriseCase(), { assumptions: reversed });
  assert.equal(small.cost.modelLabel, "작은 모델", "첫 번째 모델이 작은 모델인 단가표");
  assertClose(small.cost.perItemUsd, 0.00338, "perItemUsd"); // (780×1 + 520×5) / 1e6
  assertClose(small.cost.monthlyUsd, 10.14, "monthlyUsd");
  assertClose(small.cost.monthlyAiKrw, 14196, "monthlyAiKrw"); // 10.14 × 1400
  assertClose(small.cost.netSavingKrw, 6675804, "netSavingKrw");

  // label 이 없으면 id 를 이름으로 쓴다
  const noLabel = run(makeEnterpriseCase(), { assumptions: { ...ASSUMPTIONS, pricing: [{ id: "only-id", inputPerM: 3, outputPerM: 15 }] } });
  assert.equal(noLabel.cost.modelLabel, "only-id");
});

test("(f) 실물이 있으면 프롬프트 글자 수 + 샘플의 비어 있지 않은 줄 평균", () => {
  const artifacts = { prompt: "가나다라마", sample: "aaaa\n\nbb\r\n   \ncccccc\n" };
  const a = run(makeEnterpriseCase({}, artifacts));
  assert.equal(a.cost.inputChars, 9); // 5 + (4 + 2 + 6) / 3
  assert.equal(a.cost.inputTokens, 12); // round(9 × 1.3 = 11.7)

  const promptOnly = run(makeEnterpriseCase({}, { prompt: "가나다라마", sample: "" }));
  assert.equal(promptOnly.cost.inputChars, 5);

  // 실물 칸이 비어 있으면 신청서 추정값으로 내려간다(0토큰으로 계산하지 않는다)
  const emptyArtifacts = run(makeEnterpriseCase({}, { prompt: "", sample: "" }));
  assert.equal(emptyArtifacts.cost.inputChars, 600);
});

test("(f) 금액은 반올림하지 않는다", () => {
  const a = run(makeEnterpriseCase(), { assumptions: { ...ASSUMPTIONS, usdKrw: 1399.5, tokensPerChar: 0.7 } });
  // 입력 round(600×0.7×1.3)=546, 출력 round(400×0.7×1.3)=364
  assert.equal(a.cost.inputTokens, 546);
  assert.equal(a.cost.outputTokens, 364);
  const monthlyUsd = ((546 * 3 + 364 * 15) / 1_000_000) * 3000; // 21.294
  assertClose(a.cost.monthlyUsd, 21.294, "monthlyUsd");
  assertClose(a.cost.monthlyAiKrw, monthlyUsd * 1399.5, "monthlyAiKrw"); // 29800.953
  assert.ok(!Number.isInteger(a.cost.monthlyAiKrw));
  assertClose(a.cost.netSavingKrw, 223 * 30000 - monthlyUsd * 1399.5, "netSavingKrw");
});

// ───────── 안전 처리 ─────────

test("0으로 나누기·NaN·음수 절감액을 안전하게 처리한다", () => {
  // 전부 0
  const zero = run(makeEnterpriseCase({
    monthlyCount: 0, minutesPerItem: 0, reviewMinutesPerItem: 0, inputCharsPerItem: 0,
    outputCharsPerItem: 0, buildHours: 0, maintainHoursPerMonth: 0,
  }));
  assertAllFinite(zero);
  assert.equal(zero.cost.netSavingKrw, 0);
  assert.equal(zero.cost.paybackMonths, null);
  assert.equal(zero.cost.monthlyAiKrw, 0);
  assert.equal(zero.value.level, "low");
  assert.equal(zero.suggestedVerdict, "reject");

  // 숫자가 아닌 값·음수·누락
  const garbage = run(makeEnterpriseCase({
    monthlyCount: "abc", minutesPerItem: NaN, reviewMinutesPerItem: -5, inputCharsPerItem: undefined,
    outputCharsPerItem: null, buildHours: Infinity, maintainHoursPerMonth: "",
  }));
  assertAllFinite(garbage);
  assert.equal(garbage.cost.paybackMonths, null);

  // 숫자 문자열은 숫자로 읽는다
  const strings = run(makeEnterpriseCase({ monthlyCount: "3000", minutesPerItem: "6" }));
  assert.equal(strings.cost.savedHours, 300);

  // 검수가 더 오래 걸려 절감액이 음수
  const negative = run(makeEnterpriseCase({ minutesPerItem: 1, reviewMinutesPerItem: 3 }));
  assertAllFinite(negative);
  assert.ok(negative.cost.netSavingKrw < 0);
  assert.equal(negative.cost.paybackMonths, null);
  assert.equal(negative.suggestedVerdict, "reject");
  assert.match(negative.verdictReason, /0 이하/);
});

test("가정값이 비었거나 깨져 있어도 숫자가 깨지지 않는다", () => {
  const zeros = run(makeEnterpriseCase(), { assumptions: { ...ASSUMPTIONS, usdKrw: 0, tokensPerChar: 0, hourlyKrw: 0 } });
  assertAllFinite(zeros);
  assert.equal(zeros.cost.inputTokens, 0);
  assert.equal(zeros.cost.monthlyAiKrw, 0);
  assert.equal(zeros.cost.netSavingKrw, 0);
  assert.equal(zeros.cost.paybackMonths, null);

  const noModels = run(makeEnterpriseCase(), { assumptions: { ...ASSUMPTIONS, pricing: [] } });
  assertAllFinite(noModels);
  assert.equal(noModels.cost.modelLabel, "");
  assert.equal(noModels.cost.perItemUsd, 0);
  assert.equal(noModels.cost.monthlyUsd, 0);
  assert.equal(noModels.cost.monthlyAiKrw, 0);
  assertClose(noModels.cost.netSavingKrw, 6690000, "netSavingKrw");

  const brokenPrices = run(makeEnterpriseCase(), {
    assumptions: { ...ASSUMPTIONS, pricing: [{ id: "x", label: "X", inputPerM: "비쌈", outputPerM: -1 }] },
  });
  assertAllFinite(brokenPrices);
  assert.equal(brokenPrices.cost.modelLabel, "X");
  assert.equal(brokenPrices.cost.monthlyUsd, 0);
});

test("입력이 빠져도 예외 없이 계산한다(기본 가정값 포함)", () => {
  // assumptions 를 생략하면 pricing.js 의 기본값을 쓴다. 값 자체는 검증하지 않는다.
  const defaults = evaluate(makeCase(), SCAN_PERSONAL, makeExtract(), null);
  assertAllFinite(defaults);
  assert.equal(defaults.tier, 3);

  // 일부만 준 가정값은 기본값으로 채운다(기본값 자체는 검증하지 않는다)
  const partial = evaluate(makeEnterpriseCase(), SCAN_CLEAN, makeExtract(), null, {}, { hourlyKrw: 10000 });
  assertAllFinite(partial);

  for (const args of [
    [null, null, null, null],
    [{}, undefined, undefined, undefined, null, null],
    [{ id: "x", form: null, artifacts: null }, {}, { facts: null, steps: null }, { recommendation: "이상한 값" }, { facts: null, form: null }, {}],
    [makeCase(), SCAN_CLEAN, makeExtract(), { matches: null, recommendation: "reuse" }, { facts: { personal_data: "maybe" } }, ASSUMPTIONS],
  ]) {
    const a = evaluate(...args);
    assertAllFinite(a);
    assert.ok([1, 2, 3].includes(a.tier));
    assert.ok(Object.hasOwn(VERDICTS, a.suggestedVerdict));
    assert.equal(typeof a.verdictReason, "string");
  }
});

// ───────── 가치 ─────────

test("가치 등급: 80시간 이상 high, 20시간 이상 mid, 그 외 low", () => {
  const level = (monthlyCount) => run(makeEnterpriseCase({ monthlyCount, minutesPerItem: 6, reviewMinutesPerItem: 0 })).value.level;
  assert.equal(level(800), "high"); // 정확히 80시간
  assert.equal(level(799), "mid");
  assert.equal(level(200), "mid"); // 정확히 20시간
  assert.equal(level(199), "low");

  const a = run(makeEnterpriseCase());
  assert.equal(a.value.level, "high");
  assert.match(a.value.reason, /3,000건/);
  assert.match(a.value.reason, /300시간/);
  assert.match(a.value.reason, /75시간/);
  assert.match(a.value.reason, /225시간/);
  assert.match(a.value.reason, /높음/);
});

// ───────── (g) 판정 제안 ─────────

test("(g-1) 대장 권고가 reuse 면 merge (다른 조건보다 먼저)", () => {
  const registry = {
    matches: [{ registryId: "reg-01", overlap: "duplicate", overlappingSteps: ["번역"], reason: "같은 일" }],
    recommendation: "reuse",
    meta: { step: "registry" },
  };
  // Tier 3 이고 절감액이 음수여도 통합이 먼저다
  const a = run(makeCase({ minutesPerItem: 1, reviewMinutesPerItem: 3 }), { scan: SCAN_PERSONAL, registry });
  assert.equal(a.tier, 3);
  assert.ok(a.cost.netSavingKrw < 0);
  assert.equal(a.suggestedVerdict, "merge");
  assert.match(a.verdictReason, /reg-01/);

  // merge 권고는 판정을 통합으로 바꾸지 않고 조건만 붙인다
  const merge = run(makeEnterpriseCase(), { registry: { matches: [], recommendation: "merge" } });
  assert.equal(merge.suggestedVerdict, "promote");
  assert.ok(merge.conditions.includes("겹치는 단계의 통합 협의"));
});

test("(g-2) 순절감액이 0 이하면 개인 범위는 register_only, 아니면 reject", () => {
  const loss = { minutesPerItem: 1, reviewMinutesPerItem: 3 };
  const personal = run(makeEnterpriseCase({ ...loss, desiredScope: "personal" }));
  assert.equal(personal.suggestedVerdict, "register_only");
  assert.match(personal.verdictReason, /0 이하/);

  for (const desiredScope of ["team", "org"]) {
    const a = run(makeEnterpriseCase({ ...loss, desiredScope }));
    assert.equal(a.suggestedVerdict, "reject");
    assert.match(a.verdictReason, /-3,102,588원/); // (50 − 150 − 2) × 30000 − 42588
  }

  // Tier 3 보다 먼저 본다
  const tier3 = run(makeCase(loss), { scan: SCAN_PERSONAL });
  assert.equal(tier3.tier, 3);
  assert.equal(tier3.suggestedVerdict, "reject");
});

test("(g-3) Tier 3 이면 conditional", () => {
  const a = run(makeCase(), { scan: SCAN_PERSONAL });
  assert.equal(a.tier, 3);
  assert.equal(a.suggestedVerdict, "conditional");
  assert.match(a.verdictReason, /Tier 3/);
  assert.match(a.verdictReason, /6,647,412원/);
  assert.match(a.verdictReason, /조건 4개/);

  // 개인 범위여도 Tier 3 이면 conditional
  const personal = run(makeCase({ desiredScope: "personal" }), { scan: SCAN_PERSONAL });
  assert.equal(personal.suggestedVerdict, "conditional");
});

test("(g-4) Tier 2 는 가치가 high 면 conditional, 아니면 pilot", () => {
  const tier2 = makeExtract({ customer_facing: fact("yes") });
  const high = run(makeEnterpriseCase(), { extract: tier2 });
  assert.equal(high.tier, 2);
  assert.equal(high.value.level, "high");
  assert.equal(high.suggestedVerdict, "conditional");
  assert.match(high.verdictReason, /225시간/);

  const mid = run(makeEnterpriseCase({ monthlyCount: 400 }), { extract: tier2 }); // 40 − 10 = 30시간
  assert.equal(mid.tier, 2);
  assert.equal(mid.value.level, "mid");
  assert.ok(mid.cost.netSavingKrw > 0);
  assert.equal(mid.suggestedVerdict, "pilot");
  assert.match(mid.verdictReason, /30시간/);

  const low = run(makeEnterpriseCase({ monthlyCount: 100 }), { extract: tier2 }); // 10 − 2.5 = 7.5시간
  assert.equal(low.value.level, "low");
  assert.ok(low.cost.netSavingKrw > 0);
  assert.equal(low.suggestedVerdict, "pilot");
});

test("(g-5) Tier 1 은 개인 범위면 register_only, 아니면 promote", () => {
  const personal = run(makeEnterpriseCase({ desiredScope: "personal" }));
  assert.equal(personal.tier, 1);
  assert.equal(personal.suggestedVerdict, "register_only");

  const team = run(makeEnterpriseCase({ desiredScope: "team" }));
  assert.equal(team.tier, 1);
  assert.equal(team.suggestedVerdict, "promote");
  assert.match(team.verdictReason, /6,647,412원/);
  assert.match(team.verdictReason, /0\.1개월/);
});

// ───────── 등급 분기, 조건, 소급 조치 ─────────

test("등급 분기: Tier 3 의 세 경로와 Tier 2 의 다섯 경로", () => {
  const tierOf = (caseObj, facts) => run(caseObj, { extract: makeExtract(facts) }).tier;
  const enterprise = makeEnterpriseCase();

  // Tier 3
  assert.equal(tierOf(makeCase(), { personal_data: fact("yes") }), 3, "개인정보 + 개인 계정");
  assert.equal(tierOf(enterprise, { decides_about_people: fact("yes") }), 3, "사람에 대한 결정");
  assert.equal(tierOf(enterprise, { writes_to_systems: fact("yes"), human_review: fact("no") }), 3, "사람 개입 없는 행동");

  // Tier 2
  assert.equal(tierOf(enterprise, { personal_data: fact("yes") }), 2, "개인정보 + 기업용 계정");
  assert.equal(tierOf(enterprise, { unreleased_data: fact("yes") }), 2);
  assert.equal(tierOf(enterprise, { customer_facing: fact("yes") }), 2);
  assert.equal(tierOf(enterprise, { writes_to_systems: fact("yes") }), 2, "쓰기는 하지만 사람이 검토");
  assert.equal(tierOf(makeCase(), {}), 2, "미승인 도구");

  // 사람 검토가 없다는 것만으로는 등급이 오르지 않는다
  assert.equal(tierOf(enterprise, { human_review: fact("no") }), 1);
  assert.equal(tierOf(enterprise, {}), 1);

  const noReview = run(enterprise, { extract: makeExtract({ writes_to_systems: fact("yes"), human_review: fact("no") }) });
  assert.equal(noReview.tierReasons.length, 1);
  assert.match(noReview.tierReasons[0], /사람 개입 없는 행동/);
});

test("승격 조건: 각 조건이 해당할 때만 붙는다", () => {
  const none = run(makeEnterpriseCase({ desiredScope: "personal" }));
  assert.deepEqual(none.conditions, []);

  const all = run(makeCase({ backupOwner: "", desiredScope: "org" }), {
    extract: makeExtract({ personal_data: fact("yes"), customer_facing: fact("yes"), human_review: fact("no") }),
    registry: { matches: [{ registryId: "reg-02", overlap: "partial", overlappingSteps: ["분류"], reason: "" }], recommendation: "merge" },
  });
  assert.deepEqual(all.conditions, [
    "기업용 계정으로 전환",
    "대체 담당자 지정",
    "이용자에게 나가기 전 사람 검토 단계 추가",
    "입력 전 개인정보 가리기 적용",
    "개인정보 처리위탁·국외이전 해당 여부 확인",
    "겹치는 단계의 통합 협의",
    "월 비용 상한과 비용 부담 부서 지정",
    "부서 공용 사용 안내(입력 금지 데이터, 문의 창구) 배포",
    "사용 기록 보관과 월 1회 품질 점검",
    "전사 배포 전 정보보안팀 정식 승인",
  ]);

  // 이용자 노출이어도 사람이 검토하면 검토 단계 조건은 붙지 않는다
  const reviewed = run(makeEnterpriseCase(), { extract: makeExtract({ customer_facing: fact("yes") }) });
  assert.ok(!reviewed.conditions.includes("이용자에게 나가기 전 사람 검토 단계 추가"));
});

test("승격 조건: 범위가 넓을수록 쌓인다(팀 ⊂ 부서 ⊂ 전사)", () => {
  const scoped = (desiredScope) => run(makeEnterpriseCase({ desiredScope })).conditions;
  const team = ["월 비용 상한과 비용 부담 부서 지정"];
  const dept = [...team, "부서 공용 사용 안내(입력 금지 데이터, 문의 창구) 배포"];
  const org = [...dept, "사용 기록 보관과 월 1회 품질 점검", "전사 배포 전 정보보안팀 정식 승인"];
  assert.deepEqual(scoped("personal"), []);
  assert.deepEqual(scoped("team"), team);
  assert.deepEqual(scoped("dept"), dept);
  assert.deepEqual(scoped("org"), org);
  // 알 수 없는 범위는 범위 조건을 붙이지 않는다
  assert.deepEqual(scoped("galaxy"), []);
});

test("승격 조건: 사내 인프라 정보가 탐지되면 입력에서 빼거나 가리는 조건이 붙는다", () => {
  const a = run(makeEnterpriseCase({ desiredScope: "personal" }), { scan: SCAN_INTERNAL });
  assert.deepEqual(a.conditions, ["사내 인프라 정보(호스트·IP·접속 문자열)를 입력에서 빼거나 가리기"]);
});

test("소급 조치: 개인 계정 + 개인정보 yes 일 때만, 키가 잡히면 맨 앞에 폐기", () => {
  const four = [
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "개인 키·계정 공유 중단, 회사 관리 키로 재발급",
    "제공사의 데이터 보관·학습 사용 설정 확인",
    "기업용 계정 전환 전까지 사용 중지",
  ];
  const aiYes = run(makeCase({ accountType: "personal_subscription" }), { extract: makeExtract({ personal_data: fact("yes") }) });
  assert.deepEqual(aiYes.retroactive, four);

  // 모름은 등급에서는 위험하게 보지만, 이미 보냈다고 단정하는 소급 조치는 yes 일 때만 낸다
  const unknown = run(makeCase(), { extract: makeExtract({ personal_data: fact("no", false) }) });
  assert.equal(unknown.tier, 3);
  assert.deepEqual(unknown.retroactive, []);

  const enterprise = run(makeEnterpriseCase(), { extract: makeExtract({ personal_data: fact("yes") }) });
  assert.deepEqual(enterprise.retroactive, []);

  const secretOnly = run(makeEnterpriseCase(), { scan: { ...SCAN_CLEAN, hasSecret: true, findings: [SCAN_PERSONAL.findings[0]] } });
  assert.deepEqual(secretOnly.retroactive, ["프롬프트·스크립트에 적힌 키 즉시 폐기"]);
});

// ───────── (h) 담당자 수정 ─────────

test("(h) 담당자 수정이 정규식 하한보다 먼저다", () => {
  const before = run(makeCase(), { scan: SCAN_PERSONAL });
  assert.equal(before.tier, 3);

  const after = run(makeCase(), { scan: SCAN_PERSONAL, overrides: { facts: { personal_data: "no" } } });
  assert.equal(after.facts.personal_data.value, "no");
  assert.equal(after.facts.personal_data.origin, "reviewer");
  assert.equal(after.facts.personal_data.risky, false);
  assert.equal(after.tier, 2, "개인 키라 승인 도구가 아니므로 Tier 2");
  assert.ok(!after.conditions.includes("입력 전 개인정보 가리기 적용"));
  assert.deepEqual(after.retroactive, ["프롬프트·스크립트에 적힌 키 즉시 폐기"]);
});

test("(h) 담당자 수정이 AI 값(검증된 값, 미검증 값, 빠진 값)보다 먼저다", () => {
  // 검증된 AI 값을 위험한 쪽으로 뒤집는다
  const raised = run(makeEnterpriseCase(), { overrides: { facts: { decides_about_people: "yes" } } });
  assert.equal(raised.facts.decides_about_people.value, "yes");
  assert.equal(raised.facts.decides_about_people.origin, "reviewer");
  assert.equal(raised.facts.decides_about_people.quote, "근거 문장", "AI 인용문은 수정 기록용으로 남긴다");
  assert.equal(raised.tier, 3);

  // 미검증이라 unknown 이 된 값을 담당자가 확정한다
  const extract = makeExtract({ decides_about_people: fact("no", false) });
  const confirmed = run(makeEnterpriseCase(), { extract, overrides: { facts: { decides_about_people: "no" } } });
  assert.equal(confirmed.facts.decides_about_people.origin, "reviewer");
  assert.equal(confirmed.facts.decides_about_people.risky, false);
  assert.equal(confirmed.tier, 1);
  assert.deepEqual(confirmed.questions, []);

  // extract 가 없어도 담당자 값만으로 계산한다
  const manual = run(makeEnterpriseCase(), {
    extract: null,
    overrides: { facts: { personal_data: "no", unreleased_data: "no", customer_facing: "no", human_review: "yes", writes_to_systems: "no", decides_about_people: "no" } },
  });
  assert.equal(manual.tier, 1);
  for (const key of FACT_KEYS) {
    assert.equal(manual.facts[key].origin, "reviewer");
    assert.equal(manual.facts[key].basis, "reviewer");
  }
});

test("(h) yes·no 가 아닌 수정 값은 무시하고, form 수정은 신청서 위에 덮어쓴다", () => {
  const ignored = run(makeCase(), { scan: SCAN_PERSONAL, overrides: { facts: { personal_data: "unknown", decides_about_people: undefined } } });
  assert.equal(ignored.facts.personal_data.origin, "scan");
  assert.equal(ignored.facts.decides_about_people.origin, "ai");

  const caseObj = makeEnterpriseCase();
  const base = run(caseObj);
  const changed = run(caseObj, { overrides: { form: { monthlyCount: 1500, batchable: true, accountType: undefined } } });
  assert.equal(changed.cost.savedHours, base.cost.savedHours / 2);
  assertClose(changed.cost.monthlyUsd, base.cost.monthlyUsd / 4, "건수 절반 × 배치 50%");
  assert.equal(changed.toolApproved, true, "undefined 로 온 수정 값은 신청서 값을 지우지 않는다");
});

test("소급 조치: 담당자가 계정 종류를 기업용으로 고쳐도 이미 보낸 데이터에 대한 조치는 남는다", () => {
  const base = run(makeCase(), { scan: SCAN_PERSONAL });
  assert.equal(base.retroactive.length, 5);
  const fixed = run(makeCase(), { scan: SCAN_PERSONAL, overrides: { form: { accountType: "enterprise" } } });
  assert.deepEqual(fixed.retroactive, [
    "프롬프트·스크립트에 적힌 키 즉시 폐기",
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "개인 키·계정 공유 중단, 회사 관리 키로 재발급",
    "제공사의 데이터 보관·학습 사용 설정 확인",
  ]);
  assert.ok(!fixed.conditions.includes("기업용 계정으로 전환"));
  // 처음부터 기업용 계정으로 신청한 건에는 붙지 않는다.
  const enterprise = run(makeEnterpriseCase(), { scan: SCAN_PERSONAL });
  assert.deepEqual(enterprise.retroactive, ["프롬프트·스크립트에 적힌 키 즉시 폐기"]);
});

// ───────── 유관부서 라우팅 ─────────

const deptIds = (assessment) => assessment.departments.map((d) => d.id);

test("유관부서: 위험 사실이 없고 승인 도구·팀 범위·소액이면 보낼 부서가 없다", () => {
  const a = run(makeEnterpriseCase());
  assert.equal(a.tier, 1);
  assert.deepEqual(a.departments, []);
});

test("유관부서: 개인 키 + 키·개인정보 탐지 + 이용자 노출이면 정보보안·개인정보·CS정책", () => {
  const a = run(makeCase(), { scan: SCAN_PERSONAL, extract: makeExtract({ customer_facing: fact("yes") }) });
  assert.deepEqual(deptIds(a), ["security", "privacy", "cs_policy"]);
  const [security, privacy, cs] = a.departments;

  assert.equal(security.name, DEPARTMENTS.security);
  assert.equal(security.reasons.length, 2);
  assert.equal(security.reasons[0], "프롬프트·스크립트에 키가 적혀 있습니다");
  assert.match(security.reasons[1], /개인 API 키/);
  assert.deepEqual(security.checks, ["노출된 키의 폐기·재발급과 사용 기록 확인", "기업용 계정 전환 일정과 그전까지의 사용 범위"]);

  assert.equal(privacy.name, DEPARTMENTS.privacy);
  assert.deepEqual(privacy.reasons, ["정규식 검사에서 개인정보가 탐지됐습니다", "신청서에는 \"개인정보 없음\"으로 신고했습니다"]);
  assert.ok(privacy.checks.includes("개인 계정·키로 이미 보낸 데이터의 범위와 제공사 보관 설정"), "소급 조치가 있으면 확인 요청에 붙는다");

  assert.equal(cs.name, DEPARTMENTS.cs_policy);
  assert.deepEqual(cs.reasons, ["산출물이 이용자에게 나갑니다"]);
  assert.ok(cs.checks.includes("발송 전 검토 책임자 확인"), "사람이 검토하면 검토 책임자만 확인");
});

test("유관부서: 각 부서를 부르는 조건", () => {
  const ids = (caseObj, opts) => deptIds(run(caseObj, opts));

  // 정보보안팀: 미승인 도구, 사내 인프라 정보, 사람에 대한 결정, 사람 검토 없는 쓰기
  assert.deepEqual(ids(makeEnterpriseCase({ tool: "외부 봇" })), ["security"]);
  assert.deepEqual(ids(makeEnterpriseCase({ desiredScope: "personal" }), { scan: SCAN_INTERNAL }), ["security"]);
  assert.deepEqual(ids(makeEnterpriseCase(), { extract: makeExtract({ decides_about_people: fact("yes") }) }), ["security"]);
  assert.deepEqual(
    ids(makeEnterpriseCase(), { extract: makeExtract({ writes_to_systems: fact("yes"), human_review: fact("no") }) }),
    ["security", "platform"],
  );

  // 플랫폼·인프라팀: 시스템 쓰기(사람이 검토하면 정보보안팀은 부르지 않는다)
  const writes = run(makeEnterpriseCase(), { extract: makeExtract({ writes_to_systems: fact("yes") }) });
  assert.deepEqual(deptIds(writes), ["platform"]);
  assert.deepEqual(writes.departments[0].reasons, ["다른 시스템에 쓰거나 실행합니다"]);

  // 모름도 위험한 쪽으로 보고 부른다
  const unknown = run(makeEnterpriseCase(), { extract: makeExtract({ customer_facing: fact("no", false) }) });
  assert.deepEqual(deptIds(unknown), ["cs_policy"]);
  assert.deepEqual(unknown.departments[0].reasons, ["산출물이 이용자에게 나가는지 확인되지 않았습니다"]);

  // 개인정보보호 담당: 기업용 계정이어도 개인정보가 있으면 부른다. 고유식별 정보면 입력 차단 확인이 붙는다.
  const sensitive = run(makeEnterpriseCase(), { scan: SCAN_SENSITIVE });
  assert.deepEqual(deptIds(sensitive), ["privacy"]);
  assert.ok(sensitive.departments[0].checks.includes("고유식별·결제 정보를 다룰 근거가 없으면 입력 차단"));
});

test("유관부서: 전사 범위는 정보보안팀과 재무팀을 거치고 Tier 2 이상", () => {
  const a = run(makeEnterpriseCase({ desiredScope: "org" }));
  assert.ok(a.tier >= 2);
  assert.deepEqual(deptIds(a), ["security", "finance"]);
  assert.deepEqual(a.departments[0].reasons, ["전사 배포를 신청했습니다"]);
  assert.deepEqual(a.departments[1].reasons, ["전사 범위로 비용 부담 부서를 정해야 합니다"]);
  assert.deepEqual(a.departments[1].checks, ["월 비용 상한", "비용 부담 부서와 예산 항목"]);

  // 부서 범위는 재무팀만(정보보안팀 정식 승인은 전사만)
  const dept = run(makeEnterpriseCase({ desiredScope: "dept" }));
  assert.equal(dept.tier, 1);
  assert.deepEqual(deptIds(dept), ["finance"]);
});

test("유관부서: 월 AI 비용이 기준(FINANCE_REVIEW_KRW) 이상이면 팀 범위여도 재무팀", () => {
  // 건당 0.01014달러 × 1400원 = 14.196원. 기준 10만 원을 넘기려면 월 7,045건 이상.
  const below = run(makeEnterpriseCase({ monthlyCount: 7000 }));
  assert.ok(below.cost.monthlyAiKrw < FINANCE_REVIEW_KRW);
  assert.deepEqual(deptIds(below), []);

  const above = run(makeEnterpriseCase({ monthlyCount: 8000 }));
  assert.ok(above.cost.monthlyAiKrw >= FINANCE_REVIEW_KRW);
  assert.deepEqual(deptIds(above), ["finance"]);
  assert.match(above.departments[0].reasons[0], /월 AI 비용이 113,568원으로 기준 100,000원 이상/);

  // 배치로 비용이 절반이 되면 기준 아래로 내려간다
  assert.deepEqual(deptIds(run(makeEnterpriseCase({ monthlyCount: 8000, batchable: true }))), []);
});

test("유관부서: 겹치는 기존 봇이 있으면 그 봇을 가진 팀(owner:<id>)을 넣는다", () => {
  const registry = {
    matches: [
      { registryId: "reg-02", overlap: "partial", overlappingSteps: ["분류", "요약"], reason: "" },
      { registryId: "reg-03", overlap: "none", overlappingSteps: [], reason: "" },
      { registryId: "reg-04", overlap: "duplicate", overlappingSteps: [], reason: "" },
    ],
    recommendation: "merge",
  };
  const entries = [{ id: "reg-02", name: "공지 초안 봇", team: "운영팀" }];
  const a = run(makeEnterpriseCase(), { registry, assumptions: { ...ASSUMPTIONS, registryEntries: entries } });
  assert.deepEqual(deptIds(a), ["owner:reg-02", "owner:reg-04"], "겹침 없음(none)은 넣지 않는다");
  const [partial, duplicate] = a.departments;
  assert.equal(partial.name, "운영팀(공지 초안 봇 소유)");
  assert.deepEqual(partial.reasons, ["기존 봇과 단계가 일부 겹칩니다(분류, 요약)"]);
  assert.deepEqual(partial.checks, ["겹치는 단계를 통합하거나 공동 운영할지"]);
  assert.equal(duplicate.name, "reg-04 소유 팀", "대장 항목을 모르면 id 로 표시한다");
  assert.deepEqual(duplicate.reasons, ["기존 봇과 기능이 같습니다"]);
  assert.deepEqual(duplicate.checks, ["기존 봇을 신청 팀이 같이 쓸 수 있는지"]);
});
