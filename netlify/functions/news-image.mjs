import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/news-image.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/news-image" };
