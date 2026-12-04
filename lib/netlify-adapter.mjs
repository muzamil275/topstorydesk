import { Buffer } from "node:buffer";

/**
 * Adapt the repository's existing Node/Vercel-style (req, res) API handlers
 * to Netlify's modern Request -> Response function interface.
 */
export function adaptNodeHandler(handler) {
  return async (request, context) => {
    const url = new URL(request.url);
    const requestHeaders = Object.fromEntries(request.headers.entries());
    const contentType = request.headers.get("content-type") || "";
    let parsedBody;
    if (contentType.includes("application/json")) {
      try {
        parsedBody = await request.clone().json();
      } catch {
        parsedBody = {};
      }
    }

    const req = {
      method: request.method,
      headers: requestHeaders,
      query: Object.fromEntries(url.searchParams.entries()),
      body: parsedBody,
      socket: { remoteAddress: context?.ip || "unknown" },
      async *[Symbol.asyncIterator]() {
        const bytes = Buffer.from(await request.arrayBuffer());
        if (bytes.length) yield bytes;
      },
    };

    let statusCode = 200;
    const responseHeaders = new Headers();
    let responseBody = null;
    const res = {
      get statusCode() { return statusCode; },
      set statusCode(value) { statusCode = Number(value) || 200; },
      setHeader(name, value) { responseHeaders.set(name, String(value)); },
      status(value) { statusCode = Number(value) || 200; return this; },
      json(value) {
        if (!responseHeaders.has("content-type")) {
          responseHeaders.set("content-type", "application/json; charset=utf-8");
        }
        responseBody = JSON.stringify(value);
        return this;
      },
      send(value) {
        responseBody = value == null ? null : (typeof value === "string" || value instanceof Uint8Array ? value : JSON.stringify(value));
        return this;
      },
      end(value) {
        if (value !== undefined && value !== null) {
          responseBody = typeof value === "string" || value instanceof Uint8Array ? value : String(value);
        }
        return this;
      },
    };

    await handler(req, res);
    const noBody = statusCode === 204 || statusCode === 304 || request.method === "HEAD";
    return new Response(noBody ? null : responseBody, {
      status: statusCode,
      headers: responseHeaders,
    });
  };
}
