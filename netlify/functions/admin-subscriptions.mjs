import { createRequire } from "node:module";
import { withLambda } from "@netlify/aws-lambda-compat";
const require = createRequire(import.meta.url);
export default withLambda(require("../../api/admin/subscriptions.js"));
export const config = { path: "/api/admin/subscriptions" };
