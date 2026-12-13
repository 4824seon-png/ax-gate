// Bedrock Converse 래퍼와 일일 호출 상한.
// JSON은 "단일 도구 + 강제 도구 호출(toolChoice)"로 받는다. 형식은 docs/contract.md 2.7절과 5절을 따른다.
// AWS SDK는 Lambda 런타임(nodejs22.x)에 들어 있는 것을 쓴다. 정적 파일만 내보내는 요청이 느려지지 않게 처음 쓸 때 불러온다.
// 로그에는 입력 원문을 남기지 않는다(단계 이름, 토큰 수, 오류 이름만).

export const REGION = process.env.AWS_REGION || "ap-southeast-2";
export const MODEL_SMART = process.env.MODEL_SMART || "au.anthropic.claude-sonnet-4-6";
export const MODEL_FAST = process.env.MODEL_FAST || "au.anthropic.claude-haiku-4-5-20251001-v1:0";
// 대장 대조에 쓰는 모델. 저가 모델(MODEL_FAST)은 같은 입력에서 겹치는 단계를 다르게 고르는 일이 있어(3회 중 1회) 기본값을 상위 모델로 둔다.
export const MODEL_REGISTRY = process.env.MODEL_REGISTRY || MODEL_SMART;

// 오류 코드와 HTTP 상태(계약서 2.7절)
export const STATUS_BY_CODE = Object.freeze({ limit: 429, refusal: 422, invalid: 400, server: 500 });

/** 사용자에게 그대로 보여 줄 수 있는 오류. message는 한국어 문장이다. */
export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ApiError";
    this.code = code in STATUS_BY_CODE ? code : "server";
    this.status = STATUS_BY_CODE[this.code];
  }
}

// 재시도를 포함한 모델 호출 전체의 제한 시간. Lambda 제한 시간(90초)보다 짧게 둔다.
const LLM_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS) || 75_000;
const DEFAULT_DAILY_LIMIT = 400;

let bedrockPromise = null;
function loadBedrock() {
  bedrockPromise ??= import("@aws-sdk/client-bedrock-runtime").then((sdk) => ({
    client: new sdk.BedrockRuntimeClient({ region: REGION, maxAttempts: 3 }),
    ConverseCommand: sdk.ConverseCommand,
  }));
  return bedrockPromise;
}

let dynamoPromise = null;
function loadDynamo() {
  dynamoPromise ??= import("@aws-sdk/client-dynamodb").then((sdk) => ({
    client: new sdk.DynamoDBClient({ region: REGION, maxAttempts: 3 }),
    UpdateItemCommand: sdk.UpdateItemCommand,
  }));
  return dynamoPromise;
}

/** UTC 기준 날짜 문자열(예: "2026-12-13"). 일일 호출 수의 파티션 키로 쓴다. */
export function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/** 조건부 증가 요청의 입력. 상한에 닿으면 조건이 실패한다. */
export function buildUsageUpdate(table, limit, day) {
  return {
    TableName: table,
    Key: { day: { S: day } },
    UpdateExpression: "ADD calls :one",
    ConditionExpression: "attribute_not_exists(calls) OR calls < :limit",
    ExpressionAttributeValues: { ":one": { N: "1" }, ":limit": { N: String(limit) } },
  };
}

/**
 * 일일 호출 상한을 원자적으로 센다. USAGE_TABLE이 없으면(로컬) 세지 않는다.
 * 상한을 넘으면 limit 오류를 던진다. DynamoDB 자체의 오류(권한·네트워크)는 호출을 막지 않는다.
 * @param {{ table?: string, limit?: number, now?: Date, send?: (input: object) => Promise<unknown> }} [options]
 *   send는 테스트에서 DynamoDB 호출을 대신하는 함수다.
 * @returns {Promise<boolean>} 실제로 세었으면 true
 */
export async function checkDailyLimit(options = {}) {
  const table = options.table ?? process.env.USAGE_TABLE;
  if (!table) return false;
  const parsed = Number(options.limit ?? process.env.DAILY_LIMIT);
  const limit = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_DAILY_LIMIT;
  const input = buildUsageUpdate(table, limit, utcDay(options.now));
  try {
    if (options.send) {
      await options.send(input);
    } else {
      const { client, UpdateItemCommand } = await loadDynamo();
      await client.send(new UpdateItemCommand(input));
    }
    return true;
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") {
      throw new ApiError("limit", "오늘의 데모 호출 한도를 모두 썼습니다. 사전 계산 결과를 사용합니다.");
    }
    console.error(`[usage] 호출 수 기록 실패: ${err?.name || "UnknownError"}`);
    return false;
  }
}

/**
 * 모델을 한 번 호출해 지정한 도구의 입력(JSON)을 받는다.
 * @param {{ step: string, model: string, system: string, user: string,
 *           tool: { name: string, description: string, schema: object }, maxTokens: number }} request
 * @returns {Promise<{ input: object, meta: { step: string, model: string, inputTokens: number, outputTokens: number, latencyMs: number, cached: false } }>}
 */
export async function callTool({ step, model, system, user, tool, maxTokens }) {
  await checkDailyLimit();

  const started = Date.now();
  let res;
  try {
    const { client, ConverseCommand } = await loadBedrock();
    res = await client.send(
      new ConverseCommand({
        modelId: model,
        system: [{ text: system }],
        messages: [{ role: "user", content: [{ text: user }] }],
        // temperature는 지정하지 않는다. maxTokens는 항상 명시한다.
        inferenceConfig: { maxTokens },
        toolConfig: {
          tools: [{ toolSpec: { name: tool.name, description: tool.description, inputSchema: { json: tool.schema } } }],
          toolChoice: { tool: { name: tool.name } },
        },
      }),
      { abortSignal: AbortSignal.timeout(LLM_TIMEOUT_MS) },
    );
  } catch (err) {
    console.error(`[llm] ${step} 호출 실패: ${err?.name || "UnknownError"}`);
    throw new ApiError("server", "AI 호출에 실패했습니다. 사전 계산 결과를 사용합니다.");
  }
  const latencyMs = Date.now() - started;
  const meta = {
    step,
    model,
    inputTokens: Number(res.usage?.inputTokens) || 0,
    outputTokens: Number(res.usage?.outputTokens) || 0,
    latencyMs,
    cached: false,
  };
  console.log(
    `[llm] ${step} stopReason=${res.stopReason} inputTokens=${meta.inputTokens} outputTokens=${meta.outputTokens} latencyMs=${latencyMs}`,
  );

  if (res.stopReason !== "tool_use") {
    throw new ApiError(
      "refusal",
      res.stopReason === "max_tokens"
        ? "AI 응답이 길이 제한에 걸려 완성되지 않았습니다. 사전 계산 결과를 사용합니다."
        : "AI가 이 요청에 답하지 않았습니다. 사전 계산 결과를 사용합니다.",
    );
  }
  const blocks = res.output?.message?.content ?? [];
  const input = blocks.find((b) => b.toolUse?.name === tool.name)?.toolUse?.input;
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new ApiError("refusal", "AI 응답 형식이 올바르지 않습니다. 사전 계산 결과를 사용합니다.");
  }
  return { input, meta };
}
