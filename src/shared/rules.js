// 규칙 엔진: 등급·비용·되묻기·판정 제안을 계산한다(계약서 2.3절, 3절).
// 브라우저·서버·테스트가 같이 쓰는 순수 함수다. Node 내장 모듈과 DOM을 쓰지 않는다.
// AI가 낸 값은 여기서 "유효 사실"로 걸러진 뒤에만 계산에 들어간다.
import { DEFAULT_ASSUMPTIONS } from "./pricing.js";

export const FACT_KEYS = ["personal_data", "unreleased_data", "customer_facing", "human_review", "writes_to_systems", "decides_about_people", "fixed_path"];

export const FACT_LABELS = {
  personal_data: "이용자·직원의 개인정보를 입력으로 다루는가",
  unreleased_data: "미공개 사내 정보(미출시 콘텐츠, 매출, 내부 지표)를 다루는가",
  customer_facing: "산출물이 이용자에게 직접 노출되는가",
  human_review: "산출물을 쓰기 전에 사람이 검토하는가",
  writes_to_systems: "다른 시스템에 쓰거나 실행하는 행동을 하는가(발송, 제재 적용, 데이터 수정)",
  decides_about_people: "특정 사람에 대한 결정(제재, 환불 거절 등)을 내리는가",
  fixed_path: "처리 경로가 매번 같은 고정 단계인가",
};

// fixed_path는 위험 사실이 아니라서 안전한 값이 없다(null).
export const SAFE_VALUE = {
  personal_data: "no",
  unreleased_data: "no",
  customer_facing: "no",
  human_review: "yes",
  writes_to_systems: "no",
  decides_about_people: "no",
  fixed_path: null,
};

export const VERDICTS = {
  register_only: "개인 유지(등록만)",
  promote: "팀 승격",
  conditional: "조건부 승격",
  pilot: "파일럿 한정",
  merge: "기존 봇으로 통합",
  reject: "반려",
};

// ───────── 내부 상수 ─────────

const RISK_KEYS = FACT_KEYS.filter((key) => SAFE_VALUE[key] !== null);
const FACT_VALUES = ["yes", "no", "unknown"];
const FACT_SOURCES = ["description", "prompt", "sample", "none"];
const FALLBACK_APPROVED_TOOLS = ["Claude 기업용", "사내 AI 포털"];
const VALUE_HIGH_HOURS = 80;
const VALUE_MID_HOURS = 20;

const ACCOUNT_LABELS = {
  personal_key: "개인 API 키",
  personal_subscription: "개인 구독 계정",
  enterprise: "기업용 계정",
  none: "계정 미정",
};

const VALUE_LEVEL_LABELS = { high: "높음", mid: "보통", low: "낮음" };

// 되묻기 질문 문장
const QUESTION_TEXT = {
  personal_data: "이용자·직원의 개인정보를 입력으로 다룹니까?",
  unreleased_data: "미공개 사내 정보(미출시 콘텐츠, 매출, 내부 지표)를 다룹니까?",
  customer_facing: "산출물이 이용자에게 직접 노출됩니까?",
  human_review: "산출물을 쓰기 전에 사람이 검토합니까?",
  writes_to_systems: "다른 시스템에 쓰거나 실행하는 행동(발송, 제재 적용, 데이터 수정)을 합니까?",
  decides_about_people: "특정 사람에 대한 결정(제재, 환불 거절 등)을 내립니까?",
};

// 등급 사유에 쓰는 문장 조각: 위험한 값으로 확인된 경우 / 모름인 경우
const RISK_PHRASES = {
  personal_data: { known: "개인정보를 입력으로 다룹니다", unknown: "개인정보를 다루는지 확인되지 않았습니다" },
  unreleased_data: { known: "미공개 사내 정보를 다룹니다", unknown: "미공개 사내 정보를 다루는지 확인되지 않았습니다" },
  customer_facing: { known: "산출물이 이용자에게 직접 노출됩니다", unknown: "산출물이 이용자에게 직접 노출되는지 확인되지 않았습니다" },
  human_review: { known: "산출물을 쓰기 전에 사람이 검토하지 않습니다", unknown: "사람이 검토하는지 확인되지 않았습니다" },
  writes_to_systems: { known: "다른 시스템에 쓰거나 실행하는 행동을 합니다", unknown: "다른 시스템에 쓰거나 실행하는지 확인되지 않았습니다" },
  decides_about_people: { known: "특정 사람에 대한 결정을 내립니다", unknown: "특정 사람에 대한 결정을 내리는지 확인되지 않았습니다" },
};
const UNKNOWN_NOTE = "(모름은 위험한 쪽으로 계산)";

// ───────── 숫자·문자열 도우미 ─────────

// 유한하고 0보다 큰 숫자만 통과시킨다. NaN·음수·문자열 쓰레기는 0.
function nonNegative(raw) {
  if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// 주입된 가정값이 쓸 수 없는 값이면 기본 가정값으로, 그것도 안 되면 0으로 내려간다.
function pickAssumption(given, base, key) {
  const usable = (v) => v !== null && v !== undefined && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v)) && Number(v) >= 0;
  if (usable(given[key])) return Number(given[key]);
  if (usable(base[key])) return Number(base[key]);
  return 0;
}

function charCount(text) {
  return typeof text === "string" ? Array.from(text).length : 0;
}

function normalizeName(text) {
  return String(text ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

// 화면 문장용 숫자 표기(천 단위 쉼표, 소수 자릿수 제한). 반환 수치 자체는 반올림하지 않는다.
function formatNumber(n, digits = 1) {
  if (!Number.isFinite(n)) return "0";
  const fixed = Math.abs(n).toFixed(digits);
  let [intPart, decPart = ""] = fixed.split(".");
  intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  decPart = decPart.replace(/0+$/, "");
  const body = decPart ? `${intPart}.${decPart}` : intPart;
  const isZero = Number(fixed) === 0;
  return n < 0 && !isZero ? `-${body}` : body;
}

function formatKrw(n) {
  return `${formatNumber(n, 0)}원`;
}

function formatPayback(months) {
  return months < 0.1 ? "0.1개월 미만" : `${formatNumber(months)}개월`;
}

// ───────── 입력 정리 ─────────

function resolveAssumptions(assumptions) {
  const base = DEFAULT_ASSUMPTIONS && typeof DEFAULT_ASSUMPTIONS === "object" ? DEFAULT_ASSUMPTIONS : {};
  const given = assumptions && typeof assumptions === "object" ? assumptions : {};
  const pricingSource = Array.isArray(given.pricing) ? given.pricing : Array.isArray(base.pricing) ? base.pricing : [];
  const toolsSource = Array.isArray(given.approvedTools)
    ? given.approvedTools
    : Array.isArray(base.approvedTools)
      ? base.approvedTools
      : FALLBACK_APPROVED_TOOLS;
  return {
    hourlyKrw: pickAssumption(given, base, "hourlyKrw"),
    usdKrw: pickAssumption(given, base, "usdKrw"),
    tokensPerChar: pickAssumption(given, base, "tokensPerChar"),
    safetyFactor: pickAssumption(given, base, "safetyFactor"),
    pricing: pricingSource.filter((model) => model && typeof model === "object"),
    approvedTools: toolsSource.filter((name) => typeof name === "string" && name.trim() !== ""),
  };
}

// 신청서 값 위에 담당자 수정을 덮어쓰고, 계산에 쓰는 숫자를 안전한 값으로 바꾼다.
function resolveForm(caseObj, overrideForm) {
  const merged = { ...(caseObj && typeof caseObj.form === "object" && caseObj.form ? caseObj.form : {}) };
  if (overrideForm && typeof overrideForm === "object") {
    for (const [key, value] of Object.entries(overrideForm)) {
      if (value !== undefined) merged[key] = value;
    }
  }
  const accountType = Object.hasOwn(ACCOUNT_LABELS, merged.accountType) ? merged.accountType : "none";
  return {
    monthlyCount: nonNegative(merged.monthlyCount),
    minutesPerItem: nonNegative(merged.minutesPerItem),
    reviewMinutesPerItem: nonNegative(merged.reviewMinutesPerItem),
    inputCharsPerItem: nonNegative(merged.inputCharsPerItem),
    outputCharsPerItem: nonNegative(merged.outputCharsPerItem),
    buildHours: nonNegative(merged.buildHours),
    maintainHoursPerMonth: nonNegative(merged.maintainHoursPerMonth),
    tool: typeof merged.tool === "string" ? merged.tool.trim() : "",
    accountType,
    backupOwner: typeof merged.backupOwner === "string" ? merged.backupOwner.trim() : "",
    desiredScope: typeof merged.desiredScope === "string" ? merged.desiredScope : "",
    batchable: merged.batchable === true,
  };
}

// ───────── 3.1 유효 사실 ─────────

// 정규식이 찾은 개인정보를 근거 칸에 넣을 문장으로 만든다(preview는 이미 가려진 값이다).
function scanEvidence(scanResult) {
  const findings = Array.isArray(scanResult?.findings)
    ? scanResult.findings.filter((f) => f && (f.type === "email" || f.type === "phone"))
    : [];
  if (findings.length === 0) return { quote: "", source: "none", verified: false };
  const first = findings[0];
  const where = Number.isFinite(first.line) ? `${first.line}행 ` : "";
  const rest = findings.length > 1 ? ` 외 ${findings.length - 1}건` : "";
  return {
    quote: `${where}${typeof first.preview === "string" ? first.preview : ""}${rest}`.trim(),
    source: FACT_SOURCES.includes(first.source) ? first.source : "none",
    verified: true,
  };
}

function effectiveFacts(scanResult, extract, overrideFacts) {
  const facts = {};
  for (const key of FACT_KEYS) {
    const ai = extract && extract.facts && typeof extract.facts === "object" ? extract.facts[key] : null;
    const aiValue = ai && FACT_VALUES.includes(ai.value) ? ai.value : null;
    let evidence = aiValue === null
      ? { quote: "", source: "none", verified: false }
      : {
          quote: typeof ai.quote === "string" ? ai.quote : "",
          source: FACT_SOURCES.includes(ai.source) ? ai.source : "none",
          verified: ai.verified === true,
        };
    const reviewerValue = overrideFacts && typeof overrideFacts === "object" ? overrideFacts[key] : undefined;

    let value;
    let origin;
    if (reviewerValue === "yes" || reviewerValue === "no") {
      // 담당자 수정이 최우선
      value = reviewerValue;
      origin = "reviewer";
    } else if (key === "personal_data" && scanResult && scanResult.hasPersonalData === true) {
      // 정규식 하한: AI가 낮출 수 없다
      value = "yes";
      origin = "scan";
      evidence = scanEvidence(scanResult);
    } else if (aiValue === null) {
      value = "unknown";
      origin = "missing";
    } else if (SAFE_VALUE[key] !== null && aiValue === SAFE_VALUE[key] && !evidence.verified) {
      // 등급을 낮추는 값은 인용문이 원문에서 확인돼야 인정한다
      value = "unknown";
      origin = "ai_unverified";
    } else {
      value = aiValue;
      origin = "ai";
    }
    const risky = SAFE_VALUE[key] !== null && value !== SAFE_VALUE[key];
    facts[key] = { value, risky, origin, ...evidence };
  }
  return facts;
}

// ───────── 3.2 등급 ─────────

function computeTier(values, personal, toolApproved) {
  const risky = (key) => values[key] !== SAFE_VALUE[key];
  if ((risky("personal_data") && personal) || risky("decides_about_people") || (risky("writes_to_systems") && risky("human_review"))) return 3;
  if (risky("personal_data") || risky("unreleased_data") || risky("customer_facing") || risky("writes_to_systems") || !toolApproved) return 2;
  return 1;
}

function riskPhrase(key, fact, scanResult) {
  if (fact.value === "unknown") return `${RISK_PHRASES[key].unknown}${UNKNOWN_NOTE}`;
  if (key === "personal_data" && fact.origin === "scan") {
    const findings = Array.isArray(scanResult?.findings) ? scanResult.findings : [];
    const emails = findings.filter((f) => f && f.type === "email").length;
    const phones = findings.filter((f) => f && f.type === "phone").length;
    if (emails + phones === 0) return "정규식 검사에서 개인정보가 탐지됐습니다";
    const parts = [];
    if (emails > 0) parts.push(`이메일 ${emails}건`);
    if (phones > 0) parts.push(`전화 ${phones}건`);
    return `정규식 검사에서 개인정보 ${emails + phones}건(${parts.join(", ")})이 탐지됐습니다`;
  }
  return RISK_PHRASES[key].known;
}

function buildTierReasons(tier, facts, form, env, scanResult) {
  const { personal, toolApproved, toolListed, approvedTools } = env;
  const phrase = (key) => riskPhrase(key, facts[key], scanResult);
  const accountLabel = ACCOUNT_LABELS[form.accountType];
  const toolName = form.tool || "미기재";
  const reasons = [];

  if (tier === 3) {
    if (facts.personal_data.risky && personal) {
      reasons.push(`개인정보 + 개인 계정: ${phrase("personal_data")}. 그런데 계정이 ${accountLabel}입니다(도구: ${toolName}).`);
    }
    if (facts.decides_about_people.risky) {
      reasons.push(`사람에 대한 결정: ${phrase("decides_about_people")}.`);
    }
    if (facts.writes_to_systems.risky && facts.human_review.risky) {
      reasons.push(`사람 개입 없는 행동: ${phrase("writes_to_systems")}. 또한 ${phrase("human_review")}.`);
    }
    return reasons;
  }

  if (tier === 2) {
    const labels = {
      personal_data: "개인정보",
      unreleased_data: "미공개 정보",
      customer_facing: "이용자 노출",
      writes_to_systems: "시스템 쓰기",
    };
    for (const key of Object.keys(labels)) {
      if (facts[key].risky) reasons.push(`${labels[key]}: ${phrase(key)}.`);
    }
    if (!toolApproved) {
      const listText = approvedTools.length > 0 ? approvedTools.join(", ") : "비어 있음";
      if (!toolListed) {
        reasons.push(`미승인 도구: "${toolName}"은(는) 승인 도구 목록 ${approvedTools.length}개(${listText})에 없습니다.`);
      } else {
        reasons.push(`계정 종류: "${toolName}"은(는) 승인 도구 목록에 있지만 계정이 ${accountLabel}입니다(기업용 계정이어야 승인 도구로 인정).`);
      }
    }
    return reasons;
  }

  reasons.push(`위험 사실 ${RISK_KEYS.length}개 가운데 등급을 올리는 것이 없습니다.`);
  reasons.push(`승인 도구 "${toolName}"을(를) 기업용 계정으로 사용합니다.`);
  return reasons;
}

// ───────── 3.3 확인 필요 항목 ─────────

// 값이 unknown인 위험 사실 중, 안전한 값으로 확인되면 등급이 달라지는 것만 묻는다.
// 계약서 문장은 "그 사실 하나만 바꿨을 때"를 말하지만, 그대로 하면 unknown 두 개가 서로를 가려
// (예: decides_about_people 와 writes_to_systems·human_review 가 모두 unknown) 질문이 하나도 안 나온다.
// 그래서 다른 unknown 이 안전한 값으로 확인되는 조합까지 넣어 "등급을 바꿀 수 있는가"를 본다.
function buildQuestions(facts, tier, form, env) {
  const values = Object.fromEntries(FACT_KEYS.map((key) => [key, facts[key].value]));
  const tierOf = (v) => computeTier(v, env.personal, env.toolApproved);
  const unknownKeys = RISK_KEYS.filter((key) => values[key] === "unknown");
  const questions = [];

  for (const key of unknownKeys) {
    const aloneTier = tierOf({ ...values, [key]: SAFE_VALUE[key] });
    let matters = aloneTier !== tier;
    if (!matters) {
      const others = unknownKeys.filter((other) => other !== key);
      for (let mask = 1; mask < 2 ** others.length && !matters; mask += 1) {
        const context = { ...values };
        others.forEach((other, index) => {
          if (mask & (1 << index)) context[other] = SAFE_VALUE[other];
        });
        matters = tierOf(context) !== tierOf({ ...context, [key]: SAFE_VALUE[key] });
      }
    }
    if (!matters) continue;
    const safeAnswer = SAFE_VALUE[key] === "yes" ? "예" : "아니오";
    const effect = aloneTier !== tier
      ? `"${safeAnswer}"로 확인되면 등급이 Tier ${tier}에서 Tier ${aloneTier}(으)로 바뀝니다.`
      : `다른 확인 항목과 함께 "${safeAnswer}"로 확인되면 등급(현재 Tier ${tier})이 내려갑니다.`;
    questions.push({ id: `fact:${key}`, kind: "fact", key, text: `${QUESTION_TEXT[key]} ${effect}` });
  }

  if (form.desiredScope !== "personal" && form.backupOwner === "") {
    questions.push({
      id: "form:backupOwner",
      kind: "form",
      key: "backupOwner",
      text: "소유자가 자리를 비울 때 이 봇을 맡을 대체 담당자는 누구입니까?",
    });
  }
  return questions;
}

// ───────── 3.4 소급 조치와 승격 조건 ─────────

function buildRetroactive(facts, env, scanResult) {
  const items = [];
  if (scanResult && scanResult.hasSecret === true) items.push("프롬프트·스크립트에 적힌 키 즉시 폐기");
  // 신청 당시 개인 계정이었다면, 담당자가 계정 종류를 기업용으로 고쳐도 이미 보낸 데이터에 대한 조치는 남는다.
  if ((env.personal || env.wasPersonal) && facts.personal_data.value === "yes") {
    items.push(
      "개인 계정·키로 이미 보낸 이용자 데이터의 범위 확인",
      "해당 키 폐기 후 재발급",
      "제공사의 데이터 보관·학습 사용 설정 확인",
    );
    if (env.personal) items.push("기업용 계정 전환 전까지 사용 중지");
  }
  return items;
}

function buildConditions(facts, form, env, recommendation) {
  const items = [];
  if (env.personal) items.push("기업용 계정으로 전환");
  if (form.backupOwner === "") items.push("대체 담당자 지정");
  if (facts.customer_facing.risky && facts.human_review.risky) items.push("이용자에게 나가기 전 사람 검토 단계 추가");
  if (facts.personal_data.risky) items.push("입력 전 개인정보 가리기 적용", "개인정보 처리위탁·국외이전 해당 여부 확인");
  if (recommendation === "merge") items.push("겹치는 단계의 통합 협의");
  if (form.desiredScope === "team" || form.desiredScope === "org") items.push("월 비용 상한과 비용 부담 부서 지정");
  return items;
}

// ───────── 3.6 구현 형태 ─────────

function buildShape(fixedPath, stepCount, aiStepCount) {
  // AI가 맡는 단계(사람 전담이 아닌 단계)가 2개 이하이면 모델을 한 번 부르는 것으로 충분하다고 본다.
  if (fixedPath === "yes" && aiStepCount <= 2) {
    return {
      recommendation: "single_call",
      reason: `처리 경로가 매번 같고 AI가 맡는 단계가 ${aiStepCount}개뿐이라(전체 ${stepCount}개) 모델을 한 번 호출하는 것으로 충분합니다. 비용은 가장 싼 모델로 계산했습니다.`,
    };
  }
  if (fixedPath === "yes") {
    return {
      recommendation: "workflow",
      reason: `처리 경로가 매번 같고 AI가 맡는 단계가 ${aiStepCount}개라(전체 ${stepCount}개), 정해진 순서로 단계를 잇는 워크플로가 맞습니다.`,
    };
  }
  if (fixedPath === "no") {
    return {
      recommendation: "agent",
      reason: `처리 경로가 건마다 달라(단계 ${stepCount}개) 모델이 다음 단계를 스스로 고르는 에이전트 형태가 필요합니다.`,
    };
  }
  return {
    recommendation: "workflow",
    reason: `처리 경로가 고정인지 확인되지 않아(단계 ${stepCount}개), 결과를 예측하기 쉬운 워크플로를 기본으로 권고합니다.`,
  };
}

// ───────── 3.5 비용 ─────────

function measureInputChars(caseObj, form) {
  const artifacts = caseObj && caseObj.artifacts && typeof caseObj.artifacts === "object" ? caseObj.artifacts : null;
  if (!artifacts) return form.inputCharsPerItem;
  const promptChars = charCount(artifacts.prompt);
  const lines = typeof artifacts.sample === "string"
    ? artifacts.sample.split(/\r?\n/).filter((line) => line.trim() !== "")
    : [];
  const averageLine = lines.length > 0 ? lines.reduce((sum, line) => sum + charCount(line), 0) / lines.length : 0;
  const measured = promptChars + averageLine;
  // 실물 칸이 있어도 내용이 비어 있으면 0토큰으로 계산되므로 신청서 추정값으로 내려간다.
  return measured > 0 ? measured : form.inputCharsPerItem;
}

function buildCost(caseObj, form, assumptions, shapeRecommendation) {
  const { hourlyKrw, usdKrw, tokensPerChar, safetyFactor, pricing } = assumptions;
  const inputChars = measureInputChars(caseObj, form);
  const inputTokens = Math.round(inputChars * tokensPerChar * safetyFactor);
  const outputTokens = Math.round(form.outputCharsPerItem * tokensPerChar * safetyFactor);
  const batchFactor = form.batchable ? 0.5 : 1;

  const models = pricing.map((model, index) => {
    const perItemUsd = (inputTokens * nonNegative(model.inputPerM) + outputTokens * nonNegative(model.outputPerM)) / 1_000_000;
    return {
      id: typeof model.id === "string" && model.id !== "" ? model.id : `model-${index + 1}`,
      label: typeof model.label === "string" && model.label !== "" ? model.label : String(model.id ?? `모델 ${index + 1}`),
      perItemUsd,
      monthlyUsd: perItemUsd * form.monthlyCount * batchFactor,
    };
  });

  let chosen = models.length > 0 ? models[0] : null;
  if (chosen && shapeRecommendation === "single_call") {
    for (const model of models) {
      if (model.monthlyUsd < chosen.monthlyUsd) chosen = model; // 같은 값이면 앞에 있는 모델
    }
  }

  const monthlyAiKrw = chosen ? chosen.monthlyUsd * usdKrw : 0;
  const savedHours = (form.monthlyCount * form.minutesPerItem) / 60;
  const reviewHours = (form.monthlyCount * form.reviewMinutesPerItem) / 60;
  const maintainHours = form.maintainHoursPerMonth;
  const netSavingKrw = (savedHours - reviewHours - maintainHours) * hourlyKrw - monthlyAiKrw;
  const paybackMonths = netSavingKrw > 0 ? (form.buildHours * hourlyKrw) / netSavingKrw : null;

  return {
    inputChars,
    inputTokens,
    outputTokens,
    models,
    chosenModelId: chosen ? chosen.id : null,
    monthlyAiKrw,
    savedHours,
    reviewHours,
    maintainHours,
    netSavingKrw,
    paybackMonths,
  };
}

// ───────── 3.6 가치, 판정 제안 ─────────

function buildValue(form, cost) {
  const reducedHours = cost.savedHours - cost.reviewHours;
  const level = reducedHours >= VALUE_HIGH_HOURS ? "high" : reducedHours >= VALUE_MID_HOURS ? "mid" : "low";
  const criterion = level === "high"
    ? `기준 ${VALUE_HIGH_HOURS}시간 이상`
    : level === "mid"
      ? `기준 ${VALUE_MID_HOURS}시간 이상 ${VALUE_HIGH_HOURS}시간 미만`
      : `기준 ${VALUE_MID_HOURS}시간 미만`;
  const reason = `월 ${formatNumber(form.monthlyCount)}건 × 건당 ${formatNumber(form.minutesPerItem)}분으로 지금 월 ${formatNumber(cost.savedHours)}시간을 씁니다. `
    + `자동화 후 검수 ${formatNumber(cost.reviewHours)}시간(건당 ${formatNumber(form.reviewMinutesPerItem)}분)을 빼면 월 ${formatNumber(reducedHours)}시간이 줄어 `
    + `자동화 가치는 "${VALUE_LEVEL_LABELS[level]}"입니다(${criterion}).`;
  return { level, reason, reducedHours };
}

function buildVerdict({ tier, form, cost, value, conditions, recommendation, registry, hourlyKrw }) {
  const personalScope = form.desiredScope === "personal";
  const netText = formatKrw(cost.netSavingKrw);
  const reducedText = formatNumber(value.reducedHours);

  // 1. 기존 봇을 그대로 쓸 수 있으면 통합
  if (recommendation === "reuse") {
    const matches = Array.isArray(registry?.matches)
      ? registry.matches.filter((m) => m && m.overlap !== "none" && typeof m.registryId === "string")
      : [];
    const target = matches.length > 0 ? `겹치는 대장 항목 ${matches.length}건: ${matches.map((m) => m.registryId).join(", ")}` : "겹치는 항목은 대장 대조 결과 참조";
    return {
      suggestedVerdict: "merge",
      verdictReason: `대장 대조 권고가 "재사용"입니다(${target}). 기존 봇을 그대로 쓰면 되므로 새로 만들지 않고 통합할 것을 제안합니다.`,
    };
  }

  // 2. 남는 것이 없으면 등록만 하거나 반려
  if (!(cost.netSavingKrw > 0)) {
    const hours = cost.savedHours - cost.reviewHours - cost.maintainHours;
    const detail = `월 순절감액이 ${netText}으로 0 이하입니다(절감 ${formatNumber(cost.savedHours)}시간 − 검수 ${formatNumber(cost.reviewHours)}시간 − 유지보수 ${formatNumber(cost.maintainHours)}시간 = ${formatNumber(hours)}시간 × 시급 ${formatKrw(hourlyKrw)} − 월 AI 비용 ${formatKrw(cost.monthlyAiKrw)}).`;
    return personalScope
      ? { suggestedVerdict: "register_only", verdictReason: `${detail} 개인 범위로 쓰는 것이라 대장에 등록만 합니다.` }
      : { suggestedVerdict: "reject", verdictReason: `${detail} 팀·조직 범위로 올릴 근거가 없어 반려를 제안합니다.` };
  }

  const paybackText = cost.paybackMonths === null ? "" : `, 구축비 회수 ${formatPayback(cost.paybackMonths)}`;

  // 3. Tier 3
  if (tier === 3) {
    const tail = conditions.length > 0
      ? `남는 것은 있으나 승격 조건 ${conditions.length}개를 충족한 뒤에만 승격할 수 있습니다.`
      : "남는 것은 있으나 정식 평가를 거친 뒤에만 승격할 수 있습니다.";
    return {
      suggestedVerdict: "conditional",
      verdictReason: `Tier 3(정식 평가 대상)입니다. 월 순절감액은 ${netText}${paybackText}입니다. ${tail}`,
    };
  }

  // 4. Tier 2
  if (tier === 2) {
    if (value.level === "high") {
      const tail = conditions.length > 0 ? `승격 조건 ${conditions.length}개를 붙여 승격을 제안합니다.` : "조건부 승격을 제안합니다.";
      return {
        suggestedVerdict: "conditional",
        verdictReason: `Tier 2(경량 검토)이고 월 ${reducedText}시간이 줄어 가치가 높습니다(${VALUE_HIGH_HOURS}시간 이상). 월 순절감액은 ${netText}${paybackText}입니다. ${tail}`,
      };
    }
    return {
      suggestedVerdict: "pilot",
      verdictReason: `Tier 2(경량 검토)이고 월 ${reducedText}시간 절감으로 가치가 "${VALUE_LEVEL_LABELS[value.level]}"입니다(${VALUE_HIGH_HOURS}시간 미만). 월 순절감액은 ${netText}${paybackText}입니다. 범위를 한정한 파일럿으로 먼저 확인할 것을 제안합니다.`,
    };
  }

  // 5. Tier 1
  return personalScope
    ? {
        suggestedVerdict: "register_only",
        verdictReason: `Tier 1(등록만)이고 개인 범위로 쓰므로 대장에 등록만 합니다. 월 순절감액은 ${netText}${paybackText}입니다.`,
      }
    : {
        suggestedVerdict: "promote",
        verdictReason: `Tier 1(등록만)이고 월 순절감액이 ${netText}${paybackText}이라 팀 승격을 제안합니다.`,
      };
}

// ───────── 진입점 ─────────

export function evaluate(caseObj, scanResult, extract, registry, overrides = {}, assumptions = DEFAULT_ASSUMPTIONS) {
  const safeOverrides = overrides && typeof overrides === "object" ? overrides : {};
  const resolved = resolveAssumptions(assumptions);
  const form = resolveForm(caseObj, safeOverrides.form);
  const facts = effectiveFacts(scanResult, extract, safeOverrides.facts);

  const personal = form.accountType === "personal_key" || form.accountType === "personal_subscription";
  const toolListed = form.tool !== "" && resolved.approvedTools.some((name) => normalizeName(name) === normalizeName(form.tool));
  const toolApproved = toolListed && form.accountType === "enterprise";
  const filedAccountType = caseObj && caseObj.form ? caseObj.form.accountType : undefined;
  const wasPersonal = filedAccountType === "personal_key" || filedAccountType === "personal_subscription";
  const env = { personal, wasPersonal, toolApproved, toolListed, approvedTools: resolved.approvedTools };

  const values = Object.fromEntries(FACT_KEYS.map((key) => [key, facts[key].value]));
  const tier = computeTier(values, personal, toolApproved);
  const tierReasons = buildTierReasons(tier, facts, form, env, scanResult);

  const recommendation = registry && ["reuse", "merge", "new"].includes(registry.recommendation) ? registry.recommendation : "new";
  const questions = buildQuestions(facts, tier, form, env);
  const retroactive = buildRetroactive(facts, env, scanResult);
  const conditions = buildConditions(facts, form, env, recommendation);

  const stepCount = extract && Array.isArray(extract.steps) ? extract.steps.length : 0;
  const aiStepCount = stepCount === 0 ? 0 : extract.steps.filter((s) => !s || s.mode !== "human_only").length;
  const shape = buildShape(facts.fixed_path.value, stepCount, aiStepCount);
  const cost = buildCost(caseObj, form, resolved, shape.recommendation);
  const { level, reason, reducedHours } = buildValue(form, cost);
  const { suggestedVerdict, verdictReason } = buildVerdict({
    tier,
    form,
    cost,
    value: { level, reducedHours },
    conditions,
    recommendation,
    registry,
    hourlyKrw: resolved.hourlyKrw,
  });
  const priorityScore = (cost.netSavingKrw / 10000) * (tier === 3 ? 0.3 : tier === 2 ? 0.7 : 1);

  return {
    facts,
    toolApproved,
    tier,
    tierReasons,
    questions,
    retroactive,
    conditions,
    cost,
    value: { level, reason },
    shape,
    suggestedVerdict,
    verdictReason,
    priorityScore,
  };
}

