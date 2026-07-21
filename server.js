// 수동 트리거식 범용 크롤링 서버
// - 프로바이더 확장형 (providers/ 폴더)
// - 환경변수에 API 키만 넣으면 동작
// - cron 없음. 웹 UI 버튼 또는 URL로 매번 수동 실행
// - Render 무료 플랜 대응 (PORT 바인딩, 결과는 응답으로 반환)

import express from "express";
import { providers } from "./providers/index.js";
import { analyze } from "./analyze.js";

const app = express();
app.use(express.json({ limit: "2mb" }));

const PORT = process.env.PORT || 3000;
const ACCESS_TOKEN = process.env.ACCESS_TOKEN || ""; // 설정하면 호출 시 토큰 필요

// ── 공개 URL 보호: ACCESS_TOKEN이 설정돼 있으면 토큰 검사 ──
function guard(req, res, next) {
  if (!ACCESS_TOKEN) return next();
  const t = req.query.token || req.headers["x-access-token"];
  if (t !== ACCESS_TOKEN) {
    return res.status(401).json({ error: "unauthorized — ACCESS_TOKEN이 필요합니다" });
  }
  next();
}

// ── CSV 변환 (엑셀 한글 깨짐 방지 BOM 포함) ──
function toCsv(rows) {
  if (!rows.length) return "﻿";
  const keys = new Set();
  for (const r of rows) for (const k of Object.keys(r)) keys.add(k);
  const cols = [...keys];
  const esc = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const lines = [cols.map(esc).join(",")];
  for (const r of rows) lines.push(cols.map((c) => esc(r[c])).join(","));
  return "﻿" + lines.join("\r\n");
}

// query/body 값의 문자열 "true"/"false"/숫자를 실제 타입으로 보정
function coerce(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v === "true") out[k] = true;
    else if (v === "false") out[k] = false;
    else out[k] = v;
  }
  return out;
}

async function runCrawl(providerId, rawParams) {
  const p = providers[providerId];
  if (!p) throw new Error(`알 수 없는 프로바이더: ${providerId}`);
  const apiKey = process.env[p.envKey];
  if (!apiKey) throw new Error(`환경변수 ${p.envKey} 가 설정되지 않았습니다`);

  const logs = [];
  const result = await p.crawl({
    params: coerce(rawParams),
    apiKey,
    onProgress: (m) => logs.push(m),
  });
  return { provider: providerId, logs, ...result };
}

// ── 프로바이더 목록 (키 값은 노출하지 않고, 설정 여부만) ──
app.get("/api/providers", (req, res) => {
  res.json(
    Object.values(providers).map((p) => ({
      id: p.id,
      title: p.title,
      envKey: p.envKey,
      hasKey: !!process.env[p.envKey],
      params: p.params,
    }))
  );
});

// ── 크롤 실행 (POST, JSON 반환) ──
app.post("/api/crawl", guard, async (req, res) => {
  try {
    const { provider, params = {} } = req.body || {};
    res.json(await runCrawl(provider, params));
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

// ── 크롤 실행 (GET, 브라우저/curl용. format=csv 로 CSV 다운로드) ──
app.get("/api/crawl/:provider", guard, async (req, res) => {
  try {
    const params = { ...req.query };
    delete params.token;
    const format = params.format;
    delete params.format;

    const out = await runCrawl(req.params.provider, params);

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${req.params.provider}.csv"`);
      return res.send(toCsv(out.items));
    }
    res.json(out);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

// ── 간단한 수동 트리거 UI ──
app.get("/", (req, res) => res.type("html").send(HTML));

// ── LLM 분석 (POST): 수집 결과 + 자연어 요청 → Claude 답변 ──
app.get("/api/analyze/status", (req, res) => {
  res.json({ hasKey: !!process.env.ANTHROPIC_API_KEY });
});

app.post("/api/analyze", guard, async (req, res) => {
  try {
    const { items, instruction, columns } = req.body || {};
    res.json(await analyze({ items, instruction, columns }));
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
});

app.listen(PORT, () => console.log(`crawler-server listening on :${PORT}`));

const HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>크롤링 서버</title>
<style>
  :root{color-scheme:light dark}
  *{box-sizing:border-box}
  body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;max-width:860px;margin:0 auto;padding:24px;line-height:1.5}
  h1{font-size:20px;margin:0 0 4px} .sub{opacity:.65;font-size:13px;margin-bottom:20px}
  fieldset{border:1px solid #8883;border-radius:10px;padding:16px;margin-bottom:16px}
  label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}
  input,select{width:100%;padding:8px 10px;border:1px solid #8886;border-radius:8px;background:transparent;color:inherit;font-size:14px}
  .row{display:flex;gap:16px;flex-wrap:wrap} .row>div{flex:1;min-width:180px}
  .chk{display:flex;align-items:center;gap:8px;margin-top:10px} .chk input{width:auto}
  button{margin-top:14px;padding:10px 18px;border:0;border-radius:8px;background:#3b82f6;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
  button.ghost{background:#8883;color:inherit}
  #status{margin:14px 0;font-size:13px;white-space:pre-wrap;font-family:ui-monospace,monospace;opacity:.85}
  table{border-collapse:collapse;width:100%;font-size:12px;margin-top:12px}
  th,td{border:1px solid #8883;padding:4px 8px;text-align:left;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .warn{background:#f591;border:1px solid #f593;border-radius:8px;padding:10px;font-size:13px;margin-bottom:16px}
</style></head><body>
<h1>크롤링 서버</h1>
<div class="sub">환경변수에 API 키만 넣으면 동작하는 수동 트리거식 수집기</div>
<div id="tokenWrap" class="warn" style="display:none">이 서버는 ACCESS_TOKEN이 설정돼 있습니다. <input id="token" placeholder="접근 토큰 입력" style="margin-top:8px"></div>

<fieldset>
  <label>소스(프로바이더)</label>
  <select id="provider"></select>
  <div id="fields"></div>
  <button id="run">크롤링 실행</button>
  <button id="csv" class="ghost">CSV 다운로드</button>
</fieldset>

<div id="status"></div>
<div id="result"></div>

<fieldset id="analyzeBox">
  <label>LLM 분석 (Claude) — 위에서 크롤링한 결과를 대상으로 질문/작업 요청</label>
  <textarea id="instruction" rows="3" placeholder="예: 우리가 '음성인식 기반 주문 시스템' 특허를 출원하려 하는데, 위 검색 결과에 이미 유사한 내용이 있는지 확인해줘." style="width:100%;padding:8px 10px;border:1px solid #8886;border-radius:8px;background:transparent;color:inherit;font-size:14px;font-family:inherit"></textarea>
  <button id="analyze">분석 실행</button>
  <div id="analyzeStatus" class="sub" style="margin-top:10px"></div>
  <div id="answer" style="white-space:pre-wrap;font-size:14px;line-height:1.6;margin-top:8px"></div>
</fieldset>

<script>
let PROVIDERS = [];
const $ = (s) => document.querySelector(s);
const token = () => $("#token") ? $("#token").value.trim() : "";

async function load() {
  PROVIDERS = await (await fetch("/api/providers")).json();
  const anyToken = false; // 서버가 토큰 필요한지는 401로 판단
  const sel = $("#provider");
  sel.innerHTML = PROVIDERS.map(p => \`<option value="\${p.id}">\${p.title}\${p.hasKey?"":" ⚠️키미설정"}</option>\`).join("");
  sel.onchange = renderFields;
  renderFields();
}

function current() { return PROVIDERS.find(p => p.id === $("#provider").value); }

function renderFields() {
  const p = current();
  $("#fields").innerHTML = p.params.map(f => {
    if (f.type === "bool")
      return \`<div class="chk"><input type="checkbox" id="f_\${f.name}" \${f.default?"checked":""}><label style="margin:0" for="f_\${f.name}">\${f.label}</label></div>\`;
    return \`<label>\${f.label}\${f.required?" *":""}</label><input id="f_\${f.name}" type="\${f.type==="number"?"number":"text"}" placeholder="\${f.placeholder||""}" value="\${f.default??""}">\`;
  }).join("");
  if (!p.hasKey) setStatus(\`⚠️ 환경변수 \${p.envKey} 가 설정되지 않았습니다. Render 대시보드에 넣어주세요.\`);
  else setStatus("");
}

function collect() {
  const p = current();
  const params = {};
  for (const f of p.params) {
    const el = $("#f_" + f.name);
    if (f.type === "bool") params[f.name] = el.checked;
    else if (el.value !== "") params[f.name] = el.value;
  }
  return { provider: p.id, params };
}

function setStatus(t){ $("#status").textContent = t; }

function renderTable(items) {
  if (!items.length) { $("#result").innerHTML = ""; return; }
  const cols = [...new Set(items.flatMap(r => Object.keys(r)))].slice(0, 8);
  const head = cols.map(c => \`<th>\${c}</th>\`).join("");
  const rows = items.slice(0, 50).map(r => \`<tr>\${cols.map(c => \`<td>\${(r[c]??"").toString().slice(0,120)}</td>\`).join("")}</tr>\`).join("");
  $("#result").innerHTML = \`<div class="sub">미리보기 (최대 50행 / \${cols.length}열)</div><div style="overflow:auto"><table><tr>\${head}</tr>\${rows}</table></div>\`;
}

$("#run").onclick = async () => {
  setStatus("크롤링 중… (무료 서버는 첫 요청이 느릴 수 있습니다)");
  $("#result").innerHTML = "";
  try {
    const headers = { "Content-Type": "application/json" };
    if (token()) headers["x-access-token"] = token();
    const r = await fetch("/api/crawl", { method: "POST", headers, body: JSON.stringify(collect()) });
    const data = await r.json();
    if (data.error) { setStatus("❌ " + data.error); if (r.status===401) $("#tokenWrap").style.display="block"; return; }
    setStatus(\`✅ 총 \${data.total?.toLocaleString?.()??data.items.length}건 수집\\n\` + (data.logs||[]).join("\\n"));
    window.__items = data.items;
    renderTable(data.items);
  } catch (e) { setStatus("❌ " + e); }
};

$("#csv").onclick = () => {
  const { provider, params } = collect();
  const qs = new URLSearchParams({ ...params, format: "csv" });
  if (token()) qs.set("token", token());
  window.location = \`/api/crawl/\${provider}?\${qs.toString()}\`;
};

$("#analyze").onclick = async () => {
  const items = window.__items;
  if (!items || !items.length) { $("#analyzeStatus").textContent = "먼저 위에서 크롤링을 실행해 데이터를 수집하세요."; return; }
  const instruction = $("#instruction").value.trim();
  if (!instruction) { $("#analyzeStatus").textContent = "요청 내용을 입력하세요."; return; }
  $("#analyzeStatus").textContent = "분석 중… (데이터가 많으면 수십 초 걸릴 수 있습니다)";
  $("#answer").textContent = "";
  try {
    const headers = { "Content-Type": "application/json" };
    if (token()) headers["x-access-token"] = token();
    const r = await fetch("/api/analyze", { method: "POST", headers, body: JSON.stringify({ items, instruction }) });
    const data = await r.json();
    if (data.error) { $("#analyzeStatus").textContent = "❌ " + data.error; if (r.status===401) $("#tokenWrap").style.display="block"; return; }
    $("#analyzeStatus").textContent = \`✅ \${data.model} · \${data.rowsUsed}/\${data.totalRows}건 분석\${data.truncated?" (데이터 상한 초과분은 제외됨)":""}\`;
    $("#answer").textContent = data.answer;
  } catch (e) { $("#analyzeStatus").textContent = "❌ " + e; }
};

async function checkAnalyzeKey() {
  try {
    const s = await (await fetch("/api/analyze/status")).json();
    if (!s.hasKey) $("#analyzeStatus").textContent = "⚠️ 환경변수 ANTHROPIC_API_KEY 가 설정되지 않았습니다. Render 대시보드에 넣어주세요.";
  } catch {}
}

load();
checkAnalyzeKey();
</script>
</body></html>`;