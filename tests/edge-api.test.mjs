import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { handleRequest, routePath, validProof, validProofPath } from "../supabase/functions/api/index.ts";

const require = createRequire(import.meta.url);
const { supabaseFetch } = require("../lib/api.js");

test("routes all legacy API paths through the Edge Function", () => {
  const paths = [
    "/news", "/news-image", "/me", "/subscription", "/payments",
    "/admin/news", "/admin/payments", "/admin/payment", "/admin/subscriptions",
  ];
  for (const path of paths) {
    assert.equal(routePath(new URL(`https://example.test/functions/v1/api${path}`)), path);
    assert.equal(routePath(new URL(`https://example.test/api${path}`)), path);
  }
});

test("validates payment-proof MIME type, signature, and size", () => {
  assert.equal(validProof({ name: "proof", type: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff]) }), true);
  assert.equal(validProof({ name: "proof", type: "image/jpeg", bytes: new Uint8Array([0, 0, 0]) }), false);
  assert.equal(validProof({ name: "proof", type: "image/png", bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }), true);
  assert.equal(validProof({ name: "proof", type: "text/html", bytes: new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c]) }), false);
  assert.equal(validProof({ name: "proof", type: "application/pdf", bytes: new Uint8Array(5 * 1024 * 1024 + 1) }), false);
});

test("restricts proof viewing to the user's own generated object path", () => {
  assert.equal(validProofPath("user-1/00000000-0000-4000-8000-000000000001.pdf", "user-1"), true);
  assert.equal(validProofPath("user-2/00000000-0000-4000-8000-000000000001.pdf", "user-1"), false);
  assert.equal(validProofPath("user-1/../private.pdf", "user-1"), false);
  assert.equal(validProofPath("user-1/folder/00000000-0000-4000-8000-000000000001.pdf", "user-1"), false);
});

test("handles preflight for the configured Pages origin", async () => {
  const previousDeno = globalThis.Deno;
  globalThis.Deno = {
    env: { get: (name) => name === "FRONTEND_ORIGINS"
      ? "https://muzamil275.github.io,https://topstorydesk.tech,https://topstorydesk.vercel.app"
      : undefined },
  };
  try {
    for (const origin of [
      "https://muzamil275.github.io",
      "https://topstorydesk.tech",
      "https://topstorydesk.vercel.app",
    ]) {
      const result = await handleRequest(new Request("https://example.test/functions/v1/api/news", {
        method: "OPTIONS",
        headers: { Origin: origin },
      }));
      assert.equal(result.status, 204);
      assert.equal(result.headers.get("Access-Control-Allow-Origin"), origin);
      assert.match(result.headers.get("Access-Control-Allow-Headers"), /apikey/);
    }
    const denied = await handleRequest(new Request("https://example.test/functions/v1/api/news", {
      method: "OPTIONS",
      headers: { Origin: "https://untrusted.example" },
    }));
    assert.equal(denied.headers.has("Access-Control-Allow-Origin"), false);
  } finally {
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("rejects unrecognized API routes", async () => {
  const previousDeno = globalThis.Deno;
  globalThis.Deno = { env: { get: () => undefined } };
  try {
    const result = await handleRequest(new Request("https://example.test/functions/v1/api/unknown"));
    assert.equal(result.status, 404);
    assert.deepEqual(await result.json(), { error: "Not found." });
  } finally {
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("rewrites legacy browser API calls and attaches the Supabase publishable key", async () => {
  let calledUrl;
  let calledHeaders;
  const window = {
    location: { href: "https://topstorydesk.tech/" },
    fetch: async (url, init) => {
      calledUrl = url instanceof Request ? url.url : url;
      calledHeaders = new Headers(init?.headers || (url instanceof Request ? url.headers : undefined));
      return new Response(null);
    },
  };
  vm.runInNewContext(await readFile(new URL("../config.js", import.meta.url), "utf8"), {
    window, Headers, Request, URL,
  });
  window.PNW_CONFIG.API_URL = "https://project.supabase.co/functions/v1/api";
  await window.fetch("/api/news?lang=en", { headers: { authorization: "session-test-token" } });
  assert.equal(calledUrl, "https://project.supabase.co/functions/v1/api/news?lang=en");
  assert.equal(calledHeaders.get("apikey"), window.PNW_CONFIG.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(calledHeaders.get("authorization"), "session-test-token");
});

test("rewrites absolute same-origin API Requests while preserving method, body, and caller headers", async () => {
  let calledRequest;
  const window = {
    location: { href: "https://topstorydesk.tech/" },
    fetch: async (request) => {
      calledRequest = request;
      return new Response(null);
    },
  };
  vm.runInNewContext(await readFile(new URL("../config.js", import.meta.url), "utf8"), {
    window, Headers, Request, URL,
  });
  window.PNW_CONFIG.API_URL = "https://project.supabase.co/functions/v1/api";
  const original = new Request("https://topstorydesk.tech/api/payments", {
    method: "POST",
    headers: { "content-type": "text/plain", "x-test": "original" },
    body: "payment-proof",
  });
  await window.fetch(original, { headers: { "x-test": "overridden" } });
  assert.equal(calledRequest.url, "https://project.supabase.co/functions/v1/api/payments");
  assert.equal(calledRequest.method, "POST");
  assert.equal(calledRequest.headers.get("apikey"), window.PNW_CONFIG.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(calledRequest.headers.get("x-test"), "overridden");
  assert.equal(await calledRequest.text(), "payment-proof");
});

test("keeps Vercel API requests on the anon key without treating it as a bearer token", async () => {
  const previousFetch = globalThis.fetch;
  const previousEnv = {
    url: process.env.SUPABASE_URL,
    publishable: process.env.SUPABASE_PUBLISHABLE_KEY,
    owner: process.env.OWNER_EMAIL,
  };
  let captured;
  process.env.SUPABASE_URL = "https://project.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  process.env.OWNER_EMAIL = "owner@example.test";
  globalThis.fetch = async (_url, init) => {
    captured = new Headers(init.headers);
    return new Response("[]");
  };
  try {
    await supabaseFetch("news_posts");
    assert.equal(captured.get("apikey"), "test-publishable-key");
    assert.equal(captured.has("authorization"), false);
    await supabaseFetch("news_posts", { authHeader: "******" });
    assert.equal(captured.get("authorization"), "******");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousEnv.url === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousEnv.url;
    if (previousEnv.publishable === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
    else process.env.SUPABASE_PUBLISHABLE_KEY = previousEnv.publishable;
    if (previousEnv.owner === undefined) delete process.env.OWNER_EMAIL;
    else process.env.OWNER_EMAIL = previousEnv.owner;
  }
});

test("serves a public news edition through Supabase REST without changing RLS context", async () => {
  const nativeFetch = globalThis.fetch;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input, init) => {
    assert.match(String(input), /\/rest\/v1\/news_posts\?/);
    const headers = new Headers(init.headers);
    assert.equal(headers.get("apikey"), "test-publishable-key");
    assert.equal(headers.has("authorization"), false);
    return new Response(JSON.stringify([{
      id: 1, title_en: "Test", title_ur: "ٹیسٹ", image_url: "/api/news-image?id=1",
    }]), { headers: { "content-type": "application/json" } });
  };
  try {
    const result = await handleRequest(new Request(
      `https://example.test/functions/v1/api/news?date=${today}&includeDates=0`,
    ));
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.equal(data.posts.length, 1);
    assert.equal(data.posts[0].image_url, null);
    assert.equal(data.date, today);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("forwards the authenticated user's bearer token to Auth and RLS-protected REST", async () => {
  const nativeFetch = globalThis.fetch;
  const session = "Bearer " + "test-session-token";
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init.headers);
    assert.equal(headers.get("apikey"), "test-publishable-key");
    assert.equal(headers.get("authorization"), session);
    if (url.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "reader-1", email: "reader@example.test" }));
    }
    if (url.includes("/rest/v1/subscriptions?")) return new Response("[]");
    if (url.includes("/rest/v1/payments?")) return new Response("[]");
    throw new Error("Unexpected Supabase request.");
  };
  try {
    const result = await handleRequest(new Request("https://example.test/functions/v1/api/me", {
      headers: { authorization: session },
    }));
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.equal(data.user.id, "reader-1");
    assert.equal(data.user.isOwner, false);
  } finally {
    globalThis.fetch = nativeFetch;
  }
});

test("treats an empty news date as omitted and resolves the latest complete edition", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  const requestedUrls = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    requestedUrls.push(url);
    if (url.pathname.endsWith("/rpc/get_latest_complete_news_date")) {
      return new Response(JSON.stringify([{ published_on: "2026-12-01" }]));
    }
    if (url.pathname.endsWith("/rest/v1/news_posts")) {
      assert.equal(url.searchParams.get("published_on"), "eq.2026-12-01");
      return new Response(JSON.stringify([{ id: 2, title_en: "Latest", title_ur: "تازہ" }]));
    }
    throw new Error(`Unexpected request: ${init?.method || "GET"} ${url}`);
  };
  try {
    const response = await handleRequest(new Request(
      "https://example.test/functions/v1/api/news?date=&includeDates=0",
    ));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).date, "2026-12-01");
    assert.equal(requestedUrls.length, 3);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("renders a generated SVG news image with escaped post text", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input) => {
    assert.match(String(input), /\/rest\/v1\/news_posts\?/);
    return new Response(JSON.stringify([{
      id: 7,
      title_en: "Finance <script>alert(1)</script>",
      title_ur: "مالیات",
      image_url: null,
    }]));
  };
  try {
    const response = await handleRequest(new Request(
      "https://example.test/functions/v1/api/news-image?id=7",
    ));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /image\/svg\+xml/);
    const svg = await response.text();
    assert.match(svg, /Finance &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(svg, /<script>/i);
    assert.match(svg, /TOPSTORYDESK/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("blocks ordinary users from every owner-only administration route", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  const token = ["Bearer", "test-session-token"].join(" ");
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input, init) => {
    assert.equal(new Headers(init.headers).get("authorization"), token);
    assert.match(String(input), /\/auth\/v1\/user$/);
    return new Response(JSON.stringify({ id: "reader-1", email: "reader@example.test" }));
  };
  try {
    for (const path of [
      "/admin/news",
      "/admin/payments",
      "/admin/payment?id=1",
      "/admin/subscriptions",
    ]) {
      const response = await handleRequest(new Request(`https://example.test/functions/v1/api${path}`, {
        headers: { authorization: token },
      }));
      assert.equal(response.status, 403, path);
    }
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("serves a pending proof privately through an owner-authenticated request", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  const token = ["Bearer", "owner-session-token"].join(" ");
  const proofPath = "payer-1/00000000-0000-4000-8000-000000000001.pdf";
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("apikey"), "test-publishable-key");
    assert.equal(headers.get("authorization"), token);
    if (url.pathname.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "owner-1", email: "owner@example.test" }));
    }
    if (url.pathname.endsWith("/rest/v1/payments")) {
      return new Response(JSON.stringify([{ proof_path: proofPath, user_id: "payer-1" }]));
    }
    if (url.pathname.endsWith(`/storage/v1/object/payment-proofs/${proofPath}`)) {
      return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), {
        headers: { "content-type": "application/pdf" },
      });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const response = await handleRequest(new Request(
      "https://example.test/functions/v1/api/admin/payment?id=7",
      { headers: { authorization: token } },
    ));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/pdf");
    assert.equal(response.headers.get("content-disposition"), "inline");
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("approves a pending payment as the owner and creates Premium access", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  const token = ["Bearer", "owner-session-token"].join(" ");
  const requests = [];
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method || "GET";
    const headers = new Headers(init.headers);
    assert.equal(headers.get("apikey"), "test-publishable-key");
    assert.equal(headers.get("authorization"), token);
    requests.push({ path: url.pathname, method, query: url.search, body: init.body });
    if (url.pathname.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "owner-1", email: "owner@example.test" }));
    }
    if (url.pathname.endsWith("/rest/v1/payments") && method === "GET" &&
      url.searchParams.get("id") === "eq.7") {
      return new Response(JSON.stringify([{ id: 7, user_id: "payer-1", status: "pending" }]));
    }
    if (url.pathname.endsWith("/rest/v1/subscriptions") && method === "GET") return new Response("[]");
    if (url.pathname.endsWith("/rest/v1/payments") && method === "GET") return new Response("[]");
    if (url.pathname.endsWith("/rest/v1/subscriptions") && method === "POST") {
      assert.equal(JSON.parse(init.body).user_id, "payer-1");
      return new Response(null, { status: 201 });
    }
    if (url.pathname.endsWith("/rest/v1/payments") && method === "PATCH") {
      assert.equal(JSON.parse(init.body).status, "approved");
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  try {
    const response = await handleRequest(new Request(
      "https://example.test/functions/v1/api/admin/payment?id=7",
      {
        method: "PATCH",
        headers: { authorization: token, "content-type": "application/json" },
        body: JSON.stringify({ action: "approve" }),
      },
    ));
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.status, "approved");
    assert.equal(result.subscription.months, 2);
    assert.equal(requests.filter(({ method }) => method === "POST").length, 1);
    assert.equal(requests.filter(({ method }) => method === "PATCH").length, 1);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("deletes an uploaded proof when payment persistence throws", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  const token = ["Bearer", "test-session-token"].join(" ");
  let uploadedPath;
  let cleanupCount = 0;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method || "GET";
    if (url.pathname.endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "payer-1", email: "payer@example.test" }));
    }
    if (url.pathname.startsWith("/rest/v1/subscriptions")) return new Response("[]");
    if (url.pathname.endsWith("/rest/v1/payments") && method === "GET") return new Response("[]");
    if (url.pathname.includes("/storage/v1/object/payment-proofs/") && method === "POST") {
      uploadedPath = url.pathname;
      return new Response("{}", { status: 200 });
    }
    if (url.pathname.includes("/storage/v1/object/payment-proofs/") && method === "DELETE") {
      cleanupCount += 1;
      assert.equal(url.pathname, uploadedPath);
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith("/rest/v1/payments") && method === "POST") {
      throw new Error("mock persistence failure");
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  try {
    const form = new FormData();
    form.set("method", "easypaisa");
    form.set("transactionId", "txn-cleanup-test");
    form.append("proof", new Blob([new Uint8Array([0xff, 0xd8, 0xff])], {
      type: "image/jpeg",
    }), "proof.jpg");
    const response = await handleRequest(new Request(
      "https://example.test/functions/v1/api/payments",
      {
        method: "POST",
        headers: { authorization: token, "x-forwarded-for": "192.0.2.117" },
        body: form,
      },
    ));
    assert.equal(response.status, 503);
    assert.equal(cleanupCount, 1);
    assert.ok(uploadedPath);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("caps multipart upload bodies even when Content-Length is absent", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  const token = ["Bearer", "test-session-token"].join(" ");
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "payer-2", email: "payer@example.test" }));
    }
    throw new Error("Oversized upload must be rejected before database or storage access.");
  };
  try {
    const form = new FormData();
    form.set("transactionId", "txn-large-test");
    form.append("proof", new Blob([
      new Uint8Array(5 * 1024 * 1024 + 64 * 1024 + 1),
    ], { type: "image/jpeg" }), "large.jpg");
    const response = await handleRequest(new Request(
      "https://example.test/functions/v1/api/payments",
      {
        method: "POST",
        headers: { authorization: token, "x-forwarded-for": "192.0.2.118" },
        body: form,
      },
    ));
    assert.equal(response.status, 422);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("rejects malformed multipart uploads without reaching Storage or REST", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  const token = ["Bearer", "test-session-token"].join(" ");
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: "https://project.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      OWNER_EMAIL: "owner@example.test",
    })[name] },
  };
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({ id: "payer-3", email: "payer@example.test" }));
    }
    throw new Error("Malformed upload must be rejected before database or storage access.");
  };
  try {
    const response = await handleRequest(new Request(
      "https://example.test/functions/v1/api/payments",
      {
        method: "POST",
        headers: {
          authorization: token,
          "content-type": "multipart/form-data; boundary=invalid",
          "x-forwarded-for": "192.0.2.119",
        },
        body: "not a multipart body",
      },
    ));
    assert.equal(response.status, 422);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});
