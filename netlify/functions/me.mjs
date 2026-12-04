import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/me.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/me" };
