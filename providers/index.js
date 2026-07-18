// 프로바이더 레지스트리.
// 새 크롤링 소스를 추가하려면:
//   1) providers/ 에 파일 하나 만들고 (예: _template.js 복사)
//   2) 아래에 import 후 registry에 등록
// 끝. 서버 코드는 건드릴 필요 없음.

import kipris from "./kipris.js";
import naverBlog from "./naver-blog.js";

const list = [kipris, naverBlog];

export const providers = Object.fromEntries(list.map((p) => [p.id, p]));