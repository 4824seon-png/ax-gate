// 규칙 엔진 테스트. 단가·환율·계수는 여기서 직접 넣는다(pricing.js 의 현재 값에 의존하지 않는다).
// 모든 데이터는 합성이다.
import test from "node:test";
import assert from "node:assert/strict";
import { FACT_KEYS, FACT_LABELS, SAFE_VALUE, VERDICTS, evaluate } from "../src/shared/rules.js";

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

// 기본은 "모든 위험 사실이 안전한 값이고 인용문이 확인됨", 고정 경로, 단계 3개
function makeExtract(facts = {}, stepCount = 3) {
  const base = {
    personal_data: fact("no"),
    unreleased_data: fact("no"),
    customer_facing: fact("no"),
    human_review: fact("yes"),
    writes_to_systems: fact("no"),
    decides_about_people: fact("no"),
    fixed_path: fact("yes"),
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

test("상수: FACT_KEYS, FACT_LABELS, SAFE_VALUE, VERDICTS", () => {
  assert.deepEqual(FACT_KEYS, ["personal_data", "unreleased_data", "customer_facing", "human_review", "writes_to_systems", "decides_about_people", "fixed_path"]);
  for (const key of FACT_KEYS) {
    assert.equal(typeof FACT_LABELS[key], "string");
    assert.ok(FACT_LABELS[key].length > 0);
  }
  assert.equal(SAFE_VALUE.personal_data, "no");
  assert.equal(SAFE_VALUE.unreleased_data, "no");
  assert.equal(SAFE_VALUE.customer_facing, "no");
  assert.equal(SAFE_VALUE.human_review, "yes");
  assert.equal(SAFE_VALUE.writes_to_systems, "no");
  assert.equal(SAFE_VALUE.decides_about_people, "no");
  assert.ok(SAFE_VALUE.fixed_path === null || SAFE_VALUE.fixed_path === undefined, "fixed_path 는 위험 사실이 아니다");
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
    "conditions", "cost", "facts", "priorityScore", "questions", "retroactive", "shape",
    "suggestedVerdict", "tier", "tierReasons", "toolApproved", "value", "verdictReason",
  ]);
  assert.deepEqual(Object.keys(a.facts), FACT_KEYS);
  for (const key of FACT_KEYS) {
    assert.deepEqual(Object.keys(a.facts[key]).sort(), ["origin", "quote", "risky", "source", "value", "verified"]);
  }
  assert.deepEqual(Object.keys(a.cost).sort(), [
    "chosenModelId", "inputChars", "inputTokens", "maintainHours", "models", "monthlyAiKrw",
    "netSavingKrw", "outputTokens", "paybackMonths", "reviewHours", "savedHours",
  ]);
  assert.deepEqual(Object.keys(a.cost.models[0]).sort(), ["id", "label", "monthlyUsd", "perItemUsd"]);
  assert.deepEqual(Object.keys(a.value).sort(), ["level", "reason"]);
  assert.deepEqual(Object.keys(a.shape).sort(), ["reason", "recommendation"]);
  assert.ok(Object.hasOwn(VERDICTS, a.suggestedVerdict));
  for (const text of [...a.tierReasons, a.value.reason, a.shape.reason, a.verdictReason]) {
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
    "해당 키 폐기 후 재발급",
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
    "해당 키 폐기 후 재발급",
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

test("(c) fixed_path 는 위험 사실이 아니라서 검증 여부로 바꾸지 않고 risky 도 항상 false", () => {
  for (const value of ["yes", "no", "unknown"]) {
    const a = run(makeEnterpriseCase(), { extract: makeExtract({ fixed_path: fact(value, false) }) });
    assert.equal(a.facts.fixed_path.value, value);
    assert.equal(a.facts.fixed_path.origin, "ai");
    assert.equal(a.facts.fixed_path.risky, false);
  }
});

test("AI 값이 없으면 unknown·missing, extract 가 null 이면 전부 unknown", () => {
  const extract = makeExtract();
  delete extract.facts.unreleased_data;
  extract.facts.customer_facing = { value: "아마도", quote: "x", source: "prompt", verified: true };
  const partial = run(makeEnterpriseCase(), { extract });
  for (const key of ["unreleased_data", "customer_facing"]) {
    assert.deepEqual(partial.facts[key], { value: "unknown", risky: true, origin: "missing", quote: "", source: "none", verified: false });
  }
  assert.equal(partial.tier, 2);

  const empty = run(makeEnterpriseCase(), { extract: null, registry: null });
  for (const key of FACT_KEYS) {
    assert.equal(empty.facts[key].value, "unknown");
    assert.equal(empty.facts[key].origin, "missing");
    assert.equal(empty.facts[key].risky, key !== "fixed_path");
  }
  assert.equal(empty.tier, 3);
  assert.equal(empty.shape.recommendation, "workflow");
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
    fixed_path: fact("unknown", false),
  });
  const a = run(makeEnterpriseCase(), { extract });
  assert.equal(a.tier, 3);
  assert.deepEqual(questionIds(a), ["fact:human_review", "fact:writes_to_systems", "fact:decides_about_people"]);
  for (const q of a.questions) assert.match(q.text, /다른 확인 항목과 함께/);
  assert.ok(!questionIds(a).includes("fact:fixed_path"), "fixed_path 는 등급과 무관하다");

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
  assert.deepEqual(c.models.map((m) => [m.id, m.label]), [["big", "큰 모델"], ["small", "작은 모델"]]);
  assertClose(c.models[0].perItemUsd, 0.01014, "big perItemUsd"); // (780×3 + 520×15) / 1e6
  assertClose(c.models[0].monthlyUsd, 30.42, "big monthlyUsd");
  assertClose(c.models[1].perItemUsd, 0.00338, "small perItemUsd"); // (780×1 + 520×5) / 1e6
  assertClose(c.models[1].monthlyUsd, 10.14, "small monthlyUsd");
  assert.equal(a.shape.recommendation, "workflow");
  assert.equal(c.chosenModelId, "big", "single_call 이 아니면 단가표의 첫 번째 모델");
  assertClose(c.monthlyAiKrw, 42588, "monthlyAiKrw"); // 30.42 × 1400
  assert.equal(c.savedHours, 300);
  assert.equal(c.reviewHours, 75);
  assert.equal(c.maintainHours, 2);
  assertClose(c.netSavingKrw, 6647412, "netSavingKrw"); // (300 − 75 − 2) × 30000 − 42588
  assertClose(c.paybackMonths, 480000 / 6647412, "paybackMonths"); // 16 × 30000 / 순절감액
  assertClose(a.priorityScore, 664.7412, "priorityScore (Tier 1)");
});

test("(f) 배치 가능하면 모델 비용이 50%", () => {
  const a = run(makeEnterpriseCase({ batchable: true }));
  assertClose(a.cost.models[0].perItemUsd, 0.01014, "건당 단가는 그대로");
  assertClose(a.cost.models[0].monthlyUsd, 15.21, "big monthlyUsd");
  assertClose(a.cost.models[1].monthlyUsd, 5.07, "small monthlyUsd");
  assertClose(a.cost.monthlyAiKrw, 21294, "monthlyAiKrw");
  assertClose(a.cost.netSavingKrw, 6668706, "netSavingKrw");
  assertClose(a.cost.paybackMonths, 480000 / 6668706, "paybackMonths");
});

test("(f) single_call 이면 가장 싼 모델, 아니면 첫 번째 모델", () => {
  const single = run(makeEnterpriseCase(), { extract: makeExtract({}, 2) });
  assert.equal(single.shape.recommendation, "single_call");
  assert.equal(single.cost.chosenModelId, "small");
  assertClose(single.cost.monthlyAiKrw, 14196, "monthlyAiKrw"); // 10.14 × 1400
  assertClose(single.cost.netSavingKrw, 6675804, "netSavingKrw");

  const reversed = { ...ASSUMPTIONS, pricing: [...ASSUMPTIONS.pricing].reverse() };
  const workflow = run(makeEnterpriseCase(), { assumptions: reversed });
  assert.equal(workflow.cost.chosenModelId, "small", "첫 번째 모델이 small 인 단가표");
  const singleReversed = run(makeEnterpriseCase(), { extract: makeExtract({}, 1), assumptions: reversed });
  assert.equal(singleReversed.cost.chosenModelId, "small");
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
  assertClose(a.cost.models[0].monthlyUsd, 21.294, "monthlyUsd");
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
  assert.equal(zero.priorityScore, 0);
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
  assert.ok(negative.priorityScore < 0);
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
  assert.deepEqual(noModels.cost.models, []);
  assert.equal(noModels.cost.chosenModelId, null);
  assert.equal(noModels.cost.monthlyAiKrw, 0);
  assertClose(noModels.cost.netSavingKrw, 6690000, "netSavingKrw");

  const brokenPrices = run(makeEnterpriseCase(), {
    assumptions: { ...ASSUMPTIONS, pricing: [{ id: "x", label: "X", inputPerM: "비쌈", outputPerM: -1 }] },
  });
  assertAllFinite(brokenPrices);
  assert.equal(brokenPrices.cost.models[0].monthlyUsd, 0);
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

// ───────── 가치와 구현 형태 ─────────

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

test("구현 형태: fixed_path 와 단계 수로 정한다", () => {
  const shape = (value, stepCount) => run(makeEnterpriseCase(), { extract: makeExtract({ fixed_path: fact(value) }, stepCount) }).shape;
  assert.equal(shape("yes", 2).recommendation, "single_call");
  assert.equal(shape("yes", 0).recommendation, "single_call");
  assert.equal(shape("yes", 3).recommendation, "workflow");
  assert.equal(shape("no", 2).recommendation, "agent");
  assert.equal(shape("no", 5).recommendation, "agent");
  assert.equal(shape("unknown", 2).recommendation, "workflow");
  assert.match(shape("yes", 3).reason, /3개/);
  assert.match(shape("unknown", 4).reason, /확인되지 않아/);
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

test("우선순위 점수: 순절감액(만 원) × 등급 계수", () => {
  const tier1 = run(makeEnterpriseCase());
  const tier2 = run(makeEnterpriseCase(), { extract: makeExtract({ customer_facing: fact("yes") }) });
  const tier3 = run(makeEnterpriseCase(), { extract: makeExtract({ decides_about_people: fact("yes") }) });
  assert.deepEqual([tier1.tier, tier2.tier, tier3.tier], [1, 2, 3]);
  assertClose(tier1.priorityScore, 664.7412 * 1, "Tier 1");
  assertClose(tier2.priorityScore, 664.7412 * 0.7, "Tier 2");
  assertClose(tier3.priorityScore, 664.7412 * 0.3, "Tier 3");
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
  ]);

  // 이용자 노출이어도 사람이 검토하면 검토 단계 조건은 붙지 않는다
  const reviewed = run(makeEnterpriseCase(), { extract: makeExtract({ customer_facing: fact("yes") }) });
  assert.ok(!reviewed.conditions.includes("이용자에게 나가기 전 사람 검토 단계 추가"));
});

test("소급 조치: 개인 계정 + 개인정보 yes 일 때만, 키가 잡히면 맨 앞에 폐기", () => {
  const four = [
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "해당 키 폐기 후 재발급",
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
    overrides: { facts: { personal_data: "no", unreleased_data: "no", customer_facing: "no", human_review: "yes", writes_to_systems: "no", decides_about_people: "no", fixed_path: "no" } },
  });
  assert.equal(manual.tier, 1);
  assert.equal(manual.shape.recommendation, "agent");
  for (const key of FACT_KEYS) assert.equal(manual.facts[key].origin, "reviewer");
});

test("(h) yes·no 가 아닌 수정 값은 무시하고, form 수정은 신청서 위에 덮어쓴다", () => {
  const ignored = run(makeCase(), { scan: SCAN_PERSONAL, overrides: { facts: { personal_data: "unknown", decides_about_people: undefined } } });
  assert.equal(ignored.facts.personal_data.origin, "scan");
  assert.equal(ignored.facts.decides_about_people.origin, "ai");

  const caseObj = makeEnterpriseCase();
  const base = run(caseObj);
  const changed = run(caseObj, { overrides: { form: { monthlyCount: 1500, batchable: true, accountType: undefined } } });
  assert.equal(changed.cost.savedHours, base.cost.savedHours / 2);
  assertClose(changed.cost.models[0].monthlyUsd, base.cost.models[0].monthlyUsd / 4, "건수 절반 × 배치 50%");
  assert.equal(changed.toolApproved, true, "undefined 로 온 수정 값은 신청서 값을 지우지 않는다");
});

test("소급 조치: 담당자가 계정 종류를 기업용으로 고쳐도 이미 보낸 데이터에 대한 조치는 남는다", () => {
  const base = run(makeCase(), { scan: SCAN_PERSONAL });
  assert.equal(base.retroactive.length, 5);
  const fixed = run(makeCase(), { scan: SCAN_PERSONAL, overrides: { form: { accountType: "enterprise" } } });
  assert.deepEqual(fixed.retroactive, [
    "프롬프트·스크립트에 적힌 키 즉시 폐기",
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "해당 키 폐기 후 재발급",
    "제공사의 데이터 보관·학습 사용 설정 확인",
  ]);
  assert.ok(!fixed.conditions.includes("기업용 계정으로 전환"));
  // 처음부터 기업용 계정으로 신청한 건에는 붙지 않는다.
  const enterprise = run(makeEnterpriseCase(), { scan: SCAN_PERSONAL });
  assert.deepEqual(enterprise.retroactive, ["프롬프트·스크립트에 적힌 키 즉시 폐기"]);
});
