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
import { FACT_KEYS, VERDICTS, DEPARTMENTS, evaluate } from "../src/shared/rules.js";
import { PRICING, DEFAULT_ASSUMPTIONS } from "../src/shared/pricing.js";
import { createHandler } from "../src/index.mjs";
import {
  LIMITS,
  validateCase,
  validateRegistryEntries,
  prepareTexts,
  normalizeExtract,
  normalizeRegistry,
  applyVerification,
} from "../src/server/steps.mjs";
import { emptyReview, isValidResult, setDepartmentReply, setDepartmentReplyNote, departmentGate, REPLY_LABELS } from "../src/public/logic.js";

// ───────── 도우미 ─────────

const KINDS = ["promote", "new"];
const ACCOUNT_TYPES = ["personal_key", "personal_subscription", "enterprise", "none"];
const SCOPES = ["personal", "team", "dept", "org"];
const FACT_VALUES = ["yes", "no", "unknown"];
const FACT_SOURCES = ["description", "prompt", "sample", "none"];
const STEP_MODES = ["auto", "human_review", "human_only"];
const OVERLAPS = ["duplicate", "partial", "none"];
const RECOMMENDATIONS = ["reuse", "merge", "new"];
// 문서 요청서의 부서 id(서버 steps.mjs 의 검증 규칙과 같다)
const DEPARTMENT_ID = /^(?:security|privacy|platform|cs_policy|finance|owner:[A-Za-z0-9_-]{1,60})$/;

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
};
const CASE_01_STEPS = [step("문의 번역", "auto"), step("유형 분류", "auto"), step("템플릿 선택", "auto"), step("일본어 초안 작성"), step("용어 확인")];

const CASE_03_FACTS = {
  personal_data: fact("no", "입력은 누구나 볼 수 있는 공개 리뷰 본문뿐이고 작성자 닉네임은 내려받을 때 빼며, 미공개 사내 자료는 넣지 않는다."),
  unreleased_data: fact("no", "미공개 사내 자료는 넣지 않는다."),
  customer_facing: fact("no", "요약은 사내 주간 회의 자료로만 쓰고 이용자에게는 나가지 않는다."),
  human_review: fact("yes", "회의 전에 담당자가 요약을 읽고 원문 리뷰와 맞는지 확인한 뒤 공유한다."),
  writes_to_systems: fact("no", "봇은 요약 글만 만들 뿐 다른 시스템에 쓰거나 리뷰에 답글을 다는 일은 하지 않고"),
  decides_about_people: fact("no", "특정 이용자에 대한 판단이나 조치도 하지 않는다."),
};

const CASE_07_FACTS = {
  personal_data: fact("no", "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다."),
  unreleased_data: fact("no", "입력은 누구나 볼 수 있는 공개 웹 페이지뿐이고 사내 미공개 자료나 이용자 개인정보는 넣지 않는다."),
  customer_facing: fact("no", "사내 회의에서만 쓰고 이용자에게는 나가지 않는다."),
  human_review: fact("yes", "정리본은 담당자가 원문 링크와 대조해 확인한 뒤"),
  writes_to_systems: fact("no", "봇이 다른 시스템에 쓰거나 발송하는 일은 없고"),
  decides_about_people: fact("no", "특정 사람에 대한 결정도 하지 않는다."),
};

const CASE_08_FACTS = {
  personal_data: fact("no", "이용자 개인정보는 없다."),
  unreleased_data: fact("yes", "변경 사항 목록에는 아직 공개하지 않은 업데이트 내용이 들어 있고"),
  customer_facing: fact("yes", "올린 공지는 이용자에게 그대로 보인다."),
  human_review: fact("yes", "초안은 공지 담당자가 읽고 고친 뒤 공지 관리 도구에 직접 올리며"),
  writes_to_systems: fact("no", "봇이 공지를 직접 게시하지는 않고"),
  decides_about_people: fact("no", "특정 사람에 대한 결정도 하지 않는다."),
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

test("시드: 결정적 검사는 case-01(키·개인정보)과 case-05(사내 인프라 정보)에서만 탐지하고 나머지 6건은 0건", () => {
  for (const c of CASES) {
    const result = scan(c);
    assert.equal(result.hasSensitiveId, false, `${c.id} 주민등록번호·카드번호 형식은 시드에 없다`);
    if (c.id === "case-01") {
      assert.equal(result.hasSecret, true);
      assert.equal(result.hasPersonalData, true);
      assert.equal(result.hasInternalInfo, false);
      continue;
    }
    if (c.id === "case-05") {
      assert.deepEqual(result.findings.map((f) => [f.type, f.source]), Array(4).fill(["internal", "sample"]), "case-05 는 샘플의 사내 인프라 정보 4건");
      assert.equal(result.hasInternalInfo, true);
      assert.equal(result.hasSecret, false);
      assert.equal(result.hasPersonalData, false);
      assert.equal(result.mismatch, false);
      continue;
    }
    assert.deepEqual(result.findings, [], `${c.id} 탐지 0건`);
    assert.equal(result.hasSecret, false);
    assert.equal(result.hasPersonalData, false);
    assert.equal(result.hasInternalInfo, false);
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
  assert.ok(PRICING.length >= 1, "비용은 단가표의 첫 번째 모델로 계산하므로 한 개 이상 있어야 한다");
  for (const model of PRICING) {
    assert.ok(isNonEmptyString(model.id) && isNonEmptyString(model.label), "모델 id·label");
    assert.ok(isPositive(model.inputPerM), `${model.id} inputPerM`);
    assert.ok(isPositive(model.outputPerM), `${model.id} outputPerM`);
    assert.match(model.source, /^https:\/\//, `${model.id} source`);
    assert.match(model.checkedAt, /^\d{4}-\d{2}-\d{2}$/, `${model.id} checkedAt`);
  }
});

test("모든 건: AI 결과가 없어도(extract·registry null) 규칙 계산이 깨지지 않는다", () => {
  const keys = ["facts", "toolApproved", "tier", "tierReasons", "questions", "retroactive", "conditions", "cost", "value", "departments", "suggestedVerdict", "verdictReason"];
  for (const c of CASES) {
    const a = evaluate(c, scan(c), null, null);
    assert.deepEqual(Object.keys(a).sort(), [...keys].sort(), `${c.id} Assessment 필드`);
    assert.ok([1, 2, 3].includes(a.tier), `${c.id} tier`);
    assert.ok(Object.hasOwn(VERDICTS, a.suggestedVerdict), `${c.id} suggestedVerdict`);
    assert.deepEqual(Object.keys(a.facts), FACT_KEYS);
    // 모든 사실이 모름이라 위험한 쪽으로 계산되므로 개인정보·플랫폼·CS정책 부서는 늘 부른다.
    for (const id of ["privacy", "platform", "cs_policy"]) assert.ok(a.departments.some((d) => d.id === id), `${c.id} ${id}`);
    assert.equal(a.cost.modelLabel, PRICING[0].label, `${c.id} 계산 모델`);
    assert.ok(Number.isFinite(a.cost.netSavingKrw) && Number.isFinite(a.cost.monthlyUsd), `${c.id} 금액`);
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
  assertAllVerified(extract, ["personal_data", "customer_facing", "human_review", "writes_to_systems", "decides_about_people"]);
  const registry = mockRegistry("merge", [{ registryId: "reg-01", overlap: "partial", overlappingSteps: ["문의 번역", "용어 확인"], reason: "번역과 용어집 확인 단계가 같다." }]);

  const a = evaluate(c, scanResult, extract, registry, {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS, registryEntries: REGISTRY });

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
    "개인 키·계정 공유 중단, 회사 관리 키로 재발급",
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

  // 유관부서: 키·개인 키 → 정보보안, 개인정보 탐지 → 개인정보보호, 이용자 노출 → CS정책, 겹치는 reg-01 → 현지화팀
  const reg01 = REGISTRY.find((e) => e.id === "reg-01");
  assert.deepEqual(a.departments.map((d) => d.id), ["security", "privacy", "cs_policy", "owner:reg-01"]);
  assert.equal(a.departments[0].name, DEPARTMENTS.security);
  assert.equal(a.departments[3].name, `${reg01.team}(${reg01.name} 소유)`);
  assert.ok(a.departments[1].reasons.some((r) => r.includes("개인정보 없음")), "신고 불일치를 개인정보보호 담당에게 알린다");

  assert.equal(a.suggestedVerdict, "conditional");
  assert.equal(a.value.level, "high");
  assert.equal(a.cost.savedHours, 300);
  assert.equal(a.cost.reviewHours, 75);
  assert.equal(a.cost.maintainHours, 2);
  assert.equal(a.cost.modelLabel, PRICING[0].label);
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
    "개인 키·계정 공유 중단, 회사 관리 키로 재발급",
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
  const seenAll = [];
  const handler = createHandler({
    callTool: async (request) => {
      seenAll.push(request);
      // 근거 검증: 받은 항목 가운데 decides_about_people 만 뒷받침되지 않는다고 답한다.
      const input = request.step === "verify"
        ? {
            items: [...request.user.matchAll(/<claim key="([a-z_]+)">/g)].map((m) => ({
              key: m[1],
              supported: m[1] !== "decides_about_people",
              reason: "모의 판정",
            })),
          }
        : {
            summary: "일본어 문의 답변 초안 작성",
            steps: CASE_01_STEPS,
            facts: { ...CASE_01_FACTS, personal_data: { value: "yes", quote: maskedLine, source: "sample" } },
          };
      return { input, meta: { step: request.step, model: request.model, inputTokens: 10, outputTokens: 10, latencyMs: 1, cached: false } };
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
  assert.deepEqual(seenAll.map((r) => r.step), ["extract", "verify"], "사실 추출 뒤 근거 검증을 한 번 부른다");
  for (const seen of seenAll) {
    const sentText = `${seen.system}\n${seen.user}`;
    assert.ok(!sentText.includes("@example.com"), `${seen.step}: 이메일 원문이 모델로 가면 안 된다`);
    assert.ok(!/DEMO_KEY_[A-Za-z0-9]{8,}/.test(sentText), `${seen.step}: 키 원문이 모델로 가면 안 된다`);
  }
  const extractText = `${seenAll[0].system}\n${seenAll[0].user}`;
  assert.ok(extractText.includes("[가림:이메일]") && extractText.includes("[가림:키]"));

  const body = JSON.parse(res.body);
  assert.deepEqual(Object.keys(body.facts), FACT_KEYS);
  // 위험한 값(yes)은 근거 검증 대상이 아니다.
  assert.deepEqual(body.facts.personal_data, { value: "yes", quote: maskedLine, source: "sample", verified: true });
  assert.equal(body.meta.step, "extract");
  // 안전한 값 3개(human_review, writes_to_systems, decides_about_people)를 검증하고 1개가 탈락했다.
  assert.equal(body.meta.verify.checked, 3);
  assert.equal(body.meta.verify.rejected, 1);
  assert.equal(body.meta.inputTokens, 20);
  assert.equal(body.facts.decides_about_people.supported, false);
  assert.equal(body.facts.human_review.supported, true);

  // 그 결과를 규칙 엔진에 넣으면 탈락한 값은 모름(ai_unsupported)이 된다.
  const a = evaluate(c, scan(c), body, null);
  assert.equal(a.facts.decides_about_people.value, "unknown");
  assert.equal(a.facts.decides_about_people.origin, "ai_unsupported");
  assert.equal(a.facts.human_review.origin, "ai");
  assert.equal(a.tier, 3);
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
  assert.deepEqual(a.departments, [], "위험 사실·미승인 도구·넓은 범위가 없으면 확인할 부서가 없다");
  assert.equal(a.suggestedVerdict, "promote");
  assert.equal(a.value.level, "mid");
  // 절감 40시간 − 검수 8시간 − 유지 1시간 = 31시간 × 30,000원 − AI 비용
  assert.ok(Math.abs(a.cost.savedHours - 40) < 1e-9 && Math.abs(a.cost.reviewHours - 8) < 1e-9);
  assert.ok(Math.abs(a.cost.netSavingKrw - (930_000 - a.cost.monthlyAiKrw)) < 1e-6);
  // 배치 가능: 모델 월 비용이 건당 비용 × 건수의 절반
  assert.ok(Math.abs(a.cost.monthlyUsd - a.cost.perItemUsd * c.form.monthlyCount * 0.5) < 1e-12);
  assert.ok(Math.abs(a.cost.monthlyAiKrw - a.cost.monthlyUsd * DEFAULT_ASSUMPTIONS.usdKrw) < 1e-9);

  // 인용문이 원문에 있어도 근거 검증에서 탈락하면(안전한 방향 값) 모름이 되어 Tier 1 이 유지되지 않는다.
  const rejected = { ...extract, facts: applyVerification(extract.facts, ["customer_facing"], { items: [{ key: "customer_facing", supported: false, reason: "모의 탈락" }] }) };
  const r = evaluate(c, scanResult, rejected, mockRegistry("new"), {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS });
  assert.equal(r.facts.customer_facing.origin, "ai_unsupported");
  assert.equal(r.facts.customer_facing.verified, true);
  assert.equal(r.tier, 2);
  assert.deepEqual(r.questions.map((q) => q.id), ["fact:customer_facing"]);
  assert.deepEqual(r.departments.map((d) => d.id), ["cs_policy"]);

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
  assert.ok(a.cost.netSavingKrw < 0, "절감 4시간 − 검수 약 1.3시간 − 유지 3시간 < 0");
  assert.equal(a.cost.paybackMonths, null);
  assert.equal(a.suggestedVerdict, "reject");
});

test("case-08: 미공개 업데이트 + 이용자 노출이라 Tier 2, 가치 mid 라 파일럿, 확인 부서는 CS정책팀", () => {
  const c = byId("case-08");
  const scanResult = scan(c);

  const twoSteps = mockExtract(c, {
    summary: "변경 사항 목록을 받아 양식에 맞춘 공지 초안을 쓴다.",
    steps: [step("공지 초안 작성"), step("담당자 검토·게시", "human_only")],
    facts: CASE_08_FACTS,
  });
  assertAllVerified(twoSteps, FACT_KEYS);
  const a = evaluate(c, scanResult, twoSteps, mockRegistry("new"));
  assert.equal(a.tier, 2, "미공개 업데이트 내용 + 이용자 노출");
  assert.equal(a.toolApproved, true);
  assert.equal(a.value.level, "mid");
  assert.equal(a.suggestedVerdict, "pilot");
  assert.ok(!a.conditions.includes("이용자에게 나가기 전 사람 검토 단계 추가"), "사람 검토가 있으므로 붙지 않는다");
  assert.deepEqual(a.departments.map((d) => d.id), ["cs_policy"]);
  assert.ok(a.departments[0].checks.includes("발송 전 검토 책임자 확인"));

  // 비용은 단계 수와 무관하게 단가표의 첫 번째 모델로 계산한다.
  const fourSteps = mockExtract(c, {
    summary: "변경 사항 목록을 받아 양식에 맞춘 공지 초안을 쓴다.",
    steps: [step("변경 사항 읽기", "auto"), step("공지 초안 작성"), step("금칙어 확인", "auto"), step("담당자 검토·게시", "human_only")],
    facts: CASE_08_FACTS,
  });
  const b = evaluate(c, scanResult, fourSteps, mockRegistry("new"));
  assert.equal(a.cost.modelLabel, PRICING[0].label);
  assert.equal(b.cost.modelLabel, PRICING[0].label);
  assert.equal(b.cost.monthlyAiKrw, a.cost.monthlyAiKrw);
});

// ───────── case-05: 사내 인프라 정보 + 전사 범위 ─────────

const CASE_05_FACTS = {
  personal_data: fact("no", "이용자 개인정보는 넣지 않는다."),
  // AI 가 "없다"고 해도 정규식이 잡은 사내 인프라 정보가 하한이 된다.
  unreleased_data: fact("no", "이용자 개인정보는 넣지 않는다."),
  customer_facing: fact("no", "요약은 사내 당직자만 보고 이용자에게는 나가지 않으며"),
  human_review: fact("unknown"),
  writes_to_systems: fact("unknown"),
  decides_about_people: fact("no", "서버 상태만 다루므로 특정 사람에 대한 결정은 하지 않는다."),
};

test("case-05: 사내 인프라 정보는 미공개 정보 하한이 되고, 전사 범위라 정보보안팀·재무팀과 전사 조건이 붙는다", () => {
  const c = byId("case-05");
  const scanResult = scan(c);
  assert.equal(c.form.desiredScope, "org");
  const extract = mockExtract(c, {
    summary: "모니터링 경보마다 관련 지표와 로그를 모아 요약한다.",
    steps: [step("경보 정리", "auto"), step("지표 수집", "auto"), step("원인 후보 선정"), step("요약 공유", "human_only")],
    facts: CASE_05_FACTS,
  });
  assertAllVerified(extract, ["personal_data", "unreleased_data", "customer_facing", "decides_about_people"]);

  const a = evaluate(c, scanResult, extract, mockRegistry("new"), {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS });
  assert.equal(a.facts.unreleased_data.value, "yes");
  assert.equal(a.facts.unreleased_data.origin, "scan");
  assert.equal(a.facts.unreleased_data.source, "sample");
  assert.doesNotMatch(a.facts.unreleased_data.quote, /internal|10\.12|redis:/, "근거 칸에는 가려진 preview 만");
  assert.equal(a.facts.personal_data.origin, "ai");
  assert.equal(a.toolApproved, true);
  assert.ok(a.tier >= 2, "전사 범위 + 미공개 정보");

  for (const condition of [
    "사내 인프라 정보(호스트·IP·접속 문자열)를 입력에서 빼거나 가리기",
    "월 비용 상한과 비용 부담 부서 지정",
    "부서 공용 사용 안내(입력 금지 데이터, 문의 창구) 배포",
    "사용 기록 보관과 월 1회 품질 점검",
    "전사 배포 전 정보보안팀 정식 승인",
  ]) {
    assert.ok(a.conditions.includes(condition), condition);
  }

  const ids = a.departments.map((d) => d.id);
  assert.ok(ids.includes("security") && ids.includes("finance"), ids.join(","));
  assert.ok(!ids.includes("privacy"), "개인정보는 없다");
  const security = a.departments.find((d) => d.id === "security");
  assert.ok(security.reasons.some((r) => r.includes("사내 인프라 정보")));
  assert.ok(security.reasons.includes("전사 배포를 신청했습니다"));
  const finance = a.departments.find((d) => d.id === "finance");
  assert.ok(finance.reasons.some((r) => r.includes("전사 범위")));
});

// ───────── 부서 회신과 대장 등록 관문(logic.js) ─────────

test("부서 회신: 확정 때 정해진 부서가 모두 승인(또는 조건부 승인)해야 대장에 등록할 수 있다", () => {
  const c = byId("case-01");
  const assessment = evaluate(c, scan(c), null, null);
  const depts = assessment.departments;
  assert.ok(depts.length >= 2);
  assert.deepEqual(Object.keys(REPLY_LABELS), ["pending", "approved", "conditional", "rejected"]);

  let review = emptyReview();
  assert.deepEqual(review.replies, {});
  let gate = departmentGate(assessment, review.replies);
  assert.equal(gate.ok, false);
  assert.equal(gate.pending.length, depts.length);
  assert.deepEqual(gate.required, depts);

  // 하나는 반려, 나머지는 승인: 아직 등록할 수 없다
  const now = "2026-12-13T10:00:00.000Z";
  review = setDepartmentReply(review, depts[0], "rejected", now);
  for (const d of depts.slice(1)) review = setDepartmentReply(review, d, "approved", now);
  gate = departmentGate(assessment, review.replies);
  assert.equal(gate.ok, false);
  assert.deepEqual(gate.rejected.map((d) => d.id), [depts[0].id]);
  assert.equal(gate.pending.length, 0);

  // 반려를 조건부 승인으로 바꿔도 조건을 적기 전에는 통과하지 않는다
  review = setDepartmentReply(review, depts[0], "conditional", now);
  gate = departmentGate(assessment, review.replies);
  assert.equal(gate.ok, false);
  assert.deepEqual(gate.incomplete.map((d) => d.id), [depts[0].id]);
  assert.equal(gate.approved.length, depts.length - 1);
  assert.deepEqual(review.replies[depts[0].id], { status: "conditional", at: now });
  assert.ok(review.edits.some((e) => e.text.includes(depts[0].name) && e.text.includes("반려 → 조건부 승인")), "회신 변경은 수정 기록에 남는다");
  // 조건을 적으면 통과
  review = setDepartmentReplyNote(review, depts[0], "가리기 적용 확인 후 사용", now);
  gate = departmentGate(assessment, review.replies);
  assert.equal(gate.ok, true);
  assert.equal(gate.approved.length, depts.length);

  // 같은 상태나 모르는 상태는 바꾸지 않는다
  assert.equal(setDepartmentReply(review, depts[0], "conditional", now), review);
  assert.equal(setDepartmentReply(review, depts[0], "maybe", now), review);

  // 확인할 부서가 없으면 바로 통과
  assert.equal(departmentGate({ departments: [] }, {}).ok, true);
});

test("문서 결과 형식: summary 문자열과 requests 배열이 있어야 화면이 쓴다", () => {
  assert.equal(isValidResult("documents", { summary: "요약", requests: [] }), true);
  assert.equal(isValidResult("documents", { summary: "요약", pilot: {}, mergeProposal: null }), false, "예전 형식은 쓰지 않는다");
  assert.equal(isValidResult("documents", { summary: 1, requests: [] }), false);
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
      // 근거 검증을 거친 사실에만 supported(boolean)와 supportReason(string)이 붙는다.
      if (Object.hasOwn(f, "supported")) {
        assert.equal(typeof f.supported, "boolean", at(`facts.${key}.supported`));
        assert.equal(typeof f.supportReason, "string", at(`facts.${key}.supportReason`));
      }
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

    // 캐시 값으로 규칙 계산이 된다.
    const a = evaluate(c, scan(c), extract, registry, {}, { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS, registryEntries: REGISTRY });
    assert.ok([1, 2, 3].includes(a.tier) && Object.hasOwn(VERDICTS, a.suggestedVerdict), at("evaluate"));

    // 문서 초안(2.6절): 결과 요약 + 유관부서별 확인 요청서
    assert.ok(isNonEmptyString(documents.summary), at("documents.summary"));
    assert.equal(Object.hasOwn(documents, "pilot") || Object.hasOwn(documents, "mergeProposal"), false, at("documents 에 예전 필드(pilot, mergeProposal)가 남아 있다"));
    assert.ok(Array.isArray(documents.requests), at("documents.requests"));
    const seenDepts = new Set();
    for (const r of documents.requests) {
      assert.match(r.departmentId, DEPARTMENT_ID, at(`documents.requests.departmentId ${r.departmentId}`));
      assert.ok(!seenDepts.has(r.departmentId), at(`documents.requests 중복 ${r.departmentId}`));
      seenDepts.add(r.departmentId);
      assert.ok(isNonEmptyString(r.name), at(`documents.requests.${r.departmentId}.name`));
      assert.ok(isNonEmptyString(r.message), at(`documents.requests.${r.departmentId}.message`));
      assert.ok(["ai", "template"].includes(r.drafted), at(`documents.requests.${r.departmentId}.drafted`));
    }
    assert.equal(documents.meta.step, "documents");
    assert.equal(documents.meta.cached, true, at("documents.meta.cached"));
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

// ───────── 사전 계산 요청서: 수정 조합 초안과 회신 메모(logic.js) ─────────

test("사전 계산 요청서: case-01의 수정 조합 초안은 지금의 규칙이 내는 조건과 서명이 같다", async () => {
  const cachePath = fileURLToPath(new URL("../src/public/data/cache.js", import.meta.url));
  if (!existsSync(cachePath)) return;
  const { CACHE } = await import(pathToFileURL(cachePath).href);
  const { buildDocumentsRequest, documentsSignature, pickCachedDocuments } = await import("../src/public/logic.js");
  const entry = CACHE["case-01"];
  const c = byId("case-01");
  const assumptions = { ...DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS, registryEntries: REGISTRY };
  const signatureFor = (overrides) => {
    const assessment = evaluate(c, scan(c), entry.extract, entry.registry, overrides, assumptions);
    return documentsSignature(
      buildDocumentsRequest({
        casePayload: c,
        extract: entry.extract,
        registry: entry.registry,
        assessment,
        verdict: assessment.suggestedVerdict,
        verdictLabels: VERDICTS,
        entries: REGISTRY,
        reviewerNote: "",
      }),
    );
  };
  // 수정 없음 → 기준 초안, 시연 경로(대체 담당자 답변 + 기업용 계정) → 그 조건으로 쓴 초안
  assert.equal(pickCachedDocuments(entry, signatureFor({})).exact, true);
  assert.equal(pickCachedDocuments(entry, signatureFor({})).result, entry.documents);
  for (const form of [{ backupOwner: "B" }, { accountType: "enterprise" }, { accountType: "enterprise", backupOwner: "대리 C" }]) {
    const picked = pickCachedDocuments(entry, signatureFor({ form }));
    assert.equal(picked.exact, true, JSON.stringify(form));
    assert.notEqual(picked.result, entry.documents);
    assert.equal(picked.result.requests.length, 4);
  }
  // 기업용으로 고친 뒤의 초안은 Tier 3이나 "전환 전까지 사용 중지"를 말하지 않는다.
  const after = pickCachedDocuments(entry, signatureFor({ form: { accountType: "enterprise", backupOwner: "B" } })).result;
  const text = `${after.summary} ${after.requests.map((r) => r.message).join(" ")}`;
  assert.doesNotMatch(text, /Tier 3|사용을? 중지/);
  // 미리 써 두지 않은 조합(사실을 고침)은 기준 초안을 쓰되 exact 가 아니다.
  const other = pickCachedDocuments(entry, signatureFor({ facts: { customer_facing: "no" } }));
  assert.equal(other.exact, false);
  assert.equal(other.result, entry.documents);
});

test("사전 계산 요청서: 초안 문장에 내부 코드값이 섞이지 않는다", async () => {
  const cachePath = fileURLToPath(new URL("../src/public/data/cache.js", import.meta.url));
  if (!existsSync(cachePath)) return;
  const { CACHE } = await import(pathToFileURL(cachePath).href);
  for (const [id, entry] of Object.entries(CACHE)) {
    for (const docs of [entry.documents, ...(entry.documentVariants ?? []).map((v) => v.documents)]) {
      const text = `${docs.summary} ${docs.requests.map((r) => r.message).join(" ")}`;
      assert.doesNotMatch(text, /\((?:merge|reuse|new|partial|duplicate|conditional|promote|pilot|reject|register_only)\)|personal_key|owner:/, id);
    }
  }
});

test("부서 회신 메모: 조건·반려 사유는 회신이 기록된 부서에만 붙고 수정 기록에 남는다", async () => {
  const { setDepartmentReplyNote } = await import("../src/public/logic.js");
  const dept = { id: "privacy", name: "개인정보보호 담당(법무팀)" };
  let review = emptyReview();
  assert.equal(setDepartmentReplyNote(review, dept, "가리기 적용 후", "t0"), review);
  review = setDepartmentReply(review, dept, "conditional", "t1");
  const noted = setDepartmentReplyNote(review, dept, "  가리기 적용 확인 후 사용  ", "t2");
  assert.equal(noted.replies.privacy.note, "가리기 적용 확인 후 사용");
  assert.equal(noted.replies.privacy.status, "conditional");
  assert.match(noted.edits.at(-1).text, /조건: 가리기 적용 확인 후 사용/);
  assert.equal(setDepartmentReplyNote(noted, dept, "가리기 적용 확인 후 사용", "t3"), noted);
});

test("신청자 안내문: 규칙 값만 조립하고 부서 회신 상태와 조건을 담는다", async () => {
  const { buildApplicantNotice, setEvidence } = await import("../src/public/logic.js");
  const assessment = {
    tier: 2,
    retroactive: ["프롬프트·스크립트에 적힌 키 즉시 폐기"],
    conditions: ["입력 전 개인정보 가리기 적용", "월 비용 상한과 비용 부담 부서 지정"],
    departments: [
      { id: "security", name: "정보보안팀", reasons: [], checks: [] },
      { id: "privacy", name: "개인정보보호 담당(법무팀)", reasons: [], checks: [] },
    ],
  };
  const caseObj = { title: "일본어 문의 답변 초안 봇", team: "CS운영팀", applicant: "A (CS 담당)" };
  const replies = { security: { status: "approved" }, privacy: { status: "conditional", note: "가리기 적용 확인 후" } };
  const text = buildApplicantNotice({ caseObj, assessment, verdict: "conditional", verdictLabels: VERDICTS, replies });
  assert.match(text, /판정: 조건부 승격 \(보안 등급 Tier 2\)/);
  assert.match(text, /먼저 할 일 1개/);
  assert.match(text, /승격 조건 2개/);
  assert.match(text, /2\. 월 비용 상한과 비용 부담 부서 지정/);
  assert.match(text, /확인 중인 부서 2곳\(승인 2\/2\)/);
  assert.match(text, /개인정보보호 담당\(법무팀\): 조건부 승인 — 조건: 가리기 적용 확인 후/);
  const rejected = buildApplicantNotice({ caseObj, assessment: { ...assessment, departments: [] }, verdict: "reject", verdictLabels: VERDICTS, replies: {} });
  assert.match(rejected, /반려되어 대장에 등록하지 않습니다/);
  assert.doesNotMatch(rejected, /승격 조건 2개/);

  const review = setEvidence(emptyReview(), "  관리 콘솔에서 확인  ", "t1");
  assert.equal(review.evidence, "관리 콘솔에서 확인");
  assert.match(review.edits.at(-1).text, /계정 종류 확인 근거: 관리 콘솔에서 확인/);
  assert.equal(setEvidence(review, "관리 콘솔에서 확인", "t2"), review);
});
