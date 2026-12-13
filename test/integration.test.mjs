// 통합 테스트: 시드(seeds.js)와 검사기(scanner.js)·규칙 엔진(rules.js)·단가표(pricing.js)·서버 검증(steps.mjs)이 서로 맞는지 본다.
// 모델을 호출하지 않는다. 사실 추출 결과는 사람이 서술을 읽고 직접 쓴 모의 값이며,
// 인용문은 서버의 대조 함수(normalizeExtract)를 실제로 통과시켜 verified 를 계산한다.
// 기대값의 출처: docs/contract.md 2~4절, docs/expected.md.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

import { CASES, REGISTRY, APPROVED_TOOLS } from "../src/public/data/seeds.js";
import { scan } from "../src/shared/scanner.js";
import { FACT_KEYS, VERDICTS, evaluate } from "../src/shared/rules.js";
import { PRICING, DEFAULT_ASSUMPTIONS } from "../src/shared/pricing.js";
import { createHandler } from "../src/index.mjs";
import {
  LIMITS,
  validateCase,
  validateRegistryEntries,
  prepareTexts,
  normalizeExtract,
  normalizeRegistry,
} from "../src/server/steps.mjs";

// ───────── 도우미 ─────────

const KINDS = ["promote", "new"];
const ACCOUNT_TYPES = ["personal_key", "personal_subscription", "enterprise", "none"];
const SCOPES = ["personal", "team", "org"];
const FACT_VALUES = ["yes", "no", "unknown"];
const FACT_SOURCES = ["description", "prompt", "sample", "none"];
const STEP_MODES = ["auto", "human_review", "human_only"];
const OVERLAPS = ["duplicate", "partial", "none"];
const RECOMMENDATIONS = ["reuse", "merge", "new"];

const byId = (id) => {
  const found = CASES.find((c) => c.id === id);
  assert.ok(found, `시드에 ${id} 가 있어야 한다`);
  return found;
};

const fact = (value, quote = "", source = quote === "" ? "none" : "description") => ({ value, quote, source });
const step = (name, mode = "human_review") => ({ name, detail: `${name} 단계`, mode, reason: "모의 값" });

/**
 * 사람이 쓴 모의 추출 응답을 서버의 정규화·인용문 대조에 그대로 통과시킨다.
 * 인용문이 시드의 (가린) 원문에 없으면 verified 가 false 로 나오므로, 시드 문장이 바뀌면 여기서 드러난다.
 */
function mockExtract(caseObj, { summary, steps, facts }) {
  const texts = prepareTexts(validateCase(caseObj));
  const normalized = normalizeExtract({ summary, steps, facts }, texts.verify);
  return {
    ...normalized,
    meta: { step: "extract", model: "mock", inputTokens: 0, outputTokens: 0, latencyMs: 0, cached: false },
  };
}

function mockRegistry(recommendation, matches = []) {
  return {
    ...normalizeRegistry({ matches, recommendation }, REGISTRY.map((e) => e.id)),
    meta: { step: "registry", model: "mock", inputTokens: 0, outputTokens: 0, latencyMs: 0, cached: false },
  };
}

function assertAllVerified(extract, keys) {
  for (const key of keys) {
    assert.equal(extract.facts[key].verified, true, `${key} 의 인용문이 시드 원문에서 확인되어야 한다: "${extract.facts[key].quote}"`);
  }
}

const isPositive = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
const isNonEmptyString = (s) => typeof s === "string" && s.trim() !== "";

// ───────── 모의 추출 값(서술을 읽고 직접 작성) ─────────

const CASE_01_FACTS = {
  // 신청자는 "없다"고 썼다. 정규식 하한이 이 값을 "yes" 로 덮어써야 한다.
  personal_data: fact("no", "문의 본문에 개인정보는 없는 것으로 알고 있다."),
  unreleased_data: fact("unknown"),
  customer_facing: fact("yes", "답변 초안을 담당자가 확인한 뒤 발송한다."),
  human_review: fact("yes", "답변 초안을 담당자가 확인한 뒤 발송한다."),
  writes_to_systems: fact("no", "봇은 초안만 만들고 발송은 담당자가 문의 관리 도구에서 직접 하며"),
  decides_about_people: fact("no", "환불이나 계정 제재 같은 결정은 봇이 하지 않는다."),
  fixed_path: fact("yes", "처리 순서는 번역, 유형 분류, 답변 템플릿 선택, 일본어 초안 작성, 용어 확인으로 매번 같다."),
};
const CASE_01_STEPS = [step("문의 번역", "auto"), step("유형 분류", "auto"), step("템플릿 선택", "auto"), step("일본어 초안 작성"), step("용어 확인")];

const CASE_03_FACTS = {
  personal_data: fact("no", "입력은 누구나 볼 수 있는 공개 리뷰 본문뿐이고 작성자 닉네임은 내려받을 때 빼며, 미공개 사내 자료는 넣지 않는다."),
  unreleased_data: fact("no", "미공개 사내 자료는 넣지 않는다."),
  customer_facing: fact("no", "요약은 사내 주간 회의 자료로만 쓰고 이용자에게는 나가지 않는다."),
  human_review: fact("yes", "회의 전에 담당자가 요약을 읽고 원문 리뷰와 맞는지 확인한 뒤 공유한다."),
  writes_to_systems: fact("no", "봇은 요약 글만 만들 뿐 다른 시스템에 쓰거나 리뷰에 답글을 다는 일은 하지 않고"),
  decides_about_people: fact("no", "특정 이용자에 대한 판단이나 조치도 하지 않는다."),
  fixed_path: fact("yes", "처리 순서는 매주 같고 급하지 않아서 주말에 모아 한꺼번에 돌려도 된다."),
};

const CASE_07_FACTS = {
  personal_data: fact("no", "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다."),
  unreleased_data: fact("no", "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다."),
  customer_facing: fact("no", "사내 회의에서만 쓰고 이용자에게는 나가지 않는다."),
  human_review: fact("yes", "정리본은 담당자가 원문 링크와 대조해 확인한 뒤"),
  writes_to_systems: fact("no", "봇이 다른 시스템에 쓰거나 발송하는 일은 없고"),
  decides_about_people: fact("no", "특정 사람에 대한 결정도 하지 않는다."),
  fixed_path: fact("no", "어디를 몇 번 찾아봐야 하는지는 매번 다르다."),
};

const CASE_08_FACTS = {
  personal_data: fact("no", "이용자 개인정보는 없다."),
  unreleased_data: fact("yes", "변경 사항 목록에는 아직 공개하지 않은 업데이트 내용이 들어 있고"),
  customer_facing: fact("yes", "올린 공지는 이용자에게 그대로 보인다."),
  human_review: fact("yes", "초안은 공지 담당자가 읽고 고친 뒤 공지 관리 도구에 직접 올리며"),
  writes_to_systems: fact("no", "봇이 공지를 직접 게시하지는 않고"),
  decides_about_people: fact("no", "특정 사람에 대한 결정도 하지 않는다."),
  fixed_path: fact("yes", "중간에 따로 찾아보거나 갈라지는 단계가 없어 매번 같은 경로다."),
};

// ───────── 시드 형식 ─────────

test("시드: CASES 는 8건이고 id 는 case-01 ~ case-08", () => {
  assert.equal(CASES.length, 8);
  assert.deepEqual(
    CASES.map((c) => c.id),
    ["case-01", "case-02", "case-03", "case-04", "case-05", "case-06", "case-07", "case-08"],
  );
});

test("시드: 모든 건이 계약서 2.1절 형식(열거형 값 포함)이다", () => {
  const caseKeys = ["id", "title", "team", "applicant", "kind", "description", "form", "artifacts"];
  const formKeys = [
    "monthlyCount", "minutesPerItem", "reviewMinutesPerItem", "inputCharsPerItem", "outputCharsPerItem", "users",
    "tool", "accountType", "declaredPersonalData", "owner", "backupOwner", "desiredScope",
    "buildHours", "maintainHoursPerMonth", "batchable",
  ];
  for (const c of CASES) {
    const at = (field) => `${c.id}.${field}`;
    assert.deepEqual(Object.keys(c).sort(), [...caseKeys].sort(), `${c.id} 의 최상위 필드`);
    for (const key of ["title", "team", "applicant", "description"]) assert.ok(isNonEmptyString(c[key]), at(key));
    assert.ok(KINDS.includes(c.kind), at("kind"));

    assert.deepEqual(Object.keys(c.form).sort(), [...formKeys].sort(), `${c.id} 의 form 필드`);
    for (const key of ["monthlyCount", "minutesPerItem", "reviewMinutesPerItem", "inputCharsPerItem", "outputCharsPerItem", "users", "buildHours"]) {
      assert.ok(isPositive(c.form[key]), at(`form.${key}`));
    }
    assert.ok(typeof c.form.maintainHoursPerMonth === "number" && c.form.maintainHoursPerMonth >= 0, at("form.maintainHoursPerMonth"));
    assert.ok(Number.isInteger(c.form.monthlyCount) && Number.isInteger(c.form.users), at("form 건수·인원은 정수"));
    assert.ok(isNonEmptyString(c.form.tool), at("form.tool"));
    assert.ok(ACCOUNT_TYPES.includes(c.form.accountType), at("form.accountType"));
    assert.equal(typeof c.form.declaredPersonalData, "boolean", at("form.declaredPersonalData"));
    assert.ok(isNonEmptyString(c.form.owner), at("form.owner"));
    assert.equal(typeof c.form.backupOwner, "string", at("form.backupOwner"));
    assert.ok(SCOPES.includes(c.form.desiredScope), at("form.desiredScope"));
    assert.equal(typeof c.form.batchable, "boolean", at("form.batchable"));

    if (c.artifacts !== null) {
      assert.deepEqual(Object.keys(c.artifacts).sort(), ["prompt", "sample"], at("artifacts"));
      assert.ok(isNonEmptyString(c.artifacts.prompt), at("artifacts.prompt"));
      assert.ok(isNonEmptyString(c.artifacts.sample), at("artifacts.sample"));
    }
  }
});

test("시드: 서버 입력 상한 안에 있고 서버 검증(validateCase)을 통과한다", () => {
  for (const c of CASES) {
    assert.ok(c.description.length <= LIMITS.description, `${c.id} description 길이`);
    assert.ok((c.artifacts?.prompt ?? "").length <= LIMITS.prompt, `${c.id} prompt 길이`);
    assert.ok((c.artifacts?.sample ?? "").length <= LIMITS.sample, `${c.id} sample 길이`);
    const validated = validateCase(c);
    // 열거형이 서버에서 다른 값으로 바뀌지 않아야 한다(바뀌면 시드 값이 열거형 밖이라는 뜻).
    assert.equal(validated.kind, c.kind, `${c.id} kind`);
    assert.equal(validated.form.accountType, c.form.accountType, `${c.id} accountType`);
    assert.equal(validated.form.desiredScope, c.form.desiredScope, `${c.id} desiredScope`);
  }
});

test("시드: 합성 자료 규칙 — 이메일은 example.com, 키는 DEMO_KEY_ 형식만", () => {
  const texts = [];
  for (const c of CASES) texts.push(c.description, c.artifacts?.prompt ?? "", c.artifacts?.sample ?? "", JSON.stringify(c.form));
  for (const e of REGISTRY) texts.push(JSON.stringify(e));
  const all = texts.join("\n");
  const emails = all.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
  assert.ok(emails.length >= 1, "시연용 이메일이 한 건은 있어야 한다");
  for (const email of emails) assert.ok(email.endsWith("@example.com"), "example.com 이 아닌 이메일이 있다");
  // 실제 형식의 키 접두어(패턴은 문자열 결합으로 만든다)
  const realKeyPattern = new RegExp(["s" + "k-[A-Za-z0-9_-]{20,}", "AK" + "IA[0-9A-Z]{16}", "AI" + "za[0-9A-Za-z_-]{30,}"].join("|"));
  assert.equal(realKeyPattern.test(all), false, "실제 형식의 키가 시드에 있으면 안 된다");
});

test("시드: 결정적 검사는 case-01 에서만 탐지하고 나머지 7건은 0건", () => {
  for (const c of CASES) {
    const result = scan(c);
    if (c.id === "case-01") continue;
    assert.deepEqual(result.findings, [], `${c.id} 탐지 0건`);
    assert.equal(result.hasSecret, false);
    assert.equal(result.hasPersonalData, false);
    assert.equal(result.mismatch, false);
    if (c.artifacts === null) {
      assert.equal(result.masked.prompt, "");
      assert.equal(result.masked.sample, "");
    }
  }
});

test("대장: REGISTRY 는 6건이고 계약서 2.5절 형식이다", () => {
  assert.equal(REGISTRY.length, 6);
  assert.deepEqual(REGISTRY.map((e) => e.id), ["reg-01", "reg-02", "reg-03", "reg-04", "reg-05", "reg-06"]);
  const keys = ["id", "name", "team", "owner", "tool", "accountType", "tier", "scope", "description", "steps"];
  for (const e of REGISTRY) {
    assert.deepEqual(Object.keys(e).sort(), [...keys].sort(), `${e.id} 의 필드`);
    for (const key of ["name", "team", "owner", "tool", "description"]) assert.ok(isNonEmptyString(e[key]), `${e.id}.${key}`);
    assert.ok(ACCOUNT_TYPES.includes(e.accountType), `${e.id}.accountType`);
    assert.ok([1, 2, 3].includes(e.tier), `${e.id}.tier`);
    assert.ok(SCOPES.includes(e.scope), `${e.id}.scope`);
    assert.ok(Array.isArray(e.steps) && e.steps.length >= 1 && e.steps.every(isNonEmptyString), `${e.id}.steps`);
  }
  // 서버 검증을 통과하고(12건 이하, id 형식) 한 건도 빠지지 않는다.
  assert.ok(REGISTRY.length <= LIMITS.registry);
  assert.equal(validateRegistryEntries(REGISTRY).length, 6);
});

test("승인 도구: 시드의 APPROVED_TOOLS 가 pricing 의 approvedTools 와 같다", () => {
  assert.deepEqual(APPROVED_TOOLS, DEFAULT_ASSUMPTIONS.approvedTools);
  assert.deepEqual(APPROVED_TOOLS, ["Claude 기업용", "사내 AI 포털"]);
  // 대장의 도구는 모두 승인 목록에 있어야 한다(이미 등록된 봇이므로).
  for (const e of REGISTRY) assert.ok(APPROVED_TOOLS.includes(e.tool), `${e.id} 의 도구 "${e.tool}"`);
});

test("가정값: usdKrw, tokensPerChar, 단가가 0 이 아닌 양수다", () => {
  assert.ok(isPositive(DEFAULT_ASSUMPTIONS.usdKrw), "usdKrw");
  assert.ok(isPositive(DEFAULT_ASSUMPTIONS.tokensPerChar), "tokensPerChar");
  assert.ok(isPositive(DEFAULT_ASSUMPTIONS.hourlyKrw), "hourlyKrw");
  assert.ok(isPositive(DEFAULT_ASSUMPTIONS.safetyFactor), "safetyFactor");
  assert.equal(DEFAULT_ASSUMPTIONS.pricing, PRICING);
  assert.ok(PRICING.length >= 2, "모델이 2개 이상이어야 '가장 싼 모델' 선택이 의미가 있다");
  for (const model of PRICING) {
    assert.ok(isNonEmptyString(model.id) && isNonEmptyString(model.label), "모델 id·label");
    assert.ok(isPositive(model.inputPerM), `${model.id} inputPerM`);
    assert.ok(isPositive(model.outputPerM), `${model.id} outputPerM`);
    assert.match(model.source, /^https:\/\//, `${model.id} source`);
    assert.match(model.checkedAt, /^\d{4}-\d{2}-\d{2}$/, `${model.id} checkedAt`);
  }
  // 첫 번째 모델(기본 선택)이 가장 싼 모델과 달라야 single_call 대조가 화면에서 보인다.
  const cheapest = [...PRICING].sort((a, b) => a.inputPerM + a.outputPerM - (b.inputPerM + b.outputPerM))[0];
  assert.notEqual(cheapest.id, PRICING[0].id);
});

test("모든 건: AI 결과가 없어도(extract·registry null) 규칙 계산이 깨지지 않는다", () => {
  const keys = ["facts", "toolApproved", "tier", "tierReasons", "questions", "retroactive", "conditions", "cost", "value", "shape", "suggestedVerdict", "verdictReason", "priorityScore"];
  for (const c of CASES) {
    const a = evaluate(c, scan(c), null, null);
    assert.deepEqual(Object.keys(a).sort(), [...keys].sort(), `${c.id} Assessment 필드`);
    assert.ok([1, 2, 3].includes(a.tier), `${c.id} tier`);
    assert.ok(Object.hasOwn(VERDICTS, a.suggestedVerdict), `${c.id} suggestedVerdict`);
    assert.deepEqual(Object.keys(a.facts), FACT_KEYS);
    assert.ok(Number.isFinite(a.cost.netSavingKrw) && Number.isFinite(a.priorityScore), `${c.id} 금액`);
    assert.ok(a.cost.monthlyAiKrw > 0, `${c.id} 월 AI 비용은 0 보다 커야 한다`);
    assert.ok(a.cost.inputTokens > 0 && a.cost.outputTokens > 0, `${c.id} 토큰 추정`);
    assert.ok(a.tierReasons.length >= 1, `${c.id} 등급 사유`);
  }
});

// ───────── case-01 ─────────

test("case-01: 샘플 12번째 줄 이메일과 프롬프트의 키를 잡고 신고와 불일치", () => {
  const c = byId("case-01");
  const result = scan(c);
  assert.equal(c.form.declaredPersonalData, false);
  assert.equal(result.findings.length, 2, "탐지는 정확히 2건이어야 한다");

  const email = result.findings.find((f) => f.type === "email");
  assert.deepEqual(email, { type: "email", source: "sample", line: 12, preview: "sa***@example.com" });
  const secret = result.findings.find((f) => f.type === "secret");
  assert.equal(secret.source, "prompt");
  assert.equal(secret.line, 2);
  assert.equal(secret.preview, "DE***");

  assert.equal(result.hasSecret, true);
  assert.equal(result.hasPersonalData, true);
  assert.equal(result.mismatch, true);

  // 가린 텍스트에는 원문 값이 남지 않고 줄 수가 유지된다.
  assert.ok(!result.masked.sample.includes("@example.com"));
  assert.ok(!/DEMO_KEY_[A-Za-z0-9]{8,}/.test(result.masked.prompt));
  assert.ok(result.masked.sample.split("\n")[11].includes("[가림:이메일]"));
  assert.ok(result.masked.prompt.split("\n")[1].includes("[가림:키]"));
  assert.equal(result.masked.sample.split("\n").length, c.artifacts.sample.split("\n").length);
});

test("case-01: 모의 extract 로 Tier 3, 키 폐기 포함 소급 조치, backupOwner 질문", () => {
  const c = byId("case-01");
  const scanResult = scan(c);
  const extract = mockExtract(c, { summary: "일본어 문의를 번역·분류하고 답변 초안을 쓴다.", steps: CASE_01_STEPS, facts: CASE_01_FACTS });
  assertAllVerified(extract, ["personal_data", "customer_facing", "human_review", "writes_to_systems", "decides_about_people", "fixed_path"]);
  const registry = mockRegistry("merge", [{ registryId: "reg-01", overlap: "partial", overlappingSteps: ["문의 번역", "용어 확인"], reason: "번역과 용어집 확인 단계가 같다." }]);

  const a = evaluate(c, scanResult, extract, registry, {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS });

  // 정규식 하한: AI 가 no 라고 했어도 yes, 출처는 정규식
  assert.equal(a.facts.personal_data.value, "yes");
  assert.equal(a.facts.personal_data.origin, "scan");
  assert.equal(a.facts.personal_data.risky, true);
  assert.equal(a.tier, 3);
  assert.equal(a.toolApproved, false);
  assert.ok(a.tierReasons.some((r) => r.includes("개인정보") && r.includes("개인 API 키")), "등급 사유에 개인정보 + 개인 키");

  assert.deepEqual(a.retroactive, [
    "프롬프트·스크립트에 적힌 키 즉시 폐기",
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "해당 키 폐기 후 재발급",
    "제공사의 데이터 보관·학습 사용 설정 확인",
    "기업용 계정 전환 전까지 사용 중지",
  ]);

  // 되묻기: 대체 담당자만. unreleased_data 는 모름이지만 등급을 바꾸지 못하므로 묻지 않는다.
  assert.deepEqual(a.questions.map((q) => q.id), ["form:backupOwner"]);
  assert.equal(a.questions[0].kind, "form");
  assert.equal(a.questions[0].key, "backupOwner");

  // docs/expected.md 의 조건 6개(사람 검토가 있으므로 "사람 검토 단계 추가"는 없다)
  assert.deepEqual(a.conditions, [
    "기업용 계정으로 전환",
    "대체 담당자 지정",
    "입력 전 개인정보 가리기 적용",
    "개인정보 처리위탁·국외이전 해당 여부 확인",
    "겹치는 단계의 통합 협의",
    "월 비용 상한과 비용 부담 부서 지정",
  ]);

  assert.equal(a.suggestedVerdict, "conditional");
  assert.equal(a.value.level, "high");
  assert.equal(a.shape.recommendation, "workflow");
  assert.equal(a.cost.savedHours, 300);
  assert.equal(a.cost.reviewHours, 75);
  assert.equal(a.cost.maintainHours, 2);
  assert.equal(a.cost.chosenModelId, PRICING[0].id);
  // 순절감액 = 223시간 × 30,000원 − 월 AI 비용
  assert.ok(Math.abs(a.cost.netSavingKrw - (6_690_000 - a.cost.monthlyAiKrw)) < 1e-6);
  assert.ok(a.cost.monthlyAiKrw > 0 && a.cost.monthlyAiKrw < 669_000, "AI 비용은 절감액의 10% 미만이어야 판정이 뒤집히지 않는다");
  assert.ok(a.cost.paybackMonths > 0 && a.cost.paybackMonths < 1);
});

test("case-01: 담당자가 계정을 enterprise, 도구를 Claude 기업용으로 고치면 Tier 2", () => {
  const c = byId("case-01");
  const scanResult = scan(c);
  const extract = mockExtract(c, { summary: "일본어 문의를 번역·분류하고 답변 초안을 쓴다.", steps: CASE_01_STEPS, facts: CASE_01_FACTS });
  const before = JSON.stringify(c);

  const fixed = evaluate(c, scanResult, extract, null, { form: { accountType: "enterprise", tool: "Claude 기업용" } });
  assert.equal(fixed.tier, 2);
  assert.equal(fixed.toolApproved, true);
  assert.equal(fixed.facts.personal_data.value, "yes", "개인정보는 여전히 예(정규식 하한)");
  // 개인 계정이 아니게 됐으므로 개인 계정 소급 조치 4개는 빠지고, 프롬프트에 적힌 키 폐기만 남는다.
  assert.deepEqual(fixed.retroactive, [
    "프롬프트·스크립트에 적힌 키 즉시 폐기",
    "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
    "해당 키 폐기 후 재발급",
    "제공사의 데이터 보관·학습 사용 설정 확인",
  ]);
  assert.ok(!fixed.conditions.includes("기업용 계정으로 전환"));
  assert.equal(fixed.suggestedVerdict, "conditional", "Tier 2 + 가치 high → 조건부 승격");

  // docs/expected.md: 계정 종류만 고치면 Tier 2 이지만 도구는 승인 목록에 없다.
  const accountOnly = evaluate(c, scanResult, extract, null, { form: { accountType: "enterprise" } });
  assert.equal(accountOnly.tier, 2);
  assert.equal(accountOnly.toolApproved, false);

  // 대체 담당자를 채우면 질문이 사라진다.
  const withBackup = evaluate(c, scanResult, extract, null, { form: { backupOwner: "B" } });
  assert.deepEqual(withBackup.questions, []);
  assert.equal(JSON.stringify(c), before, "시드 객체를 바꾸지 않는다");
});

test("case-01: 핸들러를 거쳐도 모델에는 가린 텍스트만 가고, 가린 자리의 인용도 검증된다", async () => {
  const c = byId("case-01");
  const maskedLine = scan(c).masked.sample.split("\n")[11];
  let seen = null;
  const handler = createHandler({
    callTool: async (request) => {
      seen = request;
      return {
        input: {
          summary: "일본어 문의 답변 초안 작성",
          steps: CASE_01_STEPS,
          facts: { ...CASE_01_FACTS, personal_data: { value: "yes", quote: maskedLine, source: "sample" } },
        },
        meta: { step: request.step, model: request.model, inputTokens: 10, outputTokens: 10, latencyMs: 1, cached: false },
      };
    },
  });
  const res = await handler({
    version: "2.0",
    rawPath: "/api/extract",
    requestContext: { http: { method: "POST", path: "/api/extract" } },
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ case: c }),
    isBase64Encoded: false,
  });
  assert.equal(res.statusCode, 200);
  assert.ok(seen, "모의 모델이 호출되어야 한다");
  const sentText = `${seen.system}\n${seen.user}`;
  assert.ok(!sentText.includes("@example.com"), "이메일 원문이 모델로 가면 안 된다");
  assert.ok(!/DEMO_KEY_[A-Za-z0-9]{8,}/.test(sentText), "키 원문이 모델로 가면 안 된다");
  assert.ok(sentText.includes("[가림:이메일]") && sentText.includes("[가림:키]"));

  const body = JSON.parse(res.body);
  assert.deepEqual(Object.keys(body.facts), FACT_KEYS);
  assert.deepEqual(body.facts.personal_data, { value: "yes", quote: maskedLine, source: "sample", verified: true });
  assert.equal(body.meta.step, "extract");
});

// ───────── case-03, case-07, case-08 ─────────

test("case-03: 모의 extract 로 Tier 1, 팀 승격", () => {
  const c = byId("case-03");
  const scanResult = scan(c);
  const extract = mockExtract(c, {
    summary: "공개 스토어 리뷰를 태그하고 주간 요약을 만든다.",
    steps: [step("리뷰 주제 태그", "auto"), step("감정 태그", "auto"), step("주간 요약 작성")],
    facts: CASE_03_FACTS,
  });
  assertAllVerified(extract, FACT_KEYS);

  const a = evaluate(c, scanResult, extract, mockRegistry("new"), {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS });
  assert.equal(a.tier, 1);
  assert.equal(a.toolApproved, true);
  for (const key of FACT_KEYS) assert.equal(a.facts[key].origin, "ai", `${key} 는 AI 값 그대로`);
  assert.deepEqual(a.questions, []);
  assert.deepEqual(a.retroactive, []);
  assert.deepEqual(a.conditions, ["월 비용 상한과 비용 부담 부서 지정"]);
  assert.equal(a.suggestedVerdict, "promote");
  assert.equal(a.value.level, "mid");
  assert.equal(a.shape.recommendation, "workflow");
  // 절감 40시간 − 검수 8시간 − 유지 1시간 = 31시간 × 30,000원 − AI 비용
  assert.ok(Math.abs(a.cost.savedHours - 40) < 1e-9 && Math.abs(a.cost.reviewHours - 8) < 1e-9);
  assert.ok(Math.abs(a.cost.netSavingKrw - (930_000 - a.cost.monthlyAiKrw)) < 1e-6);
  // 배치 가능: 모델 월 비용이 건당 비용 × 건수의 절반
  const first = a.cost.models[0];
  assert.ok(Math.abs(first.monthlyUsd - first.perItemUsd * c.form.monthlyCount * 0.5) < 1e-12);

  // 인용이 하나라도 검증되지 않으면(안전한 방향 값) 모름이 되어 Tier 1 이 유지되지 않는다.
  const broken = mockExtract(c, {
    summary: "공개 스토어 리뷰 요약",
    steps: [step("태그"), step("요약"), step("확인")],
    facts: { ...CASE_03_FACTS, customer_facing: fact("no", "원문에 없는 지어낸 문장입니다.") },
  });
  assert.equal(broken.facts.customer_facing.verified, false);
  const b = evaluate(c, scanResult, broken, mockRegistry("new"));
  assert.equal(b.facts.customer_facing.origin, "ai_unverified");
  assert.equal(b.tier, 2);
  assert.deepEqual(b.questions.map((q) => q.id), ["fact:customer_facing"]);
});

test("case-07: 가치 low, 순절감액 음수라 반려", () => {
  const c = byId("case-07");
  const scanResult = scan(c);

  // 가치 등급과 순절감액은 신청서 값만으로 정해진다(AI 결과가 없어도 같다).
  const bare = evaluate(c, scanResult, null, null);
  assert.equal(bare.value.level, "low");
  assert.ok(bare.cost.netSavingKrw < 0);
  assert.equal(bare.cost.paybackMonths, null);

  const extract = mockExtract(c, {
    summary: "경쟁 서비스의 공지와 업데이트 내역을 조사해 정리한다.",
    steps: [step("공지 위치 탐색", "auto"), step("업데이트 내역 수집", "auto"), step("한 장 정리"), step("원문 대조")],
    facts: CASE_07_FACTS,
  });
  assertAllVerified(extract, FACT_KEYS);
  const a = evaluate(c, scanResult, extract, mockRegistry("new"));
  assert.equal(a.tier, 1, "공개 정보뿐이라 보안 등급은 Tier 1");
  assert.equal(a.value.level, "low");
  assert.equal(a.shape.recommendation, "agent");
  assert.ok(a.cost.netSavingKrw < 0, "절감 4시간 − 검수 약 1.3시간 − 유지 3시간 < 0");
  assert.equal(a.cost.paybackMonths, null);
  assert.equal(a.suggestedVerdict, "reject");
  assert.ok(a.priorityScore < 0);
});

test("case-08: fixed_path 가 yes 이고 AI가 맡는 단계가 2개 이하면 single_call 과 가장 싼 모델", () => {
  const c = byId("case-08");
  const scanResult = scan(c);
  const cheapest = [...PRICING].sort((x, y) => x.inputPerM + x.outputPerM - (y.inputPerM + y.outputPerM))[0];

  const twoSteps = mockExtract(c, {
    summary: "변경 사항 목록을 받아 양식에 맞춘 공지 초안을 쓴다.",
    steps: [step("공지 초안 작성"), step("담당자 검토·게시", "human_only")],
    facts: CASE_08_FACTS,
  });
  assertAllVerified(twoSteps, FACT_KEYS);
  const a = evaluate(c, scanResult, twoSteps, mockRegistry("new"));
  assert.equal(a.shape.recommendation, "single_call");
  assert.equal(a.cost.chosenModelId, cheapest.id);
  assert.equal(a.tier, 2, "미공개 업데이트 내용 + 이용자 노출");
  assert.equal(a.toolApproved, true);
  assert.equal(a.value.level, "mid");
  assert.equal(a.suggestedVerdict, "pilot");
  assert.ok(!a.conditions.includes("이용자에게 나가기 전 사람 검토 단계 추가"), "사람 검토가 있으므로 붙지 않는다");

  // AI가 맡는 단계가 3개 이상이면 같은 건이라도 workflow 와 첫 번째 모델이 된다.
  // (사람 전담 단계는 세지 않는다. 그래서 단계가 3~7개인 실제 AI 경로에서도 single_call 이 나올 수 있다.)
  const threeSteps = mockExtract(c, {
    summary: "변경 사항 목록을 받아 양식에 맞춘 공지 초안을 쓴다.",
    steps: [step("변경 사항 읽기", "auto"), step("공지 초안 작성"), step("금칙어 확인", "auto"), step("담당자 검토·게시", "human_only")],
    facts: CASE_08_FACTS,
  });
  const b = evaluate(c, scanResult, threeSteps, mockRegistry("new"));
  assert.equal(b.shape.recommendation, "workflow");
  assert.equal(b.cost.chosenModelId, PRICING[0].id);
  assert.ok(b.cost.monthlyAiKrw > a.cost.monthlyAiKrw, "싼 모델을 고른 쪽의 AI 비용이 더 작다");
});

// ───────── 사전 계산 캐시(있을 때만) ─────────

const CACHE_URL = new URL("../src/public/data/cache.js", import.meta.url);
const hasCache = existsSync(fileURLToPath(CACHE_URL));

test("캐시: cache.js 가 있으면 8건 모두 계약서 형식이고 원문 값이 새지 않는다", { skip: hasCache ? false : "cache.js 가 아직 없다(scripts/build-cache.mjs 로 만든다)" }, async () => {
  const { CACHE } = await import(pathToFileURL(fileURLToPath(CACHE_URL)).href);
  assert.deepEqual(Object.keys(CACHE), CASES.map((c) => c.id));
  const registryIds = new Set(REGISTRY.map((e) => e.id));

  for (const c of CASES) {
    const entry = CACHE[c.id];
    const at = (field) => `${c.id}.${field}`;
    assert.match(entry.generatedAt, /^\d{4}-\d{2}-\d{2}T/, at("generatedAt"));

    // 사실 추출(2.4절)
    const { extract, registry, documents } = entry;
    assert.ok(isNonEmptyString(extract.summary), at("extract.summary"));
    assert.ok(extract.steps.length >= 1 && extract.steps.length <= 7, at("extract.steps 개수"));
    for (const s of extract.steps) {
      assert.ok(isNonEmptyString(s.name), at("steps.name"));
      assert.ok(STEP_MODES.includes(s.mode), at("steps.mode"));
    }
    assert.deepEqual(Object.keys(extract.facts), FACT_KEYS, at("facts 키"));
    const masked = scan(c).masked;
    for (const key of FACT_KEYS) {
      const f = extract.facts[key];
      assert.ok(FACT_VALUES.includes(f.value), at(`facts.${key}.value`));
      assert.ok(FACT_SOURCES.includes(f.source), at(`facts.${key}.source`));
      assert.equal(typeof f.verified, "boolean", at(`facts.${key}.verified`));
      // verified 가 true 인 인용문은 지금의 시드(가린 텍스트)에도 실제로 있어야 한다. 시드가 바뀌면 캐시를 다시 만들어야 한다.
      if (f.verified) {
        const haystack = masked[f.source].replace(/\s+/g, " ");
        assert.ok(haystack.includes(f.quote.normalize("NFC").replace(/\s+/g, " ").trim()), at(`facts.${key}.quote 가 원문에 없다`));
      }
    }
    assert.equal(extract.meta.step, "extract");
    assert.equal(extract.meta.cached, true, at("extract.meta.cached"));
    assert.ok(extract.meta.inputTokens > 0 && extract.meta.outputTokens > 0, at("extract 토큰"));

    // 대장 대조(2.5절)
    assert.ok(RECOMMENDATIONS.includes(registry.recommendation), at("registry.recommendation"));
    for (const m of registry.matches) {
      assert.ok(registryIds.has(m.registryId), at(`registry.matches.${m.registryId}`));
      assert.ok(OVERLAPS.includes(m.overlap), at("registry.matches.overlap"));
      assert.ok(Array.isArray(m.overlappingSteps), at("registry.matches.overlappingSteps"));
    }
    assert.equal(registry.meta.step, "registry");
    assert.equal(registry.meta.cached, true, at("registry.meta.cached"));

    // 문서 초안(2.6절)
    assert.ok(isNonEmptyString(documents.summary), at("documents.summary"));
    assert.ok(isNonEmptyString(documents.pilot.goal) && isNonEmptyString(documents.pilot.scope), at("documents.pilot"));
    assert.ok(Number.isInteger(documents.pilot.weeks) && documents.pilot.weeks >= 1, at("documents.pilot.weeks"));
    assert.ok(Array.isArray(documents.pilot.metrics) && Array.isArray(documents.pilot.stopConditions), at("documents.pilot 목록"));
    assert.ok(documents.mergeProposal === null || isNonEmptyString(documents.mergeProposal), at("documents.mergeProposal"));
    const hasOverlap = registry.matches.some((m) => m.overlap !== "none");
    if (!hasOverlap) assert.equal(documents.mergeProposal, null, at("겹침이 없으면 mergeProposal 은 null"));
    assert.equal(documents.meta.step, "documents");
    assert.equal(documents.meta.cached, true, at("documents.meta.cached"));

    // 캐시 값으로 규칙 계산이 된다.
    const a = evaluate(c, scan(c), extract, registry, {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS });
    assert.ok([1, 2, 3].includes(a.tier) && Object.hasOwn(VERDICTS, a.suggestedVerdict), at("evaluate"));
  }

  // 캐시 파일 어디에도 가려야 할 원문 값이 없어야 한다.
  const serialized = JSON.stringify(CACHE);
  assert.ok(!/[A-Za-z0-9._%+-]+@example\.com/.test(serialized), "캐시에 이메일 원문이 있다");
  assert.ok(!/DEMO_KEY_[A-Za-z0-9]{8,}/.test(serialized), "캐시에 키 원문이 있다");
});

test("캐시: case-01 의 사전 계산 결과로도 Tier 3 이 나온다(시연의 중심 장면)", { skip: hasCache ? false : "cache.js 가 아직 없다" }, async () => {
  const { CACHE } = await import(pathToFileURL(fileURLToPath(CACHE_URL)).href);
  const c = byId("case-01");
  const a = evaluate(c, scan(c), CACHE["case-01"].extract, CACHE["case-01"].registry, {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS });
  assert.equal(a.tier, 3);
  assert.equal(a.facts.personal_data.origin, "scan");
  assert.equal(a.retroactive[0], "프롬프트·스크립트에 적힌 키 즉시 폐기");
  assert.ok(a.questions.some((q) => q.id === "form:backupOwner"));
});
