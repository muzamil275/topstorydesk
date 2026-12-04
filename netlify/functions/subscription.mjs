import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/subscription.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/subscription" };
