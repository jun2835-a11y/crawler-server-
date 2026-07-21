// 크롤링 결과(JSON/CSV 행)를 Claude에게 넘겨 자연어 지시로 분석시키는 모듈.
// 환경변수 ANTHROPIC_API_KEY 하나만 있으면 동작.

import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-opus-4-8";

// 컨텍스트/비용 안전장치: 너무 많은 데이터를 통째로 넣지 않도록 상한
const MAX_ROWS = 1000;        // 최대 행 수
const MAX_CHARS = 600_000;    // 데이터 직렬화 최대 글자 수 (대략)

const SYSTEM = `당신은 크롤링으로 수집한 표 형식 데이터를 분석하는 도우미입니다.
사용자가 준 데이터(JSON 배열)와 요청을 바탕으로 정확하고 근거 있는 답변을 한국어로 제공하세요.
- 데이터에 없는 내용을 지어내지 마세요.
- 관련 항목은 식별자(예: 출원번호, 제목)로 명확히 인용하세요.
- 특허 유사성 판단 시 제목·요약·청구 내용을 근거로 구체적으로 설명하고, 확신 정도(높음/중간/낮음)를 함께 밝히세요.
- 판단이 애매하면 애매하다고 말하고 이유를 설명하세요.`;

// items 배열을 선택 컬럼만 뽑아 상한 내에서 직렬화
function buildDataText(items, columns) {
  const pick = (row) => {
    if (!columns || !columns.length) return row;
    const o = {};
    for (const c of columns) if (c in row) o[c] = row[c];
    return o;
  };

  const used = [];
  let chars = 0;
  let truncated = false;

  for (let i = 0; i < items.length; i++) {
    if (used.length >= MAX_ROWS) { truncated = true; break; }
    const line = JSON.stringify(pick(items[i]));
    if (chars + line.length > MAX_CHARS) { truncated = true; break; }
    used.push(items[i] === undefined ? {} : pick(items[i]));
    chars += line.length;
  }

  return { text: JSON.stringify(used, null, 0), rowsUsed: used.length, truncated };
}

// { items, instruction, columns? } => { answer, model, rowsUsed, totalRows, truncated }
export async function analyze({ items, instruction, columns }) {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("환경변수 ANTHROPIC_API_KEY 가 설정되지 않았습니다");
  }
  if (!instruction || !instruction.trim()) throw new Error("instruction(요청)이 비어 있습니다");
  if (!Array.isArray(items) || items.length === 0) throw new Error("분석할 데이터(items)가 없습니다");

  const { text, rowsUsed, truncated } = buildDataText(items, columns);

  const client = new Anthropic(); // ANTHROPIC_API_KEY 자동 사용

  const userText =
    `${instruction.trim()}\n\n` +
    `=== 수집된 데이터 (${rowsUsed}건${truncated ? `, 전체 ${items.length}건 중 상한까지만 포함` : ""}) ===\n` +
    text;

  // 스트리밍으로 받아 HTTP 타임아웃 방지 (최종 메시지만 반환)
  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort: "high" },
    system: SYSTEM,
    messages: [{ role: "user", content: userText }],
  });

  const msg = await stream.finalMessage();

  if (msg.stop_reason === "refusal") {
    throw new Error("모델이 요청을 거부했습니다(안전 정책). 요청 내용을 조정해 다시 시도하세요.");
  }

  const answer = msg.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  return {
    answer: answer || "(빈 응답)",
    model: msg.model || MODEL,
    rowsUsed,
    totalRows: items.length,
    truncated,
  };
}