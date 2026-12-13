// 결정적 검사기(src/shared/scanner.js) 테스트. 데이터는 전부 합성이다.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scan, maskText, FINDING_LABELS } from "../src/shared/scanner.js";

// 실제 형식의 키는 저장소 푸시 보호에 걸리지 않도록 문자열 결합으로 만든다(전부 가짜 값).
const DEMO_KEY = "DEMO_KEY_abcd1234EFGH";
const SK_KEY = "sk" + "-" + "proj_" + "Abcdefghij0123456789xyz";
const AWS_KEY = "AK" + "IA" + "ABCDEFGHIJKLMNOP";
const GOOGLE_KEY = "AI" + "za" + "SyA0123456789abcdefghijklmnopqrstu";
const GENERIC_VALUE = "a1b2c3d4e5f6g7h8i9j0";

const types = (text) => maskText(text).findings.map((f) => f.type);
const lineCount = (text) => text.split("\n").length;

function makeCase(overrides = {}) {
  return {
    id: "case-t1",
    title: "테스트 봇",
    team: "CS운영팀",
    applicant: "A (CS 담당)",
    kind: "promote",
    description: "문의 답변 초안을 만든다.",
    form: {
      monthlyCount: 100,
      minutesPerItem: 5,
      reviewMinutesPerItem: 1,
      inputCharsPerItem: 500,
      outputCharsPerItem: 300,
      users: 3,
      tool: "ChatGPT 개인 구독",
      accountType: "personal_subscription",
      declaredPersonalData: false,
      owner: "A",
      backupOwner: "",
      desiredScope: "team",
      buildHours: 8,
      maintainHoursPerMonth: 1,
      batchable: false,
    },
    artifacts: null,
    ...overrides,
  };
}

test("FINDING_LABELS는 계약서의 값과 같다", () => {
  assert.deepEqual({ ...FINDING_LABELS }, { secret: "키", email: "이메일", phone: "전화", national_id: "주민번호", card: "카드번호", internal: "사내 인프라" });
});

test("maskText: 이메일·전화·키를 각각 찾고 정해진 문구로 가린다", () => {
  const input = `담당자 메일은 tanaka@example.com 이고\n전화는 010-1234-5678 입니다.\nAPI 키: ${DEMO_KEY}`;
  const { text, findings } = maskText(input);
  assert.equal(
    text,
    "담당자 메일은 [가림:이메일] 이고\n전화는 [가림:전화] 입니다.\nAPI 키: [가림:키]"
  );
  assert.deepEqual(findings, [
    { type: "email", line: 1, preview: "ta***@example.com" },
    { type: "phone", line: 2, preview: "01***" },
    { type: "secret", line: 3, preview: "DE***" },
  ]);
});

test("maskText: findings에는 type·line·preview만 있다(source 없음)", () => {
  const { findings } = maskText("a.user@example.com");
  assert.deepEqual(Object.keys(findings[0]).sort(), ["line", "preview", "type"]);
});

test("줄 번호는 1부터 세고 빈 줄과 CRLF도 센다", () => {
  assert.equal(maskText("first@example.com").findings[0].line, 1);
  const lf = maskText("첫 줄\n\n\nuser4@example.com\n다섯째 줄\n090-1234-5678");
  assert.deepEqual(lf.findings.map((f) => [f.type, f.line]), [["email", 4], ["phone", 6]]);
  const crlf = maskText("첫 줄\r\n둘째 줄\r\nuser3@example.com\r\n");
  assert.equal(crlf.findings[0].line, 3);
  assert.equal(crlf.text, "첫 줄\r\n둘째 줄\r\n[가림:이메일]\r\n");
});

test("한 줄에 여러 건이 있으면 모두 잡는다", () => {
  const input = `kim@example.com, lee@example.com / 010-1111-2222, 010-3333-4444 / ${DEMO_KEY} ${AWS_KEY}`;
  const { text, findings } = maskText(input);
  assert.deepEqual(findings.map((f) => f.type), ["email", "email", "phone", "phone", "secret", "secret"]);
  assert.ok(findings.every((f) => f.line === 1));
  assert.equal(text, "[가림:이메일], [가림:이메일] / [가림:전화], [가림:전화] / [가림:키] [가림:키]");
});

test("키 패턴: 계약서의 다섯 가지 형식을 모두 잡는다", () => {
  for (const key of [DEMO_KEY, SK_KEY, AWS_KEY, GOOGLE_KEY]) {
    const { text, findings } = maskText(`Authorization 값은 ${key} 이다`);
    assert.deepEqual(findings.map((f) => f.type), ["secret"], key.slice(0, 4));
    assert.equal(text, "Authorization 값은 [가림:키] 이다");
  }
  // 이름 뒤 ":" 또는 "=" + 16자 이상 영숫자. 이름은 남기고 값만 가린다.
  const variants = [
    [`api_key=${GENERIC_VALUE}`, "api_key=[가림:키]"],
    [`apikey: ${GENERIC_VALUE}`, "apikey: [가림:키]"],
    [`TOKEN = "${GENERIC_VALUE}"`, 'TOKEN = "[가림:키]"'],
    [`"secret": "${GENERIC_VALUE}"`, '"secret": "[가림:키]"'],
    [`access_token:${GENERIC_VALUE}`, "access_token:[가림:키]"],
  ];
  for (const [input, expected] of variants) {
    const { text, findings } = maskText(input);
    assert.equal(text, expected);
    assert.deepEqual(findings, [{ type: "secret", line: 1, preview: "a1***" }]);
  }
});

test("키 패턴: 조건에 못 미치는 문자열은 잡지 않는다", () => {
  const negatives = [
    "DEMO_KEY_abc12", // 8자 미만
    "token: abc123", // 16자 미만
    "secret 값은 따로 전달합니다", // 구분 기호와 값 없음
    "task-management-system-version-two", // sk- 가 단어 중간
    "AKIA1234", // 길이 부족
    "토큰(token) 수는 1200000000000000개가 아니다", // ":" "=" 없음
    "api_key=<여기에 입력>",
  ];
  for (const input of negatives) {
    assert.deepEqual(maskText(input).findings, [], input);
    assert.equal(maskText(input).text, input);
  }
});

test("같은 문자열이 이메일과 키 양쪽에 중복 탐지되지 않는다", () => {
  // 로컬 부분이 키 형식인 이메일: 한 건만(키가 우선)
  const a = maskText(`${DEMO_KEY}@example.com`);
  assert.equal(a.findings.length, 1);
  assert.equal(a.findings[0].type, "secret");

  // token= 뒤의 값이 사실은 이메일인 경우: 이메일 한 건만
  const b = maskText("token=abcdefghijklmnopqrstu@example.com");
  assert.deepEqual(b.findings.map((f) => f.type), ["email"]);
  assert.equal(b.text, "token=[가림:이메일]");

  // api_key= 뒤에 다른 키 형식이 온 경우: 두 패턴에 맞아도 한 건
  for (const key of [DEMO_KEY, SK_KEY, AWS_KEY, GOOGLE_KEY]) {
    const r = maskText(`api_key=${key}`);
    assert.deepEqual(r.findings.map((f) => f.type), ["secret"], key.slice(0, 4));
    assert.equal(r.text, "api_key=[가림:키]");
  }

  // 전화번호 모양의 로컬 부분을 가진 이메일: 이메일 한 건만
  const c = maskText("01012345678@example.com");
  assert.deepEqual(c.findings.map((f) => f.type), ["email"]);

  // 키 안에 전화번호처럼 보이는 숫자가 있어도 키 한 건만
  const d = maskText("DEMO_KEY_x01012345678y");
  assert.deepEqual(d.findings.map((f) => f.type), ["secret"]);

  // 국제 표기와 국내 표기가 겹쳐도 전화 한 건
  const e = maskText("+82 010-1234-5678");
  assert.deepEqual(e.findings.map((f) => f.type), ["phone"]);
  assert.equal(e.text, "[가림:전화]");
});

test("전화: 한국·일본·국제 표기를 잡는다", () => {
  const positives = [
    "010-1234-5678",
    "01012345678",
    "010.1234.5678",
    "010 1234 5678",
    "011-234-5678",
    "0161234567",
    "090-1234-5678",
    "080-1234-5678",
    "070-1234-5678",
    "09012345678",
    "+82 10-1234-5678",
    "+82-10-1234-5678",
    "+821012345678",
    "+82 (0)10 1234 5678",
    "+81 90-1234-5678",
    "+81-80-1234-5678",
    "+819012345678",
  ];
  for (const phone of positives) {
    const { text, findings } = maskText(`연락처 ${phone} 로 회신`);
    assert.deepEqual(findings.map((f) => f.type), ["phone"], phone);
    assert.equal(text, "연락처 [가림:전화] 로 회신", phone);
  }
  // 한글·일본어 글자에 바로 붙어 있어도 잡는다
  assert.deepEqual(types("전화010-1234-5678번"), ["phone"]);
  assert.deepEqual(types("携帯090-1234-5678まで"), ["phone"]);
  assert.deepEqual(types("(010-1234-5678)"), ["phone"]);
  assert.deepEqual(types("tel:010-1234-5678."), ["phone"]);
});

test("전화 오탐 방지: 날짜·금액·주문번호·그 밖의 숫자열은 잡지 않는다", () => {
  const negatives = [
    "2026-12-13",
    "2026-12-13 10:30:00",
    "2026.12.13",
    "20261213",
    "접수일 2026-12-13, 처리 기한 2027-01-10",
    "1,250,000원",
    "₩35,000",
    "$1,234.56",
    "결제 금액 12345678원",
    "매출 010,123,456원",
    "주문번호 2026121300123",
    "주문번호 202612130101234567",
    "주문번호 ORD-20261213-0042",
    "注文番号 1234-5678-9012",
    "송장번호 6010-1234-5678",
    "카드 9010-1234-5678-1234",
    "관리번호 010-1234-5678-90",
    "일련번호 20-010-1234-5678",
    "ID01012345678",
    "0101234567890",
    "사업자번호 123-45-67890",
    "주민번호 형식 900101-1234567",
    "버전 10.0.26300",
    "IP 10.10.123.45",
    "010-1234-567",
    "010-12-5678",
    "010-1234 5678",
    "020-1234-5678",
    "월 3000건, 건당 6분, 1.5분 검수",
    "처리 건수 0901 2345",
  ];
  // 이 목록은 전화번호 오탐만 본다(주민번호·사설 IP는 다른 유형으로 잡히는 것이 맞다).
  for (const input of negatives) {
    assert.deepEqual(maskText(input).findings.filter((f) => f.type === "phone"), [], input);
  }
});

test("이메일: 여러 형태를 잡고 이메일이 아닌 것은 잡지 않는다", () => {
  const positives = [
    ["first.last+tag@example.com", "fi***@example.com"],
    ["user_01@mail.example.com", "us***@mail.example.com"],
    ["USER@EXAMPLE.COM", "US***@EXAMPLE.COM"],
    ["ab@example.com", "a***@example.com"],
    ["a@example.com", "***@example.com"],
  ];
  for (const [email, preview] of positives) {
    const { text, findings } = maskText(`문의: ${email}.`);
    assert.deepEqual(findings, [{ type: "email", line: 1, preview }], email);
    assert.equal(text, "문의: [가림:이메일].");
  }
  for (const input of ["@멘션", "user@localhost", "가격 3@1000원", "a @ b.com", "트위터 @example_com"]) {
    assert.deepEqual(maskText(input).findings, [], input);
  }
  // 한글에 바로 붙은 이메일
  assert.equal(maskText("메일주소kim@example.com으로").text, "메일주소[가림:이메일]으로");
});

test("preview는 원문 값을 그대로 노출하지 않는다", () => {
  const values = ["tanaka.yuki@example.com", "010-9876-5432", "+81 90-1234-5678", DEMO_KEY, SK_KEY, AWS_KEY, GOOGLE_KEY];
  for (const value of values) {
    const { findings } = maskText(value);
    assert.equal(findings.length, 1, value.slice(0, 4));
    const { preview } = findings[0];
    assert.notEqual(preview, value);
    assert.ok(preview.startsWith(value.slice(0, 2) + "***"), preview);
    // 값의 앞 2글자 뒤에 오는 부분(이메일은 로컬 부분)이 preview에 남지 않는다
    const hidden = value.includes("@") ? value.slice(2, value.indexOf("@")) : value.slice(2);
    assert.ok(!preview.includes(hidden), preview);
  }
});

test("masked 텍스트의 줄 수는 원문과 같다", () => {
  const inputs = [
    "",
    "\n",
    "한 줄",
    "\n\n\n",
    `a@example.com\n010-1234-5678\n${DEMO_KEY}\n`,
    `첫 줄 a@example.com b@example.com\r\n\r\napi_key = ${GENERIC_VALUE}\r\n끝`,
    // 줄 끝·줄 처음에 걸친 값이 줄바꿈을 넘어 합쳐지지 않는다
    "010-1234\n-5678\ntoken:\nabcdefghijklmnopqrstuvwx\nuser@\nexample.com",
    Array.from({ length: 200 }, (_, i) => `${i + 1},user${i}@example.com,010-${String(1000 + i)}-${String(2000 + i)},문의 내용 ${i}`).join("\n"),
  ];
  for (const input of inputs) {
    const { text } = maskText(input);
    assert.equal(lineCount(text), lineCount(input));
  }
  // 줄을 넘는 값은 탐지하지 않는다
  assert.deepEqual(maskText(inputs[6]).findings, []);
  // 200줄 CSV: 각 줄에서 이메일 1건, 전화 1건, 줄 번호 일치
  const big = maskText(inputs[7]);
  assert.equal(big.findings.length, 400);
  assert.deepEqual(big.findings[398], { type: "email", line: 200, preview: "us***@example.com" });
  assert.deepEqual(big.findings[399], { type: "phone", line: 200, preview: "01***" });
  assert.equal(big.text.split("\n")[199], "200,[가림:이메일],[가림:전화],문의 내용 199");
});

test("한국어·일본어가 섞인 입력을 처리한다", () => {
  const input = [
    "お問い合わせありがとうございます。担当の田中です。",
    "ご連絡は tanaka.yuki@example.com または 090-1234-5678 までお願いします。",
    "한국 고객은 010-9876-5432 또는 kim.minsu@example.com 으로 연락 주세요.",
    "注文番号 2026121300123、ご注文日 2026-12-13、合計 12,800円",
    "サーバーのデータを確認しました。환불 금액은 35,000원입니다.",
    "国際電話: +81 90-1111-2222 / 국제전화: +82 10-3333-4444",
    "全角の番号 ０９０－１２３４－５６７８ と メール ｓａｔｏ＠ｅｘａｍｐｌｅ．ｃｏｍ",
    "長音記号つき 080ー1234ー5678",
  ].join("\n");
  const { text, findings } = maskText(input);
  assert.deepEqual(
    findings.map((f) => [f.type, f.line]),
    [
      ["email", 2], ["phone", 2],
      ["phone", 3], ["email", 3],
      ["phone", 6], ["phone", 6],
      ["phone", 7], ["email", 7],
      ["phone", 8],
    ]
  );
  const lines = text.split("\n");
  assert.equal(lines.length, 8);
  assert.equal(lines[0], "お問い合わせありがとうございます。担当の田中です。");
  assert.equal(lines[1], "ご連絡は [가림:이메일] または [가림:전화] までお願いします。");
  assert.equal(lines[2], "한국 고객은 [가림:전화] 또는 [가림:이메일] 으로 연락 주세요.");
  assert.equal(lines[3], "注文番号 2026121300123、ご注文日 2026-12-13、合計 12,800円");
  assert.equal(lines[4], "サーバーのデータを確認しました。환불 금액은 35,000원입니다.");
  assert.equal(lines[5], "国際電話: [가림:전화] / 국제전화: [가림:전화]");
  assert.equal(lines[6], "全角の番号 [가림:전화] と メール [가림:이메일]");
  assert.equal(lines[7], "長音記号つき [가림:전화]");
});

test("가린 텍스트를 다시 검사하면 더 나오지 않는다", () => {
  const once = maskText(`a@example.com 010-1234-5678 ${SK_KEY} token=${GENERIC_VALUE}`);
  assert.equal(once.findings.length, 4);
  const twice = maskText(once.text);
  assert.deepEqual(twice.findings, []);
  assert.equal(twice.text, once.text);
});

test("maskText: 문자열이 아닌 입력도 예외 없이 처리한다", () => {
  assert.deepEqual(maskText(""), { text: "", findings: [] });
  assert.deepEqual(maskText(null), { text: "", findings: [] });
  assert.deepEqual(maskText(undefined), { text: "", findings: [] });
  assert.deepEqual(maskText(12345), { text: "12345", findings: [] });
});

test("maskText: 같은 입력을 여러 번 호출해도 결과가 같다(정규식 상태가 남지 않는다)", () => {
  const input = `x@example.com ${DEMO_KEY} 010-1234-5678`;
  const first = maskText(input);
  assert.deepEqual(maskText(input), first);
  assert.deepEqual(maskText(input), first);
});

test("scan: artifacts가 null인 Case", () => {
  const result = scan(makeCase({ description: "개인정보는 다루지 않는다.\n문의: help@example.com" }));
  assert.deepEqual(Object.keys(result).sort(), ["findings", "hasInternalInfo", "hasPersonalData", "hasSecret", "hasSensitiveId", "masked", "mismatch"]);
  assert.deepEqual(result.findings, [{ type: "email", source: "description", line: 2, preview: "he***@example.com" }]);
  assert.equal(result.hasSecret, false);
  assert.equal(result.hasPersonalData, true);
  assert.equal(result.mismatch, true);
  assert.deepEqual(result.masked, {
    description: "개인정보는 다루지 않는다.\n문의: [가림:이메일]",
    prompt: "",
    sample: "",
  });
});

test("scan: 아무것도 없는 Case", () => {
  const result = scan(makeCase());
  assert.deepEqual(result, {
    findings: [],
    hasSecret: false,
    hasPersonalData: false,
    hasSensitiveId: false,
    hasInternalInfo: false,
    mismatch: false,
    masked: { description: "문의 답변 초안을 만든다.", prompt: "", sample: "" },
  });
});

test("scan: description → prompt → sample 순서로 source와 줄 번호를 붙인다", () => {
  const prompt = `너는 CS 답변 봇이다.\n호출 키: ${DEMO_KEY}\n일본어로 답한다.`;
  const sample = [
    "id,문의,연락처",
    "1,배송이 늦어요,010-2222-3333",
    "2,返金してください,sato@example.com",
    "3,주문번호 2026121300123 확인 부탁드립니다 (2026-12-13 접수),없음",
    "4,電話ください,090-4444-5555 / +81 80-6666-7777",
  ].join("\n");
  const c = makeCase({ description: "일본어 문의 답변 초안을 만든다.", artifacts: { prompt, sample } });
  const result = scan(c);
  assert.deepEqual(result.findings, [
    { type: "secret", source: "prompt", line: 2, preview: "DE***" },
    { type: "phone", source: "sample", line: 2, preview: "01***" },
    { type: "email", source: "sample", line: 3, preview: "sa***@example.com" },
    { type: "phone", source: "sample", line: 5, preview: "09***" },
    { type: "phone", source: "sample", line: 5, preview: "+8***" },
  ]);
  assert.equal(result.hasSecret, true);
  assert.equal(result.hasPersonalData, true);
  assert.equal(result.mismatch, true);
  assert.equal(result.masked.description, c.description);
  assert.equal(result.masked.prompt, "너는 CS 답변 봇이다.\n호출 키: [가림:키]\n일본어로 답한다.");
  assert.equal(result.masked.sample.split("\n").length, sample.split("\n").length);
  assert.equal(result.masked.sample.split("\n")[3], sample.split("\n")[3]);
  assert.equal(result.masked.sample.split("\n")[4], "4,電話ください,[가림:전화] / [가림:전화]");
  // 원문 값이 가린 텍스트와 findings 어디에도 남지 않는다
  const dump = JSON.stringify(result);
  for (const raw of [DEMO_KEY, "010-2222-3333", "sato@example.com", "090-4444-5555", "+81 80-6666-7777"]) {
    assert.ok(!dump.includes(raw), raw.slice(0, 4));
  }
});

test("scan: mismatch는 신고가 false이고 개인정보가 탐지됐을 때만 true", () => {
  const withPd = { description: "연락처 010-1234-5678" };
  const form = makeCase().form;
  assert.equal(scan(makeCase({ ...withPd, form: { ...form, declaredPersonalData: false } })).mismatch, true);
  assert.equal(scan(makeCase({ ...withPd, form: { ...form, declaredPersonalData: true } })).mismatch, false);
  // 키만 있고 개인정보가 없으면 불일치가 아니다
  const keyOnly = scan(makeCase({ description: `키 ${DEMO_KEY}` }));
  assert.equal(keyOnly.hasSecret, true);
  assert.equal(keyOnly.hasPersonalData, false);
  assert.equal(keyOnly.mismatch, false);
});

test("scan: 일부 필드가 빠진 Case도 예외 없이 처리한다", () => {
  const empty = { findings: [], hasSecret: false, hasPersonalData: false, hasSensitiveId: false, hasInternalInfo: false, mismatch: false, masked: { description: "", prompt: "", sample: "" } };
  assert.deepEqual(scan({}), empty);
  assert.deepEqual(scan(null), empty);
  assert.deepEqual(scan({ description: "설명", artifacts: {} }).masked, { description: "설명", prompt: "", sample: "" });
  const promptOnly = scan({ description: "", artifacts: { prompt: "문의: a.b@example.com", sample: null } });
  assert.deepEqual(promptOnly.findings, [{ type: "email", source: "prompt", line: 1, preview: "a.***@example.com" }]);
  assert.equal(promptOnly.mismatch, false); // form이 없으면 신고값을 알 수 없으므로 false
});

test("scan: 입력 Case를 바꾸지 않는다", () => {
  const c = makeCase({ description: "a@example.com", artifacts: { prompt: DEMO_KEY, sample: "010-1234-5678" } });
  const before = JSON.stringify(c);
  scan(c);
  assert.equal(JSON.stringify(c), before);
});

test("scanner.js는 Node 내장 모듈·DOM을 쓰지 않는 순수 모듈이다", () => {
  const source = readFileSync(new URL("../src/shared/scanner.js", import.meta.url), "utf8");
  assert.ok(!/^\s*import\s/m.test(source), "import 문이 없어야 한다");
  assert.ok(!/\brequire\s*\(/.test(source));
  assert.ok(!/\b(document|window|process|Buffer|globalThis)\b/.test(source));
});

test("IT 회사 보안 패턴: 주민번호·카드번호·사내 인프라·토큰을 찾고 가린다", () => {
  const cases = [
    ["주민 900101-1234567", "national_id"],
    ["카드 4111-1111-1111-1111", "card"],
    ["api-prod-03.internal:8080 응답 없음", "internal"],
    ["원본 서버 10.20.3.4", "internal"],
    ["redis://cache-01.internal:6379", "internal"],
    ["postgres://app:S3cretPw@db.corp:5432/main", "secret"],
    ["password=hunter22x", "secret"],
    [`ghp_${"a".repeat(36)}`, "secret"],
    ["xoxb-1234567890-abcdefghij", "secret"],
  ];
  for (const [input, type] of cases) {
    const { text, findings } = maskText(input);
    assert.ok(findings.some((f) => f.type === type), `${input} → ${type}`);
    assert.ok(text.includes("[가림:"), input);
  }
  // 룬 검사를 통과하지 않는 16자리 숫자, 공인 IP, 버전 번호는 잡지 않는다.
  for (const input of ["주문 1234-5678-9012-3456", "공인 8.8.8.8", "버전 1.2.3.4"]) {
    assert.deepEqual(maskText(input).findings, [], input);
  }
});

test("scan: 고유식별정보와 사내 인프라 정보를 따로 표시한다", () => {
  const result = scan({
    description: "경보 요약 봇",
    form: { declaredPersonalData: false },
    artifacts: { prompt: "", sample: "db-main.internal 지연\n고객 900101-1234567" },
  });
  assert.equal(result.hasInternalInfo, true);
  assert.equal(result.hasSensitiveId, true);
  assert.equal(result.hasPersonalData, true);
  assert.equal(result.mismatch, true);
});
