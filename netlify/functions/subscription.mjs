import { withLambda } from "@netlify/aws-lambda-compat";
import handler from "../../api/subscription.js";

export default withLambda(handler);
export const config = { path: "/api/subscription" };
