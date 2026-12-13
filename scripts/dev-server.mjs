// 로컬 개발 서버: Lambda 핸들러를 node:http로 감싼다.
// 요청을 함수 URL(페이로드 2.0) 이벤트로 바꿔 넘기고, 핸들러의 응답을 그대로 돌려준다.
// 사용: node scripts/dev-server.mjs   (포트는 환경 변수 PORT, 기본 8787. 이 컴퓨터에서만 접속된다)
// AI 호출은 로컬 AWS 자격 증명으로 실제 Bedrock을 부른다. USAGE_TABLE을 주지 않으면 호출 수를 세지 않는다.
import { createServer } from "node:http";

// 파일을 고치면 새로고침만으로 반영되도록 정적 파일 메모리 캐시를 끈다(핸들러를 불러오기 전에 정해야 한다).
process.env.NO_STATIC_CACHE ??= "1";
const { handler } = await import("../src/index.mjs");

const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || "127.0.0.1";
const MAX_BODY_BYTES = 1_000_000;

function readRequestBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejectBody(Object.assign(new Error("본문이 너무 큽니다."), { tooLarge: true }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", rejectBody);
  });
}

/** node:http 요청을 함수 URL 이벤트(페이로드 2.0)로 바꾼다. */
function toEvent(req, bodyBuffer) {
  const url = req.url || "/";
  const queryAt = url.indexOf("?");
  const rawPath = queryAt === -1 ? url : url.slice(0, queryAt);
  const rawQueryString = queryAt === -1 ? "" : url.slice(queryAt + 1);
  const headers = {};
  for (const [name, value] of Object.entries(req.headers)) {
    headers[name.toLowerCase()] = Array.isArray(value) ? value.join(",") : String(value ?? "");
  }
  const event = {
    version: "2.0",
    routeKey: "$default",
    rawPath,
    rawQueryString,
    headers,
    requestContext: {
      http: { method: req.method || "GET", path: rawPath, protocol: "HTTP/1.1", sourceIp: req.socket.remoteAddress || "" },
    },
    isBase64Encoded: false,
  };
  if (bodyBuffer.length > 0) event.body = bodyBuffer.toString("utf8");
  return event;
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  let status = 500;
  try {
    const event = toEvent(req, await readRequestBody(req));
    const result = await handler(event);
    status = result.statusCode || 200;
    const body = result.isBase64Encoded ? Buffer.from(result.body || "", "base64") : Buffer.from(result.body || "", "utf8");
    res.writeHead(status, { ...result.headers, "content-length": body.length });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch (err) {
    status = err?.tooLarge ? 413 : 500;
    if (!res.headersSent) {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    }
    res.end(JSON.stringify({ error: err?.tooLarge ? "입력이 너무 깁니다." : "개발 서버 오류가 발생했습니다.", code: err?.tooLarge ? "invalid" : "server" }));
  }
  // 경로에는 입력 원문이 없으므로 방식·경로·상태·시간만 남긴다.
  console.log(`${req.method} ${(req.url || "/").split("?")[0]} → ${status} (${Date.now() - started}ms)`);
});

server.on("error", (err) => {
  console.error(err?.code === "EADDRINUSE" ? `포트 ${PORT}가 이미 사용 중입니다. PORT 환경 변수로 다른 포트를 지정하세요.` : `개발 서버를 시작하지 못했습니다: ${err?.code || err?.name}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`AX 게이트 개발 서버: http://localhost:${PORT}/  (종료: Ctrl+C)`);
  console.log(process.env.USAGE_TABLE ? `일일 호출 상한 사용: ${process.env.USAGE_TABLE}` : "일일 호출 상한 없음(USAGE_TABLE 미설정)");
});
