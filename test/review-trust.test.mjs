// 심사 신뢰성 보완(FIXPLAN 묶음 B): 등급을 낮추는 수정의 사유, 조건 없는 조건부 승인, 요청서 수정, 담당자 이름, 오류 상태, 직접 입력 값 검사.
import test from "node:test";
import assert from "node:assert/strict";

import { CASES } from "../src/public/data/seeds.js";
import { CACHE } from "../src/public/data/cache.js";
import { scan } from "../src/shared/scanner.js";
import { evaluate } from "../src/shared/rules.js";
import {
  emptyReview,
  normalizeReview,
  reviewStatus,
  stuckErrorCode,
  sortQueue,
  factEditNeedsReason,
  setFactOverride,
  setDepartmentReply,
  setDepartmentReplyNote,
  departmentGate,
  setDocumentEdit,
  effectiveRequests,
  reopenReview,
  confirmReview,
  reviewerLabel,
  buildCaseFromInput,
  DEFAULT_CASE_INPUT,
  DOCUMENT_EDIT_LIMIT,
} from "../src/public/logic.js";

const NOW = "2026-12-13T10:00:00.000Z";
const case01 = CASES.find((c) => c.id === "case-01");

function case01Assessment(overrides = {}) {
  return evaluate(case01, scan(case01), CACHE["case-01"].extract, CACHE["case-01"].registry, overrides);
}

test("B1: 정규식이 찾은 개인정보를 '아니오'로 낮추려면 사유가 필요하다", () => {
  const before = case01Assessment();
  const fact = before.facts.personal_data;
  assert.equal(fact.origin, "scan");
  assert.equal(fact.value, "yes");
  assert.equal(before.tier, 3);
  assert.equal(factEditNeedsReason(fact, "no"), true);

  const review = { ...emptyReview(), extract: CACHE["case-01"].extract, evaluated: true };
  // 사유 없이: 바뀌지 않는다(같은 객체)
  assert.equal(setFactOverride(review, "personal_data", "no", fact, NOW), review);
  assert.equal(setFactOverride(review, "personal_data", "no", fact, NOW, "   "), review);

  // 사유를 적으면: 반영되고 수정 기록에 사유가 남는다
  const edited = setFactOverride(review, "personal_data", "no", fact, NOW, "샘플 이메일은 테스트 주소임을 확인");
  assert.equal(edited.overrides.facts.personal_data, "no");
  assert.ok(edited.edits.at(-1).text.includes("사유: 샘플 이메일은 테스트 주소임을 확인"));
  const after = case01Assessment(edited.overrides);
  assert.ok(after.tier < before.tier, `등급이 내려간다(${before.tier} → ${after.tier})`);
  assert.ok(!after.departments.some((d) => d.id === "privacy"), "개인정보보호 담당 라우팅이 빠진다");
});

test("B1: 위험 쪽으로 올리거나 '모름'에 답하는 수정은 사유 없이 반영된다", () => {
  const review = emptyReview();
  // 안전 → 위험
  const safe = { value: "no", origin: "ai", risky: false };
  assert.equal(factEditNeedsReason(safe, "yes"), false);
  assert.equal(setFactOverride(review, "customer_facing", "yes", safe, NOW).overrides.facts.customer_facing, "yes");
  // 모름 → 안전(확인 필요 항목에 답하기)
  const unknown = { value: "unknown", origin: "missing", risky: true };
  assert.equal(factEditNeedsReason(unknown, "no"), false);
  assert.equal(setFactOverride(review, "decides_about_people", "no", unknown, NOW).overrides.facts.decides_about_people, "no");
  // AI가 위험 쪽으로 낸 값을 안전 쪽으로: 사유 필요
  const riskyAi = { value: "yes", origin: "ai", risky: true };
  assert.equal(factEditNeedsReason(riskyAi, "no"), true);
  assert.equal(setFactOverride(review, "customer_facing", "no", riskyAi, NOW), review);
  // 수정 취소는 사유 없이 된다
  const withOverride = setFactOverride(review, "customer_facing", "yes", safe, NOW);
  assert.equal(setFactOverride(withOverride, "customer_facing", null, { value: "yes", origin: "reviewer", risky: true }, NOW).overrides.facts.customer_facing, undefined);
});

test("B2: 조건을 적지 않은 조건부 승인은 승인으로 치지 않고, 사유 없는 반려는 따로 모은다", () => {
  const assessment = { departments: [{ id: "a", name: "가팀" }, { id: "b", name: "나팀" }] };
  let review = emptyReview();
  review = setDepartmentReply(review, assessment.departments[0], "approved", NOW);
  review = setDepartmentReply(review, assessment.departments[1], "conditional", NOW);
  let gate = departmentGate(assessment, review.replies);
  assert.equal(gate.ok, false);
  assert.deepEqual(gate.incomplete.map((d) => d.id), ["b"]);
  assert.equal(gate.approved.length, 1);

  review = setDepartmentReplyNote(review, assessment.departments[1], "  ", NOW);
  assert.equal(departmentGate(assessment, review.replies).ok, false, "공백만 적은 조건은 빈 조건이다");
  review = setDepartmentReplyNote(review, assessment.departments[1], "월 1회 사용 기록 공유", NOW);
  gate = departmentGate(assessment, review.replies);
  assert.equal(gate.ok, true);
  assert.equal(gate.approved.length, 2);

  review = setDepartmentReply(review, assessment.departments[0], "rejected", NOW);
  gate = departmentGate(assessment, review.replies);
  assert.equal(gate.ok, false);
  assert.deepEqual(gate.noReason.map((d) => d.id), ["a"]);
  review = setDepartmentReplyNote(review, assessment.departments[0], "개인 키 사용 중", NOW);
  assert.deepEqual(departmentGate(assessment, review.replies).noReason, []);
});

test("B4: 요청서를 고치면 표시·복사에 고친 글이 쓰이고, 확정 취소하면 사라진다", () => {
  const assessment = case01Assessment();
  let review = { ...emptyReview(), extract: CACHE["case-01"].extract, registry: CACHE["case-01"].registry, evaluated: true };
  review = confirmReview(review, { verdict: assessment.suggestedVerdict, assessment, assumptions: { approvedTools: [] }, now: NOW, by: "B" });
  const documents = { summary: "요약", requests: [{ departmentId: "security", name: "정보보안팀", message: "원래 초안" }] };
  review = { ...review, documents };
  const dept = { id: "security", name: "정보보안팀" };

  assert.equal(effectiveRequests(review)[0].message, "원래 초안");
  assert.equal(effectiveRequests(review)[0].edited, false);
  const edited = setDocumentEdit(review, dept, "고친 문구", NOW, "B");
  assert.equal(effectiveRequests(edited)[0].message, "고친 문구");
  assert.equal(effectiveRequests(edited)[0].edited, true);
  assert.ok(edited.edits.at(-1).text.includes("정보보안팀 요청서 문구 수정"));
  assert.equal(edited.edits.at(-1).by, "B");

  // 새로 고침(저장 → 불러오기) 뒤에도 유지
  const reloaded = normalizeReview(JSON.parse(JSON.stringify(edited)));
  assert.equal(effectiveRequests(reloaded)[0].message, "고친 문구");
  assert.equal(reloaded.confirmed.by, "B");

  // 길이 상한
  assert.equal(setDocumentEdit(review, dept, "가".repeat(DOCUMENT_EDIT_LIMIT + 50), NOW).documentEdits.security.text.length, DOCUMENT_EDIT_LIMIT);
  // 원래 초안으로
  const reverted = setDocumentEdit(edited, dept, "", NOW);
  assert.equal(effectiveRequests(reverted)[0].message, "원래 초안");
  assert.ok(reverted.edits.at(-1).text.includes("원래 초안으로 되돌림"));
  // 확정 취소
  const reopened = reopenReview(edited);
  assert.deepEqual(reopened.documentEdits, {});
  // 없는 부서는 무시
  assert.equal(setDocumentEdit(review, { id: "nope", name: "없음" }, "x", NOW), review);
});

test("B5: 사전 계산 결과가 없어 멈춘 건은 큐에서 '오류' 상태로 맨 위에 온다", () => {
  const stuck = { ...emptyReview(), scanDone: true, stepInfo: { extract: { source: "error", code: "nocache", error: "없음" } } };
  assert.equal(reviewStatus(stuck), "error");
  assert.equal(stuckErrorCode(stuck), "nocache");
  assert.equal(reviewStatus(emptyReview()), "waiting");
  assert.equal(stuckErrorCode(emptyReview()), null);
  const sorted = sortQueue([
    { status: "waiting", index: 0 },
    { status: "confirmed", index: 1 },
    { status: "error", index: 2 },
  ]);
  assert.equal(sorted[0].status, "error");
});

test("B6: 담당자 이름이 비어 있으면 '담당자(이름 미입력)'로 적는다", () => {
  assert.equal(reviewerLabel(""), "담당자(이름 미입력)");
  assert.equal(reviewerLabel("  "), "담당자(이름 미입력)");
  assert.equal(reviewerLabel("B"), "B");
});

test("B7: 사용 인원 1.5명은 막고, 건당 시간 0분·검수 시간이 더 긴 값은 경고만 한다", () => {
  const base = { ...DEFAULT_CASE_INPUT, title: "시험", description: "설명" };
  const fractional = buildCaseFromInput({ ...base, users: "1.5" }, "case-u-x");
  assert.ok(fractional.errors.users.includes("정수"));

  const ok = buildCaseFromInput({ ...base, users: "3", minutesPerItem: "10", reviewMinutesPerItem: "2" }, "case-u-x");
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.warnings, []);

  const zero = buildCaseFromInput({ ...base, users: "3", minutesPerItem: "0", reviewMinutesPerItem: "0" }, "case-u-x");
  assert.deepEqual(zero.errors, {});
  assert.equal(zero.warnings.length, 1);

  const longer = buildCaseFromInput({ ...base, users: "3", minutesPerItem: "10", reviewMinutesPerItem: "999" }, "case-u-x");
  assert.deepEqual(longer.errors, {});
  assert.ok(longer.warnings.some((w) => w.includes("음수")));
});
