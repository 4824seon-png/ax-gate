// AX 게이트 화면. 상태 보관, 해시 라우팅, 단계 실행, 화면 그리기를 맡는다.
// 순수 계산은 /logic.js 와 /shared/*.js 에 있고, 여기서는 DOM 과 저장소만 다룬다.
// AI·사용자 입력에서 온 문자열은 dom.js 의 h()를 거쳐 텍스트 노드로만 들어간다(innerHTML 을 쓰지 않는다).
import { scan, maskText, FINDING_LABELS } from "/shared/scanner.js";
import { evaluate, FACT_KEYS, FACT_LABELS, VERDICTS } from "/shared/rules.js";
import { PRICING, PRICING_NOTE, DEFAULT_ASSUMPTIONS, ASSUMPTION_NOTES } from "/shared/pricing.js";
import { CASES, REGISTRY, APPROVED_TOOLS, RECEIVED_DAYS_AGO } from "/data/seeds.js";
import * as L from "/logic.js";
import { h, badge, table, dl, list, maskedNodes } from "/dom.js";

const KEYS = L.STORAGE_KEYS;
const FETCH_TIMEOUT_MS = 120_000;
const ERROR_CODE_LABELS = {
  limit: "일일 호출 한도",
  refusal: "AI 응답 거절·형식 오류",
  invalid: "입력 오류",
  server: "서버 오류",
  network: "연결 오류",
  nocache: "사전 계산 결과 없음",
};

const $ = (id) => document.getElementById(id);
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nowIso = () => new Date().toISOString();

// ───────── 상태 ─────────

// 저장되는 상태
const state = {
  reviews: {}, // 건 id → 심사 진행 상태
  registry: [], // 화면에서 대장에 등록한 기록 [{ entry: RegistryEntry, caseId, registeredAt, verdict }]
  customCases: [], // 직접 입력한 건
  assumptionInput: {}, // 담당자가 바꾼 가정값
  mode: "live", // "live" 실시간 호출 | "cache" 사전 계산 결과
  reviewer: "", // 상단에 적은 담당자 이름(가린 값, 인증 아님)
  assumptionLog: [], // 가정값 변경 기록 [{ at, by, label, from, to }]
};

// 저장하지 않는 상태
const runtime = {
  run: null, // 실행 중인 단계 { caseId, step, startedAt }
  timer: null,
  lastRouteKey: null,
  justChanged: false, // 방금 등급·판정 제안이 바뀌었는지(강조 표시용)
  logOpen: false, // 좁은 화면에서 실행 로그를 펼쳤는지
  draft: null, // 직접 입력 양식에 적던 값
  draftErrors: {},
  assumptionError: "",
  storageFailed: false,
  toastTimer: null,
  pointerDown: false, // 마우스·손가락을 누르고 있는 중인지
  renderPending: false,
  pendingReason: null, // 등급을 낮추는 사실 수정의 사유를 받는 중 { caseId, key, value }
  editingDoc: null, // 고치는 중인 요청서 "건 id:부서 id"
  openSteps: new Set(), // 확정 뒤 접힌 단계 중 펼친 것(저장하지 않는다)
  openReport: false, // 07 보고서 본문을 펼쳤는지
  queueQuery: "", // 큐 검색어(저장하지 않는다)
  queueStatus: "all", // 큐 상태 거르기(저장하지 않는다)
};

let CACHE = {}; // 사전 계산 결과. 파일이 없으면 빈 객체로 둔다.
const scanMemo = new Map();

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    return value === null || value === undefined ? fallback : value;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    runtime.storageFailed = true; // 저장소가 막혀 있어도 화면은 계속 동작한다
  }
}

function loadState() {
  const rawReviews = loadJson(KEYS.reviews, {});
  state.reviews = {};
  if (isObject(rawReviews)) {
    for (const [id, raw] of Object.entries(rawReviews)) state.reviews[id] = L.normalizeReview(raw);
  }
  const rawRegistry = loadJson(KEYS.registry, []);
  state.registry = Array.isArray(rawRegistry)
    ? rawRegistry.filter((r) => isObject(r) && isObject(r.entry) && typeof r.entry.id === "string")
    : [];
  const rawCases = loadJson(KEYS.cases, []);
  state.customCases = Array.isArray(rawCases) ? rawCases.filter(L.isUsableCase) : [];
  state.assumptionInput = L.sanitizeAssumptions(loadJson(KEYS.assumptions, {}));
  state.mode = loadJson(KEYS.mode, "live") === "cache" ? "cache" : "live";
  state.guideHidden = loadJson(GUIDE_KEY, false) === true;
  const reviewer = loadJson(REVIEWER_KEY, "");
  state.reviewer = typeof reviewer === "string" ? reviewer.slice(0, 60) : "";
  const log = loadJson(ASSUMPTION_LOG_KEY, []);
  state.assumptionLog = Array.isArray(log) ? log.filter((r) => isObject(r) && typeof r.label === "string").slice(-50) : [];
}

const GUIDE_KEY = "axgate.guideHidden.v1";
const REVIEWER_KEY = "axgate.reviewer.v1";
const ASSUMPTION_LOG_KEY = "axgate.assumptionLog.v1";

const allCases = () => [...CASES, ...state.customCases];
const findCase = (id) => allCases().find((c) => c.id === id) ?? null;
const isSeedCase = (id) => CASES.some((c) => c.id === id);
const getReview = (id) => state.reviews[id] ?? L.emptyReview();
const who = () => L.reviewerLabel(state.reviewer);

/** 새로 생긴 수정 기록 줄에 담당자 이름을 붙인다. */
function stampEdits(prev, next) {
  const from = prev.edits.length;
  if (next === prev || next.edits.length <= from) return next;
  return { ...next, edits: next.edits.map((item, i) => (i >= from && !item.by ? { ...item, by: who() } : item)) };
}

/** 사람이 한 일을 실행 로그에 이름과 함께 남긴다. */
function humanLog(review, entry) {
  return L.appendLog(review, { ...entry, actor: "human", by: who() });
}
const assumptions = () => L.effectiveAssumptions(DEFAULT_ASSUMPTIONS, state.assumptionInput, APPROVED_TOOLS);
const allRegistryEntries = () => [...REGISTRY, ...state.registry.map((r) => r.entry)];

function setReview(id, review) {
  state.reviews[id] = review;
  saveJson(KEYS.reviews, state.reviews);
}

function scanOf(caseObj) {
  if (!scanMemo.has(caseObj.id)) scanMemo.set(caseObj.id, scan(caseObj));
  return scanMemo.get(caseObj.id);
}

/** 지금의 수정과 가정값으로 규칙을 다시 계산한다. */
function liveAssessment(caseObj, review) {
  return evaluate(caseObj, scanOf(caseObj), review.extract, review.registry, review.overrides, { ...assumptions(), registryEntries: allRegistryEntries() });
}

/** 화면에 보여 줄 심사 결과: 확정된 건은 확정 시점의 값, 아니면 지금 계산한 값. ④ 실행 전이면 null. */
function shownAssessment(caseObj, review) {
  if (review.confirmed) return review.confirmed.assessment;
  return review.evaluated ? liveAssessment(caseObj, review) : null;
}

function mergedForm(caseObj, review) {
  return { ...(caseObj.form ?? {}), ...(review.overrides?.form ?? {}) };
}

// ───────── 사전 계산 결과와 API 호출 ─────────

const isValidResult = L.isValidResult;

function cacheFor(caseId, step) {
  const entry = isObject(CACHE) ? CACHE[caseId] : null;
  const result = isObject(entry) ? entry[step] : null;
  return isValidResult(step, result) ? result : null;
}

const cacheReady = (async () => {
  try {
    const mod = await import("/data/cache.js");
    if (mod && isObject(mod.CACHE)) CACHE = mod.CACHE;
  } catch {
    CACHE = {}; // 파일이 아직 없거나 읽지 못하면 사전 계산 결과 없이 동작한다
  }
})();

function apiError(message, code) {
  return Object.assign(new Error(message), { code });
}

async function postJson(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    throw apiError(
      err && err.name === "AbortError"
        ? `응답이 ${FETCH_TIMEOUT_MS / 1000}초 안에 오지 않아 호출을 중단했어요.`
        : "서버에 연결하지 못했어요.",
      "network",
    );
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message = isObject(data) && typeof data.error === "string" && data.error !== "" ? data.error : `서버가 오류를 돌려줬어요(HTTP ${res.status}).`;
    throw apiError(message, isObject(data) && typeof data.code === "string" ? data.code : "server");
  }
  return data;
}

// ───────── 단계 실행 ─────────

function aiLogText(step, result) {
  const meta = isObject(result.meta) ? result.meta : {};
  const cost = L.callCostUsd(meta, PRICING);
  let head;
  if (step === "extract") {
    const verified = FACT_KEYS.filter((key) => result.facts[key]?.verified === true).length;
    const v = isObject(meta.verify) ? meta.verify : null;
    const check = v && v.checked > 0 ? ` · 근거 검증 ${v.checked}개 중 탈락 ${v.rejected}개` : "";
    head = `단계 ${result.steps.length}개 · 사실 ${FACT_KEYS.length}개 중 인용 원문 확인 ${verified}개${check}`;
  } else if (step === "registry") {
    const overlaps = result.matches.filter((m) => m && m.overlap !== "none").length;
    head = `권고 ${(L.RECOMMENDATION_LABELS[result.recommendation] ?? result.recommendation).split("(")[0]} · 겹치는 봇 ${overlaps}건`;
  } else {
    head = `요약·부서별 요청서 ${Array.isArray(result.requests) ? result.requests.length : 0}건 초안`;
  }
  return `${head} · 입력 ${L.fmtTokens(meta.inputTokens)} · 출력 ${L.fmtTokens(meta.outputTokens)} · ${L.fmtMs(meta.latencyMs)} · ${cost === null ? "단가 없음" : L.fmtUsd(cost)}`;
}

/**
 * AI 단계 하나를 실행한다. 실시간 호출이 실패하면 사전 계산 결과로 넘어가고, 그것도 없으면 오류를 남긴다.
 * @returns {Promise<boolean>} 결과를 얻었으면 true
 */
async function runAiStep(caseId, step) {
  const caseObj = findCase(caseId);
  if (!caseObj) return false;
  runtime.run = { caseId, step, startedAt: Date.now() };
  render();
  await cacheReady;

  const before = getReview(caseId);
  const scanResult = scanOf(caseObj);
  // 서버로는 브라우저에서 이미 가린 텍스트만 보낸다(서버도 다시 가린다).
  const casePayload = L.buildCasePayload(caseObj, scanResult.masked, before.overrides.form, maskText);
  const picked = L.pickRegistryForRequest(REGISTRY, state.registry, caseId);
  let body;
  let extra = {};
  if (step === "extract") {
    body = L.buildExtractRequest(casePayload);
  } else if (step === "registry") {
    body = L.buildRegistryRequest(casePayload, before.extract, picked.entries);
    extra = { compared: picked.entries.length, omitted: picked.omitted };
  } else {
    const confirmed = before.confirmed;
    if (!confirmed) return false;
    body = L.buildDocumentsRequest({
      casePayload,
      extract: before.extract,
      registry: before.registry,
      assessment: confirmed.assessment,
      verdict: confirmed.verdict,
      verdictLabels: VERDICTS,
      entries: picked.entries,
      reviewerNote: maskText(confirmed.note ?? "").text,
    });
  }

  let cached = cacheFor(caseId, step);
  // 요청서는 이번 확정과 같은 조건(등급·조건·부서)으로 미리 써 둔 초안이 있으면 그것을 쓴다.
  let cacheExtra = {};
  if (step === "documents") {
    const pick = L.pickCachedDocuments(isObject(CACHE) ? CACHE[caseId] : null, L.documentsSignature(body));
    cached = pick.result;
    cacheExtra = { exact: pick.exact };
  }
  let result = null;
  let info;
  if (state.mode === "cache") {
    if (cached) {
      await sleep(300); // 단계가 넘어가는 것이 보이도록 잠깐 둔다
      result = cached;
      info = { source: "cache", reason: "mode", ...cacheExtra };
    } else {
      info = {
        source: "error",
        code: "nocache",
        error: "이 건에는 사전 계산 결과가 없어요. 실행 방식을 '실시간 호출'로 바꾼 뒤 다시 시도하세요.",
      };
    }
  } else {
    try {
      const data = await postJson(L.API_PATHS[step], body);
      if (!isValidResult(step, data)) throw apiError("서버 응답 형식이 올바르지 않아요.", "server");
      result = data;
      info = { source: "live" };
    } catch (err) {
      const message = err && typeof err.message === "string" && err.message !== "" ? err.message : "알 수 없는 오류가 발생했어요.";
      const code = err && typeof err.code === "string" ? err.code : "server";
      if (cached) {
        result = cached;
        info = { source: "cache", reason: "error", error: message, code, ...cacheExtra };
      } else {
        info = { source: "error", error: message.replace(/\s*사전 계산 결과를 사용합니다\.\s*$/, ""), code };
      }
    }
  }

  const at = nowIso();
  const def = L.STEP_DEFS.find((d) => d.id === step);
  let next = getReview(caseId);
  next = { ...next, stepInfo: { ...next.stepInfo, [step]: { ...info, ...extra, at } } };
  if (result) next = { ...next, [step]: result };
  let logText;
  let kind = "ok";
  if (!result) {
    logText = `오류: ${info.error} (${ERROR_CODE_LABELS[info.code] ?? info.code})`;
    kind = "error";
  } else if (info.source === "cache") {
    logText = `사전 계산 결과 사용${info.reason === "error" ? `(실시간 호출 오류: ${info.error})` : "(실행 방식 선택)"} · ${aiLogText(step, result)}`;
    kind = "cache";
  } else {
    logText = aiLogText(step, result);
  }
  next = L.appendLog(next, { at, no: def.no, actor: "ai", model: result && isObject(result.meta) ? String(result.meta.model ?? "") : "", text: logText, kind });
  setReview(caseId, next);
  return Boolean(result);
}

/** ①~④를 순서대로 실행한다. 이미 끝난 단계는 건너뛴다(재시도·이어서 실행). */
async function runAnalysis(caseId) {
  if (runtime.run) return;
  const caseObj = findCase(caseId);
  if (!caseObj) return;
  try {
    let review = getReview(caseId);
    if (!review.scanDone) {
      runtime.run = { caseId, step: "scan", startedAt: Date.now() };
      render();
      await sleep(350);
      const scanResult = scanOf(caseObj);
      review = L.appendLog(
        { ...getReview(caseId), scanDone: true },
        { at: nowIso(), no: 1, actor: "regex", text: L.scanSummary(scanResult, FINDING_LABELS), kind: scanResult.mismatch || scanResult.hasSecret ? "warn" : "ok" },
      );
      setReview(caseId, review);
    }
    if (!getReview(caseId).extract && !(await runAiStep(caseId, "extract"))) return;
    review = getReview(caseId);
    if (!review.registry && review.stepInfo.registry?.skipped !== true && !(await runAiStep(caseId, "registry"))) return;

    runtime.run = { caseId, step: "rules", startedAt: Date.now() };
    render();
    await sleep(250);
    review = getReview(caseId);
    const assessment = liveAssessment(caseObj, review);
    const questions = assessment.questions.length > 0 ? ` · 확인 필요 ${assessment.questions.length}개` : "";
    review = L.appendLog(
      { ...review, evaluated: true },
      {
        at: nowIso(),
        no: 4,
        actor: "rules",
        text: `Tier ${assessment.tier} · 판정 제안 ${VERDICTS[assessment.suggestedVerdict]} · 월 순절감액 ${L.fmtKrw(assessment.cost.netSavingKrw)}${questions}`,
        kind: "ok",
      },
    );
    setReview(caseId, review);
  } catch (err) {
    console.error(err);
    toast("실행 중 오류가 발생했어요. 다시 시도해 주세요.");
  } finally {
    runtime.run = null;
    render();
  }
}

/** ⑥ 요약과 부서별 요청서 초안을 만들고 ⑦ 보고서를 조립했다고 기록한다. */
async function runDocuments(caseId) {
  if (runtime.run) return;
  try {
    const ok = await runAiStep(caseId, "documents");
    const review = getReview(caseId);
    if (ok && review.confirmed) {
      setReview(
        caseId,
        L.appendLog(review, { at: nowIso(), no: 7, actor: "client", text: "보고서 조립: 표·수치·조건·부서 목록은 규칙 계산 값, AI 문장은 요약과 부서별 요청서에만 사용", kind: "ok" }),
      );
    }
  } catch (err) {
    console.error(err);
    toast("요청서 초안 생성 중 오류가 발생했어요. 다시 시도해 주세요.");
  } finally {
    runtime.run = null;
    render();
  }
}

// ───────── 담당자 동작 ─────────

/** 수정 뒤에 규칙을 다시 계산하고, 등급·판정 제안이 바뀌었으면 기록한다. */
function afterEdit(caseObj, edited, beforeAssessment, at) {
  const after = liveAssessment(caseObj, edited);
  const cause = edited.edits[edited.edits.length - 1].text;
  const change = L.describeChange(beforeAssessment, after, VERDICTS, cause, at);
  // 수정을 모두 취소해 담당자 수정값이 하나도 없으면 "수정으로 바뀐 것" 띠도 지운다.
  const noOverrides = Object.keys(edited.overrides.facts).length === 0 && Object.keys(edited.overrides.form).length === 0;
  let next = { ...edited, lastChange: noOverrides ? null : (change ?? edited.lastChange) };
  next = humanLog(next, { at, no: 5, text: `수정 · ${cause}`, kind: "ok" });
  const changeText = change ? ` · 변화: ${[change.tier, change.verdict].filter(Boolean).join(", ")}` : " · 등급·판정 제안 변화 없음";
  next = L.appendLog(next, {
    at,
    no: 4,
    actor: "rules",
    text: `다시 계산 · Tier ${after.tier} · 판정 제안 ${VERDICTS[after.suggestedVerdict]}${changeText}`,
    kind: change ? "warn" : "ok",
  });
  runtime.justChanged = Boolean(change);
  return next;
}

function canEdit(caseId) {
  const review = getReview(caseId);
  return !runtime.run && !review.confirmed && review.evaluated;
}

function onFactEdit(caseId, key, value, reason = "") {
  const caseObj = findCase(caseId);
  if (!caseObj || !canEdit(caseId)) return;
  const review = getReview(caseId);
  const before = liveAssessment(caseObj, review);
  const beforeFact = before.facts[key];
  // 등급을 낮추는 수정(정규식 값 바꾸기, 위험 → 안전)은 사유를 먼저 받는다.
  if (L.factEditNeedsReason(beforeFact, value) && String(reason ?? "").trim() === "") {
    runtime.pendingReason = { caseId, key, value };
    render();
    setTimeout(() => $(`fact-${key}-reason`)?.focus(), 0);
    return;
  }
  runtime.pendingReason = null;
  const at = nowIso();
  const why = maskText(String(reason ?? "").trim().slice(0, 200)).text;
  const edited = L.setFactOverride(review, key, value, beforeFact, at, why);
  if (edited === review) {
    render();
    return;
  }
  setReview(caseId, afterEdit(caseObj, stampEdits(review, edited), before, at));
  render();
}

function onFormEdit(caseId, key, value) {
  const caseObj = findCase(caseId);
  if (!caseObj || !canEdit(caseId)) return;
  const review = getReview(caseId);
  const before = liveAssessment(caseObj, review);
  const at = nowIso();
  // 담당자가 적은 이름도 화면·저장소에는 가린 값으로 둔다.
  const cleaned = key === "backupOwner" ? maskText(String(value ?? "").trim().slice(0, 60)).text : value;
  const edited = L.setFormOverride(review, key, cleaned, caseObj.form?.[key] ?? "", at, key === "accountType" ? L.ACCOUNT_LABELS : null);
  if (edited !== review) setReview(caseId, afterEdit(caseObj, stampEdits(review, edited), before, at));
  renderSoon();
}

const accountChanged = (caseObj, form) => (form.accountType ?? "none") !== (caseObj.form?.accountType ?? "none");

function onEvidence(caseId, value) {
  if (!findCase(caseId) || !canEdit(caseId)) return;
  const review = getReview(caseId);
  const next = stampEdits(review, L.setEvidence(review, maskText(String(value ?? "")).text, nowIso()));
  if (next === review) return;
  setReview(caseId, next);
  render();
}

function onVerdictChange(caseId, value) {
  const caseObj = findCase(caseId);
  if (!caseObj || !canEdit(caseId) || !Object.hasOwn(VERDICTS, value)) return;
  const review = getReview(caseId);
  const suggested = liveAssessment(caseObj, review).suggestedVerdict;
  setReview(caseId, { ...review, verdict: value === suggested ? null : value });
  render();
}

function onNoteInput(caseId, value) {
  if (!canEdit(caseId)) return;
  // 글을 적는 동안에는 화면을 다시 그리지 않는다(입력 위치가 튀지 않게).
  setReview(caseId, { ...getReview(caseId), note: String(value ?? "").slice(0, 1000) });
}

function onConfirm(caseId) {
  const caseObj = findCase(caseId);
  if (!caseObj || !canEdit(caseId)) return;
  const review = getReview(caseId);
  const assessment = liveAssessment(caseObj, review);
  const verdict = review.verdict && Object.hasOwn(VERDICTS, review.verdict) ? review.verdict : assessment.suggestedVerdict;
  const open = L.countPending(assessment, FACT_KEYS).questions;
  if (open > 0 && !window.confirm(`답하지 않은 확인 필요 항목이 ${open}개 있어요. 그대로 확정할까요? 보고서에 미확인으로 남아요.`)) return;
  const at = nowIso();
  // 담당자 메모도 보고서·저장소에는 가린 값으로 남긴다.
  const masked = { ...review, note: maskText(review.note ?? "").text };
  let next = L.confirmReview(masked, { verdict, assessment, assumptions: assumptions(), now: at, by: who() });
  const differs = verdict !== assessment.suggestedVerdict ? ` (규칙 제안 ${VERDICTS[assessment.suggestedVerdict]}과 다름)` : "";
  next = humanLog(next, { at, no: 5, text: `확정 · Tier ${assessment.tier} · 판정 ${VERDICTS[verdict]}${differs}`, kind: "ok" });
  setReview(caseId, next);
  runDocuments(caseId);
}

function onReopen(caseId) {
  if (runtime.run) return;
  const review = getReview(caseId);
  if (!review.confirmed) return;
  runtime.editingDoc = null;
  const next = humanLog(L.reopenReview(review), { at: nowIso(), no: 5, text: "확정 취소 · 요청서 초안·요청서 수정·부서 회신을 버리고 다시 수정", kind: "warn" });
  setReview(caseId, next);
  render();
}

function onSkipRegistry(caseId) {
  if (runtime.run) return;
  const review = getReview(caseId);
  const at = nowIso();
  const next = humanLog(
    { ...review, stepInfo: { ...review.stepInfo, registry: { source: "skipped", skipped: true, at } } },
    { at, no: 3, text: "대장 대조를 건너뜀 · 권고를 '신규'로 계산", kind: "warn" },
  );
  setReview(caseId, next);
  runAnalysis(caseId);
}

function onResetCase(caseId) {
  if (runtime.run) return;
  if (!window.confirm("이 건의 심사 결과, 수정 기록, 판정을 지우고 처음부터 다시 심사할까요? 대장에 등록한 항목은 남아요.")) return;
  delete state.reviews[caseId];
  saveJson(KEYS.reviews, state.reviews);
  render();
}

function onRegister(caseId) {
  const caseObj = findCase(caseId);
  const review = getReview(caseId);
  const confirmed = review.confirmed;
  if (!caseObj || runtime.run || !confirmed || !L.canRegister(confirmed.verdict)) return;
  // 검토 부서가 모두 승인(또는 조건부 승인)해야 대장에 올린다.
  if (!L.departmentGate(confirmed.assessment, review.replies).ok) return;
  // 같은 건을 다시 등록하면 새 줄을 만들지 않고 기존 줄을 갱신한다.
  const existing = state.registry.find((r) => r.caseId === caseId)?.entry.id ?? null;
  const id = existing ?? `reg-u-${Date.now().toString(36)}`;
  const entry = L.buildRegistryEntry({
    id,
    caseObj,
    review,
    assessment: confirmed.assessment,
    verdict: confirmed.verdict,
    maskedDescription: scanOf(caseObj).masked.description,
  });
  for (const key of ["name", "team", "owner", "tool", "description"]) entry[key] = maskText(entry[key]).text;
  entry.steps = entry.steps.map((s) => maskText(s).text);
  const at = nowIso();
  // 다시 등록해도 이미 체크한 조건은 유지한다.
  const doneBefore = new Set((state.registry.find((r) => r.entry.id === id)?.conditions ?? []).filter((c) => c.done).map((c) => c.text));
  const conditions = confirmed.assessment.conditions.map((text) => ({ text, done: doneBefore.has(text) }));
  state.registry = [
    ...state.registry.filter((r) => r.entry.id !== id),
    { entry, caseId, registeredAt: at, registeredBy: who(), verdict: confirmed.verdict, openConditions: conditions.length, conditions },
  ];
  saveJson(KEYS.registry, state.registry);
  setReview(
    caseId,
    humanLog(
      { ...review, registeredId: id },
      { at, no: 7, text: `대장에 ${existing ? "다시 " : ""}등록 · ${entry.name} · Tier ${entry.tier} · 범위 ${L.SCOPE_LABELS[entry.scope] ?? entry.scope}`, kind: "ok" },
    ),
  );
  toast(`대장에 등록했어요: ${entry.name}`);
  render();
}

function onDepartmentReply(caseId, dept, status) {
  const review = getReview(caseId);
  if (!review.confirmed || runtime.run) return;
  const next = stampEdits(review, L.setDepartmentReply(review, dept, status, nowIso()));
  if (next === review) return;
  setReview(caseId, humanLog(next, { at: nowIso(), no: 7, text: `${dept.name} 회신 기록: ${L.REPLY_LABELS[status]}`, kind: status === "rejected" ? "warn" : "ok" }));
  render();
  // 조건부 승인·반려는 조건/사유를 바로 적을 수 있게 그 칸으로 옮긴다.
  if (status === "conditional" || status === "rejected") setTimeout(() => $(`reply-note-${dept.id.replace(/[^A-Za-z0-9_-]/g, "-")}`)?.focus(), 0);
}

function onDepartmentReplyNote(caseId, dept, note) {
  const review = getReview(caseId);
  if (!review.confirmed || runtime.run) return;
  const next = stampEdits(review, L.setDepartmentReplyNote(review, dept, maskText(note).text, nowIso()));
  if (next === review) return;
  setReview(caseId, next);
  render();
}

/** 요청서 문구를 고치거나(text) 원래 초안으로 되돌린다(text 가 빈 문자열). */
function onDocumentEdit(caseId, dept, text) {
  const review = getReview(caseId);
  if (!review.confirmed || runtime.run) return;
  const at = nowIso();
  const next = L.setDocumentEdit(review, dept, maskText(String(text ?? "")).text, at, who());
  runtime.editingDoc = null;
  if (next !== review) {
    setReview(caseId, humanLog(next, { at, no: 6, text: next.edits[next.edits.length - 1].text, kind: "ok" }));
    toast(text === "" ? `${dept.name} 요청서를 원래 초안으로 되돌렸어요` : `${dept.name} 요청서 문구를 저장했어요`);
  }
  render();
}

function onToggleCondition(entryId, index) {
  if (runtime.run) return;
  state.registry = state.registry.map((r) => {
    if (r.entry.id !== entryId || !Array.isArray(r.conditions) || !r.conditions[index]) return r;
    const conditions = r.conditions.map((c, i) => (i === index ? { ...c, done: !c.done, at: nowIso() } : c));
    return { ...r, conditions };
  });
  saveJson(KEYS.registry, state.registry);
  render();
}

function onDeleteRegistry(entryId) {
  const record = state.registry.find((r) => r.entry.id === entryId);
  if (!record || runtime.run) return;
  if (!window.confirm(`대장에서 "${record.entry.name}"을(를) 삭제할까요?`)) return;
  state.registry = state.registry.filter((r) => r.entry.id !== entryId);
  saveJson(KEYS.registry, state.registry);
  let touched = false;
  for (const [id, review] of Object.entries(state.reviews)) {
    if (review.registeredId === entryId) {
      state.reviews[id] = { ...review, registeredId: null };
      touched = true;
    }
  }
  if (touched) saveJson(KEYS.reviews, state.reviews);
  render();
}

function onDeleteCase(caseId) {
  if (runtime.run || isSeedCase(caseId)) return;
  const caseObj = findCase(caseId);
  if (!caseObj) return;
  if (!window.confirm(`직접 입력한 건 "${caseObj.title}"과(와) 그 심사 결과를 삭제할까요?`)) return;
  state.customCases = state.customCases.filter((c) => c.id !== caseId);
  saveJson(KEYS.cases, state.customCases);
  delete state.reviews[caseId];
  saveJson(KEYS.reviews, state.reviews);
  scanMemo.delete(caseId);
  render();
}

function onResetAll() {
  if (runtime.run) {
    toast("단계를 실행하는 중에는 초기화할 수 없어요.");
    return;
  }
  if (!window.confirm("모든 심사 결과, 직접 입력한 건, 대장 등록분, 바꾼 가정값을 지우고 처음 상태로 되돌릴까요?")) return;
  for (const key of [...Object.values(KEYS), ASSUMPTION_LOG_KEY]) {
    try {
      localStorage.removeItem(key);
    } catch {
      runtime.storageFailed = true;
    }
  }
  scanMemo.clear();
  runtime.draft = null;
  runtime.draftErrors = {};
  runtime.assumptionError = "";
  loadState();
  toast("처음 상태로 되돌렸어요.");
  if (parseRoute().name === "queue") render();
  else window.location.hash = "#/queue";
}

function jumpToLine(source, line) {
  const el = $(`ln-${source}-${line}`);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 1600);
}

function scrollToSection(id) {
  const el = $(`sec-${id}`);
  if (!el) return;
  // 확정 뒤 접어 둔 단계는 펼친 뒤 이동한다.
  const fold = el.querySelector("details.fold");
  if (fold && !fold.open) {
    runtime.openSteps.add(id);
    fold.open = true;
  }
  el.scrollIntoView({ block: "start", behavior: "smooth" });
}

async function copyText(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 아래의 예전 방식으로 넘어간다
  }
  try {
    const area = h("textarea", { class: "offscreen", readOnly: true, value: text, "aria-hidden": "true" });
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function clearToast() {
  clearTimeout(runtime.toastTimer);
  runtime.toastTimer = null;
  $("toast")?.classList.remove("show");
}

function toast(message) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(runtime.toastTimer);
  runtime.toastTimer = setTimeout(() => el.classList.remove("show"), 3500);
}

// ───────── 공통 조각 ─────────

function tierBadge(tier, suffix = "") {
  return h("span", { class: `tier tier-${tier}` }, `${L.tierText(tier)}${suffix}`);
}

const STATUS_KIND = { waiting: "neutral", running: "info", needs_check: "warn", confirmed: "ok", error: "danger" };
const STATE_KIND = { done: "ok", running: "info", error: "danger", active: "warn", pending: "neutral" };
const ORIGIN_KIND = { scan: "regex", ai: "ai", ai_unverified: "warn", ai_unsupported: "warn", reviewer: "human", missing: "neutral" };

function spinner() {
  return h("span", { class: "spinner", "aria-hidden": "true" });
}

function numText(n, unit) {
  return typeof n === "number" && Number.isFinite(n) ? `${L.fmtNumber(n, Number.isInteger(n) ? 0 : 1)}${unit}` : "-";
}

/** 줄 번호가 붙은 텍스트 보기. text 는 가린 텍스트, hits 는 줄 번호 → 탐지 종류 목록(①을 실행한 뒤에만 넘긴다). */
function viewer(source, title, text, hits) {
  const lines = String(text ?? "").split("\n").map((line) => line.replace(/\r$/, ""));
  return h(
    "figure",
    { class: "viewer" },
    h("figcaption", null, title, h("span", { class: "muted" }, ` · ${lines.length}줄 · 가린 텍스트`)),
    h(
      "div",
      { class: "viewer-body", role: "group", "aria-label": `${title} 원문(가린 텍스트)`, tabindex: "0" },
      lines.map((line, i) => {
        const no = i + 1;
        const types = hits ? hits.get(no) : null;
        return h(
          "div",
          { class: types ? "ln-row hit" : "ln-row", id: `ln-${source}-${no}` },
          h("span", { class: "ln" }, no),
          h("span", { class: "lt" }, line === "" ? " " : maskedNodes(line)),
          types ? h("span", { class: "ln-tags" }, types.map((t) => badge(`${FINDING_LABELS[t] ?? t} 탐지`, t === "secret" ? "danger" : "warn"))) : null,
        );
      }),
    ),
  );
}

function hitsFor(scanResult, source) {
  const map = new Map();
  for (const f of scanResult.findings) {
    if (f.source !== source) continue;
    if (!map.has(f.line)) map.set(f.line, []);
    if (!map.get(f.line).includes(f.type)) map.get(f.line).push(f.type);
  }
  return map;
}

function inputWarning() {
  return h("p", { class: "input-warning" }, L.INPUT_WARNING);
}

// ───────── 화면: 심사 큐 ─────────

/** 접수 후 며칠 지났는지. 시드 건은 가상의 접수일(며칠 전)을, 직접 입력 건은 만든 날을 쓴다. */
function waitingCell(caseObj, status) {
  const days = Number.isInteger(RECEIVED_DAYS_AGO?.[caseObj.id]) ? RECEIVED_DAYS_AGO[caseObj.id] : null;
  if (days === null) return h("span", { class: "muted small" }, "오늘");
  const late = status !== "confirmed" && days >= 5;
  return [`${days}일 전`, late ? [" ", badge("5일 넘음", "warn")] : null];
}

function viewQueue() {
  const cases = allCases();
  const rows = cases.map((caseObj, index) => {
    const review = getReview(caseObj.id);
    const status = L.reviewStatus(review);
    let assessment = null;
    if (status === "needs_check" || status === "confirmed") {
      try {
        assessment = review.confirmed ? review.confirmed.assessment : liveAssessment(caseObj, review);
      } catch {
        assessment = null;
      }
    }
    return {
      caseObj,
      review,
      index,
      status,
      assessment,
      custom: index >= CASES.length,
    };
  });
  const query = runtime.queueQuery.trim().toLowerCase();
  const matches = (r) =>
    (runtime.queueStatus === "all" || r.status === runtime.queueStatus) &&
    (query === "" || [r.caseObj.title, r.caseObj.team, r.caseObj.applicant, r.caseObj.id].some((v) => String(v ?? "").toLowerCase().includes(query)));
  const sorted = L.sortQueue(rows.filter(matches));
  const count = (status) => rows.filter((r) => r.status === status).length;
  const setStatus = (status) => {
    runtime.queueStatus = runtime.queueStatus === status ? "all" : status;
    render();
  };
  const chip = (status, label) =>
    h(
      "button",
      {
        type: "button",
        class: `chip chip-btn${status === "error" ? " chip-danger" : ""}${runtime.queueStatus === status ? " on" : ""}`,
        id: `chip-${status}`,
        "aria-pressed": runtime.queueStatus === status ? "true" : "false",
        onclick: () => setStatus(status),
      },
      `${label} ${count(status)}`,
    );
  const cachedCount = CASES.filter((c) => cacheFor(c.id, "extract")).length;

  const tableRows = sorted.map((row) => {
    const { caseObj, review, status, assessment } = row;
    const reviewed = status !== "waiting" && assessment;
    const running = runtime.run && runtime.run.caseId === caseObj.id;
    const verdictKey = review.confirmed ? review.confirmed.verdict : assessment ? (review.verdict ?? assessment.suggestedVerdict) : null;
    return {
      class: `queue-row status-${status}`,
      cells: [
        h(
          "div",
          { class: "queue-title" },
          h("a", { href: `#/case/${encodeURIComponent(caseObj.id)}`, id: `open-${caseObj.id}` }, caseObj.title),
          h("span", { class: "muted small" }, ` ${caseObj.id}`),
          row.custom ? [" ", badge("직접 입력", "info")] : null,
        ),
        caseObj.team || "-",
        caseObj.applicant || "-",
        waitingCell(caseObj, status),
        badge(L.KIND_LABELS[caseObj.kind] ?? L.KIND_LABELS.new, caseObj.kind === "promote" ? "info" : "neutral"),
        running ? badge(L.STATUS_LABELS.running, STATUS_KIND.running) : badge(L.STATUS_LABELS[status], STATUS_KIND[status]),
        reviewed ? tierBadge(assessment.tier, status === "confirmed" ? "" : " (잠정)") : "-",
        reviewed && verdictKey ? `${VERDICTS[verdictKey] ?? verdictKey}${status === "confirmed" ? "" : " (제안)"}` : "-",
        reviewed ? h("span", { class: assessment.cost.netSavingKrw > 0 ? "num" : "num neg" }, L.fmtKrw(assessment.cost.netSavingKrw)) : "-",
        reviewed ? String(assessment.departments.length) : "-",
        row.custom
          ? h("button", { type: "button", class: "btn btn-small btn-danger-outline", id: `del-${caseObj.id}`, disabled: Boolean(runtime.run), onclick: () => onDeleteCase(caseObj.id) }, "삭제")
          : "",
      ],
    };
  });

  return h(
    "div",
    { class: "page" },
    h(
      "div",
      { class: "page-head page-hero" },
      h(
        "div",
        null,
        h("p", { class: "page-kicker" }, "AX GATE · REVIEW QUEUE"),
        h("h1", null, "심사 큐"),
        h(
          "p",
          { class: "lead" },
          "확인이 필요한 건이 위에, 그다음 대기·확정 건이 접수 순으로 놓여요.",
        ),
        h(
          "p",
          { class: "chip-row" },
          h("span", { class: "chip chip-strong" }, `신청 ${cases.length}건`),
          chip("waiting", "대기"),
          chip("needs_check", "확인 필요"),
          chip("confirmed", "확정"),
          count("error") > 0 ? chip("error", "오류") : null,
        ),
      ),
      h("a", { class: "btn btn-primary", href: "#/new", id: "btn-new-case" }, "직접 입력"),
    ),
    guideCard(),
    h(
      "p",
      { class: "muted small" },
      `사전 계산 결과: 시드 ${CASES.length}건 중 ${cachedCount}건 준비됨. 실시간 호출이 실패하면 이 결과로 넘어가고 "사전 계산 결과"라고 표시해요.`,
    ),
    runtime.storageFailed ? h("p", { class: "alert alert-warn" }, "브라우저 저장소에 쓸 수 없어 새로고침하면 진행 상태가 사라져요.") : null,
    h(
      "div",
      { class: "queue-filter", role: "search" },
      h("label", { for: "queue-search", class: "sr-only" }, "건 검색"),
      h("input", {
        type: "search",
        id: "queue-search",
        placeholder: "제목·팀·신청자로 찾기",
        value: runtime.queueQuery,
        oninput: (ev) => {
          runtime.queueQuery = String(ev.target.value ?? "").slice(0, 100);
          render();
        },
      }),
      h("label", { for: "queue-status", class: "sr-only" }, "상태로 거르기"),
      h(
        "select",
        {
          id: "queue-status",
          onchange: (ev) => {
            runtime.queueStatus = ev.target.value;
            render();
          },
        },
        [["all", "모든 상태"], ["needs_check", "확인 필요"], ["waiting", "대기"], ["confirmed", "확정"], ["error", "오류"]].map(([value, label]) =>
          h("option", { value, selected: runtime.queueStatus === value }, label),
        ),
      ),
      sorted.length !== rows.length
        ? [
            h("span", { class: "muted small" }, `${rows.length}건 중 ${sorted.length}건`),
            h(
              "button",
              {
                type: "button",
                class: "link-btn",
                id: "queue-filter-clear",
                onclick: () => {
                  runtime.queueQuery = "";
                  runtime.queueStatus = "all";
                  render();
                },
              },
              "거르기 지우기",
            ),
          ]
        : null,
    ),
    table({
      caption: "심사 대상 목록(줄 어디를 눌러도 열려요)",
      cardify: true,
      columns: [
        { label: "건" },
        { label: "팀" },
        { label: "신청자" },
        { label: "접수" },
        { label: "유형" },
        { label: "상태" },
        { label: "등급" },
        { label: "판정" },
        { label: "월 순절감액", class: "col-num" },
        { label: "검토 부서", class: "col-num" },
        { label: "관리" },
      ],
      rows: tableRows,
      empty: "조건에 맞는 건이 없어요.",
    }),
  );
}

// ───────── 화면: 심사 ─────────

function viewCase(route) {
  const caseObj = findCase(route.id);
  if (!caseObj) {
    return h(
      "div",
      { class: "page" },
      h("h1", null, "건을 찾을 수 없어요"),
      h("p", null, "주소의 건 id가 목록에 없어요. 직접 입력한 건을 지웠거나 전체 초기화를 했을 수 있어요."),
      h("a", { class: "btn", href: "#/queue" }, "심사 큐로 돌아가기"),
    );
  }
  const review = getReview(caseObj.id);
  const running = runtime.run && runtime.run.caseId === caseObj.id ? runtime.run.step : null;
  const busy = Boolean(runtime.run);
  const ctx = {
    caseObj,
    review,
    scanResult: scanOf(caseObj),
    running,
    busy,
    assessment: shownAssessment(caseObj, review),
    states: L.stepStates({ ...review, registeredId: state.registry.find((r) => r.caseId === caseObj.id)?.entry.id ?? null }, running),
    calls: L.summarizeCalls(review, PRICING),
    locked: busy || Boolean(review.confirmed),
  };
  return h(
    "div",
    { class: "case-layout" },
    stepLogAside(ctx),
    h(
      "div",
      { class: "case-main" },
      caseHead(ctx),
      startGuide(ctx),
      secApplication(ctx),
      secArtifacts(ctx),
      secScan(ctx),
      secExtract(ctx),
      secRegistry(ctx),
      secRules(ctx),
      secReview(ctx),
      secDocuments(ctx),
      secReport(ctx),
      nextActionBar(ctx),
    ),
  );
}

function costSummary(ctx) {
  const { calls } = ctx;
  const lines = [];
  lines.push(
    h(
      "p",
      { class: "cost-total" },
      h("strong", null, `이번 심사 AI 호출 비용 합계 ${L.fmtUsd(calls.liveUsd)}`),
      ` · 실시간 호출 ${calls.liveCount}회`,
    ),
  );
  if (calls.cachedCount > 0) {
    lines.push(
      h(
        "p",
        { class: "muted small" },
        `사전 계산 결과 ${calls.cachedCount}회는 이번에 모델을 부르지 않았어요(생성 당시 비용 ${L.fmtUsd(calls.cachedUsd)}).`,
      ),
    );
  }
  if (calls.unpriced > 0) lines.push(h("p", { class: "muted small" }, `단가표에 없는 모델 ${calls.unpriced}회는 합계에서 빠졌어요.`));
  return h("div", { class: "cost-summary" }, lines);
}

function stepLogAside(ctx) {
  const { review, states } = ctx;
  const stepper = h(
    "ol",
    { class: "stepper", "aria-label": "심사 단계" },
    L.STEP_DEFS.map((def) => {
      const st = states[def.id];
      return h(
        "li",
        { class: `stepper-item st-${st}` },
        h(
          "button",
          {
            type: "button",
            class: "stepper-btn",
            id: `step-${def.id}`,
            "aria-label": `${stepNum(def.no)} ${def.name} · ${L.STEP_STATE_LABELS[st]}`,
            "aria-current": st === "active" || st === "running" ? "step" : null,
            onclick: () => scrollToSection(def.id),
          },
          h("span", { class: "step-mark step-num" }, stepNum(def.no)),
          h("span", { class: "stepper-name" }, def.name, h("span", { class: `stepper-who who-${def.actor}` }, WHO_LABELS[def.actor] ?? "")),
          h("span", { class: "stepper-state" }, st === "running" ? [spinner(), " "] : null, L.STEP_STATE_LABELS[st]),
        ),
      );
    }),
  );
  const entries = review.log;
  const logList =
    entries.length === 0
      ? h("p", { class: "muted small" }, "아직 실행한 단계가 없어요. 실제로 실행한 단계만 여기에 쌓여요.")
      : h(
          "ol",
          { class: "log" },
          entries.map((entry) => {
            const def = L.STEP_DEFS[(entry.no ?? 1) - 1] ?? L.STEP_DEFS[0];
            const actor = `${L.ACTOR_LABELS[entry.actor] ?? entry.actor}${entry.actor === "ai" && entry.model ? ` · ${entry.model}` : ""}${entry.actor === "human" && entry.by ? ` · ${entry.by}` : ""}`;
            return h(
              "li",
              { class: `log-item log-${entry.kind ?? "ok"}` },
              h(
                "div",
                { class: "log-head" },
                h("span", { class: "log-step" }, `${L.STEP_MARKS[def.no - 1]} ${def.name}`),
                h("time", { class: "log-time", datetime: entry.at }, L.fmtDateTime(entry.at).slice(11)),
              ),
              h(
                "div",
                { class: "log-actor" },
                badge(actor, entry.actor === "client" ? "rules" : entry.actor),
                entry.kind === "cache" ? [" ", badge("사전 계산 결과", "cache")] : null,
                entry.kind === "error" ? [" ", badge("오류", "danger")] : null,
              ),
              h("p", { class: "log-text" }, entry.text),
            );
          }),
        );
  return h(
    "aside",
    { class: runtime.logOpen ? "steplog no-print open" : "steplog no-print", "aria-label": "단계 로그" },
    h("p", { class: "side-kicker" }, "REVIEW STEPS"),
    h("h2", { class: "steplog-title" }, "심사 단계"),
    progressLine(states),
    stepper,
    sideCaseCard(ctx),
    h(
      "button",
      {
        type: "button",
        class: "btn btn-small steplog-toggle",
        id: "steplog-toggle",
        "aria-expanded": runtime.logOpen ? "true" : "false",
        "aria-controls": "steplog-body",
        onclick: () => {
          runtime.logOpen = !runtime.logOpen;
          render();
        },
      },
      runtime.logOpen ? "실행 로그 접기" : `실행 로그 펼치기(${entries.length}줄)`,
    ),
    h("div", { class: "steplog-body", id: "steplog-body" }, costSummary(ctx), h("h3", null, "실행 로그"), logList),
  );
}

const WHO_LABELS = { regex: "자동", ai: "AI", rules: "규칙", human: "나" };

/** 사이드바 맨 위 진행률: 7단계 중 몇 단계가 끝났는지. */
function progressLine(states) {
  const total = L.STEP_DEFS.length;
  const done = L.STEP_DEFS.filter((d) => states[d.id] === "done").length;
  return h(
    "div",
    { class: "progress-line", role: "img", "aria-label": `${total}단계 중 ${done}단계 완료` },
    h("div", { class: "progress-track" }, h("span", { class: "progress-fill", style: `width:${Math.round((done / total) * 100)}%` })),
    h("span", { class: "progress-text" }, `${done}/${total} 완료`),
  );
}

/** 사람이 할 일을 번호 목록으로 보여 주는 상자. */
function todoBox(title, items) {
  return h("div", { class: "todo-box no-print" }, h("p", { class: "todo-title" }, title), h("ol", null, items.map((t) => h("li", null, t))));
}

function setGuideHidden(hidden) {
  state.guideHidden = hidden;
  saveJson(GUIDE_KEY, hidden);
  render();
}

function useCacheMode() {
  state.mode = "cache";
  saveJson(KEYS.mode, "cache");
  render();
  toast("실행 방식을 '사전 계산 결과'로 바꿨어요. 비용 없이 바로 결과가 나와요.");
}

/** 심사 큐 위의 처음 사용 안내. 숨기면 한 줄 링크만 남는다. */
function guideCard() {
  if (state.guideHidden) {
    return h("p", { class: "guide-reopen" }, h("button", { type: "button", class: "link-btn", id: "guide-show", onclick: () => setGuideHidden(false) }, "사용법 다시 보기"));
  }
  const steps = [
    ["01", "건 고르기", "아래 목록에서 심사할 신청을 눌러요. 처음이라면 예시 건으로 시작해 보세요.", "나"],
    ["02", "자동 심사", "'심사 시작'을 누르면 검사·사실 추출·대장 대조·등급 계산(01~04)이 차례로 돌아가요.", "자동 · AI · 규칙"],
    ["03", "확인하고 확정", "AI가 뽑은 사실과 근거를 보고 틀린 값을 고친 뒤 판정을 확정해요(05).", "나"],
    ["04", "부서 회신 → 등록", "AI가 쓴 부서별 요청서를 보내고, 회신을 기록하면 대장에 등록돼요(06~07).", "AI · 나"],
  ];
  return h(
    "section",
    { class: "guide-card", id: "guide-card", "aria-labelledby": "guide-card-h" },
    h(
      "div",
      { class: "guide-head" },
      h("div", null, h("p", { class: "guide-kicker" }, "HOW IT WORKS"), h("h2", { id: "guide-card-h" }, "처음이라면 이렇게 써 보세요")),
      h("button", { type: "button", class: "btn btn-small", id: "guide-hide", onclick: () => setGuideHidden(true) }, "안내 숨기기"),
    ),
    h(
      "ol",
      { class: "guide-steps" },
      steps.map(([no, title, text, who]) =>
        h("li", { class: "guide-step" }, h("span", { class: "guide-no" }, no), h("strong", { class: "guide-title" }, title), h("span", { class: "chip guide-who" }, who), h("p", null, text)),
      ),
    ),
    h(
      "div",
      { class: "guide-actions" },
      h("a", { class: "btn btn-primary", href: "#/case/case-01", id: "guide-try" }, "예시 건(case-01)으로 시작"),
      state.mode === "cache"
        ? h("span", { class: "muted small" }, "지금은 '사전 계산 결과' 방식이라 비용 없이 바로 결과가 나와요.")
        : [
            h("button", { type: "button", class: "btn", id: "guide-cache", onclick: useCacheMode }, "비용 없이 둘러보기(사전 계산 결과)"),
            h("span", { class: "muted small" }, "지금은 '실시간 호출' 방식이라 AI를 실제로 불러요(건당 약 0.1달러, 20초 안팎)."),
          ],
    ),
  );
}

function useLiveMode() {
  state.mode = "live";
  saveJson(KEYS.mode, "live");
  render();
  toast("실행 방식을 '실시간 호출'로 바꿨어요. 실행 버튼을 누르면 AI를 실제로 불러요(건당 약 0.1달러).");
}

/** 심사를 시작하기 전에만 보이는 안내: 무엇이 자동이고 내가 언제 개입하는지. */
function startGuide(ctx) {
  const { review, busy } = ctx;
  if (review.scanDone || review.extract || review.evaluated) return null;
  const noCache = state.mode === "cache" && !cacheFor(ctx.caseObj.id, "extract");
  const phase = (no, title, who, text) =>
    h("li", { class: "sg-phase" }, h("span", { class: "sg-no" }, no), h("div", null, h("strong", null, title, " ", h("span", { class: "chip" }, who)), h("p", null, text)));
  return h(
    "section",
    { class: "panel start-guide no-print", id: "start-guide", "aria-labelledby": "start-guide-h" },
    h("h2", { id: "start-guide-h" }, "이 건은 이렇게 심사돼요"),
    h("p", { class: "muted" }, "내가 직접 할 일은 두 번(확정, 부서 회신 기록)이에요. 나머지는 버튼 한 번으로 자동으로 진행돼요."),
    h(
      "ol",
      { class: "sg-phases" },
      phase("01–04", "자동 심사", "자동 · AI · 규칙", "키·개인정보를 찾고, 사실 6개를 근거와 함께 뽑고, 기존 봇과 겹치는지 보고, 등급·비용·검토 부서를 계산해요."),
      phase("05", "담당자 확인·확정", "나", "결과를 보고 틀린 값을 고친 뒤 판정을 확정해요. 확정 전에는 아무것도 나가지 않아요."),
      phase("06–07", "부서 요청서·회신", "AI · 나", "AI가 부서별 요청서 초안을 쓰고, 회신을 기록해 모두 승인되면 대장에 등록해요."),
    ),
    h(
      "div",
      { class: "guide-actions" },
      h("button", { type: "button", class: "btn btn-primary btn-large", id: "btn-start-guide", disabled: busy, onclick: () => runAnalysis(ctx.caseObj.id) }, "심사 시작"),
      noCache
        ? h("button", { type: "button", class: "btn", id: "btn-use-live", disabled: busy, onclick: useLiveMode }, "실시간 호출로 바꾸기")
        : null,
      h(
        "span",
        { class: noCache ? "small alert-inline-warn" : "muted small", id: "start-guide-mode" },
        noCache
          ? "이 건은 사전 계산 결과가 없어요. 실시간 호출로 바꿔야 심사할 수 있어요(건당 약 0.1달러)."
          : state.mode === "cache"
            ? "사전 계산 결과 방식: 바로 끝나요."
            : "실시간 호출 방식: 20초 안팎 걸려요.",
      ),
    ),
  );
}

/** 단계 번호를 "01" 꼴로. */
function stepNum(no) {
  return String(no).padStart(2, "0");
}

/** 사이드바 아래의 건 카드. 스크롤해도 등급·판정·절감액·부서 승인이 보이게 한다. */
function sideCaseCard(ctx) {
  const { caseObj, review, assessment } = ctx;
  const confirmed = review.confirmed;
  const rows = [];
  if (assessment) {
    const verdict = confirmed ? confirmed.verdict : assessment.suggestedVerdict;
    const departments = Array.isArray(assessment.departments) ? assessment.departments : [];
    const gate = confirmed ? L.departmentGate(confirmed.assessment, review.replies) : null;
    const net = assessment.cost?.netSavingKrw;
    rows.push(
      ["보안 등급", h("strong", { class: `side-tier side-tier-${assessment.tier}` }, `Tier ${assessment.tier}`), confirmed ? "확정" : "잠정"],
      [confirmed ? "확정 판정" : "판정 제안", h("strong", null, VERDICTS[verdict] ?? verdict), null],
      ["월 순절감액", h("strong", null, typeof net === "number" ? L.fmtKrw(net) : "-"), null],
      ["검토 부서", h("strong", null, `${departments.length}곳`), gate ? `승인 ${gate.approved.length}/${gate.required.length}` : null],
    );
  }
  return h(
    "div",
    { class: "side-card", id: "side-card", "aria-label": "이 건 요약" },
    h("p", { class: "side-card-kicker" }, "이 건"),
    h("p", { class: "side-card-title" }, caseObj.title),
    h("p", { class: "side-card-meta" }, `${caseObj.id} · ${caseObj.team || "팀 미기재"}`),
    rows.length > 0
      ? h(
          "dl",
          { class: "side-card-stats" },
          rows.map(([label, value, note]) => h("div", null, h("dt", null, label), h("dd", null, value, note ? h("span", { class: "side-note" }, ` ${note}`) : null))),
        )
      : h("p", { class: "side-card-empty" }, "④ 등급·비용 계산이 끝나면 등급·판정·절감액·검토 부서가 여기에 나와요."),
  );
}

/** 심사 결과에서 가장 먼저 봐야 할 값 4개. ④가 끝난 뒤에만 나온다. */
function heroStats(ctx) {
  const { review, assessment } = ctx;
  if (!assessment) return null;
  const confirmed = review.confirmed;
  const verdict = confirmed ? confirmed.verdict : assessment.suggestedVerdict;
  const departments = Array.isArray(assessment.departments) ? assessment.departments : [];
  const gate = confirmed ? L.departmentGate(confirmed.assessment, review.replies) : null;
  const net = assessment.cost?.netSavingKrw;
  const stat = (label, value, note, cls = "") =>
    h("div", { class: `hero-stat ${cls}`.trim() }, h("span", { class: "hero-label" }, label), h("strong", { class: "hero-value" }, value), h("span", { class: "hero-note" }, note));
  return h(
    "div",
    { class: "hero-stats", id: "hero-stats" },
    stat("보안 등급", `Tier ${assessment.tier}`, confirmed ? "확정" : "잠정 · 담당자 확정 전", `hero-tier-${assessment.tier}`),
    stat(confirmed ? "확정 판정" : "판정 제안", VERDICTS[verdict] ?? verdict, confirmed ? "담당자가 확정" : "규칙이 제안 · 사람이 확정"),
    stat("월 순절감액", typeof net === "number" ? L.fmtKrw(net) : "-", "신청자 신고값·가정값 기준"),
    stat(
      "검토 부서",
      `${departments.length}곳`,
      gate ? `승인 ${gate.approved.length}/${gate.required.length}` : departments.length > 0 ? "확정 뒤 요청서 작성" : "따로 확인할 부서 없음",
    ),
  );
}

/**
 * 화면 아래에 붙는 "다음 할 일" 막대. 지금 단계에서 할 일 하나와 그 버튼 하나만 보여 준다.
 */
function nextActionBar(ctx) {
  const { caseObj, review, running, busy, assessment } = ctx;
  const id = caseObj.id;
  const go = (sectionId) => () => scrollToSection(sectionId);
  let title;
  let detail = "";
  let button = null;
  const primary = (label, onclick, disabled = false, btnId = "next-action") =>
    h("button", { type: "button", class: "btn btn-primary btn-large", id: btnId, disabled, onclick }, label);
  if (running) {
    const def = L.STEP_DEFS.find((d) => d.id === running);
    title = `${def ? def.name : "단계"} 실행 중이에요`;
    detail = "끝나면 다음 할 일이 여기에 나와요.";
    button = h("span", { class: "next-spinner" }, spinner());
  } else if (!review.evaluated && state.mode === "cache" && L.stuckErrorCode(review) === "nocache") {
    title = "실행 방식을 바꿔야 이어갈 수 있어요";
    detail = "이 건은 사전 계산 결과가 없어요. 실시간 호출로 바꾼 뒤 '이어서 실행'을 누르세요(건당 약 0.1달러).";
    button = primary("실시간 호출로 바꾸기", useLiveMode, busy);
  } else if (!review.evaluated) {
    const started = review.scanDone || Boolean(review.extract);
    title = started ? "심사를 이어서 실행하세요" : "심사를 시작하세요";
    detail = "신청서와 실물을 검사하고, 사실을 뽑고, 등급·비용·검토 부서를 계산해요.";
    button = primary(started ? "이어서 실행" : "심사 시작", () => runAnalysis(id), busy);
  } else if (!review.confirmed) {
    const questions = Array.isArray(assessment?.questions) ? assessment.questions.length : 0;
    title = questions > 0 ? `확인이 필요한 항목 ${questions}개에 답하고 판정을 확정하세요` : "사실과 판정을 확인하고 확정하세요";
    detail = "확정은 담당자만 할 수 있어요. 확정하면 부서별 요청서 초안이 만들어져요.";
    button = primary("담당자 확인으로 이동", go("review"));
  } else {
    const gate = L.departmentGate(review.confirmed.assessment, review.replies);
    const registered = state.registry.some((r) => r.caseId === id);
    const registrable = L.canRegister(review.confirmed.verdict);
    if (registered) {
      title = "심사가 끝났어요. 대장에 등록됐어요";
      detail = "보고서는 아래에서 복사하거나 인쇄할 수 있어요.";
      button = h("a", { class: "btn btn-primary btn-large", href: "#/registry", id: "next-action" }, "대장 보기");
    } else if (gate.rejected.length > 0) {
      title = `반려한 부서가 있어요(${gate.rejected.map((d) => d.name).join(", ")})`;
      detail = gate.noReason.length > 0 ? "반려 사유를 적어 두고, 확정을 취소해 조건을 고친 뒤 다시 심사하세요." : "확정을 취소하고 조건을 고친 뒤 다시 심사하세요.";
      button = primary("담당자 확인으로 이동", go("review"));
    } else if (gate.incomplete.length > 0) {
      title = `조건을 적지 않은 부서: ${gate.incomplete.map((d) => d.name).join(", ")}`;
      detail = "조건부 승인은 조건을 적어야 승인으로 쳐요. 부서 회신 칸에 받은 조건을 적어 주세요.";
      button = primary("부서 회신 기록으로 이동", go("report"));
    } else if (gate.pending.length > 0) {
      title = `부서 ${gate.required.length}곳 중 ${gate.pending.length}곳의 회신을 기다리고 있어요`;
      detail = "모든 부서가 승인해야 대장에 등록할 수 있어요. 받은 회신을 기록하세요.";
      button = primary("부서 회신 기록으로 이동", go("report"));
    } else if (registrable) {
      title = gate.required.length > 0 ? "모든 부서가 승인했어요. 대장에 등록하세요" : "확인할 부서가 없어요. 대장에 등록하세요";
      detail = `Tier ${review.confirmed.assessment.tier} · ${VERDICTS[review.confirmed.verdict] ?? review.confirmed.verdict}`;
      button = primary("대장에 등록", () => onRegister(id), busy, "next-register");
    } else {
      title = `심사가 끝났어요. 판정: ${VERDICTS[review.confirmed.verdict] ?? review.confirmed.verdict}`;
      detail = "이 판정은 새 봇이 생기지 않으므로 대장에 등록하지 않아요.";
      button = primary("보고서 보기", go("report"));
    }
  }
  return h(
    "div",
    { class: "next-bar no-print", id: "next-bar", role: "region", "aria-label": "다음 할 일" },
    h("div", { class: "next-text" }, h("span", { class: "next-kicker" }, "다음 할 일"), h("strong", { class: "next-title" }, title), detail ? h("span", { class: "next-detail" }, detail) : null),
    button,
  );
}

function caseHead(ctx) {
  const { caseObj, review, running, busy, assessment } = ctx;
  const status = L.reviewStatus(review);
  const started = review.scanDone || Boolean(review.extract);
  const otherRunning = busy && !running ? findCase(runtime.run.caseId) : null;
  const hasCache = Boolean(cacheFor(caseObj.id, "extract"));
  const controls = [];
  if (!review.evaluated) {
    controls.push(
      h(
        "button",
        { type: "button", class: "btn btn-primary", id: "btn-start", disabled: busy, onclick: () => runAnalysis(caseObj.id) },
        started ? "이어서 실행" : "심사 시작",
      ),
    );
  }
  if (started) {
    controls.push(
      h("button", { type: "button", class: "btn", id: "btn-reset-case", disabled: busy, onclick: () => onResetCase(caseObj.id) }, "다시 심사(이 건 초기화)"),
    );
  }
  return h(
    "section",
    { class: "panel case-head case-hero no-print" },
    h("a", { class: "back-link", href: "#/queue" }, "← 심사 큐"),
    h(
      "div",
      { class: "case-title-row" },
      h("h1", null, caseObj.title),
      running ? badge(L.STATUS_LABELS.running, STATUS_KIND.running) : badge(L.STATUS_LABELS[status], STATUS_KIND[status]),
      assessment ? tierBadge(assessment.tier, review.confirmed ? "" : " (잠정)") : null,
    ),
    h(
      "p",
      { class: "case-meta" },
      `${caseObj.id} · ${caseObj.team || "팀 미기재"} · 신청자 ${caseObj.applicant || "미기재"} · ${L.KIND_LABELS[caseObj.kind] ?? L.KIND_LABELS.new}`,
    ),
    heroStats(ctx),
    h("div", { class: "run-controls" }, controls),
    running
      ? h("p", { class: "run-progress", role: "status" }, spinner(), " ", h("span", { id: "run-elapsed" }, "실행 중"))
      : otherRunning
        ? h("p", { class: "muted small" }, `다른 건(${otherRunning.title})을 실행하는 중이에요. 끝난 뒤에 시작할 수 있어요.`)
        : null,
    h(
      "p",
      { class: "muted small" },
      `실행 방식: ${state.mode === "cache" ? "사전 계산 결과" : "실시간 호출"}(화면 위에서 바꿀 수 있어요) · 이 건의 사전 계산 결과: ${hasCache ? "있음" : "없음"}`,
      state.mode === "live" ? " · 실시간 호출이 실패하면 사전 계산 결과로 넘어가요." : "",
    ),
  );
}

function secApplication(ctx) {
  const { caseObj, review, scanResult } = ctx;
  const form = caseObj.form ?? {};
  const over = review.overrides.form;
  const withOverride = (key, original, labels) => {
    if (!Object.hasOwn(over, key)) return original;
    const next = labels ? (labels[over[key]] ?? over[key]) : over[key] || "(미지정)";
    return [h("s", { class: "muted" }, original), " → ", h("strong", null, next), " ", badge("담당자 수정", "human")];
  };
  const pairs = [
    ["월 처리 건수", numText(form.monthlyCount, "건")],
    ["건당 시간(지금)", numText(form.minutesPerItem, "분")],
    ["건당 검수 시간(자동화 후)", numText(form.reviewMinutesPerItem, "분")],
    ["건당 입력 글자 수(추정)", numText(form.inputCharsPerItem, "자")],
    ["건당 출력 글자 수(추정)", numText(form.outputCharsPerItem, "자")],
    ["사용 인원", numText(form.users, "명")],
    ["도구", form.tool || "(미기재)"],
    ["계정 종류", withOverride("accountType", L.ACCOUNT_LABELS[form.accountType] ?? L.ACCOUNT_LABELS.none, L.ACCOUNT_LABELS)],
    ["개인정보 신고", form.declaredPersonalData === true ? "개인정보 있음" : "개인정보 없음"],
    ["소유자", form.owner || "(미지정)"],
    ["대체 담당자", withOverride("backupOwner", form.backupOwner || "(미지정)", null)],
    ["희망 범위", L.SCOPE_LABELS[form.desiredScope] ?? "-"],
    ["구축 공수", numText(form.buildHours, "시간")],
    ["월 유지보수", numText(form.maintainHoursPerMonth, "시간")],
    ["배치 처리 가능", form.batchable === true ? "예(단가 절반)" : "아니오"],
  ];
  const content = [dl(pairs, "kv kv-grid"), viewer("description", "자유 서술", scanResult.masked.description, review.scanDone ? hitsFor(scanResult, "description") : null)];
  return h(
    "section",
    { class: `panel no-print${review.confirmed ? " is-folded" : ""}`, id: "sec-application", "aria-labelledby": "sec-application-h" },
    h("header", { class: "panel-head" }, h("h2", { id: "sec-application-h" }, "신청서"), h("span", { class: "actor" }, "입력: 신청자 양식")),
    review.confirmed ? fold("application", `${caseObj.team || "팀 미기재"} · 월 ${numText(form.monthlyCount, "건")} · ${L.ACCOUNT_LABELS[form.accountType] ?? L.ACCOUNT_LABELS.none} · 희망 범위 ${L.SCOPE_LABELS[form.desiredScope] ?? "-"}`, content) : content,
  );
}

function secArtifacts(ctx) {
  const { caseObj, review, scanResult } = ctx;
  const body = caseObj.artifacts
    ? [
        h("p", { class: "muted small" }, "화면에는 탐지된 값을 가린 텍스트만 보여 주고, 서버에도 가린 텍스트만 보내요. 탐지된 줄은 ① 실행 뒤에 강조돼요."),
        h(
          "div",
          { class: "viewer-pair" },
          viewer("prompt", "프롬프트", scanResult.masked.prompt, review.scanDone ? hitsFor(scanResult, "prompt") : null),
          viewer("sample", "샘플", scanResult.masked.sample, review.scanDone ? hitsFor(scanResult, "sample") : null),
        ),
      ]
    : h("p", { class: "muted" }, "실물(프롬프트·샘플)이 제출되지 않았어요. 결정적 검사는 자유 서술만 보고, 비용은 신청서의 추정 글자 수로 계산해요.");
  return h(
    "section",
    { class: `panel no-print${review.confirmed ? " is-folded" : ""}`, id: "sec-artifacts", "aria-labelledby": "sec-artifacts-h" },
    h("header", { class: "panel-head" }, h("h2", { id: "sec-artifacts-h" }, "실물"), h("span", { class: "actor" }, "입력: 신청자가 붙여넣은 프롬프트·샘플")),
    review.confirmed && caseObj.artifacts ? fold("artifacts", "프롬프트·샘플(가린 텍스트)", body) : body,
  );
}

/** 확정 뒤 접어 두는 부분. 한 줄 요약을 누르면 펼친다(펼친 상태는 저장하지 않는다). */
function fold(key, summaryText, body) {
  return h(
    "details",
    {
      class: "fold",
      open: runtime.openSteps.has(key),
      ontoggle: (ev) => {
        if (ev.target.open) runtime.openSteps.add(key);
        else runtime.openSteps.delete(key);
      },
    },
    h("summary", { class: "fold-summary" }, h("span", { class: "fold-text" }, summaryText), h("span", { class: "fold-hint" }, "펼치기")),
    body,
  );
}

/** 확정 뒤 접힌 단계의 한 줄 요약. */
function stepSummary(id, ctx) {
  const { review, scanResult, assessment } = ctx;
  if (id === "scan") {
    return L.scanSummary(scanResult, FINDING_LABELS);
  }
  if (id === "extract") {
    const steps = Array.isArray(review.extract?.steps) ? review.extract.steps.length : 0;
    return `단계 ${steps}개로 분해 · 사실 ${FACT_KEYS.length}개 추출(값은 05 사실 표)`;
  }
  if (id === "registry") {
    if (!review.registry) return "대조하지 않음(신규로 계산)";
    const overlaps = review.registry.matches.filter((m) => isObject(m) && m.overlap !== "none").length;
    return `권고 ${(L.RECOMMENDATION_LABELS[review.registry.recommendation] ?? review.registry.recommendation).split("(")[0]} · 겹치는 봇 ${overlaps}건`;
  }
  if (id === "rules" && assessment) {
    return `Tier ${assessment.tier} · 판정 제안 ${VERDICTS[assessment.suggestedVerdict] ?? assessment.suggestedVerdict} · 승격 조건 ${assessment.conditions.length}개 · 검토 부서 ${assessment.departments.length}곳`;
  }
  return "";
}

/** 단계 패널의 틀. no 는 1~7. 확정 뒤에는 01~04를 한 줄 요약으로 접는다. */
function panel(no, ctx, options, ...body) {
  const def = L.STEP_DEFS[no - 1];
  const st = ctx.states[def.id];
  const folded = no <= 4 && Boolean(ctx.review.confirmed) && st === "done";
  return h(
    "section",
    { class: `panel step-panel st-${st}${def.id === "report" ? "" : " no-print"}${folded ? " is-folded" : ""}`, id: `sec-${def.id}`, "aria-labelledby": `sec-${def.id}-h` },
    h(
      "header",
      { class: "panel-head no-print" },
      h("h2", { id: `sec-${def.id}-h` }, h("span", { class: "step-mark step-num" }, stepNum(no)), ` ${def.name}`),
      h("span", { class: `actor actor-${def.actor} chip` }, "실행: ", options.actor ?? L.ACTOR_LABELS[def.actor]),
      badge(L.STEP_STATE_LABELS[st], STATE_KIND[st]),
    ),
    folded ? fold(def.id, stepSummary(def.id, ctx), body) : body,
  );
}

function pendingNote(ctx, id, text) {
  if (ctx.running === id) return h("p", { class: "running-note" }, spinner(), " 실행 중이에요…");
  return h("p", { class: "muted" }, text);
}

/** AI 단계의 모델·토큰·시간·비용, 사전 계산 결과 표시, 오류와 재시도 버튼. */
function aiMetaBlock(step, ctx) {
  const { review, caseObj, busy } = ctx;
  const result = review[step];
  const info = review.stepInfo[step];
  const out = [];
  if (result && isObject(result.meta)) {
    const meta = result.meta;
    const cached = info?.source === "cache" || meta.cached === true;
    const cost = L.callCostUsd(meta, PRICING);
    out.push(
      h(
        "ul",
        { class: "meta-line" },
        h("li", null, "모델 ", h("code", null, String(meta.model ?? "-"))),
        h("li", null, `입력 ${L.fmtTokens(meta.inputTokens)}`),
        h("li", null, `출력 ${L.fmtTokens(meta.outputTokens)}`),
        h("li", null, `소요 ${L.fmtMs(meta.latencyMs)}`),
        h("li", null, cost === null ? "비용: 단가표에 없는 모델" : `호출 비용 ${L.fmtUsd(cost)}${cached ? " (생성 당시 값, 이번에는 호출하지 않음)" : ""}`),
      ),
    );
    if (cached) {
      const generatedAt = isObject(CACHE[caseObj.id]) ? L.fmtDateTime(CACHE[caseObj.id].generatedAt) : "";
      const reason =
        info?.reason === "error"
          ? `실시간 호출이 실패해 사전 계산 결과로 넘어갔어요. 오류 사유: ${info.error} (${ERROR_CODE_LABELS[info.code] ?? info.code})`
          : "실행 방식이 '사전 계산 결과'라 모델을 부르지 않았어요.";
      out.push(
        h("p", { class: "cache-note" }, badge("사전 계산 결과", "cache"), " ", reason, generatedAt ? ` 생성 시각 ${generatedAt}.` : ""),
      );
    }
  }
  if (!result && info?.source === "error") {
    const retry = step === "documents" ? () => runDocuments(caseObj.id) : () => runAnalysis(caseObj.id);
    out.push(
      h(
        "div",
        { class: "alert alert-danger", role: "alert" },
        h("p", null, h("strong", null, "오류: "), info.error, ` (${ERROR_CODE_LABELS[info.code] ?? info.code})`),
        info.code === "nocache" ? null : h("p", { class: "small" }, "실시간 호출이 실패했고 이 건의 사전 계산 결과도 없어 넘어갈 수 없어요."),
        h(
          "div",
          { class: "alert-actions" },
          h("button", { type: "button", class: "btn btn-primary", id: `btn-retry-${step}`, disabled: busy, onclick: retry }, "재시도"),
          step === "registry"
            ? h("button", { type: "button", class: "btn", id: "btn-skip-registry", disabled: busy, onclick: () => onSkipRegistry(caseObj.id) }, "대장 대조를 건너뛰고 계속(권고를 '신규'로 계산)")
            : null,
        ),
      ),
    );
  }
  return out;
}

function secScan(ctx) {
  const { review, scanResult, caseObj } = ctx;
  if (!review.scanDone) {
    return panel(1, ctx, {}, pendingNote(ctx, "scan", "'심사 시작'을 누르면 브라우저가 자유 서술·프롬프트·샘플에서 키·토큰, 이메일·전화번호·주민등록번호·카드번호, 사내 인프라 정보(사설 IP, 사내 도메인, 접속 주소)를 정규식으로 찾아요. 모델은 쓰지 않아요."));
  }
  const mismatch = L.describeMismatch(scanResult, FINDING_LABELS);
  const secrets = L.describeSecrets(scanResult, FINDING_LABELS);
  const declared = caseObj.form?.declaredPersonalData === true;
  const rows = scanResult.findings.map((f, i) => [
    badge(FINDING_LABELS[f.type] ?? f.type, f.type === "secret" ? "danger" : "warn"),
    h(
      "button",
      { type: "button", class: "link-btn", id: `finding-${i}`, onclick: () => jumpToLine(f.source, f.line) },
      `${L.SOURCE_LABELS[f.source] ?? f.source} ${f.line}행`,
    ),
    h("code", null, f.preview),
  ]);
  return panel(
    1,
    ctx,
    {},
    mismatch ? h("div", { class: "alert alert-danger", role: "alert" }, h("strong", null, "신고와 불일치: "), mismatch) : null,
    secrets ? h("div", { class: "alert alert-danger", role: "alert" }, h("strong", null, "키 노출: "), secrets) : null,
    h(
      "p",
      null,
      `${L.scanSummary(scanResult, FINDING_LABELS)}. 신청자 신고: ${declared ? "개인정보 있음" : "개인정보 없음"} · 정규식 탐지: ${scanResult.hasPersonalData ? "개인정보 있음" : "개인정보 없음"}.`,
    ),
    table({
      caption: "탐지 목록(위치를 누르면 해당 줄로 이동)",
      columns: [{ label: "종류" }, { label: "위치" }, { label: "가린 미리보기" }],
      rows,
      empty: "탐지된 키·이메일·전화번호가 없어요.",
    }),
    h(
      "p",
      { class: "muted small" },
      "정규식이 찾은 개인정보와 사내 인프라 정보는 AI가 낮출 수 없는 하한이에요. 담당자는 사유를 적어야 낮출 수 있어요. 닉네임이나 채팅 원문처럼 형식이 없는 개인정보는 정규식으로 잡지 못해요.",
    ),
  );
}

function secExtract(ctx) {
  const { review } = ctx;
  const ex = review.extract;
  const actor = ex && isObject(ex.meta) && ex.meta.model ? `AI · ${ex.meta.model}` : "AI";
  if (!ex) {
    return panel(2, ctx, { actor }, aiMetaBlock("extract", ctx), pendingNote(ctx, "extract", "AI가 업무를 단계로 나누고 사실 6개를 인용문과 함께 뽑아요. 인용문은 서버가 원문과 대조하고, 등급을 낮추는 값은 두 번째 AI 호출이 근거가 되는지 다시 검증해요."));
  }
  const modeKind = { auto: "ok", human_review: "warn", human_only: "danger" };
  return panel(
    2,
    ctx,
    { actor },
    aiMetaBlock("extract", ctx),
    h("p", { class: "summary" }, h("strong", null, "업무 요약: "), ex.summary),
    table({
      caption: "단계 분해",
      cardify: true,
      columns: [{ label: "단계" }, { label: "내용" }, { label: "권고" }, { label: "이유" }],
      rows: ex.steps.filter(isObject).map((s, i) => [
        `${i + 1}. ${s.name ?? ""}`,
        String(s.detail ?? ""),
        badge(L.STEP_MODE_LABELS[s.mode] ?? L.STEP_MODE_LABELS.human_review, modeKind[s.mode] ?? "warn"),
        String(s.reason ?? ""),
      ]),
    }),
    h("p", { class: "muted small" }, "AI가 뽑은 사실 6개는 ⑤ 담당자 확인의 표에 인용문·근거 종류·검증 결과와 함께 나와요."),
  );
}

function secRegistry(ctx) {
  const { review } = ctx;
  const rg = review.registry;
  const info = review.stepInfo.registry;
  const actor = rg && isObject(rg.meta) && rg.meta.model && rg.meta.model !== "none" ? `AI · ${rg.meta.model}` : "AI";
  if (!rg) {
    return panel(
      3,
      ctx,
      { actor },
      aiMetaBlock("registry", ctx),
      info?.skipped === true
        ? h("p", { class: "alert alert-warn" }, "담당자가 대장 대조를 건너뛰었어요. 권고는 '신규'로 계산해요.")
        : pendingNote(ctx, "registry", "AI가 기존 봇 대장(시드 + 화면에서 등록한 건)과 단계가 겹치는지 대조해요."),
    );
  }
  const byId = new Map(allRegistryEntries().map((e) => [e.id, e]));
  const matches = rg.matches.filter((m) => isObject(m) && m.overlap !== "none");
  const cachedNote = info?.source === "cache" ? " 사전 계산 결과는 시드 대장과만 대조한 거예요." : "";
  const comparedNote = info?.source === "live" && typeof info.compared === "number" ? `대조한 대장 ${info.compared}건${info.omitted ? `(상한 초과로 ${info.omitted}건 제외)` : ""}.` : "";
  return panel(
    3,
    ctx,
    { actor },
    aiMetaBlock("registry", ctx),
    h(
      "p",
      { class: "summary" },
      h("strong", null, "권고: "),
      badge(L.RECOMMENDATION_LABELS[rg.recommendation] ?? rg.recommendation, rg.recommendation === "new" ? "ok" : "warn"),
      ` ${comparedNote}${cachedNote}`,
    ),
    table({
      caption: "겹치는 봇",
      cardify: true,
      columns: [{ label: "기존 봇" }, { label: "겹침" }, { label: "겹치는 단계" }, { label: "이유" }],
      rows: matches.map((m) => {
        const entry = byId.get(m.registryId);
        return [
          entry ? [h("strong", null, entry.name), h("span", { class: "muted small" }, ` ${entry.team} · 소유자 ${entry.owner}`)] : String(m.registryId),
          badge(L.OVERLAP_LABELS[m.overlap] ?? m.overlap, m.overlap === "duplicate" ? "danger" : "warn"),
          Array.isArray(m.overlappingSteps) && m.overlappingSteps.length > 0 ? `${m.overlappingSteps.join(", ")} (${m.overlappingSteps.length}단계)` : "-",
          String(m.reason ?? ""),
        ];
      }),
      empty: "겹치는 봇이 없어요.",
    }),
  );
}

function changeBanner(review, where) {
  const change = review.lastChange;
  if (!change) return null;
  const flash = runtime.justChanged ? " flash" : "";
  return h(
    "div",
    { class: `change-banner${flash}`, role: "status", id: `change-banner-${where}` },
    h("strong", null, "수정으로 바뀐 것: "),
    change.tier ? h("span", { class: "change-tier" }, tierBadge(change.tierFrom), " → ", tierBadge(change.tierTo)) : null,
    change.tier && change.verdict ? " · " : null,
    change.verdict ? h("span", null, `판정 제안 ${change.verdict}`) : null,
    h("span", { class: "muted small" }, ` (${L.fmtDateTime(change.at)} · ${change.cause})`),
  );
}

function secRules(ctx) {
  const { assessment, review, caseObj } = ctx;
  if (!assessment) {
    return panel(4, ctx, {}, pendingNote(ctx, "rules", "등급, 비용, 확인 필요 항목, 판정 제안은 AI가 아니라 규칙(rules.js)이 계산해요."));
  }
  const form = mergedForm(caseObj, review);
  return panel(
    4,
    ctx,
    {},
    assessment.retroactive.length > 0
      ? h(
          "div",
          { class: "alert alert-danger retro", role: "alert" },
          h("h3", null, `소급 조치 ${assessment.retroactive.length}개 — 승격 심사와 별개로 먼저 할 일`),
          h("ol", null, assessment.retroactive.map((item) => h("li", null, item))),
        )
      : null,
    changeBanner(review, "rules"),
    h(
      "div",
      { class: "tier-block" },
      h("div", { class: "tier-line" }, tierBadge(assessment.tier), review.confirmed ? badge("확정", "ok") : badge("잠정(담당자 확정 전)", "warn")),
      h("h3", null, "등급 근거"),
      list(assessment.tierReasons),
    ),
    h("h3", null, `승격 조건 체크리스트(${assessment.conditions.length}개)`),
    assessment.conditions.length > 0
      ? h("ul", { class: "checklist" }, assessment.conditions.map((c) => h("li", null, h("span", { class: "check-box", "aria-hidden": "true" }), h("span", null, c), h("span", { class: "muted small" }, " 충족 전"))))
      : h("p", { class: "muted" }, "붙는 조건이 없어요."),
    h("h3", null, `유관부서 라우팅(${assessment.departments.length}곳)`),
    h("p", { class: "muted small" }, "확인된 사실과 정규식 검사 결과로 규칙이 검토 부서를 골라요. 확정 뒤 AI가 부서별 확인 요청서 초안을 쓰고, 모든 부서가 승인해야 대장에 등록할 수 있어요."),
    departmentList(assessment.departments),
    h("h3", null, "비용"),
    dl(L.buildCostRows(assessment.cost, form), "kv kv-grid cost-kv"),
    h("p", { class: "muted small" }, "월 건수·건당 시간·검수 시간은 신청자가 적은 값이고 아직 검증하지 않았어요. 시급·환율·글자당 토큰·보수 계수는 가정값이에요. 토큰 수는 글자 수로 어림한 값이며 실측이 아니에요."),
    h(
      "div",
      { class: "three-col" },
      h("div", { class: "mini-card" }, h("h3", null, "자동화 가치"), h("p", null, badge(L.VALUE_LEVEL_LABELS[assessment.value.level] ?? "-", "info")), h("p", { class: "small" }, assessment.value.reason)),
      h("div", { class: "mini-card" }, h("h3", null, "판정 제안"), h("p", null, badge(VERDICTS[assessment.suggestedVerdict] ?? assessment.suggestedVerdict, "rules")), h("p", { class: "small" }, assessment.verdictReason)),
    ),
  );
}

/** 검토 부서 목록(이유와 확인 요청). replies가 있으면 회신 상태도 보여 준다. */
function departmentList(departments, extra = null) {
  if (departments.length === 0) return h("p", { class: "muted" }, "따로 확인할 부서가 없어요.");
  return h(
    "ul",
    { class: "dept-list" },
    departments.map((d) =>
      h(
        "li",
        { class: "dept-item", id: `dept-${d.id.replace(/[^A-Za-z0-9_-]/g, "-")}` },
        h("p", null, h("strong", null, d.name), extra ? [" ", extra(d)] : null),
        h("p", { class: "small" }, h("span", { class: "muted" }, "보내는 이유: "), d.reasons.join(" · ")),
        h("p", { class: "small" }, h("span", { class: "muted" }, "확인 요청: "), d.checks.join(" · ")),
      ),
    ),
  );
}

function segButtons({ idPrefix, label, current, disabled, onPick }) {
  const button = (value, text) =>
    h(
      "button",
      {
        type: "button",
        class: current === value ? "seg-btn on" : "seg-btn",
        id: `${idPrefix}-${value}`,
        "aria-pressed": current === value ? "true" : "false",
        disabled,
        onclick: () => onPick(value),
      },
      text,
    );
  return h("div", { class: "seg", role: "group", "aria-label": label }, button("yes", "예"), button("no", "아니오"));
}

/** 등급을 낮추는 사실 수정의 사유 입력 칸. 그 사실의 버튼을 눌렀을 때만 보인다. */
function reasonBox(caseId, key, locked) {
  const p = runtime.pendingReason;
  if (!p || p.caseId !== caseId || p.key !== key || locked) return null;
  const save = () => {
    const value = $(`fact-${key}-reason`)?.value ?? "";
    if (value.trim() === "") {
      toast("사유를 적어 주세요. 사유 없이는 등급을 낮추는 쪽으로 고칠 수 없어요.");
      $(`fact-${key}-reason`)?.focus();
      return;
    }
    onFactEdit(caseId, key, p.value, value);
  };
  return h(
    "div",
    { class: "reason-box", id: `fact-${key}-reason-box` },
    h("label", { for: `fact-${key}-reason`, class: "small" }, `등급을 낮추는 수정이에요('${L.FACT_VALUE_LABELS[p.value]}'로 바꾸기). 사유를 적어야 반영돼요.`),
    h("input", {
      type: "text",
      id: `fact-${key}-reason`,
      maxlength: "200",
      placeholder: "예: 샘플의 이메일은 신청자가 만든 테스트 주소임을 확인",
      onkeydown: (ev) => {
        if (ev.key === "Enter") save();
      },
    }),
    h(
      "div",
      { class: "reason-actions" },
      h("button", { type: "button", class: "btn btn-small btn-primary", id: `fact-${key}-reason-save`, onclick: save }, "사유 저장하고 반영"),
      h("button", { type: "button", class: "link-btn", id: `fact-${key}-reason-cancel`, onclick: () => { runtime.pendingReason = null; render(); } }, "취소"),
    ),
  );
}

function secReview(ctx) {
  const { assessment, review, caseObj, locked, busy } = ctx;
  if (!assessment) {
    return panel(5, ctx, {}, pendingNote(ctx, "review", "④까지 끝나면 담당자가 사실을 확인·수정하고 판정을 확정해요."));
  }
  const id = caseObj.id;
  const form = mergedForm(caseObj, review);
  const aiFacts = isObject(review.extract?.facts) ? review.extract.facts : {};

  const factRows = FACT_KEYS.map((key) => {
    const fact = assessment.facts[key] ?? { value: "unknown", origin: "missing", quote: "", source: "none", verified: false, risky: false };
    const ai = isObject(aiFacts[key]) ? aiFacts[key] : null;
    const overridden = Object.hasOwn(review.overrides.facts, key);
    const aiNote =
      ai && fact.origin === "ai_unverified"
        ? `AI 값: ${L.FACT_VALUE_LABELS[ai.value] ?? ai.value} — 안전한 쪽 값인데 인용이 원문에서 확인되지 않아 '모름'으로 계산`
        : ai && fact.origin === "ai_unsupported"
          ? `AI 값: ${L.FACT_VALUE_LABELS[ai.value] ?? ai.value} — 인용문이 이 값을 뒷받침하지 않아 '모름'으로 계산(${ai.supportReason || "근거 검증 탈락"})`
        : ai && (fact.origin === "reviewer" || fact.origin === "scan")
          ? `AI 값: ${L.FACT_VALUE_LABELS[ai.value] ?? ai.value}`
          : null;
    return {
      id: `fact-row-${key}`,
      class: fact.risky ? "fact-risky" : null,
      cells: [
        [h("span", null, FACT_LABELS[key] ?? key), h("code", { class: "fact-key" }, key)],
        [
          badge(L.FACT_VALUE_LABELS[fact.value] ?? "모름", fact.risky ? "danger" : fact.value === "unknown" ? "warn" : "ok"),
          fact.risky ? h("span", { class: "small risk-note" }, fact.value === "unknown" ? " 모름 → 위험 쪽으로 계산" : " 위험") : null,
        ],
        [fact.quote ? h("blockquote", { class: "quote" }, maskedNodes(fact.quote)) : h("span", { class: "muted" }, "인용 없음"), aiNote ? h("p", { class: "muted small" }, aiNote) : null],
        L.SOURCE_LABELS[fact.source] ?? "없음",
        [
          badge(L.BASIS_LABELS[fact.basis] ?? L.BASIS_LABELS.none, fact.basis === "artifact" || fact.basis === "scan" ? "ok" : fact.basis === "applicant" ? "info" : "neutral"),
          " ",
          fact.origin === "scan" || fact.origin === "reviewer"
            ? null
            : fact.quote && !fact.verified
              ? badge("원문에 없음", "warn")
              : fact.supported === true
                ? badge("근거 검증 통과", "ok")
                : fact.supported === false
                  ? badge("근거 부족", "warn")
                  : fact.verified
                    ? badge("원문 확인", "ok")
                    : null,
        ],
        badge(L.ORIGIN_LABELS[fact.origin] ?? "없음", ORIGIN_KIND[fact.origin] ?? "neutral"),
        [
          segButtons({ idPrefix: `fact-${key}`, label: `${FACT_LABELS[key] ?? key} — 값 고치기`, current: fact.value, disabled: locked, onPick: (value) => onFactEdit(id, key, value) }),
          overridden
            ? h("button", { type: "button", class: "link-btn", id: `fact-${key}-clear`, disabled: locked, onclick: () => onFactEdit(id, key, null) }, "수정 취소")
            : null,
          reasonBox(id, key, locked),
        ],
      ],
    };
  });

  const questionItems = assessment.questions.map((q) =>
    h(
      "li",
      { class: "question" },
      h("p", null, q.text),
      q.kind === "fact"
        ? segButtons({ idPrefix: `q-${q.key}`, label: `${q.text} — 답하기`, current: null, disabled: locked, onPick: (value) => onFactEdit(id, q.key, value) })
        : h(
            "div",
            { class: "inline-form" },
            h("label", { for: "q-backupOwner", class: "sr-only" }, "대체 담당자"),
            h("input", { type: "text", id: "q-backupOwner", maxlength: "60", placeholder: "예: B", disabled: locked, value: "" }),
            h(
              "button",
              { type: "button", class: "btn btn-small", id: "q-backupOwner-save", disabled: locked, onclick: () => onFormEdit(id, "backupOwner", $("q-backupOwner")?.value ?? "") },
              "답변 저장",
            ),
          ),
    ),
  );

  const pending = L.countPending(assessment, FACT_KEYS);
  const suggested = assessment.suggestedVerdict;
  const chosen = review.confirmed ? review.confirmed.verdict : review.verdict && Object.hasOwn(VERDICTS, review.verdict) ? review.verdict : suggested;

  return panel(
    5,
    ctx,
    {},
    review.confirmed
      ? null
      : todoBox("여기서 할 일", [
          "노란색 '확인 필요' 항목이 있으면 답을 입력하고 저장해요.",
          "사실 6개의 값과 인용문을 보고, 틀린 값은 예/아니오로 고쳐요. 고친 값은 등급에 바로 반영돼요.",
          "판정을 고르고(규칙 제안이 미리 골라져 있어요) 맨 아래 '확정하고 부서 요청서 생성'을 눌러요.",
        ]),
    review.confirmed
      ? h(
          "div",
          { class: "alert alert-ok" },
          h("strong", null, "확정됨: "),
          `${L.fmtDateTime(review.confirmed.at)} · ${L.tierText(assessment.tier)} · 판정 ${VERDICTS[review.confirmed.verdict] ?? review.confirmed.verdict}. 아래 값은 확정 시점의 것이며 고치려면 확정을 취소해야 해요. `,
          h("button", { type: "button", class: "btn btn-small", id: "btn-reopen", disabled: busy, onclick: () => onReopen(id) }, "확정 취소하고 다시 수정"),
        )
      : null,
    review.confirmed ? null : changeBanner(review, "review"),
    h("h3", null, `확인 필요 항목(${assessment.questions.length}개)`),
    assessment.questions.length > 0
      ? [h("p", { class: "muted small" }, "값이 비어 있거나 '모름'이라 등급·조건을 바꿀 수 있는 항목만 규칙이 골라 물어요. 여기서 바로 답할 수 있어요."), h("ul", { class: "questions" }, questionItems), inputWarning()]
      : h("p", { class: "muted" }, "되물을 항목이 없어요."),
    h("h3", null, `사실 ${FACT_KEYS.length}개`),
    h("p", { class: "muted small" }, "인용문은 두 번 확인해요: 원문에 글자 그대로 있는지(코드), 그 값을 실제로 뒷받침하는지(두 번째 AI 호출). 등급을 낮추는 값은 둘 다 통과해야 인정해요."),
    table({
      caption: "사실 표: 예/아니오로 고치면 등급·비용·조건이 즉시 다시 계산돼요",
      cardify: true,
      columns: [{ label: "질문" }, { label: "값" }, { label: "근거 인용문" }, { label: "출처" }, { label: "근거 종류·검증" }, { label: "값의 출처" }, { label: "수정" }],
      rows: factRows,
    }),
    h("h3", null, "신청서 값 수정"),
    h(
      "div",
      { class: "form-grid" },
      h(
        "div",
        { class: "field" },
        h("label", { for: "ov-accountType" }, "계정 종류"),
        h(
          "select",
          { id: "ov-accountType", disabled: locked, onchange: (e) => onFormEdit(id, "accountType", e.target.value) },
          Object.entries(L.ACCOUNT_LABELS).map(([value, label]) => h("option", { value, selected: form.accountType === value }, label)),
        ),
        h("p", { class: "hint" }, `신청서 값: ${L.ACCOUNT_LABELS[caseObj.form?.accountType] ?? L.ACCOUNT_LABELS.none} · 신청자가 전환을 마친 것을 확인했을 때 고쳐요. 이미 보낸 데이터에 대한 소급 조치는 고쳐도 남아요.`),
        accountChanged(caseObj, form)
          ? [
              h("label", { for: "ov-evidence", class: "evidence-label" }, "확인 근거(무엇을 보고 확인했나요)"),
              h("input", {
                type: "text",
                id: "ov-evidence",
                maxlength: 200,
                disabled: locked,
                value: review.evidence ?? "",
                placeholder: "예: 관리 콘솔에서 기업용 계정 발급 확인",
                onchange: (e) => onEvidence(id, e.target.value),
              }),
              (review.evidence ?? "") === "" ? h("p", { class: "input-warning", id: "evidence-warning" }, "근거가 비어 있어요. 적어 두면 수정 기록과 보고서에 남아요.") : null,
            ]
          : null,
      ),
      assessment.questions.some((q) => q.kind !== "fact")
        ? h(
            "div",
            { class: "field" },
            h("p", { class: "field-label" }, "대체 담당자"),
            h("p", { class: "hint", id: "ov-backupOwner-asked" }, "위 '확인 필요 항목'에서 답해 주세요. 답한 뒤에는 여기서 고칠 수 있어요."),
          )
        : h(
        "div",
        { class: "field" },
        h("label", { for: "ov-backupOwner" }, "대체 담당자"),
        h("input", {
          type: "text",
          id: "ov-backupOwner",
          maxlength: "60",
          disabled: locked,
          value: typeof form.backupOwner === "string" ? form.backupOwner : "",
          onchange: (e) => onFormEdit(id, "backupOwner", e.target.value),
        }),
        h("p", { class: "hint" }, `신청서 값: ${caseObj.form?.backupOwner || "(미지정)"} · 입력 뒤 Enter 또는 칸 밖을 누르면 반영돼요.`),
        inputWarning(),
      ),
    ),
    h("h3", null, `수정 기록(${review.edits.length}건)`),
    review.edits.length > 0
      ? h("ol", { class: "edit-log" }, review.edits.map((e) => h("li", null, h("time", { datetime: e.at }, L.fmtDateTime(e.at)), " · ", h("code", null, e.text), e.by ? h("span", { class: "muted small" }, ` · ${e.by}`) : null)))
      : h("p", { class: "muted" }, "아직 담당자가 고친 값이 없어요."),
    h("h3", null, "판정"),
    h(
      "div",
      { class: "form-grid" },
      h(
        "div",
        { class: "field" },
        h("label", { for: "verdict-select" }, "판정 선택"),
        h(
          "select",
          { id: "verdict-select", disabled: locked, onchange: (e) => onVerdictChange(id, e.target.value) },
          Object.entries(VERDICTS).map(([value, label]) => h("option", { value, selected: chosen === value }, value === suggested ? `${label} (규칙 제안)` : label)),
        ),
        h("p", { class: "hint" }, `제안 이유: ${assessment.verdictReason}`),
        chosen !== suggested ? h("p", { class: "alert alert-warn small" }, `규칙 제안(${VERDICTS[suggested]})과 다른 판정이에요. 이유를 메모에 적어 주세요.`) : null,
      ),
      h(
        "div",
        { class: "field" },
        h("label", { for: "verdict-note" }, "담당자 메모"),
        h("textarea", {
          id: "verdict-note",
          rows: "3",
          maxlength: "1000",
          disabled: locked,
          value: review.confirmed ? (review.confirmed.note ?? "") : review.note,
          oninput: (e) => onNoteInput(id, e.target.value),
        }),
        inputWarning(),
      ),
    ),
    review.confirmed
      ? null
      : h(
          "div",
          { class: "confirm-bar" },
          h(
            "p",
            { class: pending.questions + pending.unknownFacts + pending.unverified > 0 ? "pending-counts warn" : "pending-counts", id: "pending-counts" },
            `미확인 항목 ${pending.questions}개(답하지 않은 확인 필요 항목) · 값이 '모름'인 사실 ${pending.unknownFacts}개 · 근거 미검증 항목 ${pending.unverified}개${
              accountChanged(caseObj, form) && (review.evidence ?? "") === "" ? " · 계정 종류 수정의 확인 근거 없음" : ""
            }`,
          ),
          h("button", { type: "button", class: "btn btn-primary", id: "btn-confirm", disabled: busy, onclick: () => onConfirm(id) }, "확정하고 부서 요청서 생성"),
        ),
  );
}

/** 신청자에게 돌려줄 안내문(규칙 값만 조립, AI 호출 없음). 부서 회신을 기록하면 함께 바뀐다. */
function applicantNotice(ctx) {
  const { caseObj, review } = ctx;
  const confirmed = review.confirmed;
  if (!confirmed) return null;
  const text = L.buildApplicantNotice({ caseObj, assessment: confirmed.assessment, verdict: confirmed.verdict, verdictLabels: VERDICTS, replies: review.replies });
  return h(
    "div",
    { class: "notice-box" },
    h(
      "h3",
      null,
      "신청자 안내문 ",
      badge("규칙 조립(AI 아님)", "rules"),
      h("button", { type: "button", class: "btn btn-small request-copy", id: "copy-notice", onclick: async () => toast((await copyText(text)) ? "신청자 안내문을 복사했어요" : "복사하지 못했어요") }, "복사"),
    ),
    h("p", { class: "muted small" }, "신청자가 해야 할 일을 돌려주는 문서예요. 판정·먼저 할 일·승격 조건·부서 회신 상태를 규칙 계산 값 그대로 옮겨요."),
    h("pre", { class: "report-text notice-text", id: "notice-text" }, text),
  );
}

/** 요청서 한 장: 복사, 고치기(textarea), 원래 초안으로. */
function requestCard(ctx, r) {
  const { caseObj, busy } = ctx;
  const safe = String(r.departmentId).replace(/[^A-Za-z0-9_-]/g, "-");
  const dept = { id: r.departmentId, name: r.name ?? r.departmentId };
  const editing = runtime.editingDoc === `${caseObj.id}:${r.departmentId}`;
  const kindBadge = r.drafted === "template" ? badge(r.edited ? "규칙 문장 · 담당자 수정" : "규칙 문장(AI 초안 없음)", "rules") : badge(r.edited ? "AI 초안 · 담당자 수정" : "AI 초안", r.edited ? "human" : "ai");
  return h(
    "div",
    { class: "request-card" },
    h(
      "p",
      { class: "request-head" },
      h("strong", null, `받는 곳: ${dept.name}`),
      " ",
      kindBadge,
      h(
        "span",
        { class: "request-tools" },
        editing
          ? null
          : h(
              "button",
              {
                type: "button",
                class: "btn btn-small",
                id: `edit-req-${safe}`,
                disabled: busy,
                onclick: () => {
                  runtime.editingDoc = `${caseObj.id}:${r.departmentId}`;
                  render();
                  setTimeout(() => $(`edit-req-${safe}-text`)?.focus(), 0);
                },
              },
              "고치기",
            ),
        r.edited && !editing
          ? h("button", { type: "button", class: "btn btn-small", id: `edit-req-${safe}-revert`, disabled: busy, onclick: () => onDocumentEdit(caseObj.id, dept, "") }, "원래 초안으로")
          : null,
        h(
          "button",
          {
            type: "button",
            class: "btn btn-small request-copy",
            id: `copy-req-${safe}`,
            onclick: async () => toast((await copyText(r.message)) ? `${dept.name} 요청서를 복사했어요` : "복사하지 못했어요"),
          },
          "복사",
        ),
      ),
    ),
    editing
      ? h(
          "div",
          { class: "request-edit" },
          h("label", { for: `edit-req-${safe}-text`, class: "sr-only" }, `${dept.name} 요청서 문구`),
          h("textarea", { id: `edit-req-${safe}-text`, rows: "6", maxlength: String(L.DOCUMENT_EDIT_LIMIT), value: r.message }),
          h(
            "div",
            { class: "reason-actions" },
            h("button", { type: "button", class: "btn btn-small btn-primary", id: `edit-req-${safe}-save`, onclick: () => onDocumentEdit(caseObj.id, dept, $(`edit-req-${safe}-text`)?.value ?? "") }, "저장"),
            h("button", { type: "button", class: "link-btn", id: `edit-req-${safe}-cancel`, onclick: () => { runtime.editingDoc = null; render(); } }, "취소"),
            h("span", { class: "muted small" }, `${L.fmtNumber(L.DOCUMENT_EDIT_LIMIT)}자까지 · 실제 키·개인정보는 가려서 저장돼요.`),
          ),
        )
      : h("blockquote", { class: "proposal" }, r.message),
  );
}

function secDocuments(ctx) {
  const { review } = ctx;
  const docs = review.documents;
  const info = review.stepInfo.documents;
  const actor = docs && isObject(docs.meta) && docs.meta.model ? `AI · ${docs.meta.model}` : "AI";
  if (!review.confirmed) {
    return panel(6, ctx, { actor }, pendingNote(ctx, "documents", "담당자가 확정하면 AI가 심사 결과 요약과, 규칙이 고른 부서마다 보낼 확인 요청서 초안을 써요."));
  }
  if (!docs) {
    return panel(
      6,
      ctx,
      { actor },
      aiMetaBlock("documents", ctx),
      pendingNote(ctx, "documents", "요청서 초안이 아직 없어요. 보고서의 표와 수치는 AI 초안 없이도 아래에 조립돼요."),
      // 생성 중에 새로고침하면 초안이 없는 채로 남으므로 다시 만들 수 있게 한다(오류일 때는 재시도 버튼이 따로 있다).
      ctx.running !== "documents" && info?.source !== "error"
        ? h("button", { type: "button", class: "btn btn-primary", id: "btn-make-documents", disabled: ctx.busy, onclick: () => runDocuments(ctx.caseObj.id) }, "요청서 초안 만들기")
        : null,
    );
  }
  // 확정 전에 담당자가 바꾼 것(사실·신청서 값·판정·메모). 확정 뒤의 부서 회신·요청서 수정은 넣지 않는다.
  const overrideCount = Object.keys(review.overrides.facts).length + Object.keys(review.overrides.form).length;
  const edited = overrideCount > 0 || review.confirmed.verdict !== review.confirmed.assessment.suggestedVerdict || (review.confirmed.note ?? "") !== "";
  const requests = L.effectiveRequests(review);
  return panel(
    6,
    ctx,
    { actor },
    aiMetaBlock("documents", ctx),
    info?.source === "cache" && edited && info.exact !== true
      ? h("p", { class: "alert alert-warn" }, "사전 계산 결과는 수정 전의 규칙 제안을 기준으로 만든 초안이에요. 담당자가 고친 값·판정·메모는 이 초안 문장에 반영되지 않았어요(표와 수치는 반영돼요).")
      : null,
    info?.source === "cache" && info.exact === true && edited
      ? h("p", { class: "muted small" }, "담당자가 고친 값과 같은 조건(등급·승격 조건·검토 부서)으로 미리 만들어 둔 초안이에요.")
      : null,
    info?.source === "cache" && !edited && (review.stepInfo.extract?.source !== "cache" || review.stepInfo.registry?.source !== "cache")
      ? h("p", { class: "alert alert-warn" }, "이 초안은 사전 계산 당시의 추출·대장 대조 결과로 쓴 문장이에요. 이번 심사의 판정·겹치는 봇과 다를 수 있으며, 판정과 조건은 보고서의 표가 기준이에요.")
      : null,
    h("p", { class: "summary" }, h("strong", null, "심사 결과 요약(AI 초안): "), docs.summary),
    h("h3", null, `부서별 확인 요청서(${requests.length}건)`),
    h("p", { class: "alert alert-warn" }, "초안이며 발송되지 않아요. 보낼지와 문구는 담당자가 정해요. '고치기'로 문구를 바꾸면 복사·보고서에 고친 글이 쓰여요."),
    requests.length === 0
      ? h("p", { class: "muted" }, "확인할 부서가 없어 요청서가 없어요.")
      : h("div", { class: "requests" }, requests.map((r) => requestCard(ctx, r))),
    applicantNotice(ctx),
    h("p", { class: "muted small" }, "AI가 쓴 문장은 요약과 요청서뿐이에요. 보낼 부서, 보내는 이유, 확인 요청 항목은 규칙이 정하고, 보고서의 표·수치·조건은 규칙 계산 값을 그대로 조립해요."),
  );
}

function reportArticle(model) {
  // 같은 노드를 두 곳에 넣을 수 없으므로 쓸 때마다 새로 만든다.
  const aiBadge = () => (model.docsSource === "cache" ? [badge("AI 초안", "ai"), " ", badge("사전 계산 결과", "cache")] : badge("AI 초안", "ai"));
  return h(
    "article",
    { class: "report", id: "report" },
    h("header", { class: "report-head" }, h("h2", null, model.title), h("p", { class: "muted small" }, `작성 시각 ${model.generatedAt}`)),
    h("h3", null, "건 정보"),
    dl(model.info, "kv kv-grid"),
    model.retroactive.length > 0
      ? h("div", { class: "alert alert-danger retro" }, h("h3", null, "소급 조치 — 먼저 할 일"), h("ol", null, model.retroactive.map((item) => h("li", null, item))))
      : null,
    h("h3", null, "요약"),
    model.businessSummary ? h("p", null, h("strong", null, "업무: "), model.businessSummary) : null,
    model.summary
      ? h("p", null, h("strong", null, "심사 결과: "), model.summary, " ", aiBadge())
      : h("p", { class: "muted" }, `AI 요약이 없습니다${model.docsError ? `(오류: ${model.docsError})` : ""}. 아래 표와 수치는 규칙 계산 값입니다.`),
    h("h3", null, "등급과 근거"),
    h("p", null, tierBadge(model.tier.tier)),
    list(model.tier.reasons),
    h("h3", null, "결정적 검사(정규식)"),
    model.mismatch ? h("p", { class: "alert alert-danger" }, model.mismatch) : null,
    list(model.findings, "plain-list", "탐지된 키·개인정보·사내 인프라 정보 없음"),
    h("h3", null, "사실 표"),
    table({
      cardify: true,
      columns: [{ label: "질문" }, { label: "값" }, { label: "근거 인용문" }, { label: "출처" }, { label: "근거 종류·검증" }, { label: "값의 출처" }],
      rows: model.facts.map((f) => [
        f.question,
        `${f.value}${f.risky ? " (위험)" : ""}`,
        f.quote ? maskedNodes(f.quote) : "인용 없음",
        f.source,
        `${f.basis}${f.supported === true ? " · 근거 검증 통과" : f.supported === false ? " · 근거 부족" : ""}`,
        f.origin,
      ]),
    }),
    h("h3", null, "단계 분해"),
    table({
      cardify: true,
      columns: [{ label: "단계" }, { label: "내용" }, { label: "권고" }, { label: "이유" }],
      rows: model.steps.map((s) => [`${s.no}. ${s.name}`, s.detail, s.mode, s.reason]),
      empty: "단계 분해 결과가 없습니다.",
    }),
    h("h3", null, "대장 대조"),
    h("p", null, `권고: ${model.registry.ran ? model.registry.recommendation : "대조하지 않음(신규로 계산)"}`),
    model.registry.matches.length > 0
      ? list(model.registry.matches.map((m) => `${m.name}(${[m.team, m.owner ? `소유자 ${m.owner}` : ""].filter(Boolean).join(", ") || m.id}) · ${m.overlap} · 겹치는 단계: ${m.steps.join(", ") || "-"} · ${m.reason}`))
      : null,
    h("h3", null, "비용"),
    dl(model.costRows, "kv kv-grid cost-kv"),
    h("p", null, h("strong", null, `자동화 가치 ${model.value.level}: `), model.value.reason),
    h("h3", null, "판정과 조건"),
    h(
      "p",
      { class: "verdict-line" },
      h("strong", null, `판정: ${model.verdict.label}`),
      model.verdict.differs ? ` (규칙 제안: ${model.verdict.suggestedLabel})` : " (규칙 제안과 같음)",
    ),
    h("p", null, h("strong", null, "제안 이유: "), model.verdict.reason),
    model.verdict.note ? h("p", null, h("strong", null, "담당자 메모: "), model.verdict.note) : null,
    h("p", null, h("strong", null, `승격 조건 ${model.verdict.conditions.length}개`)),
    list(model.verdict.conditions, "plain-list", "붙는 조건 없음"),
    model.verdict.openQuestions.length > 0
      ? [h("p", null, h("strong", null, "확정 시점에 남아 있던 확인 필요 항목")), list(model.verdict.openQuestions)]
      : null,
    h("h3", null, `유관부서 확인(${model.gate.approved}/${model.gate.required} 승인${model.gate.rejected > 0 ? `, 반려 ${model.gate.rejected}` : ""})`),
    model.departments.length === 0
      ? h("p", { class: "muted" }, "확인할 부서 없음")
      : table({
          cardify: true,
          columns: [{ label: "부서" }, { label: "보내는 이유" }, { label: "확인 요청" }, { label: "회신" }],
          rows: model.departments.map((d) => [d.name, d.reasons.join(" · "), d.checks.join(" · "), d.statusLabel]),
        }),
    h("h3", null, "수정 기록"),
    list(model.edits, "plain-list", "담당자 수정 없음"),
    h("h3", null, "사용한 가정값"),
    table({
      columns: [{ label: "항목" }, { label: "값" }, { label: "설명" }],
      rows: model.assumptionRows.map(([label, value, note]) => [[label, " ", badge("가정값", "warn")], value, note]),
    }),
    h("p", { class: "small" }, `승인 도구 목록: ${model.approvedTools.join(", ") || "(없음)"}`),
    list(model.priceRows.map((row) => `단가 ${row}`), "plain-list small"),
    h("p", { class: "report-disclaimer small" }, model.disclaimer),
  );
}

function secReport(ctx) {
  const { review, caseObj, busy } = ctx;
  const confirmed = review.confirmed;
  if (!confirmed) {
    return panel(7, ctx, {}, pendingNote(ctx, "report", "확정하면 부서 회신을 기록하고 보고서를 조립해요. 모든 부서가 승인하면 대장에 등록할 수 있어요."));
  }
  const model = L.buildReportModel({
    caseObj,
    review,
    scanResult: ctx.scanResult,
    assessment: confirmed.assessment,
    verdict: confirmed.verdict,
    assumptions: isObject(confirmed.assumptions) ? confirmed.assumptions : assumptions(),
    registryEntries: allRegistryEntries(),
    pricing: PRICING,
    labels: { VERDICTS, FACT_KEYS, FACT_LABELS, FINDING_LABELS },
    notes: ASSUMPTION_NOTES,
    generatedAt: review.stepInfo.documents?.at ?? confirmed.at,
  });
  const text = L.buildReportText(model);
  const gate = L.departmentGate(confirmed.assessment, review.replies);
  const registrable = L.canRegister(confirmed.verdict) && gate.ok;
  const registered = state.registry.some((r) => r.caseId === caseObj.id);
  return panel(
    7,
    ctx,
    { actor: "사람(부서 회신·등록) · 보고서는 브라우저 조립" },
    registered
      ? null
      : todoBox("여기서 할 일", [
          "06의 부서별 요청서를 복사해 각 부서에 보내요(이 화면은 발송하지 않아요).",
          "부서에서 회신이 오면 아래에서 승인·조건부 승인·반려를 눌러 기록해요.",
          "모든 부서가 승인하면 화면 아래 '대장에 등록' 버튼이 열려요.",
        ]),
    h("h3", { class: "no-print" }, `부서 회신(${gate.approved.length}/${gate.required.length} 승인)`),
    h("p", { class: "muted small no-print" }, "부서에서 받은 회신을 기록해요. 모든 부서가 승인 또는 조건부 승인해야 대장에 등록할 수 있어요(데모에서는 담당자가 대신 눌러요)."),
    h(
      "div",
      { class: "no-print" },
      departmentList(confirmed.assessment.departments, (d) => {
        const current = review.replies?.[d.id]?.status ?? "pending";
        const btn = (status) =>
          h(
            "button",
            {
              type: "button",
              class: current === status ? "seg-btn on" : "seg-btn",
              id: `reply-${d.id.replace(/[^A-Za-z0-9_-]/g, "-")}-${status}`,
              "aria-pressed": current === status ? "true" : "false",
              disabled: busy,
              onclick: () => onDepartmentReply(caseObj.id, d, status),
            },
            L.REPLY_LABELS[status],
          );
        const noteId = `reply-note-${d.id.replace(/[^A-Za-z0-9_-]/g, "-")}`;
        const needsNote = current === "conditional" || current === "rejected";
        const noteMissing = needsNote && String(review.replies?.[d.id]?.note ?? "").trim() === "";
        return h(
          "span",
          { class: "reply-box" },
          h("span", { class: "seg", role: "group", "aria-label": `${d.name} 회신` }, btn("approved"), btn("conditional"), btn("rejected")),
          needsNote
            ? h("input", {
                type: "text",
                id: noteId,
                class: "reply-note",
                maxlength: 200,
                disabled: busy,
                value: review.replies?.[d.id]?.note ?? "",
                placeholder: current === "rejected" ? "반려 사유(부서가 회신한 내용)" : "조건(예: 가리기 적용 확인 후 사용)",
                "aria-label": `${d.name} ${current === "rejected" ? "반려 사유" : "조건"}`,
                onchange: (e) => onDepartmentReplyNote(caseObj.id, d, e.target.value),
              })
            : null,
          noteMissing
            ? h(
                "span",
                { class: "reply-missing small", id: `${noteId}-missing` },
                current === "rejected" ? "사유를 적어 주세요." : "조건을 적어야 승인으로 쳐요.",
              )
            : null,
        );
      }),
    ),
    h(
      "div",
      { class: "report-tools no-print" },
      h(
        "button",
        { type: "button", class: "btn btn-primary", id: "btn-register", disabled: busy || !registrable, onclick: () => onRegister(caseObj.id) },
        registered ? "대장 등록 갱신" : "대장에 등록",
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn",
          id: "btn-copy",
          onclick: async () => {
            toast((await copyText(text)) ? "보고서 텍스트를 복사했어요." : "복사하지 못했어요. 아래 '복사용 텍스트 보기'에서 직접 복사해 주세요.");
          },
        },
        "보고서 복사",
      ),
      h("button", { type: "button", class: "btn", id: "btn-print", onclick: () => window.print() }, "인쇄"),
      h(
        "span",
        { class: "muted small" },
        !L.canRegister(confirmed.verdict)
          ? `'${VERDICTS[confirmed.verdict] ?? confirmed.verdict}' 판정은 새 봇이 생기지 않으므로 대장에 올리지 않아요.`
          : gate.rejected.length > 0
            ? `반려한 부서가 있어요(${gate.rejected.map((d) => d.name).join(", ")}). 확정을 취소하고 다시 심사하세요.`
          : gate.incomplete.length > 0
            ? `조건을 적지 않은 부서: ${gate.incomplete.map((d) => d.name).join(", ")}. 조건을 적어야 등록할 수 있어요.`
          : gate.pending.length > 0
            ? `회신을 기다리는 부서 ${gate.pending.length}곳(${gate.pending.map((d) => d.name).join(", ")})이 승인해야 등록할 수 있어요.`
          : registered
            ? ["대장에 등록됨. ", h("a", { href: "#/registry" }, "대장 보기")]
            : `등록하면 Tier ${confirmed.assessment.tier}, 확정 판정에 맞는 범위로 대장에 추가돼요.${confirmed.assessment.conditions.length > 0 ? ` 승격 조건 ${confirmed.assessment.conditions.length}개는 대장에 "이행 확인 전"으로 함께 표시돼요.` : ""}`,
      ),
    ),
    busy && ctx.running === "documents" ? h("p", { class: "running-note no-print" }, spinner(), " 요청서 초안을 만드는 중이에요. 끝나면 요약과 부서별 요청서가 채워져요.") : null,
    h(
      "details",
      {
        class: "fold report-fold",
        id: "report-fold",
        open: runtime.openReport,
        ontoggle: (ev) => {
          runtime.openReport = ev.target.open;
        },
      },
      h("summary", { class: "fold-summary no-print" }, h("span", { class: "fold-text" }, `보고서 펼치기 · ${model.title}`), h("span", { class: "fold-hint" }, "펼치기")),
      reportArticle(model),
    ),
    h("details", { class: "copy-source no-print" }, h("summary", null, "복사용 텍스트 보기"), h("pre", { class: "report-text", tabindex: "0" }, text)),
  );
}

// ───────── 화면: 직접 입력 ─────────

const DRAFT_TEXT_IDS = ["title", "team", "applicant", "description", "monthlyCount", "minutesPerItem", "reviewMinutesPerItem", "inputCharsPerItem", "outputCharsPerItem", "users", "tool", "owner", "backupOwner", "buildHours", "maintainHoursPerMonth", "prompt", "sample"];
const COUNTED = { description: L.INPUT_LIMITS.description, prompt: L.INPUT_LIMITS.prompt, sample: L.INPUT_LIMITS.sample };

function readDraft() {
  const draft = {};
  for (const key of DRAFT_TEXT_IDS) draft[key] = $(`f-${key}`)?.value ?? "";
  draft.kind = $("f-kind")?.value === "new" ? "new" : "promote";
  draft.accountType = $("f-accountType")?.value ?? "none";
  draft.desiredScope = $("f-desiredScope")?.value ?? "team";
  draft.declaredPersonalData = $("f-declaredPersonalData")?.value === "yes";
  draft.batchable = $("f-batchable")?.checked === true;
  return draft;
}

function counterText(key, value) {
  return `${L.fmtNumber(String(value ?? "").length)} / ${L.fmtNumber(COUNTED[key])}자`;
}

function onDraftInput() {
  runtime.draft = readDraft();
  for (const key of Object.keys(COUNTED)) {
    const el = $(`f-${key}-count`);
    if (el) el.textContent = counterText(key, runtime.draft[key]);
  }
}

function onDraftSubmit(event) {
  event.preventDefault();
  const draft = readDraft();
  runtime.draft = draft;
  const id = `case-u-${Date.now().toString(36)}`;
  const { caseObj, errors, warnings } = L.buildCaseFromInput(draft, id);
  runtime.draftErrors = errors;
  const firstError = Object.keys(errors)[0];
  if (firstError) {
    render();
    $(`f-${firstError}`)?.focus();
    return;
  }
  if (warnings.length > 0 && !window.confirm(`확인해 주세요.\n${warnings.join("\n")}\n\n이대로 건을 만들까요?`)) return;
  state.customCases = [...state.customCases, caseObj];
  saveJson(KEYS.cases, state.customCases);
  runtime.draft = null;
  runtime.draftErrors = {};
  window.location.hash = `#/case/${id}`;
}

function viewNew() {
  const draft = runtime.draft ?? { ...L.DEFAULT_CASE_INPUT };
  const errors = runtime.draftErrors;
  const field = (key, label, control, hint) =>
    h(
      "div",
      { class: errors[key] ? "field has-error" : "field" },
      h("label", { for: `f-${key}` }, label),
      control,
      hint ? h("p", { class: "hint" }, hint) : null,
      errors[key] ? h("p", { class: "field-error", id: `f-${key}-err` }, errors[key]) : null,
    );
  const text = (key, label, extra = {}, hint = null) =>
    field(key, label, h("input", { type: "text", id: `f-${key}`, value: draft[key] ?? "", "aria-invalid": errors[key] ? "true" : null, ...extra }), hint);
  const number = (key, label, hint = null) =>
    field(key, label, h("input", { type: "number", id: `f-${key}`, min: "0", step: "any", inputmode: "decimal", value: draft[key] ?? "", "aria-invalid": errors[key] ? "true" : null }), hint);
  const select = (key, label, options, current, hint = null) =>
    field(key, label, h("select", { id: `f-${key}` }, Object.entries(options).map(([value, optionLabel]) => h("option", { value, selected: current === value }, optionLabel))), hint);
  const area = (key, label, rows, hint) =>
    field(
      key,
      label,
      [
        h("textarea", { id: `f-${key}`, rows: String(rows), value: draft[key] ?? "", "aria-invalid": errors[key] ? "true" : null, spellcheck: "false" }),
        h("p", { class: "counter", id: `f-${key}-count` }, counterText(key, draft[key])),
      ],
      hint,
    );

  return h(
    "div",
    { class: "page" },
    h("a", { class: "back-link", href: "#/queue" }, "← 심사 큐"),
    h("p", { class: "page-kicker" }, "NEW REQUEST"),
    h("h1", null, "직접 입력"),
    h("p", { class: "lead" }, "심사할 건을 직접 만들어 봐요. 입력한 내용은 이 브라우저의 저장소에만 남고, '심사 시작'을 누르면 가린 텍스트가 서버를 거쳐 모델로 전달돼요."),
    h("p", { class: "alert alert-warn input-warning-box" }, h("strong", null, L.INPUT_WARNING)),
    Object.keys(errors).length > 0 ? h("p", { class: "alert alert-danger", role: "alert" }, `입력을 확인해 주세요: ${Object.values(errors).join(" ")}`) : null,
    h(
      "form",
      { class: "case-form", id: "case-form", novalidate: true, onsubmit: onDraftSubmit, oninput: onDraftInput, onchange: onDraftInput },
      h(
        "fieldset",
        null,
        h("legend", null, "신청 내용"),
        h(
          "div",
          { class: "form-grid" },
          text("title", "제목", { maxlength: "200", required: true }),
          text("team", "신청 팀", { maxlength: "100" }),
          text("applicant", "신청자", { maxlength: "100" }, "예: A (CS 담당). 실명은 넣지 마세요."),
          select("kind", "유형", L.KIND_LABELS, draft.kind),
        ),
        area("description", "업무 설명(자유 서술)", 6, "무슨 일을 어떤 순서로 하는지, 어떤 데이터를 넣는지, 결과를 누가 확인하고 어디에 쓰는지 적어 주세요."),
        inputWarning(),
      ),
      h(
        "fieldset",
        null,
        h("legend", null, "규모와 공수"),
        h(
          "div",
          { class: "form-grid" },
          number("monthlyCount", "월 처리 건수"),
          number("minutesPerItem", "지금 사람이 건당 쓰는 시간(분)"),
          number("reviewMinutesPerItem", "자동화 후 건당 검수 시간(분)"),
          number("inputCharsPerItem", "건당 입력 글자 수(추정)", "실물이 없을 때만 쓰는 값이에요."),
          number("outputCharsPerItem", "건당 출력 글자 수(추정)"),
          number("users", "사용 인원"),
          number("buildHours", "구축 공수(시간)"),
          number("maintainHoursPerMonth", "월 유지보수(시간)"),
        ),
        h("div", { class: "field field-check" }, h("input", { type: "checkbox", id: "f-batchable", checked: draft.batchable === true }), h("label", { for: "f-batchable" }, "실시간 응답이 필요 없어 배치 처리 가능(단가 절반)")),
      ),
      h(
        "fieldset",
        null,
        h("legend", null, "도구와 책임"),
        h(
          "div",
          { class: "form-grid" },
          text("tool", "사용 중이거나 사용할 도구", { maxlength: "100" }, `승인 도구 목록: ${APPROVED_TOOLS.join(", ")}`),
          select("accountType", "계정 종류", L.ACCOUNT_LABELS, draft.accountType),
          select("declaredPersonalData", "개인정보를 다루는가(신청자 신고)", { no: "개인정보 없음", yes: "개인정보 있음" }, draft.declaredPersonalData === true ? "yes" : "no"),
          text("owner", "소유자", { maxlength: "60" }),
          text("backupOwner", "대체 담당자", { maxlength: "60" }, "비워 두면 미지정으로 봐요."),
          select("desiredScope", "희망 범위", L.SCOPE_LABELS, draft.desiredScope),
        ),
      ),
      h(
        "fieldset",
        null,
        h("legend", null, "실물(선택)"),
        h("p", { class: "hint" }, "실제로 쓰는 프롬프트와 입력 샘플을 붙여넣으면 결정적 검사와 비용 계산이 실물을 기준으로 해요. 샘플은 한 줄에 한 건이에요."),
        area("prompt", "프롬프트", 8, null),
        area("sample", "샘플(줄 단위)", 8, null),
        inputWarning(),
      ),
      h(
        "div",
        { class: "form-actions" },
        h("button", { type: "submit", class: "btn btn-primary", id: "btn-create-case" }, "건 만들기"),
        h("a", { class: "btn", href: "#/queue" }, "취소"),
      ),
    ),
  );
}

// ───────── 화면: 대장 ─────────

/** 대장의 화면 등록 건: 판정과 승격 조건 이행 체크. */
function conditionTracker(record) {
  const verdict = VERDICTS[record.verdict] ?? record.verdict;
  const conditions = Array.isArray(record.conditions) ? record.conditions : null;
  if (!conditions) {
    return h("div", { class: "small" }, `${verdict}${record.openConditions > 0 ? ` · 조건 ${record.openConditions}개 이행 확인 전` : ""}`);
  }
  const done = conditions.filter((c) => c.done).length;
  const safeId = String(record.entry.id).replace(/[^A-Za-z0-9_-]/g, "-");
  return h(
    "div",
    { class: "cond-tracker small" },
    h(
      "p",
      null,
      h("strong", null, verdict),
      conditions.length > 0 ? [" · ", done === conditions.length ? badge(`조건 ${conditions.length}개 모두 이행 확인`, "ok") : badge(`조건 ${conditions.length}개 중 ${done}개 이행 확인`, "warn")] : null,
    ),
    conditions.length > 0
      ? h(
          "ul",
          { class: "cond-list" },
          conditions.map((c, i) =>
            h(
              "li",
              null,
              h(
                "label",
                null,
                h("input", { type: "checkbox", id: `cond-${safeId}-${i}`, checked: c.done === true, disabled: Boolean(runtime.run), onchange: () => onToggleCondition(record.entry.id, i) }),
                " ",
                c.text,
              ),
            ),
          ),
        )
      : null,
  );
}

function viewRegistry() {
  const seedRows = REGISTRY.map((entry) => ({ entry, record: null }));
  const userRows = state.registry.map((record) => ({ entry: record.entry, record }));
  const rows = [...seedRows, ...userRows].map(({ entry, record }) => {
    const sourceCase = record ? findCase(record.caseId) : null;
    return [
      [h("strong", null, entry.name), h("span", { class: "muted small reg-id" }, ` ${entry.id}`)],
      entry.team || "-",
      entry.owner || "-",
      [entry.tool || "-", h("span", { class: "muted small" }, ` ${L.ACCOUNT_LABELS[entry.accountType] ?? ""}`)],
      [1, 2, 3].includes(entry.tier) ? tierBadge(entry.tier) : "-",
      L.SCOPE_LABELS[entry.scope] ?? "-",
      Array.isArray(entry.steps) && entry.steps.length > 0 ? h("span", { class: "reg-steps", title: entry.steps.join(" → ") }, entry.steps.join(" → ")) : "-",
      entry.description
        ? h(
            "button",
            {
              type: "button",
              class: "reg-desc",
              "aria-expanded": "false",
              title: "눌러서 전체 보기",
              onclick: (ev) => {
                const btn = ev.currentTarget;
                const open = btn.classList.toggle("open");
                btn.setAttribute("aria-expanded", open ? "true" : "false");
              },
            },
            entry.description,
          )
        : "-",
      record
        ? [
            badge("화면 등록", "info"),
            record.registeredBy ? h("span", { class: "muted small" }, ` ${record.registeredBy}`) : null,
            h("span", { class: "muted small" }, ` ${L.fmtDateTime(record.registeredAt)}`),
            record.verdict ? conditionTracker(record) : null,
            sourceCase ? [" ", h("a", { href: `#/case/${encodeURIComponent(sourceCase.id)}` }, "심사 보기")] : null,
          ]
        : badge("시드", "neutral"),
      record
        ? h("button", { type: "button", class: "btn btn-small btn-danger-outline", id: `reg-del-${entry.id}`, disabled: Boolean(runtime.run), onclick: () => onDeleteRegistry(entry.id) }, "삭제")
        : "",
    ];
  });
  return h(
    "div",
    { class: "page" },
    h("p", { class: "page-kicker" }, "BOT REGISTRY"),
    h("h1", null, "대장"),
    h(
      "p",
      { class: "lead" },
      `이미 등록된 봇 ${rows.length}건(시드 ${REGISTRY.length}건 + 화면에서 등록한 ${state.registry.length}건). ③ 대장 대조는 이 목록과 새 신청의 단계를 비교해요(한 번에 ${L.INPUT_LIMITS.registry}건까지).`,
    ),
    h(
      "div",
      { class: "registry-table" },
      table({
        caption: "기존 봇 목록(설명을 누르면 전체가 보여요)",
        cardify: true,
        columns: [
          { label: "이름", class: "col-name" },
          { label: "팀" },
          { label: "소유자" },
          { label: "도구·계정" },
          { label: "등급" },
          { label: "범위" },
          { label: "단계", class: "col-steps" },
          { label: "설명", class: "col-desc" },
          { label: "구분" },
          { label: "관리", class: "col-manage" },
        ],
        rows,
      }),
    ),
    h("p", { class: "muted small" }, "화면에서 등록한 건은 승격 조건을 이행했는지 여기서 하나씩 체크해요. 시드 항목은 가상의 설정이라 지울 수 없어요. 화면에서 등록한 항목은 이 브라우저의 저장소에만 있어요."),
  );
}

// ───────── 화면: 가정값 ─────────

function onAssumptionChange(key, raw) {
  const value = L.parseAssumptionInput(raw);
  if (value === null) {
    runtime.assumptionError = "0보다 큰 숫자를 입력해 주세요. 값을 바꾸지 않았어요.";
    render();
    return;
  }
  runtime.assumptionError = "";
  const from = assumptions()[key];
  const next = { ...state.assumptionInput };
  if (value === DEFAULT_ASSUMPTIONS[key]) delete next[key];
  else next[key] = value;
  state.assumptionInput = next;
  saveJson(KEYS.assumptions, next);
  if (from !== value) {
    const field = L.ASSUMPTION_FIELDS.find((f) => f.key === key);
    const d = key === "hourlyKrw" || key === "usdKrw" ? 0 : 2;
    logAssumption(field ? field.label : key, `${L.fmtNumber(from, d)} → ${L.fmtNumber(value, d)}${field ? ` ${field.unit}` : ""}`);
  }
  renderSoon();
}

/** 가정값 변경 기록에 한 줄 남긴다(최근 50줄). */
function logAssumption(label, change) {
  state.assumptionLog = [...state.assumptionLog, { at: nowIso(), by: who(), label, change }].slice(-50);
  saveJson(ASSUMPTION_LOG_KEY, state.assumptionLog);
}

function onAssumptionReset() {
  if (Object.keys(state.assumptionInput).length > 0) logAssumption("전체", "기본값 복원");
  state.assumptionInput = {};
  runtime.assumptionError = "";
  try {
    localStorage.removeItem(KEYS.assumptions);
  } catch {
    runtime.storageFailed = true;
  }
  toast("가정값을 기본값으로 되돌렸어요.");
  render();
}

function viewAssumptions() {
  const current = assumptions();
  const digits = (key) => (key === "hourlyKrw" || key === "usdKrw" ? 0 : 2);
  const changedCount = Object.keys(state.assumptionInput).length;
  return h(
    "div",
    { class: "page" },
    h("p", { class: "page-kicker" }, "ASSUMPTIONS"),
    h("h1", null, "가정값"),
    h(
      "p",
      { class: "lead" },
      "비용 계산에 쓰는 값이에요. 바꾸면 아직 확정하지 않은 건의 비용·판정 제안이 다시 계산돼요. 확정한 건은 확정 시점의 값으로 굳어 있어요.",
    ),
    runtime.assumptionError ? h("p", { class: "alert alert-danger", role: "alert" }, runtime.assumptionError) : null,
    h(
      "div",
      { class: "assumption-list" },
      L.ASSUMPTION_FIELDS.map((f) => {
        const changed = Object.hasOwn(state.assumptionInput, f.key);
        const note = ASSUMPTION_NOTES[f.key];
        return h(
          "div",
          { class: "assumption-row" },
          h(
            "div",
            { class: "field" },
            h("label", { for: `as-${f.key}` }, f.label, " ", badge("가정값", "warn"), changed ? [" ", badge("담당자 변경", "human")] : null),
            h(
              "div",
              { class: "input-unit" },
              h("input", {
                type: "number",
                id: `as-${f.key}`,
                min: "0",
                step: f.step,
                inputmode: "decimal",
                value: current[f.key],
                onchange: (e) => onAssumptionChange(f.key, e.target.value),
              }),
              h("span", { class: "unit" }, f.unit),
            ),
          ),
          h(
            "p",
            { class: "hint" },
            !note || note === "가정값" ? "출처 없이 정한 가정값이에요. 조직의 실제 값으로 바꿔 쓰세요." : note,
            ` 기본값 ${L.fmtNumber(DEFAULT_ASSUMPTIONS[f.key], digits(f.key))} ${f.unit}.`,
          ),
        );
      }),
    ),
    h(
      "div",
      { class: "form-actions" },
      h("button", { type: "button", class: "btn", id: "btn-assumptions-reset", disabled: changedCount === 0, onclick: onAssumptionReset }, "기본값 복원"),
      h("span", { class: "muted small" }, changedCount === 0 ? "모든 값이 기본값이에요." : `기본값과 다른 값 ${changedCount}개. 입력 뒤 Enter 또는 칸 밖을 누르면 저장돼요.`),
    ),
    h("h2", null, `변경 기록(${state.assumptionLog.length}건)`),
    state.assumptionLog.length === 0
      ? h("p", { class: "muted small", id: "assumption-log-empty" }, "아직 바꾼 가정값이 없어요. 바꾸면 시각·담당자·항목·이전 값 → 새 값이 여기에 남아요.")
      : h(
          "ol",
          { class: "edit-log", id: "assumption-log" },
          [...state.assumptionLog].reverse().map((r) => h("li", null, h("time", { datetime: r.at }, L.fmtDateTime(r.at)), ` · ${r.by} · ${r.label}: ${r.change}`)),
        ),
    h("h2", null, "단가표"),
    h("p", { class: "muted small" }, PRICING_NOTE),
    table({
      caption: "모델 단가(100만 토큰당 USD)",
      columns: [{ label: "모델" }, { label: "입력 단가", class: "col-num" }, { label: "출력 단가", class: "col-num" }, { label: "확인 일자" }, { label: "출처" }],
      rows: PRICING.map((p) => [
        [p.label, h("span", { class: "muted small" }, ` ${p.id}`)],
        `$${L.fmtNumber(p.inputPerM, 2)}`,
        `$${L.fmtNumber(p.outputPerM, 2)}`,
        p.checkedAt,
        h("a", { href: p.source, target: "_blank", rel: "noopener noreferrer" }, "AWS 가격 목록"),
      ]),
    }),
    h("p", { class: "muted small" }, "배치 처리 가능으로 신청한 건은 월 AI 비용을 절반으로 계산해요. 화면의 AI 호출 비용도 이 단가로 계산해요."),
    h("h2", null, "승인 도구 목록"),
    list(APPROVED_TOOLS),
    h("p", { class: "muted small" }, "이 목록에 있는 도구를 기업용 계정으로 쓸 때만 승인 도구로 인정해요. 목록은 시드 데이터(가상의 설정)예요."),
  );
}

// ───────── 화면: 소개 ─────────

function viewAbout() {
  return h(
    "div",
    { class: "page prose" },
    h("p", { class: "page-kicker" }, "ABOUT AX GATE"),
    h("h1", null, "소개"),
    h(
      "p",
      { class: "lead" },
      "AX 게이트는 직원이 개인으로 쓰던 AI 봇을 팀·부서·전사 공용으로 올리기 직전의 관문 심사를 준비하는 에이전트예요. ",
      "신청서와 실물(프롬프트·샘플)을 읽어 키·개인정보·사내 인프라 정보를 찾고, 업무를 단계로 나누고, 근거를 인용해 사실을 뽑고, 그 근거가 값을 뒷받침하는지 다시 검증해요. ",
      "규칙이 보안 등급·비용·검토 부서를 정하면, 심사 담당자가 사실을 확인하고 판정을 확정해요. ",
      "확정하면 에이전트가 부서별 확인 요청서 초안을 쓰고, 모든 부서가 승인해야 대장에 등록돼요.",
    ),
    h("h2", null, "누가 무엇을 하는가"),
    table({
      caption: "역할 표",
      cardify: true,
      columns: [{ label: "주체" }, { label: "맡는 일" }, { label: "비고" }],
      rows: [
        [badge("양식", "neutral"), "건수 · 시간 · 계정 · 소유자", "신청자가 숫자와 선택지로 적어요."],
        [badge("정규식", "regex"), "키·토큰 · 이메일 · 전화 · 주민번호 · 카드번호 · 사내 인프라(사설 IP, 사내 도메인, 접속 문자열) 탐지와 가리기", "브라우저와 서버에서 실행해요. AI가 낮출 수 없는 하한이에요."],
        [badge("AI", "ai"), "단계 분해 · 사실 추출 · 근거 검증 · 중복 판단 · 부서별 요청서", "열거형·예/아니오·인용문·짧은 문장만 내요. 인용문은 서버가 원문과 대조하고, 두 번째 호출이 값을 뒷받침하는지 검증해요."],
        [badge("규칙", "rules"), "등급 · 비용 · 되묻기 · 검토 부서 · 판정 제안", "rules.js가 계산해요. 같은 입력이면 항상 같은 결과예요."],
        [badge("사람", "human"), "사실 수정 · 판정 확정 · 부서 회신 · 대장 등록", "담당자가 고친 값이 가장 우선해요. 수정 기록이 남아요."],
      ],
    }),
    h("h2", null, "에이전트가 하는 일과 하지 않는 일"),
    h(
      "p",
      null,
      "읽기(실물 검사) → 판단(사실 추출과 근거 검증, 대장 대조) → 연결(검토 부서 라우팅) → 작성(부서별 요청서) → 넘기기(담당자 확정, 부서 회신)의 순서로 일해요. ",
      "심사 경로는 매번 같으므로 모델이 다음 할 일을 스스로 고르지 않는 고정 경로로 구현했어요. 결과를 예측하고 검증하기 쉽고, 단계 로그에는 실제로 실행한 단계만 남아요. ",
      "에이전트는 등급·금액·부서 목록을 정하지 않고, 요청서를 발송하지 않으며, 판정을 확정하지 않아요.",
    ),
    h("p", { class: "muted small" }, "기본 설정에서 모든 단계가 Claude Sonnet 4.6을 Amazon Bedrock으로 호출해요(사실 추출, 근거 검증, 대장 대조, 요청서). 대장 대조는 처음에 더 싼 Claude Haiku 4.5로 했으나 같은 입력에서 판정이 달라지는 일이 있어 바꿨어요. 실제로 쓴 모델은 각 단계에 표시돼요."),
    h("h2", null, "등급 기준"),
    table({
      caption: "보안 등급(참고 기준)",
      cardify: true,
      columns: [{ label: "등급" }, { label: "조건" }, { label: "뜻" }],
      rows: [
        [tierBadge(3), "주민등록번호·카드번호 탐지 / 개인정보를 개인 계정·키로 다룸 / 특정 사람에 대한 결정(제재 등) / 사람 검토 없이 다른 시스템에 쓰는 행동", "정식 평가를 거친 뒤에만 승격"],
        [tierBadge(2), "Tier 3이 아니면서 개인정보·미공개 사내 정보(사내 인프라 정보 포함)·이용자 노출 산출물·다른 시스템 쓰기 중 하나에 해당하거나, 승인 도구(기업용 계정)가 아니거나, 전사 범위", "조건을 붙이거나 범위를 한정해 진행"],
        [tierBadge(1), "위 조건에 해당하지 않음: 승인 도구를 기업용 계정으로 쓰고, 사람이 검토하며, 위험 사실이 없음", "대장에 등록만"],
      ],
    }),
    h(
      "ul",
      { class: "plain-list" },
      h("li", null, "정규식이 찾은 개인정보는 개인정보 '예', 사내 인프라 정보는 미공개 정보 '예'로 AI 판단과 무관하게 계산해요."),
      h("li", null, "'모름'은 위험한 쪽으로 계산해요."),
      h("li", null, "등급을 낮추는 AI 값은 인용문이 원문에 있고(코드 대조) 그 값을 뒷받침할 때(근거 검증)만 인정해요. 아니면 '모름'이에요."),
      h("li", null, "사용 범위가 넓을수록 조건이 쌓여요: 팀(비용 상한) → 부서(공용 사용 안내) → 전사(사용 기록 보관, 정보보안팀 정식 승인)."),
      h("li", null, "우선순위: 담당자 수정 > 정규식 하한 > AI."),
    ),
    h("h2", null, "한계"),
    h(
      "ul",
      { class: "plain-list" },
      h("li", null, "심사 담당 팀, 장면, 시드 8건, 대장, 승인 도구 목록은 모두 가상의 설정이며 합성 데이터예요."),
      h("li", null, "토큰 수는 글자 수로 어림한 값이고 시급·환율·공수는 가정값이에요."),
      h("li", null, "정규식은 닉네임이나 채팅 원문처럼 형식이 없는 개인정보를 잡지 못해요."),
      h("li", null, "등급 기준은 참고 기준이며 법률 자문이 아니에요."),
    ),
  );
}

// ───────── 라우팅과 그리기 ─────────

const ROUTE_TITLES = { queue: "심사 큐", case: "심사", new: "직접 입력", registry: "대장", assumptions: "가정값", about: "소개" };
const VIEWS = { queue: viewQueue, case: viewCase, new: viewNew, registry: viewRegistry, assumptions: viewAssumptions, about: viewAbout };

function parseRoute() {
  const raw = String(window.location.hash || "").replace(/^#\/?/, "");
  const parts = raw.split("/").filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  if (parts[0] === "case" && parts[1]) return { name: "case", id: parts[1] };
  if (parts.length > 0 && Object.hasOwn(VIEWS, parts[0]) && parts[0] !== "case") return { name: parts[0] };
  return { name: "queue" };
}

function crashView(err, route) {
  return h(
    "div",
    { class: "page" },
    h("h1", null, "화면을 그리지 못했어요"),
    h("p", { class: "alert alert-danger" }, `오류: ${err && err.message ? err.message : "알 수 없는 오류"}`),
    h("p", null, "저장된 진행 상태가 지금 버전과 맞지 않을 수 있어요. 이 건만 초기화하거나 화면 위의 '전체 초기화'를 눌러 주세요."),
    route.name === "case"
      ? h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => {
              delete state.reviews[route.id];
              saveJson(KEYS.reviews, state.reviews);
              render();
            },
          },
          "이 건 초기화",
        )
      : null,
    " ",
    h("a", { class: "btn", href: "#/queue" }, "심사 큐로"),
  );
}

function syncChrome(route) {
  for (const link of document.querySelectorAll("[data-nav]")) {
    const active = link.getAttribute("data-nav") === route.name || (link.getAttribute("data-nav") === "queue" && (route.name === "case" || route.name === "new"));
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const live = $("mode-live");
  const cache = $("mode-cache");
  if (live) live.checked = state.mode === "live";
  if (cache) cache.checked = state.mode === "cache";
  const reset = $("reset-all");
  if (reset) reset.disabled = Boolean(runtime.run);
  const name = $("reviewer-name");
  if (name && document.activeElement !== name) name.value = state.reviewer;
}

function tick() {
  const el = $("run-elapsed");
  if (!el || !runtime.run) return;
  const def = L.STEP_DEFS.find((d) => d.id === runtime.run.step);
  const sec = Math.floor((Date.now() - runtime.run.startedAt) / 1000);
  const slow = sec >= 10 ? " · 모델 응답을 기다리고 있어요(보통 5~30초 걸려요)" : "";
  el.textContent = `${def ? `${L.STEP_MARKS[def.no - 1]} ${def.name}` : "단계"} 실행 중 · ${sec}초 경과${slow}`;
}

function syncTimer() {
  if (runtime.run && runtime.timer === null) runtime.timer = setInterval(tick, 500);
  if (!runtime.run && runtime.timer !== null) {
    clearInterval(runtime.timer);
    runtime.timer = null;
  }
  tick();
}

function render() {
  const app = $("app");
  if (!app) return;
  const route = parseRoute();
  const routeKey = `${route.name}:${route.id ?? ""}`;
  const routeChanged = routeKey !== runtime.lastRouteKey;
  const firstRender = runtime.lastRouteKey === null;
  const activeId = !routeChanged && document.activeElement && document.activeElement.id ? document.activeElement.id : "";
  const scrollY = window.scrollY;

  let view;
  try {
    view = VIEWS[route.name](route);
  } catch (err) {
    console.error(err);
    view = crashView(err, route);
  }
  if (routeChanged) {
    clearToast(); // 다른 화면으로 가면 이전 화면의 알림을 바로 지운다
    runtime.openSteps = new Set();
    runtime.openReport = false;
    runtime.pendingReason = null;
    runtime.editingDoc = null;
  }
  app.replaceChildren(view);
  runtime.justChanged = false;
  runtime.lastRouteKey = routeKey;

  const caseTitle = route.name === "case" ? findCase(route.id)?.title : null;
  document.title = `${caseTitle ? `${caseTitle} · ` : ""}${ROUTE_TITLES[route.name]} — AX 게이트`;
  syncChrome(route);
  syncTimer();
  syncNextBar();

  if (routeChanged) {
    window.scrollTo(0, 0);
    if (!firstRender) app.focus({ preventScroll: true }); // 화면이 바뀐 것을 키보드·낭독기 사용자에게 알린다
  } else {
    if (activeId && activeId !== "app") {
      const el = $(activeId);
      if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
    }
    window.scrollTo(0, scrollY);
  }
}

let barObserver = null;

/**
 * 같은 일을 하는 본문 버튼(심사 시작, 대장에 등록)이 화면에 보이는 동안에는 아래 "다음 할 일" 막대를 숨긴다.
 * 한 화면에 같은 실행 버튼이 두 개 보이지 않게 하고, 막대가 본문 버튼을 가리지 않게 한다.
 */
function syncNextBar() {
  if (barObserver) barObserver.disconnect();
  barObserver = null;
  const bar = $("next-bar");
  if (!bar) return;
  const targets = ["btn-start-guide", "btn-register"].map((id) => $(id)).filter(Boolean);
  if (targets.length === 0 || typeof IntersectionObserver !== "function") return;
  const barHeight = bar.getBoundingClientRect().height || 80;
  // 막대가 차지하는 화면 아래쪽은 보이는 영역에서 뺀다(막대 뒤에 가려진 버튼은 보이지 않는 것으로 친다).
  const bottomInset = Math.round(barHeight + 24);
  const inView = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight - bottomInset && r.width > 0;
  };
  const visible = new Set(targets.filter(inView).map((el) => el.id));
  bar.classList.toggle("next-hidden", visible.size > 0);
  barObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target.id);
        else visible.delete(entry.target.id);
      }
      bar.classList.toggle("next-hidden", visible.size > 0);
    },
    { rootMargin: `0px 0px -${bottomInset}px 0px` },
  );
  for (const el of targets) barObserver.observe(el);
}

/**
 * 입력 칸의 change 에서 부르는 그리기. 칸 밖의 버튼을 눌러서 change 가 난 경우,
 * 바로 다시 그리면 누르고 있던 버튼이 새 요소로 바뀌어 클릭이 사라진다. 그래서 손을 뗀 뒤(클릭 처리 뒤)에 그린다.
 */
function renderSoon() {
  if (runtime.pointerDown) runtime.renderPending = true;
  else render();
}

function bindPointerTracking() {
  const release = () => {
    runtime.pointerDown = false;
    if (!runtime.renderPending) return;
    runtime.renderPending = false;
    setTimeout(render, 0); // click 이벤트가 먼저 처리된 뒤에 그린다
  };
  window.addEventListener("pointerdown", () => {
    runtime.pointerDown = true;
  }, true);
  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", release, true);
}

function bindChrome() {
  $("skip-link")?.addEventListener("click", () => {
    const app = $("app");
    if (!app) return;
    app.focus();
    app.scrollIntoView();
  });
  for (const id of ["mode-live", "mode-cache"]) {
    $(id)?.addEventListener("change", (event) => {
      if (!event.target.checked) return;
      state.mode = event.target.value === "cache" ? "cache" : "live";
      saveJson(KEYS.mode, state.mode);
      render();
    });
  }
  $("reset-all")?.addEventListener("click", onResetAll);
  $("reviewer-name")?.addEventListener("change", (event) => {
    // 스스로 적는 이름이며 인증이 아니다. 화면·저장소에는 가린 값으로 둔다.
    const value = maskText(String(event.target.value ?? "").trim().slice(0, 60)).text;
    if (value === state.reviewer) return;
    state.reviewer = value;
    saveJson(REVIEWER_KEY, value);
    event.target.value = value;
    toast(value === "" ? "담당자 이름을 지웠어요. 기록에는 '담당자(이름 미입력)'로 남아요." : `담당자 이름을 '${value}'(으)로 적었어요. 확정·수정·회신 기록에 함께 남아요.`);
    render();
  });
  window.addEventListener("hashchange", render);
  // 인쇄할 때는 접어 둔 보고서를 항상 펼친다.
  window.addEventListener("beforeprint", () => {
    for (const d of document.querySelectorAll("details.report-fold")) {
      d.dataset.wasOpen = d.open ? "1" : "0";
      d.open = true;
    }
  });
  window.addEventListener("afterprint", () => {
    for (const d of document.querySelectorAll("details.report-fold")) {
      if (d.dataset.wasOpen === "0") d.open = false;
    }
  });
  bindPointerTracking();
}

function init() {
  loadState();
  bindChrome();
  render();
  cacheReady.then(render); // 사전 계산 결과를 읽은 뒤 준비 건수를 다시 그린다
}

try {
  init();
} catch (err) {
  console.error(err);
  const app = $("app");
  if (app) app.replaceChildren(h("p", { class: "alert alert-danger" }, `화면을 시작하지 못했어요: ${err && err.message ? err.message : "알 수 없는 오류"}`));
}
