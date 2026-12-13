// 화면의 순수 로직: 표시 형식, 심사 상태 전이, 요청 본문 조립, 보고서 조립.
// DOM·localStorage·fetch 를 쓰지 않는다(브라우저와 node 에서 같이 실행해 검증한다).
// 다른 모듈을 import 하지 않는다. 규칙 엔진의 이름표(VERDICTS, FACT_LABELS 등)는 호출하는 쪽이 인자로 넘긴다.

// ───────── 저장 키 ─────────

export const STORAGE_KEYS = Object.freeze({
  reviews: "axgate.reviews.v1", // 건별 진행 상태(결과, 수정, 판정)
  registry: "axgate.registry.v1", // 화면에서 대장에 등록한 건
  assumptions: "axgate.assumptions.v1", // 담당자가 바꾼 가정값
  cases: "axgate.cases.v1", // 직접 입력한 건
  mode: "axgate.mode.v1", // 실행 방식
});

// ───────── 이름표 ─────────

export const KIND_LABELS = Object.freeze({ promote: "개인 봇 승격", new: "새 업무 요청" });
export const ACCOUNT_LABELS = Object.freeze({
  personal_key: "개인 API 키",
  personal_subscription: "개인 구독 계정",
  enterprise: "기업용 계정",
  none: "없음·미정",
});
export const SCOPE_LABELS = Object.freeze({ personal: "개인", team: "팀", dept: "부서", org: "전사" });
export const FACT_VALUE_LABELS = Object.freeze({ yes: "예", no: "아니오", unknown: "모름" });
export const ORIGIN_LABELS = Object.freeze({ scan: "정규식", ai: "AI", ai_unverified: "AI 인용 미확인", ai_unsupported: "AI 근거 부족", reviewer: "담당자", missing: "없음" });
// 근거의 종류. 실물(프롬프트·샘플)에서 나온 근거가 신청자의 서술보다 강하다.
export const BASIS_LABELS = Object.freeze({ artifact: "실물 근거", applicant: "신청자 서술", scan: "정규식 탐지", reviewer: "담당자 확인", none: "근거 없음" });
export const REPLY_LABELS = Object.freeze({ pending: "회신 대기", approved: "승인", conditional: "조건부 승인", rejected: "반려" });
export const SOURCE_LABELS = Object.freeze({ description: "설명", prompt: "프롬프트", sample: "샘플", none: "없음" });
export const STEP_MODE_LABELS = Object.freeze({ auto: "자동", human_review: "사람 확인", human_only: "사람 전담" });
export const OVERLAP_LABELS = Object.freeze({ duplicate: "중복", partial: "일부 겹침", none: "겹침 없음" });
export const RECOMMENDATION_LABELS = Object.freeze({
  reuse: "재사용(기존 봇을 그대로 쓰면 됨)",
  merge: "통합 협의(일부 단계가 겹침)",
  new: "신규(겹치는 봇 없음)",
});
export const VALUE_LEVEL_LABELS = Object.freeze({ high: "높음", mid: "보통", low: "낮음" });
export const TIER_LABELS = Object.freeze({ 1: "등록만", 2: "경량 검토", 3: "정식 평가" });
export const STATUS_LABELS = Object.freeze({ waiting: "대기", running: "실행 중", needs_check: "확인 필요", confirmed: "확정", error: "오류" });
export const ACTOR_LABELS = Object.freeze({
  regex: "정규식(브라우저)",
  ai: "AI",
  rules: "규칙(rules.js)",
  human: "사람(담당자)",
  client: "브라우저 조립",
});
export const STEP_MARKS = Object.freeze(["①", "②", "③", "④", "⑤", "⑥", "⑦"]);

// 심사 화면의 7단계(계약서 6절). actor 는 그 단계를 실행하는 주체다.
export const STEP_DEFS = Object.freeze([
  { no: 1, id: "scan", name: "결정적 검사", actor: "regex" },
  { no: 2, id: "extract", name: "사실 추출", actor: "ai" },
  { no: 3, id: "registry", name: "대장 대조", actor: "ai" },
  { no: 4, id: "rules", name: "등급·비용 계산", actor: "rules" },
  { no: 5, id: "review", name: "담당자 확인", actor: "human" },
  { no: 6, id: "documents", name: "부서별 요청서", actor: "ai" },
  { no: 7, id: "report", name: "부서 회신·대장 등록", actor: "human" },
]);

export const AI_STEPS = Object.freeze(["extract", "registry", "documents"]);
export const API_PATHS = Object.freeze({ extract: "/api/extract", registry: "/api/registry", documents: "/api/documents" });

// 입력 상한(계약서 2.7절). 서버와 같은 값이다.
export const INPUT_LIMITS = Object.freeze({ description: 3000, prompt: 6000, sample: 6000, registry: 12 });

export const DISCLAIMER = "참고 기준이며 법률 자문이 아닙니다 · 심사 담당 팀, 장면, 시드 데이터는 가상의 설정입니다";
export const INPUT_WARNING = "실제 키·개인정보를 넣지 마세요. 합성 데이터만 사용하세요.";

// 가정값 화면에서 고칠 수 있는 값
export const ASSUMPTION_FIELDS = Object.freeze([
  { key: "hourlyKrw", label: "시급", unit: "원/시간", step: "1000" },
  { key: "usdKrw", label: "환율", unit: "원/달러", step: "1" },
  { key: "tokensPerChar", label: "글자당 토큰", unit: "토큰/글자", step: "0.01" },
  { key: "safetyFactor", label: "보수 계수", unit: "배", step: "0.05" },
]);

// 직접 입력 양식의 기본값(계약서 2.1절의 모든 필드)
export const DEFAULT_CASE_INPUT = Object.freeze({
  title: "",
  team: "",
  applicant: "",
  kind: "promote",
  description: "",
  monthlyCount: 1000,
  minutesPerItem: 5,
  reviewMinutesPerItem: 1,
  inputCharsPerItem: 600,
  outputCharsPerItem: 400,
  users: 1,
  tool: "",
  accountType: "none",
  declaredPersonalData: false,
  owner: "",
  backupOwner: "",
  desiredScope: "team",
  buildHours: 16,
  maintainHoursPerMonth: 2,
  batchable: false,
  prompt: "",
  sample: "",
});

// ───────── 표시 형식 ─────────

const isNum = (n) => typeof n === "number" && Number.isFinite(n);

/** 천 단위 구분을 넣은 숫자. 유한한 숫자가 아니면 "-". */
export function fmtNumber(n, digits = 0) {
  if (!isNum(n)) return "-";
  const fixed = Math.abs(n).toFixed(digits);
  const [intPart, decPart] = fixed.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = decPart ? `${grouped}.${decPart}` : grouped;
  return n < 0 && Number(fixed) !== 0 ? `-${body}` : body;
}

/** 원화: 원 단위로 반올림, 천 단위 구분, "원". */
export function fmtKrw(n) {
  return isNum(n) ? `${fmtNumber(Math.round(n))}원` : "-";
}

/** 달러: 0.1달러 미만은 소수 4자리, 그 이상은 2자리. */
export function fmtUsd(n) {
  if (!isNum(n)) return "-";
  const abs = Math.abs(n);
  const digits = abs !== 0 && abs < 0.1 ? 4 : 2;
  return `${n < 0 ? "-" : ""}$${fmtNumber(abs, digits)}`;
}

/** 시간: 소수 1자리. */
export function fmtHours(n) {
  return isNum(n) ? `${fmtNumber(n, 1)}시간` : "-";
}

/** 회수 기간: "N.N개월" 또는 "회수 불가". */
export function fmtPayback(months) {
  if (!isNum(months)) return "회수 불가";
  if (months < 0.1) return "0.1개월 미만";
  return `${fmtNumber(months, 1)}개월`;
}

export function fmtTokens(n) {
  return isNum(n) ? `${fmtNumber(n)}토큰` : "-";
}

/** 소요 시간: 1초 미만은 ms, 그 이상은 소수 1자리 초. */
export function fmtMs(ms) {
  if (!isNum(ms)) return "-";
  return ms < 1000 ? `${Math.round(ms)}ms` : `${fmtNumber(ms / 1000, 1)}초`;
}

/** ISO 시각을 이 컴퓨터의 시간대로 "YYYY-MM-DD HH:MM:SS". */
export function fmtDateTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 받침에 따라 조사를 고른다. 한글이 아니면 받침 없는 쪽. */
export function josa(word, withBatchim, without) {
  const text = String(word ?? "");
  const code = text.charCodeAt(text.length - 1) - 0xac00;
  if (code >= 0 && code <= 11171) return code % 28 !== 0 ? withBatchim : without;
  return without;
}

export function tierText(tier) {
  return TIER_LABELS[tier] ? `Tier ${tier} · ${TIER_LABELS[tier]}` : "등급 없음";
}

const orDash = (text) => (typeof text === "string" && text.trim() !== "" ? text : "(미지정)");

// ───────── 결정적 검사 결과의 문장 ─────────

/** 탐지 결과를 (출처, 종류)별로 묶는다. 처음 나온 순서를 지킨다. */
export function groupFindings(findings) {
  const groups = [];
  for (const f of Array.isArray(findings) ? findings : []) {
    if (!f) continue;
    let group = groups.find((g) => g.source === f.source && g.type === f.type);
    if (!group) {
      group = { source: f.source, type: f.type, lines: [], count: 0 };
      groups.push(group);
    }
    group.count += 1;
    if (!group.lines.includes(f.line)) group.lines.push(f.line);
  }
  return groups;
}

function lineText(lines) {
  const shown = lines.slice(0, 4).join("·");
  return lines.length > 4 ? `${shown}행 외 ${lines.length - 4}곳` : `${shown}행`;
}

function findingPhrase(groups, findingLabels) {
  return groups.map((g) => `${SOURCE_LABELS[g.source] ?? g.source} ${lineText(g.lines)}에서 ${findingLabels[g.type] ?? g.type}`).join(", ");
}

/**
 * 신고와 탐지가 어긋날 때의 경고 문장. 실제 탐지 위치로 문장을 만든다.
 * 예: "신청서에는 '개인정보 없음'으로 신고했지만 샘플 12행에서 이메일이 탐지되었습니다."
 */
export function describeMismatch(scanResult, findingLabels) {
  if (!scanResult || scanResult.mismatch !== true) return "";
  const groups = groupFindings(scanResult.findings).filter((g) => g.type === "email" || g.type === "phone");
  if (groups.length === 0) return "";
  const lastLabel = findingLabels[groups[groups.length - 1].type] ?? "";
  return `신청서에는 '개인정보 없음'으로 신고했지만 ${findingPhrase(groups, findingLabels)}${josa(lastLabel, "이", "가")} 탐지되었습니다.`;
}

/** 키가 탐지됐을 때의 경고 문장. */
export function describeSecrets(scanResult, findingLabels) {
  if (!scanResult || scanResult.hasSecret !== true) return "";
  const groups = groupFindings(scanResult.findings).filter((g) => g.type === "secret");
  if (groups.length === 0) return "";
  const label = findingLabels.secret ?? "키";
  return `${findingPhrase(groups, findingLabels)}${josa(label, "이", "가")} 탐지되었습니다. 이미 노출된 키로 보고 폐기 대상에 넣습니다.`;
}

/** 단계 로그에 남기는 한 줄 요약. */
export function scanSummary(scanResult, findingLabels) {
  const findings = Array.isArray(scanResult?.findings) ? scanResult.findings : [];
  if (findings.length === 0) return "탐지 0건";
  const counts = {};
  for (const f of findings) counts[f.type] = (counts[f.type] ?? 0) + 1;
  const parts = Object.entries(counts).map(([type, n]) => `${findingLabels[type] ?? type} ${n}건`);
  return `탐지 ${findings.length}건(${parts.join(", ")})${scanResult.mismatch ? " · 신고와 불일치" : ""}`;
}

// ───────── 심사 상태 ─────────

export function emptyReview() {
  return {
    scanDone: false, // ① 실행 여부
    extract: null, // ② 결과(ExtractResult)
    registry: null, // ③ 결과(RegistryResult)
    evaluated: false, // ④ 실행 여부
    documents: null, // ⑥ 결과(DocsResult: 요약과 부서별 요청서)
    documentEdits: {}, // ⑥ 담당자가 고친 요청서 { [부서 id]: { text, at, by } }
    replies: {}, // ⑦ 부서 회신 { [부서 id]: { status, at } }
    stepInfo: {}, // AI 단계별 { source: "live" | "cache" | "error", error, code, reason, at }
    overrides: { facts: {}, form: {} }, // 담당자 수정
    edits: [], // 수정 기록 [{ at, text, by }]
    verdict: null, // 담당자가 고른 판정. null 이면 제안을 따른다
    note: "",
    evidence: "", // 계정 종류를 고쳤을 때 담당자가 적는 확인 근거
    confirmed: null, // { at, verdict, note, assessment, assumptions }
    registeredId: null, // 대장에 등록한 항목 id
    lastChange: null, // 마지막 수정으로 등급·판정 제안이 바뀐 내용
    log: [], // 단계 로그 [{ at, no, actor, model, text, kind }]
  };
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** AI 단계의 결과가 화면이 쓸 수 있는 모양인지 확인한다(서버 응답, 사전 계산 결과, 저장돼 있던 값 모두에 쓴다). */
export function isValidResult(step, data) {
  if (!isObject(data)) return false;
  if (step === "extract") return typeof data.summary === "string" && Array.isArray(data.steps) && isObject(data.facts);
  if (step === "registry") return Array.isArray(data.matches) && typeof data.recommendation === "string";
  if (step === "documents") return typeof data.summary === "string" && Array.isArray(data.requests);
  return false;
}

/** 확정 때 굳혀 둔 심사 결과가 화면이 쓸 수 있는 모양인지 확인한다. */
function isAssessmentLike(a) {
  return (
    isObject(a) &&
    [1, 2, 3].includes(a.tier) &&
    isObject(a.facts) &&
    Array.isArray(a.tierReasons) &&
    Array.isArray(a.questions) &&
    Array.isArray(a.retroactive) &&
    Array.isArray(a.conditions) &&
    isObject(a.cost) &&
    isObject(a.value) &&
    Array.isArray(a.departments) &&
    typeof a.suggestedVerdict === "string"
  );
}

/** 저장돼 있던 값을 현재 형식으로 맞춘다. 모르는 값이나 앞 단계 없이 남은 뒤 단계 결과는 버린다. */
export function normalizeReview(raw) {
  const base = emptyReview();
  if (!isObject(raw)) return base;
  const overrides = isObject(raw.overrides) ? raw.overrides : {};
  const extract = isValidResult("extract", raw.extract) ? raw.extract : null;
  const registry = extract && isValidResult("registry", raw.registry) ? raw.registry : null;
  const evaluated = extract !== null && raw.evaluated === true;
  const confirmed =
    evaluated && isObject(raw.confirmed) && isAssessmentLike(raw.confirmed.assessment) && typeof raw.confirmed.verdict === "string"
      ? raw.confirmed
      : null;
  const documents = confirmed && isValidResult("documents", raw.documents) ? raw.documents : null;
  return {
    ...base,
    scanDone: raw.scanDone === true,
    extract,
    registry,
    evaluated,
    documents,
    replies: confirmed && isObject(raw.replies) ? { ...raw.replies } : {},
    documentEdits:
      documents && isObject(raw.documentEdits)
        ? Object.fromEntries(Object.entries(raw.documentEdits).filter(([, v]) => isObject(v) && typeof v.text === "string"))
        : {},
    stepInfo: isObject(raw.stepInfo) ? raw.stepInfo : {},
    overrides: {
      facts: isObject(overrides.facts) ? { ...overrides.facts } : {},
      form: isObject(overrides.form) ? { ...overrides.form } : {},
    },
    edits: Array.isArray(raw.edits) ? raw.edits.filter((e) => isObject(e) && typeof e.text === "string") : [],
    verdict: typeof raw.verdict === "string" ? raw.verdict : null,
    note: typeof raw.note === "string" ? raw.note : "",
    evidence: typeof raw.evidence === "string" ? raw.evidence : "",
    confirmed,
    registeredId: typeof raw.registeredId === "string" ? raw.registeredId : null,
    lastChange: isObject(raw.lastChange) ? raw.lastChange : null,
    log: Array.isArray(raw.log) ? raw.log.filter((e) => isObject(e) && typeof e.text === "string") : [],
  };
}

/** 큐에 보여 주는 상태: 대기 / 확인 필요 / 확정. */
export function reviewStatus(review) {
  if (review?.confirmed) return "confirmed";
  // 확정 전 AI 단계에서 오류가 나 멈춘 건(사전 계산 결과 없음, 호출 실패)
  const info = isObject(review?.stepInfo) ? review.stepInfo : {};
  const stuck = (step) => !review?.[step] && info[step]?.source === "error";
  if (!review?.evaluated && (stuck("extract") || stuck("registry"))) return "error";
  if (review?.extract) return "needs_check";
  return "waiting";
}

/** 멈춘 AI 단계의 오류 코드(없으면 null). */
export function stuckErrorCode(review) {
  const info = isObject(review?.stepInfo) ? review.stepInfo : {};
  for (const step of ["extract", "registry", "documents"]) {
    if (!review?.[step] && info[step]?.source === "error") return typeof info[step].code === "string" ? info[step].code : "server";
  }
  return null;
}

const MAX_LOG = 80;

/** 단계 로그에 한 줄을 더한 새 심사 상태. */
export function appendLog(review, entry) {
  const log = [...review.log, entry];
  return { ...review, log: log.length > MAX_LOG ? log.slice(log.length - MAX_LOG) : log };
}

/**
 * 단계별 진행 상태. running 은 지금 실행 중인 단계 id(없으면 null).
 * 반환: { scan: "done" | "running" | "error" | "active" | "pending", … }
 */
export function stepStates(review, running = null) {
  const info = review.stepInfo ?? {};
  // 담당자가 건너뛴 단계는 끝난 것으로 본다(패널에 건너뛰었다고 따로 적는다).
  const ai = (id, result) => (result || info[id]?.skipped === true ? "done" : info[id]?.source === "error" ? "error" : "pending");
  const states = {
    scan: review.scanDone ? "done" : "pending",
    extract: ai("extract", review.extract),
    registry: ai("registry", review.registry),
    rules: review.evaluated ? "done" : "pending",
    review: review.confirmed ? "done" : review.evaluated ? "active" : "pending",
    documents: ai("documents", review.documents),
    report: review.confirmed ? (review.registeredId ? "done" : "active") : "pending",
  };
  if (running && Object.hasOwn(states, running)) states[running] = "running";
  return states;
}

export const STEP_STATE_LABELS = Object.freeze({ done: "완료", running: "실행 중", error: "오류", active: "담당자 차례", pending: "대기" });

/**
 * 등급을 낮추는 쪽 수정인지: 정규식이 찾은 값을 바꾸거나, 위험 쪽으로 정해진 값(모름 제외)을 안전 쪽으로 바꾸는 경우.
 * 이런 수정은 담당자가 사유를 적어야 반영한다. before 는 고치기 전의 유효 사실({ value, origin, risky }).
 */
export function factEditNeedsReason(before, value) {
  if (value !== "yes" && value !== "no") return false;
  if (!before || before.value === value) return false;
  if (before.origin === "scan") return true;
  return before.risky === true && before.value !== "unknown";
}

/**
 * 사실 하나를 담당자가 고친다. value 는 "yes" | "no" | null(수정 취소).
 * before 는 고치기 전의 유효 사실({ value, origin, risky }).
 * 등급을 낮추는 쪽 수정(factEditNeedsReason)은 reason 이 비어 있으면 바꾸지 않는다.
 * 바뀐 것이 없으면 같은 객체를 돌려준다.
 */
export function setFactOverride(review, key, value, before, now, reason = "") {
  const current = review.overrides.facts[key];
  const facts = { ...review.overrides.facts };
  const why = typeof reason === "string" ? reason.trim().slice(0, 200) : "";
  let text;
  if (value === "yes" || value === "no") {
    if (current === value) return review;
    if (factEditNeedsReason(before, value) && why === "") return review;
    facts[key] = value;
    const origin = ORIGIN_LABELS[before?.origin] ?? "없음";
    text = `${key}: ${origin} 값 ${before?.value ?? "unknown"} → 담당자 값 ${value}${why !== "" ? ` · 사유: ${why}` : ""}`;
  } else {
    if (current === undefined) return review;
    delete facts[key];
    text = `${key}: 담당자 값 ${current} → 수정 취소(원래 값으로 되돌림)`;
  }
  return {
    ...review,
    overrides: { ...review.overrides, facts },
    edits: [...review.edits, { at: now, text }],
  };
}

/** 수정 기록에 적는 신청서 항목 이름. */
export const FORM_KEY_LABELS = { accountType: "계정 종류", backupOwner: "대체 담당자" };

/**
 * 신청서 값(accountType, backupOwner)을 담당자가 고친다.
 * 신청서 원래 값과 같아지면 수정을 지운다.
 */
export function setFormOverride(review, key, value, originalValue, now, valueLabels = null) {
  const show = (v) => {
    const s = typeof v === "string" ? v.trim() : String(v ?? "");
    if (s === "") return "(미지정)";
    return valueLabels && valueLabels[s] ? valueLabels[s] : s;
  };
  const label = FORM_KEY_LABELS[key] ?? key;
  const next = typeof value === "string" ? value.trim() : value;
  const original = typeof originalValue === "string" ? originalValue.trim() : originalValue;
  const hasOverride = Object.hasOwn(review.overrides.form, key);
  const before = hasOverride ? review.overrides.form[key] : original;
  if (next === before) return review;
  const form = { ...review.overrides.form };
  let text;
  if (next === original) {
    delete form[key];
    text = `${label}: 담당자 값 ${show(before)} → 신청서 값 ${show(original)}(되돌림)`;
  } else {
    form[key] = next;
    text = `${label}: ${hasOverride ? "담당자" : "신청서"} 값 ${show(before)} → 담당자 값 ${show(next)}`;
  }
  return {
    ...review,
    overrides: { ...review.overrides, form },
    edits: [...review.edits, { at: now, text }],
  };
}

/** 계정 종류를 고친 근거(무엇을 보고 확인했는지)를 적는다. 수정 기록에 남는다. */
export function setEvidence(review, text, now) {
  const next = typeof text === "string" ? text.trim().slice(0, 200) : "";
  if ((review.evidence ?? "") === next) return review;
  return {
    ...review,
    evidence: next,
    edits: [...review.edits, { at: now, text: `계정 종류 확인 근거: ${next === "" ? "(지움)" : next}` }],
  };
}

/**
 * 신청자에게 돌려줄 안내문. AI를 쓰지 않고 규칙이 계산한 값(판정, 소급 조치, 승격 조건, 검토 부서)만 조립한다.
 * replies 는 부서 회신 { [부서 id]: { status, note } }.
 */
export function buildApplicantNotice({ caseObj, assessment, verdict, verdictLabels, replies }) {
  const departments = Array.isArray(assessment?.departments) ? assessment.departments : [];
  const retro = Array.isArray(assessment?.retroactive) ? assessment.retroactive : [];
  const conditions = Array.isArray(assessment?.conditions) ? assessment.conditions : [];
  const numbered = (items) => items.map((t, i) => `${i + 1}. ${t}`);
  const out = [
    `[AX 게이트 심사 결과 안내] ${String(caseObj?.title ?? "").trim() || "(제목 없음)"}`,
    `신청: ${caseObj?.team || "팀 미기재"} · ${caseObj?.applicant || "신청자 미기재"}`,
    `판정: ${verdictLabels?.[verdict] ?? verdict} (보안 등급 Tier ${assessment?.tier})`,
    "",
  ];
  if (retro.length > 0) out.push(`먼저 할 일 ${retro.length}개(승격 심사와 별개로 바로 진행)`, ...numbered(retro), "");
  if (verdict === "reject") {
    out.push("이번 신청은 반려되어 대장에 등록하지 않습니다. 사유는 심사 보고서의 판정 항목을 확인해 주세요.");
  } else if (verdict === "merge") {
    out.push("새 봇을 등록하지 않고 기존 봇과 통합하는 것으로 판정했습니다. 아래 부서(기존 봇 소유 팀)와 협의해 주세요.");
  } else if (conditions.length > 0) {
    out.push(`승격 조건 ${conditions.length}개(모두 충족해야 승격이 끝납니다)`, ...numbered(conditions));
  } else {
    out.push("붙는 승격 조건은 없습니다.");
  }
  if (departments.length > 0) {
    const gate = departmentGate(assessment, replies);
    out.push("", `확인 중인 부서 ${departments.length}곳(승인 ${gate.approved.length}/${gate.required.length})`);
    for (const d of departments) {
      const reply = replies?.[d.id];
      const status = reply?.status ?? "pending";
      const note = status !== "pending" && (reply?.note ?? "") !== "" ? ` — ${status === "rejected" ? "사유" : "조건"}: ${reply.note}` : "";
      out.push(`- ${d.name}: ${REPLY_LABELS[status] ?? REPLY_LABELS.pending}${note}`);
    }
    if (canRegister(verdict)) out.push("모든 부서가 승인하면 심사 담당자가 대장에 등록합니다.");
  }
  out.push("", "— AX 추진팀 심사 담당 · 참고 기준이며 법률 자문이 아닙니다");
  return out.join("\n");
}

/**
 * 수정 전후의 심사 결과를 비교해 눈에 띄게 보여 줄 변화를 만든다. 바뀐 것이 없으면 null.
 * 반환: { at, cause, tier: "Tier 3 → Tier 2" | null, verdict: "조건부 승격 → 파일럿 한정" | null, tierFrom, tierTo }
 */
export function describeChange(before, after, verdictLabels, cause, now) {
  if (!before || !after) return null;
  const tier = before.tier !== after.tier ? `Tier ${before.tier} → Tier ${after.tier}` : null;
  const verdict =
    before.suggestedVerdict !== after.suggestedVerdict
      ? `${verdictLabels[before.suggestedVerdict] ?? before.suggestedVerdict} → ${verdictLabels[after.suggestedVerdict] ?? after.suggestedVerdict}`
      : null;
  if (!tier && !verdict) return null;
  return { at: now, cause, tier, verdict, tierFrom: before.tier, tierTo: after.tier };
}

/** 확정 전에 버튼 근처에 보여 줄 수. */
export function countPending(assessment, factKeys) {
  const facts = assessment?.facts ?? {};
  let unknownFacts = 0;
  let unverified = 0;
  for (const key of factKeys) {
    const fact = facts[key];
    if (!fact) continue;
    if (fact.value === "unknown") unknownFacts += 1;
    // 담당자가 직접 답했거나 정규식이 찾은 것은 AI 인용 검증 대상이 아니다.
    if (fact.origin === "ai_unverified" || fact.origin === "ai_unsupported") unverified += 1;
  }
  return { questions: Array.isArray(assessment?.questions) ? assessment.questions.length : 0, unknownFacts, unverified };
}

/** 확정: 그 시점의 심사 결과와 가정값을 함께 굳힌다. */
export function confirmReview(review, { verdict, assessment, assumptions, now, by = "" }) {
  return {
    ...review,
    confirmed: {
      at: now,
      by: typeof by === "string" ? by : "",
      verdict,
      note: review.note,
      assessment,
      assumptions: {
        hourlyKrw: assumptions.hourlyKrw,
        usdKrw: assumptions.usdKrw,
        tokensPerChar: assumptions.tokensPerChar,
        safetyFactor: assumptions.safetyFactor,
        approvedTools: Array.isArray(assumptions.approvedTools) ? [...assumptions.approvedTools] : [],
      },
    },
  };
}

/** 확정 취소: 요청서 초안과 부서 회신을 버리고 다시 고칠 수 있게 한다. 대장에 등록한 항목은 그대로 둔다. */
export function reopenReview(review) {
  const stepInfo = { ...review.stepInfo };
  delete stepInfo.documents;
  return { ...review, confirmed: null, documents: null, documentEdits: {}, replies: {}, stepInfo };
}

// ───────── 부서 회신 ─────────

/** 부서 회신을 기록한다. status: pending | approved | conditional | rejected */
export function setDepartmentReply(review, dept, status, now) {
  if (!Object.hasOwn(REPLY_LABELS, status)) return review;
  const before = review.replies?.[dept.id]?.status ?? "pending";
  if (before === status) return review;
  return {
    ...review,
    replies: { ...(review.replies ?? {}), [dept.id]: { status, at: now } },
    edits: [...review.edits, { at: now, text: `${dept.name} 회신: ${REPLY_LABELS[before]} → ${REPLY_LABELS[status]}` }],
  };
}

/** 조건부 승인의 조건이나 반려 사유를 적는다. 회신이 기록된 부서에만 붙는다. */
export function setDepartmentReplyNote(review, dept, note, now) {
  const current = review.replies?.[dept.id];
  if (!current || current.status === "pending") return review;
  const next = typeof note === "string" ? note.trim().slice(0, 200) : "";
  if ((current.note ?? "") === next) return review;
  return {
    ...review,
    replies: { ...review.replies, [dept.id]: { ...current, note: next } },
    edits: [...review.edits, { at: now, text: `${dept.name} ${current.status === "rejected" ? "반려 사유" : "조건"}: ${next === "" ? "(지움)" : next}` }],
  };
}

/**
 * 대장 등록 관문: 확정 때 정해진 검토 부서가 모두 승인(또는 조건을 적은 조건부 승인)해야 등록할 수 있다.
 * 조건을 적지 않은 조건부 승인은 incomplete 로 따로 모으고 승인으로 치지 않는다.
 * 사유를 적지 않은 반려는 반려로 치되 noReason 에 따로 모은다(화면이 사유를 적으라고 안내한다).
 * 반환: { required, approved, pending, rejected, incomplete, noReason, ok }
 */
export function departmentGate(assessment, replies) {
  const required = Array.isArray(assessment?.departments) ? assessment.departments : [];
  const statusOf = (d) => replies?.[d.id]?.status ?? "pending";
  const noteOf = (d) => (typeof replies?.[d.id]?.note === "string" ? replies[d.id].note.trim() : "");
  const approved = required.filter((d) => statusOf(d) === "approved" || (statusOf(d) === "conditional" && noteOf(d) !== ""));
  const incomplete = required.filter((d) => statusOf(d) === "conditional" && noteOf(d) === "");
  const pending = required.filter((d) => statusOf(d) === "pending");
  const rejected = required.filter((d) => statusOf(d) === "rejected");
  const noReason = rejected.filter((d) => noteOf(d) === "");
  return { required, approved, pending, rejected, incomplete, noReason, ok: pending.length === 0 && rejected.length === 0 && incomplete.length === 0 };
}

// ───────── 요청서 수정 ─────────

export const DOCUMENT_EDIT_LIMIT = 2000;

/** 담당자가 고친 요청서 문구를 저장한다. text 는 가린 텍스트. 비거나 원래 초안과 같으면 수정을 지운다. */
export function setDocumentEdit(review, dept, text, now, by = "") {
  const original = (review.documents?.requests ?? []).find((r) => isObject(r) && r.departmentId === dept.id);
  if (!original) return review;
  const next = typeof text === "string" ? text.trim().slice(0, DOCUMENT_EDIT_LIMIT) : "";
  const edits = { ...(review.documentEdits ?? {}) };
  const had = Object.hasOwn(edits, dept.id);
  let logText;
  if (next === "" || next === String(original.message ?? "").trim()) {
    if (!had) return review;
    delete edits[dept.id];
    logText = `${dept.name} 요청서 문구를 원래 초안으로 되돌림`;
  } else {
    if (had && edits[dept.id].text === next) return review;
    edits[dept.id] = { text: next, at: now, by };
    logText = `${dept.name} 요청서 문구 수정`;
  }
  return { ...review, documentEdits: edits, edits: [...review.edits, { at: now, text: logText, ...(by ? { by } : {}) }] };
}

/** 표시·복사·보고서에 쓸 요청서 목록: 담당자가 고친 문구가 있으면 그것을 쓴다(edited: true). */
export function effectiveRequests(review) {
  const edits = isObject(review?.documentEdits) ? review.documentEdits : {};
  return (Array.isArray(review?.documents?.requests) ? review.documents.requests : [])
    .filter((r) => isObject(r))
    .map((r) => (isObject(edits[r.departmentId]) ? { ...r, message: edits[r.departmentId].text, edited: true, originalMessage: r.message } : { ...r, edited: false }));
}

/** 누가 했는지 표시: 비어 있으면 "담당자(이름 미입력)". */
export function reviewerLabel(name) {
  const s = typeof name === "string" ? name.trim() : "";
  return s === "" ? "담당자(이름 미입력)" : s;
}

// ───────── AI 호출 비용 ─────────

/** 모델 id(예: "au.anthropic.claude-sonnet-4-6")에 맞는 단가 행. */
export function findPricing(modelId, pricing) {
  const id = String(modelId ?? "");
  return (Array.isArray(pricing) ? pricing : []).find((p) => p && typeof p.id === "string" && p.id !== "" && id.includes(p.id)) ?? null;
}

/** 호출 1회의 비용(USD). 단가표에 없는 모델이면 null, 모델을 부르지 않았으면 0. */
export function callCostUsd(meta, pricing) {
  if (!isObject(meta)) return null;
  if (meta.model === "none") return 0;
  const price = findPricing(meta.model, pricing);
  if (!price) return null;
  const input = isNum(meta.inputTokens) ? meta.inputTokens : 0;
  const output = isNum(meta.outputTokens) ? meta.outputTokens : 0;
  return (input * price.inputPerM + output * price.outputPerM) / 1_000_000;
}

/**
 * 한 건 심사의 AI 호출 요약. 사전 계산 결과는 이번에 든 비용이 아니므로 따로 센다.
 * 반환: { calls: [{ step, model, inputTokens, outputTokens, latencyMs, costUsd, source }], liveUsd, liveCount, cachedUsd, cachedCount, unpriced }
 */
export function summarizeCalls(review, pricing) {
  const calls = [];
  let liveUsd = 0;
  let liveCount = 0;
  let cachedUsd = 0;
  let cachedCount = 0;
  let unpriced = 0;
  for (const step of AI_STEPS) {
    const result = review[step];
    if (!isObject(result) || !isObject(result.meta)) continue;
    const source = review.stepInfo?.[step]?.source === "cache" || result.meta.cached === true ? "cache" : "live";
    const costUsd = callCostUsd(result.meta, pricing);
    calls.push({
      step,
      model: String(result.meta.model ?? ""),
      inputTokens: result.meta.inputTokens,
      outputTokens: result.meta.outputTokens,
      latencyMs: result.meta.latencyMs,
      costUsd,
      source,
    });
    if (costUsd === null) unpriced += 1;
    if (source === "cache") {
      cachedCount += 1;
      cachedUsd += costUsd ?? 0;
    } else {
      liveCount += 1;
      liveUsd += costUsd ?? 0;
    }
  }
  return { calls, liveUsd, liveCount, cachedUsd, cachedCount, unpriced };
}

// ───────── 큐 정렬 ─────────

/** 큐의 순서: 확인 필요 → 대기 → 확정, 같은 상태 안에서는 접수 순. rows: [{ status, index, … }] */
export function sortQueue(rows) {
  const rank = { error: 0, needs_check: 0, waiting: 1, confirmed: 2 };
  return [...rows].sort((a, b) => (rank[a.status] ?? 1) - (rank[b.status] ?? 1) || a.index - b.index);
}

// ───────── 요청 본문 ─────────

/**
 * 서버에 보낼 Case. 자유 서술·실물은 브라우저에서 이미 가린 텍스트를 넣는다(서버도 다시 가린다).
 * 담당자가 고친 신청서 값을 덮어쓴다.
 */
export function buildCasePayload(caseObj, masked, overrideForm, maskText) {
  const mask = (v) => (typeof v === "string" ? maskText(v).text : v);
  const form = { ...(caseObj.form ?? {}), ...(overrideForm ?? {}) };
  for (const key of ["tool", "owner", "backupOwner"]) form[key] = mask(form[key]);
  return {
    id: caseObj.id,
    title: mask(caseObj.title),
    team: mask(caseObj.team),
    applicant: mask(caseObj.applicant),
    kind: caseObj.kind,
    description: masked.description,
    form,
    artifacts: caseObj.artifacts ? { prompt: masked.prompt, sample: masked.sample } : null,
  };
}

/**
 * 대장 대조에 보낼 대장: 시드 + 화면에서 등록한 건. 같은 건에서 등록한 항목은 뺀다(자기 자신과 겹치므로).
 * 상한(12건)을 넘으면 시드를 먼저, 등록분은 최근 것부터 넣는다.
 * 반환: { entries: RegistryEntry[], omitted: number }
 */
export function pickRegistryForRequest(seedEntries, storedRecords, caseId, limit = INPUT_LIMITS.registry) {
  const stored = (Array.isArray(storedRecords) ? storedRecords : [])
    .filter((r) => isObject(r) && isObject(r.entry) && r.caseId !== caseId)
    .sort((a, b) => String(b.registeredAt ?? "").localeCompare(String(a.registeredAt ?? "")))
    .map((r) => r.entry);
  const all = [...seedEntries, ...stored];
  const seen = new Set();
  const unique = all.filter((e) => {
    if (!e || typeof e.id !== "string" || seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
  return { entries: unique.slice(0, limit), omitted: Math.max(0, unique.length - limit) };
}

export function buildExtractRequest(casePayload) {
  return { case: casePayload };
}

export function buildRegistryRequest(casePayload, extract, entries) {
  return {
    case: casePayload,
    extract: { summary: extract?.summary ?? "", steps: Array.isArray(extract?.steps) ? extract.steps : [] },
    registry: entries,
  };
}

/** 요청서 초안 요청(계약서 2.6절). 등급·판정·조건·금액·부서 목록은 규칙 계산과 담당자 확정 값을 그대로 넣는다. */
export function buildDocumentsRequest({ casePayload, extract, registry, assessment, verdict, verdictLabels, entries, reviewerNote }) {
  const matches = Array.isArray(registry?.matches) ? registry.matches : [];
  return {
    case: casePayload,
    summary: extract?.summary ?? "",
    steps: Array.isArray(extract?.steps) ? extract.steps : [],
    tier: assessment.tier,
    tierReasons: assessment.tierReasons,
    verdict,
    verdictLabel: verdictLabels[verdict] ?? verdict,
    // 규칙이 낸 제안 이유는 담당자가 그 제안대로 확정했을 때만 보낸다(다른 판정을 골랐다면 그 이유가 아니다).
    verdictReason: verdict === assessment.suggestedVerdict && typeof assessment.verdictReason === "string" ? assessment.verdictReason : "",
    conditions: assessment.conditions,
    retroactive: assessment.retroactive,
    cost: {
      netSavingKrw: assessment.cost.netSavingKrw,
      paybackMonths: assessment.cost.paybackMonths,
      monthlyAiKrw: assessment.cost.monthlyAiKrw,
    },
    registry: { recommendation: registry?.recommendation ?? "new", matches },
    registryEntries: entries,
    departments: Array.isArray(assessment.departments) ? assessment.departments : [],
    reviewerNote: typeof reviewerNote === "string" ? reviewerNote : "",
  };
}

/**
 * 요청서 초안의 내용을 좌우하는 값만 모은 서명. 사전 계산 결과 가운데 이번 확정과 같은 조건으로 쓴 초안을 찾는 데 쓴다.
 * 등급·판정·조건·소급 조치·부서별 이유와 확인 항목·담당자 메모가 같으면 같은 문자열이 나온다.
 */
export function documentsSignature(body) {
  const list = (v) => (Array.isArray(v) ? v.map((x) => String(x)) : []);
  return JSON.stringify({
    tier: body?.tier ?? null,
    verdict: body?.verdict ?? "",
    tierReasons: list(body?.tierReasons),
    conditions: list(body?.conditions),
    retroactive: list(body?.retroactive),
    departments: (Array.isArray(body?.departments) ? body.departments : []).map((d) => [String(d?.id ?? ""), list(d?.reasons), list(d?.checks)]),
    note: typeof body?.reviewerNote === "string" ? body.reviewerNote.trim() : "",
  });
}

/**
 * 사전 계산 결과에서 이번 확정에 쓸 요청서 초안을 고른다.
 * 같은 조건으로 미리 써 둔 초안(documentVariants)이 있으면 그것을, 없으면 수정 전 기준 초안을 돌려준다.
 * 반환: { result, exact } — exact 가 false 이면 이번 확정과 다른 조건으로 쓴 문장이다.
 */
export function pickCachedDocuments(entry, signature) {
  if (!isObject(entry)) return { result: null, exact: false };
  const variants = Array.isArray(entry.documentVariants) ? entry.documentVariants : [];
  const hit = variants.find((v) => isObject(v) && v.signature === signature && isValidResult("documents", v.documents));
  if (hit) return { result: hit.documents, exact: true };
  const base = isValidResult("documents", entry.documents) ? entry.documents : null;
  return { result: base, exact: base !== null && entry.documentsSignature === signature };
}

// ───────── 대장 등록 ─────────

/** 반려와 기존 봇으로 통합은 새 봇이 생기지 않으므로 대장에 올리지 않는다. */
export function canRegister(verdict) {
  return verdict === "register_only" || verdict === "promote" || verdict === "conditional" || verdict === "pilot";
}

/** 확정된 건을 RegistryEntry(계약서 2.5절)로 만든다. 등급과 범위는 심사 결과를 반영한다. */
export function buildRegistryEntry({ id, caseObj, review, assessment, verdict, maskedDescription }) {
  const form = { ...(caseObj.form ?? {}), ...(review.overrides?.form ?? {}) };
  const scope = verdict === "register_only" ? "personal" : Object.hasOwn(SCOPE_LABELS, form.desiredScope) ? form.desiredScope : "personal";
  const summary = typeof review.extract?.summary === "string" ? review.extract.summary.trim() : "";
  const description = summary !== "" ? summary : String(maskedDescription ?? "").trim().slice(0, 300);
  return {
    id,
    name: String(caseObj.title ?? "").trim() || "(제목 없음)",
    team: String(caseObj.team ?? "").trim(),
    owner: String(form.owner ?? "").trim(),
    tool: String(form.tool ?? "").trim(),
    accountType: Object.hasOwn(ACCOUNT_LABELS, form.accountType) ? form.accountType : "none",
    tier: assessment.tier,
    scope,
    description,
    steps: (Array.isArray(review.extract?.steps) ? review.extract.steps : []).map((s) => String(s?.name ?? "").trim()).filter(Boolean),
  };
}

// ───────── 가정값 ─────────

/** 저장된 가정값에서 쓸 수 있는 숫자(유한하고 0보다 큼)만 남긴다. */
export function sanitizeAssumptions(stored) {
  const out = {};
  if (!isObject(stored)) return out;
  for (const { key } of ASSUMPTION_FIELDS) {
    const n = typeof stored[key] === "number" ? stored[key] : Number.NaN;
    if (Number.isFinite(n) && n > 0) out[key] = n;
  }
  return out;
}

/** 화면 입력 문자열을 가정값 숫자로 바꾼다. 쓸 수 없으면 null. */
export function parseAssumptionInput(text) {
  const s = String(text ?? "").trim().replace(/,/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** 기본 가정값 위에 담당자가 바꾼 값과 승인 도구 목록을 얹는다. */
export function effectiveAssumptions(defaults, stored, approvedTools) {
  return {
    ...defaults,
    ...sanitizeAssumptions(stored),
    approvedTools: Array.isArray(approvedTools) ? approvedTools : defaults.approvedTools,
  };
}

// ───────── 직접 입력 ─────────

const NUMBER_FIELDS = [
  ["monthlyCount", "월 처리 건수"],
  ["minutesPerItem", "건당 시간(분)"],
  ["reviewMinutesPerItem", "건당 검수 시간(분)"],
  ["inputCharsPerItem", "건당 입력 글자 수"],
  ["outputCharsPerItem", "건당 출력 글자 수"],
  ["users", "사용 인원"],
  ["buildHours", "구축 공수(시간)"],
  ["maintainHoursPerMonth", "월 유지보수(시간)"],
];

/**
 * 직접 입력 양식의 값으로 Case(계약서 2.1절)를 만든다.
 * 반환: { caseObj, errors } — errors 는 { 필드 이름: 한국어 문장 }. 비어 있으면 통과.
 */
export function buildCaseFromInput(input, id) {
  const errors = {};
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const title = str(input.title);
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const prompt = typeof input.prompt === "string" ? input.prompt.replace(/\s+$/, "") : "";
  const sample = typeof input.sample === "string" ? input.sample.replace(/\s+$/, "") : "";

  if (title === "") errors.title = "제목을 입력해 주세요.";
  else if (title.length > 200) errors.title = "제목은 200자까지 입력할 수 있어요.";
  if (description === "") errors.description = "업무 설명을 입력해 주세요.";
  else if (description.length > INPUT_LIMITS.description) errors.description = `설명은 ${fmtNumber(INPUT_LIMITS.description)}자까지 입력할 수 있어요.`;
  if (prompt.length > INPUT_LIMITS.prompt) errors.prompt = `프롬프트는 ${fmtNumber(INPUT_LIMITS.prompt)}자까지 입력할 수 있어요.`;
  if (sample.length > INPUT_LIMITS.sample) errors.sample = `샘플은 ${fmtNumber(INPUT_LIMITS.sample)}자까지 입력할 수 있어요.`;

  const form = {};
  for (const [key, label] of NUMBER_FIELDS) {
    const raw = input[key];
    const n = typeof raw === "number" ? raw : String(raw ?? "").trim() === "" ? Number.NaN : Number(String(raw).replace(/,/g, ""));
    if (!Number.isFinite(n) || n < 0) errors[key] = `${label}: 0 이상의 숫자를 입력해 주세요.`;
    else if (key === "users" && !Number.isInteger(n)) errors[key] = `${label}: 사람 수는 정수로 입력해 주세요.`;
    else form[key] = n;
  }
  form.tool = str(input.tool).slice(0, 100);
  form.accountType = Object.hasOwn(ACCOUNT_LABELS, input.accountType) ? input.accountType : "none";
  form.declaredPersonalData = input.declaredPersonalData === true;
  form.owner = str(input.owner).slice(0, 60);
  form.backupOwner = str(input.backupOwner).slice(0, 60);
  form.desiredScope = Object.hasOwn(SCOPE_LABELS, input.desiredScope) ? input.desiredScope : "team";
  form.batchable = input.batchable === true;

  const caseObj = {
    id,
    title,
    team: str(input.team).slice(0, 100),
    applicant: str(input.applicant).slice(0, 100),
    kind: input.kind === "new" ? "new" : "promote",
    description,
    form: {
      monthlyCount: form.monthlyCount,
      minutesPerItem: form.minutesPerItem,
      reviewMinutesPerItem: form.reviewMinutesPerItem,
      inputCharsPerItem: form.inputCharsPerItem,
      outputCharsPerItem: form.outputCharsPerItem,
      users: form.users,
      tool: form.tool,
      accountType: form.accountType,
      declaredPersonalData: form.declaredPersonalData,
      owner: form.owner,
      backupOwner: form.backupOwner,
      desiredScope: form.desiredScope,
      buildHours: form.buildHours,
      maintainHoursPerMonth: form.maintainHoursPerMonth,
      batchable: form.batchable,
    },
    artifacts: prompt.trim() === "" && sample.trim() === "" ? null : { prompt, sample },
  };
  return { caseObj, errors, warnings: inputWarnings(form) };
}

/** 막지는 않지만 제출 전에 확인을 받을 값: 건당 시간 0분, 검수 시간이 지금 시간보다 김(절감이 음수). */
export function inputWarnings(form) {
  const out = [];
  if (isNum(form?.minutesPerItem) && form.minutesPerItem === 0) out.push("건당 시간(분): 0분이면 절감액이 0원 이하로 계산돼요.");
  if (isNum(form?.minutesPerItem) && isNum(form?.reviewMinutesPerItem) && form.reviewMinutesPerItem > form.minutesPerItem) {
    out.push(`건당 검수 시간(분): 지금 시간(${fmtNumber(form.minutesPerItem)}분)보다 길어 절감액이 음수로 계산돼요.`);
  }
  return out;
}

/** 저장돼 있던 직접 입력 건이 화면에 쓸 수 있는 모양인지 확인한다. */
export function isUsableCase(c) {
  return isObject(c) && typeof c.id === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(c.id) && typeof c.title === "string" && isObject(c.form);
}

// ───────── 비용 표 ─────────

/** 비용 요약 행([이름, 값]). ④ 화면과 보고서가 같이 쓴다. form 은 담당자 수정을 덮어쓴 신청서 값. */
export function buildCostRows(cost, form) {
  return [
    ["월 처리 건수", isNum(form.monthlyCount) ? `${fmtNumber(form.monthlyCount)}건` : "-"],
    [
      "건당 입력",
      `${fmtNumber(Math.round(cost.inputChars))}자 → ${fmtTokens(cost.inputTokens)}${
        isNum(form.inputCharsPerItem) && Math.round(cost.inputChars) !== Math.round(form.inputCharsPerItem)
          ? ` (실물로 잰 값: 프롬프트 + 샘플 한 건 평균. 신청서 추정 ${fmtNumber(form.inputCharsPerItem)}자 대신 사용)`
          : ""
      }`,
    ],
    ["건당 출력", `${isNum(form.outputCharsPerItem) ? fmtNumber(form.outputCharsPerItem) : "-"}자 → ${fmtTokens(cost.outputTokens)}`],
    ["계산 모델", cost.modelLabel || "-"],
    ["월 AI 비용", `${fmtKrw(cost.monthlyAiKrw)}${form.batchable === true ? " (배치 처리, 단가 절반)" : ""}`],
    ["절감 시간", `월 ${fmtHours(cost.savedHours)}`],
    ["검수 시간", `월 ${fmtHours(cost.reviewHours)}`],
    ["유지보수", `월 ${fmtHours(cost.maintainHours)}`],
    ["월 순절감액", fmtKrw(cost.netSavingKrw)],
    ["회수 기간", `${fmtPayback(cost.paybackMonths)} (구축 ${isNum(form.buildHours) ? fmtHours(form.buildHours) : "-"})`],
  ];
}

// ───────── 보고서 ─────────

/**
 * 보고서 한 건의 내용을 화면과 텍스트가 같이 쓰는 구조로 만든다.
 * 표·수치·조건은 심사 결과(assessment)에서 그대로 가져오고, AI 문장은 요약과 부서별 요청서에만 쓴다.
 *
 * ctx: { caseObj, review, scanResult, assessment, verdict, assumptions, registryEntries, pricing, labels, notes, generatedAt }
 *   labels: { VERDICTS, FACT_KEYS, FACT_LABELS, FINDING_LABELS }
 *   notes: 가정값 설명(ASSUMPTION_NOTES)
 */
export function buildReportModel(ctx) {
  const { caseObj, review, scanResult, assessment, verdict, assumptions, registryEntries, pricing, labels, notes, generatedAt } = ctx;
  const { VERDICTS, FACT_KEYS, FACT_LABELS, FINDING_LABELS } = labels;
  const form = { ...(caseObj.form ?? {}), ...(review.overrides?.form ?? {}) };
  const cost = assessment.cost;
  const docs = review.documents;
  const docsInfo = review.stepInfo?.documents ?? null;
  const entryById = new Map((registryEntries ?? []).map((e) => [e.id, e]));

  const info = [
    ["제목", caseObj.title],
    ["신청 팀", orDash(caseObj.team)],
    ["신청자", orDash(caseObj.applicant)],
    ["유형", KIND_LABELS[caseObj.kind] ?? KIND_LABELS.new],
    ["도구", orDash(form.tool)],
    ["계정 종류", ACCOUNT_LABELS[form.accountType] ?? ACCOUNT_LABELS.none],
    ["소유자", orDash(form.owner)],
    ["대체 담당자", orDash(form.backupOwner)],
    ["희망 범위", SCOPE_LABELS[form.desiredScope] ?? "-"],
    ["사용 인원", isNum(form.users) ? `${fmtNumber(form.users)}명` : "-"],
    ["신청자 신고", form.declaredPersonalData === true ? "개인정보 있음" : "개인정보 없음"],
    ["확정 시각", review.confirmed ? fmtDateTime(review.confirmed.at) : "(미확정)"],
    ["확정한 사람", review.confirmed ? reviewerLabel(review.confirmed.by) : "(미확정)"],
  ];

  const findings = (Array.isArray(scanResult?.findings) ? scanResult.findings : []).map(
    (f) => `${SOURCE_LABELS[f.source] ?? f.source} ${f.line}행 · ${FINDING_LABELS[f.type] ?? f.type} · ${f.preview}`,
  );

  const facts = FACT_KEYS.map((key) => {
    const fact = assessment.facts[key] ?? {};
    return {
      key,
      question: FACT_LABELS[key] ?? key,
      value: FACT_VALUE_LABELS[fact.value] ?? "모름",
      risky: fact.risky === true,
      quote: typeof fact.quote === "string" ? fact.quote : "",
      source: SOURCE_LABELS[fact.source] ?? "없음",
      verified: fact.verified === true,
      origin: ORIGIN_LABELS[fact.origin] ?? "없음",
      basis: BASIS_LABELS[fact.basis] ?? BASIS_LABELS.none,
      supported: fact.supported === true ? true : fact.supported === false ? false : null,
      supportReason: typeof fact.supportReason === "string" ? fact.supportReason : "",
    };
  });

  const steps = (Array.isArray(review.extract?.steps) ? review.extract.steps : []).map((s, i) => ({
    no: i + 1,
    name: String(s?.name ?? ""),
    detail: String(s?.detail ?? ""),
    mode: STEP_MODE_LABELS[s?.mode] ?? "사람 확인",
    reason: String(s?.reason ?? ""),
  }));

  const matches = (Array.isArray(review.registry?.matches) ? review.registry.matches : [])
    .filter((m) => m && m.overlap !== "none")
    .map((m) => {
      const entry = entryById.get(m.registryId);
      return {
        id: m.registryId,
        name: entry ? entry.name : m.registryId,
        team: entry ? entry.team : "",
        owner: entry ? entry.owner : "",
        overlap: OVERLAP_LABELS[m.overlap] ?? m.overlap,
        steps: Array.isArray(m.overlappingSteps) ? m.overlappingSteps : [],
        reason: String(m.reason ?? ""),
      };
    });

  const costRows = buildCostRows(cost, form);
  const requestById = new Map(effectiveRequests(review).map((r) => [r.departmentId, r]));
  const departments = (Array.isArray(assessment.departments) ? assessment.departments : []).map((d) => {
    const req = requestById.get(d.id);
    const status = review.replies?.[d.id]?.status ?? "pending";
    return {
      id: d.id,
      name: d.name,
      reasons: [...d.reasons],
      checks: [...d.checks],
      message: req ? String(req.message ?? "") : "",
      drafted: req ? req.drafted ?? "ai" : "none",
      status,
      statusLabel: `${REPLY_LABELS[status] ?? REPLY_LABELS.pending}${
        status !== "pending" && (review.replies?.[d.id]?.note ?? "") !== "" ? `(${status === "rejected" ? "사유" : "조건"}: ${review.replies[d.id].note})` : ""
      }`,
    };
  });
  const gate = departmentGate(assessment, review.replies);

  const suggested = assessment.suggestedVerdict;
  const assumptionRows = ASSUMPTION_FIELDS.map((f) => [
    f.label,
    `${fmtNumber(assumptions?.[f.key], f.key === "hourlyKrw" || f.key === "usdKrw" ? 0 : 2)} ${f.unit}`,
    notes?.[f.key] ?? "가정값",
  ]);
  const priceRows = (Array.isArray(pricing) ? pricing : []).map(
    (p) => `${p.label}: 입력 $${fmtNumber(p.inputPerM, 2)} · 출력 $${fmtNumber(p.outputPerM, 2)} (100만 토큰당, ${p.checkedAt} 확인)`,
  );

  const calls = summarizeCalls(review, pricing);

  return {
    title: `AX 게이트 심사 보고서 — ${caseObj.title}`,
    generatedAt: fmtDateTime(generatedAt),
    info,
    retroactive: [...assessment.retroactive],
    summary: docs && typeof docs.summary === "string" ? docs.summary : "",
    businessSummary: typeof review.extract?.summary === "string" ? review.extract.summary : "",
    docsSource: docs ? (docsInfo?.source === "cache" || docs.meta?.cached === true ? "cache" : "live") : "none",
    docsError: docsInfo && typeof docsInfo.error === "string" ? docsInfo.error : "",
    tier: { tier: assessment.tier, text: tierText(assessment.tier), reasons: [...assessment.tierReasons] },
    mismatch: describeMismatch(scanResult, FINDING_LABELS),
    findings,
    facts,
    steps,
    registry: {
      recommendation: RECOMMENDATION_LABELS[review.registry?.recommendation] ?? RECOMMENDATION_LABELS.new,
      ran: Boolean(review.registry),
      matches,
    },
    costRows,
    value: { level: VALUE_LEVEL_LABELS[assessment.value.level] ?? "-", reason: assessment.value.reason },
    departments,
    gate: { required: gate.required.length, approved: gate.approved.length, pending: gate.pending.length, rejected: gate.rejected.length, ok: gate.ok },
    verdict: {
      key: verdict,
      label: VERDICTS[verdict] ?? verdict,
      suggestedLabel: VERDICTS[suggested] ?? suggested,
      differs: verdict !== suggested,
      reason: assessment.verdictReason,
      note: review.confirmed ? review.confirmed.note : review.note,
      conditions: [...assessment.conditions],
      openQuestions: (assessment.questions ?? []).map((q) => q.text),
    },
    edits: review.edits.map((e) => `${fmtDateTime(e.at)} · ${e.text}${typeof e.by === "string" && e.by !== "" ? ` (${e.by})` : ""}`),
    assumptionRows,
    approvedTools: Array.isArray(assumptions?.approvedTools) ? assumptions.approvedTools : [],
    priceRows,
    calls,
    disclaimer: DISCLAIMER,
  };
}

/** 보고서를 복사용 텍스트로 만든다. */
export function buildReportText(model) {
  const out = [];
  const section = (title) => out.push("", `■ ${title}`);
  const bullets = (items, empty = "(없음)") => {
    if (items.length === 0) out.push(`- ${empty}`);
    else for (const item of items) out.push(`- ${item}`);
  };

  out.push(model.title, `작성 시각: ${model.generatedAt}`);

  section("건 정보");
  for (const [label, value] of model.info) out.push(`${label}: ${value}`);

  if (model.retroactive.length > 0) {
    section("소급 조치(먼저 할 일)");
    model.retroactive.forEach((item, i) => out.push(`${i + 1}. ${item}`));
  }

  section("요약");
  if (model.businessSummary) out.push(`업무: ${model.businessSummary}`);
  if (model.summary) out.push(`심사 결과(AI 초안${model.docsSource === "cache" ? ", 사전 계산 결과" : ""}): ${model.summary}`);
  else out.push("심사 결과 요약: AI 요약이 없습니다.");

  section("등급과 근거");
  out.push(model.tier.text);
  bullets(model.tier.reasons);

  section("결정적 검사(정규식)");
  if (model.mismatch) out.push(`경고: ${model.mismatch}`);
  bullets(model.findings, "탐지 없음");

  section("사실 표");
  for (const f of model.facts) {
    const quote = f.quote ? `"${f.quote}"` : "(인용 없음)";
    const support = f.supported === true ? " · 근거 검증 통과" : f.supported === false ? ` · 근거 검증 탈락(${f.supportReason})` : "";
    out.push(`- ${f.question}: ${f.value}${f.risky ? " [위험]" : ""} · 값의 출처 ${f.origin} · ${f.basis} ${quote} · 출처 ${f.source} · ${f.verified ? "원문 확인" : "원문 미확인"}${support}`);
  }

  section("단계 분해");
  if (model.steps.length === 0) out.push("- (없음)");
  for (const s of model.steps) out.push(`${s.no}. ${s.name} [${s.mode}] ${s.detail}${s.reason ? ` — ${s.reason}` : ""}`);

  section("대장 대조");
  out.push(`권고: ${model.registry.ran ? model.registry.recommendation : "(대조하지 않음)"}`);
  for (const m of model.registry.matches) {
    out.push(`- ${m.name}(${[m.team, m.owner].filter(Boolean).join(", ") || m.id}) · ${m.overlap} · 겹치는 단계: ${m.steps.join(", ") || "-"} · ${m.reason}`);
  }

  section("비용");
  for (const [label, value] of model.costRows) out.push(`${label}: ${value}`);
  out.push(`자동화 가치: ${model.value.level} — ${model.value.reason}`);

  section("판정과 조건");
  out.push(`판정: ${model.verdict.label}${model.verdict.differs ? ` (규칙 제안: ${model.verdict.suggestedLabel})` : " (규칙 제안과 같음)"}`);
  out.push(`제안 이유: ${model.verdict.reason}`);
  if (model.verdict.note) out.push(`담당자 메모: ${model.verdict.note}`);
  out.push("승격 조건:");
  bullets(model.verdict.conditions);
  if (model.verdict.openQuestions.length > 0) {
    out.push("확정 시점에 남아 있던 확인 필요 항목:");
    bullets(model.verdict.openQuestions);
  }

  section(`유관부서 확인(${model.gate.approved}/${model.gate.required} 승인${model.gate.rejected > 0 ? `, 반려 ${model.gate.rejected}` : ""})`);
  if (model.departments.length === 0) out.push("- 확인할 부서 없음");
  for (const d of model.departments) {
    out.push(`- ${d.name} [${d.statusLabel}] 이유: ${d.reasons.join(", ")} / 확인 요청: ${d.checks.join(", ")}`);
    if (d.message) out.push(`  요청서 초안(${d.drafted === "ai" ? "AI" : "규칙 문장"}, 발송되지 않음): ${d.message}`);
  }

  section("수정 기록");
  bullets(model.edits, "담당자 수정 없음");

  section("사용한 가정값");
  for (const [label, value, note] of model.assumptionRows) out.push(`- ${label}: ${value} — ${note}`);
  out.push(`- 승인 도구 목록: ${model.approvedTools.join(", ") || "(없음)"}`);
  for (const row of model.priceRows) out.push(`- 단가 ${row}`);

  out.push("", model.disclaimer);
  return out.join("\n");
}
