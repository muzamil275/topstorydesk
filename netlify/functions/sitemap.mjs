import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/sitemap.js";
export default adaptNodeHandler(handler);
export const config = { path: "/sitemap.xml" };
