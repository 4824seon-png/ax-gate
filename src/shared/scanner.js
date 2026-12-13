// 결정적 검사기: 키·이메일·전화번호·주민등록번호·카드번호·사내 인프라 정보를 정규식으로 찾고 가린다.
// 브라우저·서버·테스트가 같이 쓰는 순수 ES 모듈이다(Node 내장 모듈·DOM을 쓰지 않는다).
// 형식은 docs/contract.md 2.2절을 따른다.

export const FINDING_LABELS = Object.freeze({
  secret: "키",
  email: "이메일",
  phone: "전화",
  national_id: "주민번호",
  card: "카드번호",
  internal: "사내 인프라",
});

// 개인정보로 보는 유형과, 그중 고유식별·결제 정보(유출 시 피해가 커 정식 평가 대상)로 보는 유형.
export const PERSONAL_TYPES = Object.freeze(["email", "phone", "national_id", "card"]);
export const SENSITIVE_ID_TYPES = Object.freeze(["national_id", "card"]);

// 겹칠 때의 우선순위. 앞에 있는 유형이 구간을 먼저 차지한다.
const TYPE_ORDER = ["secret", "national_id", "card", "email", "internal", "phone"];

// 전화번호 구분자: 하이픈·점·공백과, 일본어 문서에 흔한 유니코드 대시류.
const SEP = "[-.\\u2010-\\u2015\\u2212\\u30FC ]";
// 왼쪽 경계: 영숫자에 바로 붙어 있거나 "숫자-" 뒤에 이어지면 더 긴 번호(주문번호 등)의 일부로 본다.
const PHONE_LEFT = "(?<![0-9A-Za-z_])(?<![0-9][-./])";
// 오른쪽 경계: 숫자가 더 이어지거나 "-숫자"가 붙으면 전화번호가 아니다.
const PHONE_RIGHT = "(?![0-9])(?![-.][0-9])";

// 각 패턴은 한 줄 안에서만 맞는다(줄바꿈을 넘지 않는다). 그래야 가린 뒤에도 줄 수가 유지된다.
// valueGroup이 있으면 그 캡처 그룹(항상 일치 문자열의 끝에 온다)만 값으로 본다.
const PATTERNS = {
  secret: [
    // 시드용 가짜 형식
    { re: /DEMO_KEY_[A-Za-z0-9]{8,}/g },
    { re: /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}/g },
    { re: /(?<![A-Za-z0-9])AKIA[0-9A-Z]{16}/g },
    { re: /(?<![A-Za-z0-9])AIza[0-9A-Za-z_-]{30,}/g },
    // IT 회사에서 흔히 새는 자격 증명: GitHub·Slack 토큰, Slack 웹훅, JWT, 개인 키 블록 머리글
    { re: /(?<![A-Za-z0-9])(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{30,}/g },
    { re: /(?<![A-Za-z0-9])github_pat_[A-Za-z0-9_]{30,}/g },
    { re: /(?<![A-Za-z0-9])xox[abprs]-[A-Za-z0-9-]{10,}/g },
    { re: /hooks\.slack\.com\/services\/[A-Za-z0-9/]{20,}/g },
    { re: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
    { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
    // 접속 문자열에 들어 있는 계정:비밀번호 (postgres://user:pass@host)
    { re: /\b[a-z][a-z0-9+.-]{1,20}:\/\/[^\s:@/]{1,64}:([^\s@/]{3,128})(?=@)/gi, valueGroup: 1 },
    // password / passwd / pwd 뒤에 ":" 또는 "="가 오고 6자 이상의 값
    { re: /(?:password|passwd|pwd)["']?[ \t]*[:=][ \t]*["']?([^\s"',;]{6,})/gi, valueGroup: 1 },
    // api_key / apikey / token / secret 뒤에 ":" 또는 "="가 오고 16자 이상의 영숫자가 이어지는 경우.
    // 이름에 붙는 꼬리(secret_access_key 등)와 따옴표를 허용하고, 값 부분만 가린다.
    // 값은 이어지는 키 문자 끝까지 한 덩어리로 잡는다. 값 바로 뒤가 "@"이면 이메일이므로 키로 보지 않는다.
    {
      re: /(?:api[_-]?key|token|secret)(?:[_-][A-Za-z0-9]{1,12}){0,3}["']?[ \t]*[:=][ \t]*["']?([A-Za-z0-9]{16,}[A-Za-z0-9_\-+/=]*)(?![A-Za-z0-9_\-+/=@])/gi,
      valueGroup: 1,
    },
  ],
  email: [
    // 로컬 부분은 영숫자로 시작하고 최대 64자, 도메인은 점으로 나뉜 라벨 + 영문 최상위 도메인.
    { re: /[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}/g },
  ],
  // 주민등록번호·외국인등록번호: 생년월일 6자리-성별 1~8 + 6자리(하이픈이 있는 형식만. 숫자만 13자리는 오탐이 많다)
  national_id: [{ re: /(?<![0-9])\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])-?[1-8]\d{6}(?![0-9])/g }],
  // 카드번호: 4자리씩 4묶음(구분자 하이픈·공백 또는 없음). 룬 검사를 통과한 것만 남긴다(collectSpans에서 확인).
  card: [{ re: /(?<![0-9])[3-6]\d{3}([- ]?)\d{4}\1\d{4}\1\d{4}(?![0-9])/g, check: luhn }],
  // 사내 인프라 정보: 사설 IP, 사내 전용 도메인, 계정 없는 DB·캐시 접속 문자열
  internal: [
    { re: /(?<![0-9.])(?:10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}(?![0-9.])/g },
    { re: /(?<![A-Za-z0-9.-])(?:[A-Za-z0-9-]{1,63}\.)+(?:internal|corp|intra|lan)(?![A-Za-z0-9-])(?::\d{2,5})?/gi },
    { re: /\b(?:jdbc:)?(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s"']{3,200}/gi },
  ],
  phone: [
    // 국제 표기: +82 10-1234-5678, +821012345678, +82 (0)10 1234 5678, +81 90-1234-5678
    { re: new RegExp(`\\+8[12]${SEP}?(?:\\(0\\)${SEP}?)?0?\\d{1,2}${SEP}?\\d{3,4}${SEP}?\\d{4}(?![0-9])`, "g") },
    // 한국 휴대전화: 010-1234-5678, 011-123-4567, 01012345678 (구분자는 두 자리 모두 같아야 한다)
    { re: new RegExp(`${PHONE_LEFT}01[016789](${SEP}?)\\d{3,4}\\1\\d{4}${PHONE_RIGHT}`, "g") },
    // 일본 휴대전화·IP전화(한국 070 포함): 090-1234-5678, 080-…, 070-…, 09012345678
    { re: new RegExp(`${PHONE_LEFT}0[789]0(${SEP}?)\\d{4}\\1\\d{4}${PHONE_RIGHT}`, "g") },
  ],
};

// 카드번호 룬(Luhn) 검사. 우연히 16자리인 주문번호 등을 걸러 낸다.
function luhn(value) {
  const digits = value.replace(/[^0-9]/g, "");
  if (digits.length !== 16) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let d = digits.charCodeAt(digits.length - 1 - i) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

// 전각 영숫자·기호(！～)와 전각 공백을 반각으로 접는다. 한 글자가 한 글자로 바뀌므로 위치가 그대로 유지된다.
// 탐지는 접은 문자열에서 하고, 가리기는 같은 위치의 원문에 적용한다.
function foldWidth(text) {
  return text.replace(/[！-～　]/g, (ch) =>
    ch === "　" ? " " : String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
  );
}

function toText(value) {
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return "";
  return String(value);
}

// 한 유형의 모든 패턴을 돌려 [start, end) 구간을 모으고, 서로 겹치는 구간은 하나로 합친다.
function collectSpans(folded, type) {
  const spans = [];
  for (const { re, valueGroup, check } of PATTERNS[type]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(folded)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      if (check && !check(m[0])) continue;
      const end = m.index + m[0].length;
      const start = valueGroup ? end - m[valueGroup].length : m.index;
      spans.push({ start, end, type });
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.start < last.end) {
      if (span.end > last.end) last.end = span.end;
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

function overlaps(span, claimed) {
  return claimed.some((c) => span.start < c.end && c.start < span.end);
}

// 원문 값을 그대로 내보내지 않는다. 앞 2글자만 남긴다. 이메일은 도메인을 남긴다(예: ta***@example.com).
function makePreview(type, value) {
  if (type === "email") {
    const at = value.lastIndexOf("@");
    const local = value.slice(0, at);
    // 로컬 부분이 2글자 이하면 전부 드러나지 않게 한 글자 덜 남긴다.
    const keep = Math.max(0, Math.min(2, local.length - 1));
    return `${local.slice(0, keep)}***${value.slice(at)}`;
  }
  return `${value.slice(0, 2)}***`;
}

/**
 * 텍스트 하나를 검사하고 가린다.
 * @param {string} text
 * @returns {{ text: string, findings: Array<{ type: string, line: number, preview: string }> }}
 *   text는 탐지된 값을 "[가림:키]" "[가림:이메일]" 등으로 바꾼 것이며 줄 수는 원문과 같다.
 */
export function maskText(text) {
  const original = toText(text);
  if (original === "") return { text: "", findings: [] };
  const folded = foldWidth(original);

  // 우선순위 순서로 구간을 차지한다. 이미 차지된 구간과 겹치는 낮은 순위 탐지는 버린다.
  const claimed = [];
  for (const type of TYPE_ORDER) {
    for (const span of collectSpans(folded, type)) {
      if (!overlaps(span, claimed)) claimed.push(span);
    }
  }
  claimed.sort((a, b) => a.start - b.start);

  const findings = [];
  let out = "";
  let cursor = 0;
  let line = 1;
  let lineCursor = 0;
  for (const span of claimed) {
    // 줄 번호: 이 구간 시작 전까지의 줄바꿈 수 + 1
    for (let i = lineCursor; i < span.start; i += 1) {
      if (original.charCodeAt(i) === 10) line += 1;
    }
    lineCursor = span.start;
    findings.push({ type: span.type, line, preview: makePreview(span.type, folded.slice(span.start, span.end)) });
    out += original.slice(cursor, span.start) + `[가림:${FINDING_LABELS[span.type]}]`;
    cursor = span.end;
  }
  out += original.slice(cursor);
  return { text: out, findings };
}

/**
 * 심사 신청 1건(Case)의 description·prompt·sample을 검사한다.
 * @param {object} caseObj docs/contract.md 2.1절의 Case. artifacts는 null일 수 있다.
 * @returns ScanResult (docs/contract.md 2.2절)
 */
export function scan(caseObj) {
  const c = caseObj ?? {};
  const artifacts = c.artifacts ?? null;
  const sources = [
    ["description", c.description],
    ["prompt", artifacts ? artifacts.prompt : ""],
    ["sample", artifacts ? artifacts.sample : ""],
  ];

  const findings = [];
  const masked = { description: "", prompt: "", sample: "" };
  for (const [source, raw] of sources) {
    const result = maskText(raw);
    masked[source] = result.text;
    for (const f of result.findings) {
      findings.push({ type: f.type, source, line: f.line, preview: f.preview });
    }
  }

  const hasSecret = findings.some((f) => f.type === "secret");
  const hasPersonalData = findings.some((f) => PERSONAL_TYPES.includes(f.type));
  const hasSensitiveId = findings.some((f) => SENSITIVE_ID_TYPES.includes(f.type));
  const hasInternalInfo = findings.some((f) => f.type === "internal");
  const mismatch = c.form?.declaredPersonalData === false && hasPersonalData;
  return { findings, hasSecret, hasPersonalData, hasSensitiveId, hasInternalInfo, mismatch, masked };
}
