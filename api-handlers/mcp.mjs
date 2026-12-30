import crypto from "node:crypto";
import api from "../lib/api.js";
import { createGeminiDraftResearch } from "./admin/gemini-drafts.mjs";

const { json, parseJsonBody } = api;

function authorized(req) {
  const configured = String(process.env.CHATGPT_NEWS_MCP_TOKEN || "");
  const header = String(req.headers.authorization || "");
  const supplied = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!configured || !supplied) return false;
  const expectedBuffer = Buffer.from(configured, "utf8");
  const suppliedBuffer = Buffer.from(supplied, "utf8");
  return expectedBuffer.length === suppliedBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function serviceConfiguration() {
  const url = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  if (!url || !key || !ownerEmail) {
    throw new Error("Private newsroom service configuration is incomplete.");
  }
  return { url, key, ownerEmail };
}

async function resolveOwnerUser() {
  const { url, key, ownerEmail } = serviceConfiguration();
  const response = await fetch(url + "/auth/v1/admin/users?page=1&per_page=1000", {
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("Could not resolve the configured newsroom owner.");
  const payload = await response.json();
  const users = Array.isArray(payload) ? payload : payload?.users;
  if (!Array.isArray(users)) throw new Error("The authentication service returned an invalid user list.");
  const user = users.find(item => String(item?.email || "").trim().toLowerCase() === ownerEmail);
  if (!user?.id) throw new Error("The configured newsroom owner account was not found.");
  return { id: user.id, email: ownerEmail };
}

function rpcResult(id, result) {
  return {
    jsonrpc: "2.0",
    id,
    result
  };
}

function rpcError(id, code, message) {
  return {
    jsonrpc: "2.0",
    id,
    error: { code, message }
  };
}

function toolDefinitions() {
  return [
    {
      name: "generate_news_drafts",
      title: "Generate verified TopStoryDesk news drafts",
      description: "Use Gemini with Google Search grounding to research exactly 25 candidate stories for a date range of up to 31 days, independently verify original publisher pages and publication dates, reject duplicates, and save only unpublished drafts. Never publishes stories.",
      inputSchema: {
        type: "object",
        properties: {
          from: {
            type: "string",
            description: "Inclusive start date in YYYY-MM-DD format."
          },
          to: {
            type: "string",
            description: "Inclusive end date in YYYY-MM-DD format."
          }
        },
        required: ["from", "to"],
        additionalProperties: false
      }
    }
  ];
}

async function handleToolCall(params) {
  if (params?.name !== "generate_news_drafts") {
    throw new Error("Unknown newsroom tool.");
  }
  const args = params.arguments || {};
  const user = await resolveOwnerUser();
  return createGeminiDraftResearch({
    from: String(args.from || ""),
    to: String(args.to || ""),
    user,
    authHeader: "Bearer " + serviceConfiguration().key
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, { error: "Method not allowed." }, 405);
  }

  if (!authorized(req)) {
    return json(res, { error: "Unauthorized." }, 401);
  }

  let body;
  try {
    body = await parseJsonBody(req);
  } catch {
    return json(res, rpcError(null, -32700, "Invalid JSON request."), 400);
  }

  if (!body || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return json(res, rpcError(body?.id ?? null, -32600, "Invalid JSON-RPC request."), 400);
  }

  if (body.method === "notifications/initialized" || body.method === "notifications/cancelled") {
    res.statusCode = 202;
    return res.end();
  }

  if (body.method === "initialize") {
    const requestedVersion = String(body.params?.protocolVersion || "");
    const supportedVersions = ["2025-03-26", "2025-06-18"];
    const protocolVersion = supportedVersions.includes(requestedVersion) ? requestedVersion : "2025-03-26";
    res.setHeader("MCP-Protocol-Version", protocolVersion);
    return json(res, rpcResult(body.id, {
      protocolVersion,
      capabilities: { tools: {} },
      serverInfo: {
        name: "topstorydesk-private-newsroom",
        version: "1.0.0"
      },
      instructions: "This private tool researches historical news for TopStoryDesk. It saves verified stories as unpublished drafts only and never publishes them."
    }));
  }

  if (body.method === "ping") {
    return json(res, rpcResult(body.id, {}));
  }

  if (body.method === "tools/list") {
    return json(res, rpcResult(body.id, { tools: toolDefinitions() }));
  }

  if (body.method === "tools/call") {
    try {
      const result = await handleToolCall(body.params || {});
      return json(res, rpcResult(body.id, {
        content: [{ type: "text", text: JSON.stringify(result) }],
        isError: false
      }));
    } catch (error) {
      const message = String(error?.message || "Newsroom research failed.").slice(0, 260);
      console.error("[TopStoryDesk private MCP] " + message);
      return json(res, rpcResult(body.id, {
        content: [{ type: "text", text: message }],
        isError: true
      }));
    }
  }

  return json(res, rpcError(body.id ?? null, -32601, "Method not found."), 404);
}

export const config = { maxDuration: 300 };
