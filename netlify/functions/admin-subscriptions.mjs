import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/admin/subscriptions.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/admin/subscriptions" };
