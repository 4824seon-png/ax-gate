// Lambda 핸들러: 함수 URL(페이로드 2.0) 하나로 정적 파일과 JSON API를 함께 제공한다.
// 경로와 형식은 docs/contract.md 1절, 2.4~2.7절, 5절을 따른다.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";
import { ApiError, REGION, MODEL_SMART, MODEL_FAST, MODEL_REGISTRY } from "./server/llm.mjs";
import { runExtract, runRegistry, runDocuments } from "./server/steps.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const STATIC_ROOTS = Object.freeze({ public: join(here, "public"), shared: join(here, "shared") });

// 알려진 확장자만 내보낸다. binary가 true이면 base64로 보낸다.
const CONTENT_TYPES = Object.freeze({
  ".html": { type: "text/html; charset=utf-8", binary: false },
  ".js": { type: "text/javascript; charset=utf-8", binary: false },
  ".css": { type: "text/css; charset=utf-8", binary: false },
  ".json": { type: "application/json; charset=utf-8", binary: false },
  ".svg": { type: "image/svg+xml; charset=utf-8", binary: false },
  ".png": { type: "image/png", binary: true },
  ".ico": { type: "image/x-icon", binary: true },
});

// 요청 본문 전체의 상한(글자 수). 항목별 상한(계약서 2.7절)을 모두 채운 정상 요청보다 넉넉하게 크다.
const MAX_BODY_CHARS = 200_000;

const API_ROUTES = Object.freeze({
  "/api/extract": runExtract,
  "/api/registry": runRegistry,
  "/api/documents": runDocuments,
});

function extensionOf(path) {
  const dot = path.lastIndexOf(".");
  return dot === -1 ? "" : path.slice(dot).toLowerCase();
}

/** 확장자에 맞는 content-type. 모르는 확장자면 null. */
export function contentTypeFor(path) {
  const entry = CONTENT_TYPES[extensionOf(String(path))];
  return entry ? entry.type : null;
}

/**
 * 요청 경로를 정적 파일 위치로 바꾼다. 내보내면 안 되는 경로는 null.
 *  "/" → public/index.html, "/shared/…" → shared/…, 그 밖은 public/…
 * 경로 순회("..")와 숨김 파일, 역슬래시, 모르는 확장자를 막는다.
 * @param {string} rawPath event.rawPath (퍼센트 인코딩된 상태일 수 있다)
 * @returns {{ root: "public" | "shared", relative: string } | null}
 */
export function resolveStaticPath(rawPath) {
  if (typeof rawPath !== "string" || !rawPath.startsWith("/")) return null;
  let path;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (path === "/") path = "/index.html";
  if (path.includes("..") || path.includes("\\") || path.includes("\0")) return null;
  const segments = path.slice(1).split("/");
  // 각 조각은 영숫자로 시작하는 평범한 파일 이름이어야 한다(빈 조각, ".", 숨김 파일, 드라이브 표기 등을 막는다).
  if (!segments.every((s) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(s))) return null;
  if (contentTypeFor(segments[segments.length - 1]) === null) return null;
  if (segments[0] === "shared") {
    if (segments.length < 2) return null;
    return { root: "shared", relative: segments.slice(1).join("/") };
  }
  return { root: "public", relative: segments.join("/") };
}

// 정적 파일은 초기화 때가 아니라 요청 때 읽고 메모리에 둔다. 없는 파일은 기억하지 않는다(나중에 생길 수 있다).
// 로컬 개발 서버는 NO_STATIC_CACHE=1로 이 캐시를 꺼서 파일을 고치면 바로 반영되게 한다.
const staticCache = new Map();

async function loadStatic(target) {
  const key = `${target.root}/${target.relative}`;
  const useCache = process.env.NO_STATIC_CACHE !== "1";
  if (useCache && staticCache.has(key)) return staticCache.get(key);

  const root = STATIC_ROOTS[target.root];
  const full = resolve(root, target.relative);
  // 마지막 방어선: 풀어 낸 경로가 루트 폴더 밖이면 내보내지 않는다.
  if (!full.startsWith(root + sep)) return null;
  const { type, binary } = CONTENT_TYPES[extensionOf(full)];
  let data;
  try {
    data = await readFile(full);
  } catch (err) {
    if (err?.code === "ENOENT" || err?.code === "EISDIR" || err?.code === "ENOTDIR") return null;
    throw err;
  }
  const entry = { type, binary, body: binary ? data.toString("base64") : data.toString("utf8") };
  if (useCache) staticCache.set(key, entry);
  return entry;
}

function json(status, body) {
  return {
    statusCode: status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
    body: JSON.stringify(body),
  };
}

const errorBody = (code, message) => ({ error: message, code });

function readBody(event) {
  if (typeof event.body !== "string" || event.body === "") {
    throw new ApiError("invalid", "요청 본문이 비어 있습니다.");
  }
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (raw.length > MAX_BODY_CHARS) throw new ApiError("invalid", "입력이 너무 깁니다.");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError("invalid", "요청 본문이 JSON 형식이 아닙니다.");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError("invalid", "요청 본문이 올바르지 않습니다.");
  }
  return parsed;
}

async function serveStatic(method, path) {
  const target = resolveStaticPath(path);
  const file = target ? await loadStatic(target) : null;
  if (!file) return json(404, errorBody("invalid", "페이지를 찾을 수 없습니다."));
  const head = method === "HEAD";
  return {
    statusCode: 200,
    headers: { "content-type": file.type, "cache-control": "no-cache", "x-content-type-options": "nosniff" },
    body: head ? "" : file.body,
    isBase64Encoded: head ? false : file.binary,
  };
}

/**
 * 핸들러를 만든다. deps.callTool로 모델 호출을 바꿔 끼울 수 있다(테스트용).
 * @param {{ callTool?: Function }} [deps]
 */
export function createHandler(deps = {}) {
  return async function handler(event) {
    const method = String(event?.requestContext?.http?.method || "GET").toUpperCase();
    let path = typeof event?.rawPath === "string" && event.rawPath !== "" ? event.rawPath : "/";
    if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);

    try {
      if (path === "/api" || path.startsWith("/api/")) {
        if (path === "/api/health") {
          if (method !== "GET") return json(405, errorBody("invalid", "지원하지 않는 요청 방식입니다."));
          return json(200, { ok: true, region: REGION, models: { smart: MODEL_SMART, registry: MODEL_REGISTRY, fast: MODEL_FAST } });
        }
        const run = Object.hasOwn(API_ROUTES, path) ? API_ROUTES[path] : null;
        if (!run) return json(404, errorBody("invalid", "없는 API 경로입니다."));
        if (method !== "POST") return json(405, errorBody("invalid", "지원하지 않는 요청 방식입니다."));
        return json(200, await run(readBody(event), deps));
      }
      if (method !== "GET" && method !== "HEAD") {
        return json(405, errorBody("invalid", "지원하지 않는 요청 방식입니다."));
      }
      return await serveStatic(method, path);
    } catch (err) {
      if (err instanceof ApiError) return json(err.status, errorBody(err.code, err.message));
      // 입력 원문이 로그에 섞이지 않도록 오류 이름만 남긴다.
      console.error(`[handler] 처리 실패: ${err?.name || "UnknownError"}`);
      return json(500, errorBody("server", "서버 오류가 발생했습니다. 사전 계산 결과를 사용합니다."));
    }
  };
}

export const handler = createHandler();
