// DOM 조립 도우미. 문자열은 항상 텍스트 노드로 넣는다(innerHTML 을 쓰지 않는다).
// 그래서 붙여넣은 실물이나 AI 응답에 태그가 들어 있어도 글자로만 보인다.

const BOOLEAN_PROPS = new Set(["checked", "disabled", "selected", "required", "readOnly", "hidden", "open"]);

/**
 * 요소를 만든다.
 * props: class, id, 그 밖의 속성. on으로 시작하는 함수는 이벤트 리스너(onclick → "click").
 *        value 와 불리언 속성(checked, disabled 등)은 프로퍼티로 넣는다. null·undefined·false 는 건너뛴다.
 * children: 노드, 문자열, 숫자, 배열(중첩 가능). null·undefined·false 는 건너뛴다.
 */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (BOOLEAN_PROPS.has(key)) {
        el[key] = Boolean(value);
        continue;
      }
      if (value === null || value === undefined || value === false) continue;
      if (key === "class") el.className = String(value);
      else if (key === "value") el.value = String(value);
      else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value);
      else el.setAttribute(key, value === true ? "" : String(value));
    }
  }
  append(el, children);
  return el;
}

export function append(el, ...children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === "object") el.appendChild(child);
    else el.appendChild(document.createTextNode(String(child)));
  }
  return el;
}

/** 작은 표식. kind 는 색 계열(neutral, info, ok, warn, danger, cache, ai, human, rules, regex). */
export function badge(text, kind = "neutral") {
  return h("span", { class: `badge badge-${kind}` }, text);
}

/**
 * 표를 만든다. 좁은 화면에서는 styles.css 가 .cardify 표를 카드형으로 바꾼다(각 칸 앞에 data-label 표시).
 * columns: [{ label, class }]
 * rows: [{ cells: [내용, …], class, id }] 또는 [내용, …]
 */
export function table({ caption, columns, rows, cardify = false, empty = "표시할 항목이 없습니다." }) {
  const head = h("thead", null, h("tr", null, columns.map((c) => h("th", { scope: "col", class: c.class }, c.label))));
  const body = h(
    "tbody",
    null,
    rows.length === 0
      ? h("tr", null, h("td", { colspan: columns.length, class: "empty-cell" }, empty))
      : rows.map((row) => {
          const cells = Array.isArray(row) ? row : row.cells;
          return h(
            "tr",
            { class: Array.isArray(row) ? null : row.class, id: Array.isArray(row) ? null : row.id },
            cells.map((cell, i) => h("td", { class: columns[i]?.class, "data-label": columns[i]?.label }, cell)),
          );
        }),
  );
  return h(
    "div",
    { class: "table-wrap" },
    h("table", { class: cardify ? "data-table cardify" : "data-table" }, caption ? h("caption", null, caption) : null, head, body),
  );
}

/** 이름·값 목록(dl). pairs: [[이름, 값], …] */
export function dl(pairs, className = "kv") {
  return h(
    "dl",
    { class: className },
    pairs.map(([label, value]) => h("div", { class: "kv-row" }, h("dt", null, label), h("dd", null, value))),
  );
}

const MASK_PATTERN = /(\[가림:(?:키|이메일|전화)\])/;

/** 가린 텍스트 한 줄을 노드 배열로 바꾼다. "[가림:…]" 자리는 강조한다. */
export function maskedNodes(text) {
  return String(text ?? "")
    .split(MASK_PATTERN)
    .filter((part) => part !== "")
    .map((part) => (MASK_PATTERN.test(part) ? h("mark", { class: "masked" }, part) : part));
}

/** 문자열 목록을 ul 로. */
export function list(items, className = "plain-list", empty = "없음") {
  if (!items || items.length === 0) return h("p", { class: "muted" }, empty);
  return h("ul", { class: className }, items.map((item) => h("li", null, item)));
}
