import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { handleRequest, routePath, validProof, validProofPath } from "../supabase/functions/api/index.ts";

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
  globalThis.Deno = { env: { get: (name) => name === "FRONTEND_ORIGINS" ? "https://topstorydesk.tech" : undefined } };
  const result = await handleRequest(new Request("https://example.test/functions/v1/api/news", {
    method: "OPTIONS",
    headers: { Origin: "https://topstorydesk.tech" },
  }));
  assert.equal(result.status, 204);
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), "https://topstorydesk.tech");
  assert.match(result.headers.get("Access-Control-Allow-Headers"), /apikey/);
});

test("rejects unrecognized API routes", async () => {
  const result = await handleRequest(new Request("https://example.test/functions/v1/api/unknown"));
  assert.equal(result.status, 404);
  assert.deepEqual(await result.json(), { error: "Not found." });
});

test("rewrites legacy browser API calls and attaches the Supabase publishable key", async () => {
  let calledUrl;
  let calledHeaders;
  const window = {
    fetch: async (url, init) => {
      calledUrl = url;
      calledHeaders = new Headers(init.headers);
      return new Response(null);
    },
  };
  vm.runInNewContext(await readFile(new URL("../config.js", import.meta.url), "utf8"), {
    window, Headers, Request,
  });
  window.PNW_CONFIG.API_URL = "https://project.supabase.co/functions/v1/api";
  await window.fetch("/api/news?lang=en", { headers: { authorization: "session-test-token" } });
  assert.equal(calledUrl, "https://project.supabase.co/functions/v1/api/news?lang=en");
  assert.equal(calledHeaders.get("apikey"), window.PNW_CONFIG.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(calledHeaders.get("authorization"), "session-test-token");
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
