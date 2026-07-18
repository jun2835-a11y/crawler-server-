// 새 프로바이더 템플릿 — 이 파일을 복사해서 새 소스를 만드세요.
// 파일명 앞의 '_' 는 "자동 등록 안 함" 표시. 실제로 쓰려면 이름을 바꾸고
// providers/index.js 의 list 에 추가하세요.
//
// 규칙:
//   - envKey: 이 소스가 쓸 API 키가 담긴 환경변수 이름. Render 대시보드에 이 이름으로 넣으면 됨.
//   - params: UI 폼과 쿼리 파라미터로 노출될 입력값들.
//   - crawl(): 실제 수집. { total, items } 를 반환하면 서버가 JSON/CSV로 내보냄.

export default {
  id: "example",                         // URL/식별자 (영문 소문자)
  title: "예시 소스 (설명)",              // UI에 표시될 이름
  envKey: "EXAMPLE_API_KEY",             // 필요한 환경변수 이름

  params: [
    { name: "query", label: "검색어", type: "text", required: true, placeholder: "..." },
    { name: "maxPages", label: "최대 페이지 (0=제한없음)", type: "number", default: 0 },
  ],

  // { params, apiKey, onProgress } => { total, items }
  async crawl({ params, apiKey, onProgress }) {
    const all = [];
    let page = 1;
    const maxPages = Number(params.maxPages || 0);

    while (true) {
      // ── 여기를 대상 API/사이트에 맞게 구현 ──
      const url = `https://api.example.com/search?q=${encodeURIComponent(params.query)}&page=${page}&key=${apiKey}`;
      const res = await fetch(url);
      const data = await res.json();

      const items = data.items || [];
      if (items.length === 0) break;
      all.push(...items);
      onProgress?.(`page ${page}: 누적 ${all.length}`);

      if (maxPages && page >= maxPages) break;
      if (!data.hasNext) break;          // 다음 페이지 판단 로직
      page += 1;
      await new Promise((r) => setTimeout(r, 300)); // 예의상 딜레이
      // ────────────────────────────────────
    }

    return { total: all.length, items: all };
  },
};