import { withLambda } from "@netlify/aws-lambda-compat";
import handler from "../../api/me.js";

export default withLambda(handler);
export const config = { path: "/api/me" };
