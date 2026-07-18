// 프로바이더: 네이버 블로그 검색 (네이버 오픈API 검색)
// 환경변수 2개 필요: NAVER_CLIENT_ID, NAVER_CLIENT_SECRET
// 발급: https://developers.naver.com → 애플리케이션 등록 → "검색" API 추가

function clean(s) {
  return (s || "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .trim();
}

function normalize(it) {
  return {
    title: clean(it.title),
    link: it.link,
    description: clean(it.description),
    bloggername: it.bloggername,
    bloggerlink: it.bloggerlink,
    postdate: it.postdate,
  };
}

export default {
  id: "naver-blog",
  title: "네이버 블로그 검색",
  envKey: "NAVER_CLIENT_ID", // 서버가 존재 확인하는 대표 키 (Secret은 crawl에서 별도 확인)
  params: [
    { name: "query", label: "검색어", type: "text", required: true, placeholder: "돼지국밥" },
    { name: "sort", label: "정렬 (sim=정확도 / date=최신)", type: "text", default: "sim" },
    { name: "maxCount", label: "최대 수집 건수 (최대 1000)", type: "number", default: 100 },
  ],

  async crawl({ params, apiKey, onProgress }) {
    const clientId = apiKey; // = NAVER_CLIENT_ID
    const clientSecret = process.env.NAVER_CLIENT_SECRET;
    if (!clientSecret) throw new Error("환경변수 NAVER_CLIENT_SECRET 가 설정되지 않았습니다");
    if (!params.query) throw new Error("query(검색어)는 필수입니다");

    const display = 100;
    const maxCount = Math.min(Number(params.maxCount || 100), 1000);
    const sort = params.sort === "date" ? "date" : "sim";

    const all = [];
    let start = 1;
    let total = null;

    while (all.length < maxCount && start <= 1000) {
      const url =
        `https://openapi.naver.com/v1/search/blog.json` +
        `?query=${encodeURIComponent(params.query)}&display=${display}&start=${start}&sort=${sort}`;

      const res = await fetch(url, {
        headers: {
          "X-Naver-Client-Id": clientId,
          "X-Naver-Client-Secret": clientSecret,
        },
      });

      if (!res.ok) {
        throw new Error(`네이버 API 오류 ${res.status}: ${await res.text()}`);
      }

      const data = await res.json();
      if (total === null) {
        total = data.total;
        onProgress?.(`검색결과 총 ${Number(total).toLocaleString()}건 (API로는 최대 1,000건까지 수집)`);
      }

      const items = (data.items || []).map(normalize);
      if (items.length === 0) break;
      all.push(...items);
      onProgress?.(`start ${start}: 누적 ${all.length}`);

      start += display;
      await new Promise((r) => setTimeout(r, 200));
    }

    return { total: all.length, items: all.slice(0, maxCount) };
  },
};