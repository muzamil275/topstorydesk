import { adaptNodeHandler } from "../../lib/netlify-adapter.mjs";
import handler from "../../api/payments.js";

export default adaptNodeHandler(handler);
export const config = { path: "/api/payments" };
