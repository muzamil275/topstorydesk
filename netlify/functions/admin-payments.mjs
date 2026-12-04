import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/admin/payments.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/admin/payments" };
