import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/admin/news.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/admin/news" };
