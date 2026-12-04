import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/news.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/news" };
