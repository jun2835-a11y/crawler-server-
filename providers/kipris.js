// 프로바이더: KIPRIS 국내 특허 (출원인명 검색)
// 환경변수 KIPRIS_KEY 하나만 있으면 동작.

const BASE =
  "https://plus.kipris.or.kr/kipo-api/kipi/patUtiModInfoSearchSevice/getAdvancedSearch";

// <item>...</item> 블록을 평면 객체로 파싱 (CDATA 처리 포함)
function parseItems(xml) {
  const items = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = itemRe.exec(xml)) !== null) {
    const obj = {};
    const fieldRe = /<([a-zA-Z0-9_]+)>([\s\S]*?)<\/\1>/g;
    let f;
    while ((f = fieldRe.exec(m[1])) !== null) {
      obj[f[1]] = f[2].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1").trim();
    }
    items.push(obj);
  }
  return items;
}

export default {
  id: "kipris",
  title: "KIPRIS 국내 특허 (출원인명 검색)",
  envKey: "KIPRIS_KEY",
  params: [
    { name: "applicant", label: "출원인명 (부분일치)", type: "text", required: true, placeholder: "카카오" },
    { name: "patent", label: "특허 포함", type: "bool", default: true },
    { name: "utility", label: "실용신안 포함", type: "bool", default: false },
    { name: "maxPages", label: "최대 페이지 (0=제한없음)", type: "number", default: 0 },
  ],

  // { params, apiKey, onProgress } => { total, items }
  async crawl({ params, apiKey, onProgress }) {
    const numOfRows = 500;
    const patent = params.patent === false ? false : true;
    const utility = params.utility === true ? true : false;
    const maxPages = Number(params.maxPages || 0);
    if (!params.applicant) throw new Error("applicant(출원인명)는 필수입니다");

    const all = [];
    let page = 1;
    let total = null;

    while (true) {
      const url =
        `${BASE}?applicant=${encodeURIComponent(params.applicant)}` +
        `&patent=${patent}&utility=${utility}` +
        `&pageNo=${page}&numOfRows=${numOfRows}&ServiceKey=${apiKey}`;

      const res = await fetch(url);
      const xml = await res.text();

      if (total === null) {
        const tm = xml.match(/<totalCount>(\d+)<\/totalCount>/);
        total = tm ? Number(tm[1]) : 0;
        onProgress?.(`총 ${total.toLocaleString()}건`);
        if (total === 0) {
          const e = xml.match(/<(errMsg|resultMsg|successYN)>([\s\S]*?)<\/\1>/);
          if (e) onProgress?.(`응답: ${e[2]}`);
          break;
        }
      }

      const items = parseItems(xml);
      if (items.length === 0) break;
      all.push(...items);
      onProgress?.(`page ${page}: 누적 ${all.length}/${total}`);

      if (all.length >= total) break;
      if (maxPages && page >= maxPages) break;
      page += 1;
      await new Promise((r) => setTimeout(r, 300));
    }

    return { total: total ?? all.length, items: all };
  },
};