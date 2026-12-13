// 시드 8건의 사전 계산 결과(src/public/data/cache.js)를 만든다.
// 각 건마다 화면과 같은 순서로 실행한다: 결정적 검사 → 사실 추출+근거 검증(AI) → 대장 대조(AI) → 규칙 계산 → 부서별 요청서(AI).
// HTTP를 거치지 않고 핸들러를 직접 부른다. 로컬 AWS 자격 증명으로 실제 모델을 호출하므로 비용이 든다(건당 3~4회).
// 사용: node scripts/build-cache.mjs              전체 생성
//       node scripts/build-cache.mjs --only case-01   한 건만 다시 만들어 기존 파일에 합친다
//       node scripts/build-cache.mjs --documents-only  추출·대장 결과는 그대로 두고 요청서 초안만 다시 만든다(건당 1회 + 변형 수)
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_PATH = join(root, "src", "public", "data", "cache.js");

function parseArgs(argv) {
  const args = { only: null, documentsOnly: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--only") {
      args.only = argv[i + 1] ?? null;
      i += 1;
    } else if (argv[i] === "--documents-only") {
      args.documentsOnly = true;
    } else if (argv[i].startsWith("--only=")) {
      args.only = argv[i].slice("--only=".length);
    } else {
      throw new Error(`알 수 없는 인자: ${argv[i]}`);
    }
  }
  if (args.only !== null && args.only.trim() === "") throw new Error("--only 뒤에 건 id를 적어 주세요. 예: --only case-01");
  return args;
}

/** 이미 있는 cache.js를 읽는다. 없거나 읽지 못하면 빈 객체. */
async function loadExistingCache() {
  if (!existsSync(CACHE_PATH)) return {};
  try {
    const mod = await import(`${pathToFileURL(CACHE_PATH).href}?t=${Date.now()}`);
    return mod.CACHE && typeof mod.CACHE === "object" ? { ...mod.CACHE } : {};
  } catch (err) {
    console.error(`기존 cache.js를 읽지 못해 새로 만듭니다: ${err?.name}`);
    return {};
  }
}

/** 핸들러를 함수 URL 이벤트 형식으로 직접 호출한다. 200이 아니면 오류를 던진다. */
async function callApi(handler, path, payload) {
  const res = await handler({
    version: "2.0",
    rawPath: path,
    requestContext: { http: { method: "POST", path } },
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    isBase64Encoded: false,
  });
  const body = JSON.parse(res.body);
  if (res.statusCode !== 200) {
    throw new Error(`${path} ${res.statusCode} ${body.code}: ${body.error}`);
  }
  return body;
}

// 담당자가 값을 고친 뒤의 요청서도 미리 만들어 둘 조합. 시연 경로(case-01: 대체 담당자 답변, 계정 종류를 기업용으로 수정)를 덮는다.
const DOCUMENT_VARIANTS = {
  "case-01": [
    { form: { backupOwner: "B" } },
    { form: { accountType: "enterprise" } },
    { form: { accountType: "enterprise", backupOwner: "B" } },
  ],
};

const asCached = (result) => ({ ...result, meta: { ...result.meta, cached: true } });

/**
 * 요청서 결과가 형식을 채웠는지 본다. 빠진 것의 이름을 돌려준다.
 * 서버는 AI 초안이 빠진 부서를 규칙 문장으로 채워 200으로 응답하므로, 사전 계산 결과에는 AI 초안만 남게 여기서 거른다.
 */
function documentProblems(documents, departments) {
  const problems = [];
  if (typeof documents?.summary !== "string" || documents.summary.trim() === "") problems.push("summary 비어 있음");
  const requests = Array.isArray(documents?.requests) ? documents.requests : [];
  if (requests.length !== departments.length) problems.push(`요청서 ${requests.length}건(부서 ${departments.length}곳)`);
  const templated = requests.filter((r) => r.drafted !== "ai").map((r) => r.departmentId);
  if (templated.length > 0) problems.push(`AI 초안이 빠진 부서: ${templated.join(", ")}`);
  return problems;
}

/** 모델 원응답의 구조만 적는다(키와 자료형·길이). 내용은 적지 않는다. */
function shapeOf(value, depth = 0) {
  if (value === null) return "null";
  if (typeof value === "string") return `string(${value.length})`;
  if (Array.isArray(value)) return `array(${value.length})`;
  if (typeof value === "object") {
    if (depth >= 2) return "object";
    return `{${Object.entries(value).map(([k, v]) => `${k}: ${shapeOf(v, depth + 1)}`).join(", ")}}`;
  }
  return typeof value;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  // 다른 모듈이 아직 없으면 무엇이 없는지 알려 주고 멈춘다.
  for (const needed of ["src/shared/rules.js", "src/public/data/seeds.js"]) {
    if (!existsSync(join(root, needed))) throw new Error(`${needed} 파일이 없습니다. 먼저 만들어야 합니다.`);
  }
  const [{ createHandler }, llm, { scan }, rules, pricing, seeds, logic] = await Promise.all([
    import("../src/index.mjs"),
    import("../src/server/llm.mjs"),
    import("../src/shared/scanner.js"),
    import("../src/shared/rules.js"),
    import("../src/shared/pricing.js"),
    import("../src/public/data/seeds.js"),
    import("../src/public/logic.js"),
  ]);
  // 실제 모델을 그대로 호출하되, 형식이 불완전할 때 원인을 적을 수 있게 마지막 원응답을 기억해 둔다.
  let lastRawInput = null;
  const handler = createHandler({
    callTool: async (request) => {
      const result = await llm.callTool(request);
      lastRawInput = result.input;
      return result;
    },
  });
  if (typeof rules.evaluate !== "function" || !rules.VERDICTS) {
    throw new Error("rules.js에 evaluate 또는 VERDICTS가 없습니다.");
  }
  const { CASES, APPROVED_TOOLS } = seeds;
  const REGISTRY = seeds.REGISTRY ?? seeds.REGISTRY_ENTRIES ?? seeds.REGISTRY_SEED;
  if (!Array.isArray(CASES) || !Array.isArray(REGISTRY)) {
    throw new Error("seeds.js에서 CASES 또는 REGISTRY(대장)를 찾지 못했습니다.");
  }
  // 승인 도구 목록은 시드의 것을 쓴다(없으면 기본 가정값 그대로).
  const assumptions = Array.isArray(APPROVED_TOOLS)
    ? { ...pricing.DEFAULT_ASSUMPTIONS, approvedTools: APPROVED_TOOLS, registryEntries: REGISTRY }
    : { ...pricing.DEFAULT_ASSUMPTIONS, registryEntries: REGISTRY };

  const targets = args.only ? CASES.filter((c) => c.id === args.only) : CASES;
  if (targets.length === 0) throw new Error(`시드에 없는 건입니다: ${args.only}`);

  // --only이면 기존 결과 위에 덮어쓴다(이번에 실패한 건은 이전 결과 유지). 전체 생성은 형식이 바뀌었을 수 있어 새로 만든다.
  const existing = args.only || args.documentsOnly ? await loadExistingCache() : {};
  const caseIds = new Set(CASES.map((c) => c.id));
  const cache = Object.fromEntries(Object.entries(existing).filter(([id]) => caseIds.has(id)));

  const failures = [];
  for (const caseObj of targets) {
    const started = Date.now();
    try {
      const scanResult = scan(caseObj);
      const reuse = args.documentsOnly ? existing[caseObj.id] : null;
      if (args.documentsOnly && (!reuse?.extract || !reuse?.registry)) throw new Error("기존 추출·대장 결과가 없어 요청서만 다시 만들 수 없습니다.");
      const extract = reuse ? reuse.extract : await callApi(handler, "/api/extract", { case: caseObj });
      const registry = reuse
        ? reuse.registry
        : await callApi(handler, "/api/registry", {
            case: caseObj,
            extract: { summary: extract.summary, steps: extract.steps },
            registry: REGISTRY,
          });
      // 화면과 같은 방식으로 요청 본문을 만든다(담당자 수정은 신청서 값 위에 덮어쓴다).
      const draft = async (overrides) => {
        const assessed = rules.evaluate(caseObj, scanResult, extract, registry, overrides, assumptions);
        const body = logic.buildDocumentsRequest({
          casePayload: { ...caseObj, form: { ...caseObj.form, ...(overrides.form ?? {}) } },
          extract,
          registry,
          assessment: assessed,
          verdict: assessed.suggestedVerdict,
          verdictLabels: rules.VERDICTS,
          entries: REGISTRY,
          reviewerNote: "",
        });
        const result = await callApi(handler, "/api/documents", body);
        const problems = documentProblems(result, assessed.departments);
        if (problems.length > 0) {
          throw new Error(`문서 초안이 불완전합니다(${problems.join(", ")}). 모델 원응답 구조: ${shapeOf(lastRawInput)}`);
        }
        return { assessed, signature: logic.documentsSignature(body), documents: asCached(result) };
      };
      const base = await draft({});
      const assessment = base.assessed;
      const documentVariants = [];
      for (const overrides of DOCUMENT_VARIANTS[caseObj.id] ?? []) {
        const v = await draft(overrides);
        documentVariants.push({ overrides, signature: v.signature, documents: v.documents });
        console.log(`  변형 ${JSON.stringify(overrides.form)}: Tier ${v.assessed.tier}, 조건 ${v.assessed.conditions.length}개, 부서 ${v.assessed.departments.length}곳`);
      }
      cache[caseObj.id] = {
        extract: reuse ? reuse.extract : asCached(extract),
        registry: reuse ? reuse.registry : asCached(registry),
        documents: base.documents,
        documentsSignature: base.signature,
        ...(documentVariants.length > 0 ? { documentVariants } : {}),
        generatedAt: reuse?.generatedAt ?? new Date().toISOString(),
        ...(reuse ? { documentsGeneratedAt: new Date().toISOString() } : {}),
      };
      console.log(
        `완료 ${caseObj.id}: Tier ${assessment.tier}, 판정 제안 ${assessment.suggestedVerdict}, 대장 ${registry.recommendation}, 부서 ${assessment.departments.map((d) => d.id).join("/") || "없음"}, 근거 검증 ${extract.meta.verify?.checked ?? 0}개 중 탈락 ${extract.meta.verify?.rejected ?? 0}개 (${Date.now() - started}ms)`,
      );
    } catch (err) {
      failures.push({ id: caseObj.id, message: err?.message || String(err) });
      console.error(`실패 ${caseObj.id}: ${err?.message || err}`);
    }
  }

  // 시드 순서대로 정렬해 쓴다(파일 비교가 쉽도록).
  const ordered = {};
  for (const c of CASES) if (cache[c.id]) ordered[c.id] = cache[c.id];
  const source = [
    "// 생성 파일: scripts/build-cache.mjs가 만든다. 직접 고치지 않는다.",
    "// 시드 건의 사전 계산 결과. 실시간 호출이 실패하면 화면이 이 값을 쓰고 \"사전 계산 결과\"라고 표시한다.",
    `export const CACHE = ${JSON.stringify(ordered, null, 2)};`,
    "",
  ].join("\n");
  await writeFile(CACHE_PATH, source, "utf8");

  const missing = CASES.filter((c) => !ordered[c.id]).map((c) => c.id);
  console.log(`\n${CACHE_PATH}`);
  console.log(`저장된 건: ${Object.keys(ordered).length}/${CASES.length}, 이번 실행 성공 ${targets.length - failures.length}건, 실패 ${failures.length}건`);
  if (missing.length > 0) console.log(`결과가 없는 건: ${missing.join(", ")}`);
  if (failures.length > 0) {
    console.log("실패 목록:");
    for (const f of failures) {
      const kept = ordered[f.id] ? " (이전 결과 유지)" : "";
      console.log(`- ${f.id}: ${f.message}${kept}`);
    }
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`중단: ${err?.message || err}`);
  process.exitCode = 1;
});
