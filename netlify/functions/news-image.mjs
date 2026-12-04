import { withLambda } from "@netlify/aws-lambda-compat";
import handler from "../../api/news-image.js";

export default withLambda(handler);
export const config = { path: "/api/news-image" };
