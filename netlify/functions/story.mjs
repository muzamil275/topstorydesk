import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/story.js";
export default adaptNodeHandler(handler);
export const config = { path: "/api/story" };
