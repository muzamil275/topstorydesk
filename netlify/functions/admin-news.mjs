import { withLambda } from "@netlify/aws-lambda-compat";
import handler from "../../api/admin/news.js";

export default withLambda(handler);
export const config = { path: "/api/admin/news" };
