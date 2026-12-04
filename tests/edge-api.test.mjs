import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { handleRequest, routePath, validProof, validProofPath } from "../supabase/functions/api/index.ts";

const require = createRequire(import.meta.url);
const { supabaseFetch } = require("../lib/api.js");
const TEST_URL = "https://project.supabase.co";
const TEST_KEY = "test-publishable-key";
const USER_TOKEN = "Bearer " + "unit-test-session";
const OWNER_EMAIL = "owner@example.test";
globalThis.Deno ??= { env: { get: () => undefined } };

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

async function withSupabaseMock(user, handler, run) {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: TEST_URL,
      SUPABASE_PUBLISHABLE_KEY: TEST_KEY,
      OWNER_EMAIL,
    })[name] },
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    assert.equal(headers.get("apikey"), TEST_KEY);
    if (url.pathname === "/auth/v1/user") {
      assert.equal(headers.get("authorization"), USER_TOKEN);
      return jsonResponse(user);
    }
    return handler(url, init, headers);
  };
  try {
    return await run();
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
}

function apiRequest(path, init = {}) {
  return new Request(`https://example.test/functions/v1/api${path}`, init);
}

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
  const result = await handleRequest(new Request("https://example.test/functions/v1/api/unknown"));
  assert.equal(result.status, 404);
  assert.deepEqual(await result.json(), { error: "Not found." });
});

test("rewrites relative and absolute API requests while preserving Request options", async () => {
  const calls = [];
  const window = {
    location: { href: "https://site.test/" },
    fetch: async (request) => {
      calls.push(request);
      return new Response(null);
    },
  };
  vm.runInNewContext(await readFile(new URL("../config.js", import.meta.url), "utf8"), {
    window, Headers, Request, URL,
  });
  assert.equal(window.PNW_CONFIG.API_URL, "/api");
  window.PNW_CONFIG.API_URL = "https://project.supabase.co/functions/v1/api";
  await window.fetch("/api/news?lang=en", { headers: { authorization: USER_TOKEN } });
  assert.equal(calls[0].url, "https://project.supabase.co/functions/v1/api/news?lang=en");
  assert.equal(calls[0].headers.get("apikey"), window.PNW_CONFIG.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(calls[0].headers.get("authorization"), USER_TOKEN);
  assert.notEqual(calls[0].headers.get("authorization"), window.PNW_CONFIG.SUPABASE_PUBLISHABLE_KEY);

  const request = new Request("https://site.test/api/payments?flow=upload", {
    method: "POST",
    headers: { authorization: USER_TOKEN, "content-type": "text/plain", "x-request-header": "kept" },
    body: "request-body",
    credentials: "include",
    cache: "no-store",
    redirect: "manual",
  });
  await window.fetch(request, { headers: { "x-init-header": "merged" } });
  assert.equal(calls[1].url, "https://project.supabase.co/functions/v1/api/payments?flow=upload");
  assert.equal(calls[1].method, "POST");
  assert.equal(await calls[1].text(), "request-body");
  assert.equal(calls[1].headers.get("content-type"), "text/plain");
  assert.equal(calls[1].headers.get("x-request-header"), "kept");
  assert.equal(calls[1].headers.get("x-init-header"), "merged");
  assert.equal(calls[1].headers.get("authorization"), USER_TOKEN);
  assert.equal(calls[1].headers.get("apikey"), window.PNW_CONFIG.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(calls[1].credentials, "include");
  assert.equal(calls[1].cache, "no-store");
  assert.equal(calls[1].redirect, "manual");
});

test("passes non-API fetch calls through unchanged", async () => {
  let receivedInput;
  let receivedInit;
  const window = {
    location: { href: "https://site.test/" },
    fetch: async (input, init) => {
      receivedInput = input;
      receivedInit = init;
      return new Response(null);
    },
  };
  vm.runInNewContext(await readFile(new URL("../config.js", import.meta.url), "utf8"), {
    window, Headers, Request, URL,
  });
  window.PNW_CONFIG.API_URL = "https://project.supabase.co/functions/v1/api";
  const init = { cache: "no-store" };
  await window.fetch("/assets/logo.svg", init);
  assert.equal(receivedInput, "/assets/logo.svg");
  assert.equal(receivedInit, init);
});

test("service-worker app-shell assets exist in the Pages source tree", async () => {
  const serviceWorker = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const appShell = serviceWorker.match(/const APP_SHELL=(\[[^;]+\]);/)?.[1];
  assert.ok(appShell, "expected the service worker to declare its app shell");
  const paths = [...appShell.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.ok(paths.length > 0);
  for (const path of paths) {
    const pathname = new URL(path, "https://pages.example").pathname;
    const sourcePath = pathname === "/" ? "index.html" : pathname.slice(1);
    await assert.doesNotReject(
      readFile(new URL(`../${sourcePath}`, import.meta.url)),
      `${path} must exist in the Pages source tree`,
    );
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

test("sends the publishable key only as apikey for anonymous Vercel REST calls", async () => {
  const previousFetch = globalThis.fetch;
  const previous = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    OWNER_EMAIL: process.env.OWNER_EMAIL,
  };
  let capturedHeaders;
  process.env.SUPABASE_URL = TEST_URL;
  process.env.SUPABASE_PUBLISHABLE_KEY = TEST_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  process.env.OWNER_EMAIL = OWNER_EMAIL;
  globalThis.fetch = async (input, init) => {
    capturedHeaders = new Headers(init.headers);
    assert.equal(String(input), `${TEST_URL}/rest/v1/news_posts`);
    return new Response("[]");
  };
  try {
    await supabaseFetch("news_posts");
    assert.equal(capturedHeaders.get("apikey"), TEST_KEY);
    assert.equal(capturedHeaders.has("authorization"), false);

    await supabaseFetch("news_posts", { authHeader: USER_TOKEN });
    assert.equal(capturedHeaders.get("apikey"), TEST_KEY);
    assert.equal(capturedHeaders.get("authorization"), USER_TOKEN);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("keeps every admin endpoint owner-only", async () => {
  const nativeFetch = globalThis.fetch;
  const originalDeno = globalThis.Deno;
  let restCalls = 0;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: TEST_URL,
      SUPABASE_PUBLISHABLE_KEY: TEST_KEY,
      OWNER_EMAIL,
    })[name] },
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    assert.equal(headers.get("apikey"), TEST_KEY);
    assert.equal(headers.get("authorization"), USER_TOKEN);
    if (url.pathname === "/auth/v1/user") return jsonResponse({ id: "reader-1", email: "reader@example.test" });
    restCalls += 1;
    throw new Error("An ordinary user reached an admin data route.");
  };
  try {
    const requests = [
      apiRequest("/admin/news"),
      apiRequest("/admin/news", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
      apiRequest("/admin/payments"),
      apiRequest("/admin/payment?id=1"),
      apiRequest("/admin/payment?id=1", { method: "PATCH", headers: { "content-type": "application/json" }, body: '{"action":"approve"}' }),
      apiRequest("/admin/subscriptions"),
      apiRequest("/admin/subscriptions?id=1", { method: "PATCH", headers: { "content-type": "application/json" }, body: '{"action":"extend"}' }),
    ].map((request) => new Request(request, { headers: { authorization: USER_TOKEN } }));
    for (const request of requests) {
      const result = await handleRequest(request);
      assert.equal(result.status, 403);
      assert.deepEqual(await result.json(), { error: "Owner access required." });
    }
    assert.equal(restCalls, 0);
  } finally {
    globalThis.fetch = nativeFetch;
    if (originalDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = originalDeno;
  }
});

test("treats an empty news date like an omitted date and supports date-only archive queries", async () => {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const yesterdayDate = new Date(`${today}T00:00:00Z`);
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
  const yesterday = yesterdayDate.toISOString().slice(0, 10);
  const archiveRows = Array.from({ length: 5 }, (_, index) => ({
    id: index + 1, title_en: `Story ${index + 1}`, title_ur: "خبر", daily_rank: index + 1,
  }));
  await withSupabaseMock(null, async (url) => {
    if (url.pathname.endsWith("/rpc/get_latest_complete_news_date")) {
      return jsonResponse([{ published_on: yesterday }]);
    }
    if (url.pathname.endsWith("/rest/v1/news_posts")) {
      assert.match(url.search, new RegExp(`published_on=eq.${yesterday}`));
      return jsonResponse(archiveRows);
    }
    if (url.pathname.endsWith("/rpc/get_available_news_dates")) {
      return jsonResponse([{ published_on: today }, { published_on: yesterday }]);
    }
    throw new Error(`Unexpected request: ${url}`);
  }, async () => {
    const fallback = await handleRequest(apiRequest("/news?date=&includeDates=0&lang=ur"));
    assert.equal(fallback.status, 200);
    const data = await fallback.json();
    assert.equal(data.date, yesterday);
    assert.equal(data.requestedDate, today);
    assert.equal(data.isLatestAvailable, true);
    assert.equal(data.language, "ur");
    assert.equal(data.posts.length, 5);
    assert.deepEqual(data.availableDates, []);

    const archived = await handleRequest(apiRequest(`/news?date=${yesterday}&includeDates=0`));
    const archiveData = await archived.json();
    assert.equal(archiveData.date, yesterday);
    assert.equal(archiveData.requestedDate, yesterday);
    assert.equal(archiveData.isLatestAvailable, false);

    const invalidDate = await handleRequest(apiRequest("/news?date=2026-02-30"));
    assert.equal(invalidDate.status, 400);

    const datesOnly = await handleRequest(apiRequest("/news?datesOnly=1&includeDates=0&lang=ur"));
    assert.equal(datesOnly.status, 200);
    const dates = await datesOnly.json();
    assert.deepEqual(dates.availableDates, [today, yesterday]);
    assert.equal(dates.language, "ur");
    assert.deepEqual(dates.posts, []);
  });
});

test("returns a safely escaped, raster-friendly generated news image", async () => {
  await withSupabaseMock(null, async (url, init, headers) => {
    assert.equal(headers.has("authorization"), false);
    assert.equal(init.method || "GET", "GET");
    assert.ok(url.pathname.endsWith("/rest/v1/news_posts"));
    return jsonResponse([{
      id: 8, title_en: 'Cricket <script>alert("x")</script>', category: "Sports",
      daily_rank: 1, published_on: "2026-12-03",
    }]);
  }, async () => {
    const result = await handleRequest(apiRequest("/news-image?id=8"));
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("content-type"), "image/svg+xml; charset=utf-8");
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal(result.headers.get("x-content-type-options"), "nosniff");
    const svg = await result.text();
    assert.match(svg, /TOPSTORYDESK • SPORTS/);
    assert.match(svg, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
    assert.doesNotMatch(svg, /foreignObject|<script>/i);
  });
});

test("serves the 24-hour and seven-day popular-news windows with their expected shapes", async () => {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const yesterdayDate = new Date(`${today}T00:00:00Z`);
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
  const yesterday = yesterdayDate.toISOString().slice(0, 10);
  const rows = [
    { trend_date: today, country: "PK", google_query: "TopStory News", daily_rank: 1, title_en: "Latest", updated_at: "2026-12-03T10:00:00Z" },
    { trend_date: yesterday, country: "IN", google_query: "TopStory News", daily_rank: 2, title_en: "Earlier", approx_traffic: "1K" },
  ];
  await withSupabaseMock(null, async (url, init, headers) => {
    assert.equal(headers.has("authorization"), false);
    assert.equal(init.method || "GET", "GET");
    if (url.pathname.endsWith("/rest/v1/popular_news")) return jsonResponse(rows);
    throw new Error(`Unexpected request: ${url}`);
  }, async () => {
    const latest = await handleRequest(apiRequest("/news?popular=1&window=24h"));
    const latestData = await latest.json();
    assert.equal(latestData.window, "24h");
    assert.equal(latestData.stories.length, 1);
    assert.deepEqual(latestData.stories[0].countries, ["PK"]);
    assert.equal(latestData.range_start, today);

    const weekly = await handleRequest(apiRequest("/news?popular=1&window=7d"));
    const weeklyData = await weekly.json();
    assert.equal(weeklyData.window, "7d");
    assert.equal(weeklyData.stories.length, 1);
    assert.equal(weeklyData.stories[0].trend_count, 2);
    assert.deepEqual(weeklyData.stories[0].countries, ["PK", "IN"]);
    assert.equal(weeklyData.range_end, today);
  });
});

test("validates payment uploads and removes an uploaded proof if payment persistence throws", async () => {
  const nativeFetch = globalThis.fetch;
  const originalDeno = globalThis.Deno;
  let fetchCalls = 0;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: TEST_URL,
      SUPABASE_PUBLISHABLE_KEY: TEST_KEY,
      OWNER_EMAIL,
    })[name] },
  };
  globalThis.fetch = async (input, init = {}) => {
    fetchCalls += 1;
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    assert.equal(headers.get("apikey"), TEST_KEY);
    assert.equal(headers.get("authorization"), USER_TOKEN);
    if (url.pathname === "/auth/v1/user") return jsonResponse({ id: "reader-1", email: "reader@example.test" });
    throw new Error("Invalid upload unexpectedly reached storage or REST.");
  };
  try {
    const invalidForm = new FormData();
    invalidForm.set("method", "easypaisa");
    invalidForm.set("transactionId", "TXN123456");
    invalidForm.append("proof", new Blob(["not an image"], { type: "text/plain" }), "proof.txt");
    const invalid = await handleRequest(apiRequest("/payments", {
      method: "POST",
      headers: { authorization: USER_TOKEN },
      body: invalidForm,
    }));
    assert.equal(invalid.status, 422);
    assert.equal(fetchCalls, 1);
  } finally {
    globalThis.fetch = nativeFetch;
    if (originalDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = originalDeno;
  }

  let uploadedPath = "";
  let removedPath = "";
  await withSupabaseMock({ id: "reader-1", email: "reader@example.test" }, async (url, init, headers) => {
    if (url.pathname.endsWith("/rest/v1/subscriptions")) return jsonResponse([]);
    if (url.pathname.endsWith("/rest/v1/payments") && (init.method || "GET") === "GET") return jsonResponse([]);
    if (url.pathname.includes("/storage/v1/object/payment-proofs/") && init.method === "POST") {
      uploadedPath = url.pathname;
      assert.equal(headers.get("authorization"), USER_TOKEN);
      return new Response(null, { status: 200 });
    }
    if (url.pathname.endsWith("/rest/v1/payments") && init.method === "POST") {
      throw new Error("simulated Supabase insert outage");
    }
    if (url.pathname.includes("/storage/v1/object/payment-proofs/") && init.method === "DELETE") {
      removedPath = url.pathname;
      assert.equal(headers.get("authorization"), USER_TOKEN);
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${url} ${init.method || "GET"}`);
  }, async () => {
    const form = new FormData();
    form.set("method", "ubl");
    form.set("transactionId", "TXN123456");
    form.append("proof", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], {
      type: "image/png",
    }), "proof.png");
    const result = await handleRequest(apiRequest("/payments", {
      method: "POST",
      headers: { authorization: USER_TOKEN },
      body: form,
    }));
    assert.equal(result.status, 503);
    assert.match((await result.json()).error, /proof was not kept/);
    assert.notEqual(uploadedPath, "");
    assert.equal(removedPath, uploadedPath);
  });
});

test("caps multipart upload bodies even when Content-Length is absent", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: TEST_URL,
      SUPABASE_PUBLISHABLE_KEY: TEST_KEY,
      OWNER_EMAIL,
    })[name] },
  };
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/auth/v1/user")) {
      return jsonResponse({ id: "reader-large", email: "reader@example.test" });
    }
    throw new Error("Oversized upload must be rejected before database or storage access.");
  };
  try {
    const request = new Request("https://example.test/functions/v1/api/payments", {
      method: "POST",
      headers: {
        authorization: USER_TOKEN,
        "content-type": "multipart/form-data; boundary=test-boundary",
        "x-forwarded-for": "192.0.2.118",
      },
      body: new Uint8Array(5 * 1024 * 1024 + 64 * 1024 + 1),
    });
    assert.equal(request.headers.has("content-length"), false);
    const result = await handleRequest(request);
    assert.equal(result.status, 422);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("rejects non-multipart payment bodies without reading them", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  let bodyReads = 0;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: TEST_URL,
      SUPABASE_PUBLISHABLE_KEY: TEST_KEY,
      OWNER_EMAIL,
    })[name] },
  };
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/auth/v1/user")) {
      return jsonResponse({ id: "reader-json", email: "reader@example.test" });
    }
    throw new Error("Non-multipart payment body must be rejected before database or storage access.");
  };
  try {
    const body = new ReadableStream({
      pull(controller) {
        bodyReads += 1;
        if (bodyReads === 1) controller.enqueue(new TextEncoder().encode('{"large":"payload"}'));
        else controller.close();
      },
    });
    const request = new Request("https://example.test/functions/v1/api/payments", {
      method: "POST",
      headers: {
        authorization: USER_TOKEN,
        "content-type": "application/json",
        "x-forwarded-for": "192.0.2.120",
      },
      body,
      duplex: "half",
    });
    await new Promise((resolve) => setImmediate(resolve));
    const readsBeforeRequestHandling = bodyReads;
    const result = await handleRequest(request);
    assert.equal(result.status, 422);
    assert.equal(bodyReads, readsBeforeRequestHandling);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("rejects malformed multipart uploads without reaching Storage or REST", async () => {
  const previousFetch = globalThis.fetch;
  const previousDeno = globalThis.Deno;
  globalThis.Deno = {
    env: { get: (name) => ({
      SUPABASE_URL: TEST_URL,
      SUPABASE_PUBLISHABLE_KEY: TEST_KEY,
      OWNER_EMAIL,
    })[name] },
  };
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/auth/v1/user")) {
      return jsonResponse({ id: "reader-malformed", email: "reader@example.test" });
    }
    throw new Error("Malformed upload must be rejected before database or storage access.");
  };
  try {
    const result = await handleRequest(new Request("https://example.test/functions/v1/api/payments", {
      method: "POST",
      headers: {
        authorization: USER_TOKEN,
        "content-type": "multipart/form-data; boundary=invalid",
        "x-forwarded-for": "192.0.2.119",
      },
      body: "not a multipart body",
    }));
    assert.equal(result.status, 422);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
  }
});

test("restricts private payment-proof viewing to an owner and forwards the owner token", async () => {
  const proofPath = "reader-1/00000000-0000-4000-8000-000000000001.pdf";
  let storageCalls = 0;
  await withSupabaseMock({ id: "owner-1", email: OWNER_EMAIL }, async (url, init, headers) => {
    assert.equal(headers.get("authorization"), USER_TOKEN);
    if (url.pathname.endsWith("/rest/v1/payments")) {
      return jsonResponse([{ proof_path: proofPath, user_id: "reader-1" }]);
    }
    if (url.pathname.endsWith(`/storage/v1/object/payment-proofs/${proofPath}`)) {
      storageCalls += 1;
      assert.equal(init.method || "GET", "GET");
      return new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": "application/pdf" },
      });
    }
    throw new Error(`Unexpected request: ${url}`);
  }, async () => {
    const result = await handleRequest(apiRequest("/admin/payment?id=42", {
      headers: { authorization: USER_TOKEN },
    }));
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("content-type"), "application/pdf");
    assert.equal(result.headers.get("content-disposition"), "inline");
    assert.equal(result.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual([...new Uint8Array(await result.arrayBuffer())], [1, 2, 3]);
    assert.equal(storageCalls, 1);
  });
});

test("preserves subscription and owner payment-queue response shapes", async () => {
  const accessEnds = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await withSupabaseMock({ id: "reader-1", email: "reader@example.test" }, async (url) => {
    if (url.pathname.endsWith("/rest/v1/subscriptions")) {
      return jsonResponse([{ id: 5, plan: "premium", status: "active", access_ends_at: accessEnds }]);
    }
    if (url.pathname.endsWith("/rest/v1/payments")) {
      return jsonResponse([{ id: 9, method: "ubl", status: "pending" }]);
    }
    throw new Error(`Unexpected request: ${url}`);
  }, async () => {
    const result = await handleRequest(apiRequest("/subscription", {
      headers: { authorization: USER_TOKEN },
    }));
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.equal(data.owner, false);
    assert.equal(data.subscription.active, true);
    assert.equal(data.payments[0].method, "ubl");
  });

  await withSupabaseMock({ id: "owner-1", email: OWNER_EMAIL }, async (url, init, headers) => {
    assert.equal(headers.get("authorization"), USER_TOKEN);
    assert.equal(init.method || "GET", "GET");
    if (url.pathname.endsWith("/rest/v1/payments")) {
      return jsonResponse([{ id: 9, user_id: "reader-1", status: "pending" }]);
    }
    throw new Error(`Unexpected request: ${url}`);
  }, async () => {
    const result = await handleRequest(apiRequest("/admin/payments", {
      headers: { authorization: USER_TOKEN },
    }));
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), {
      payments: [{ id: 9, user_id: "reader-1", status: "pending" }],
    });
  });
});

test("approves first payments for two months and rejects pending payments", async () => {
  const review = async (action, currentSubscription) => {
    const updates = [];
    await withSupabaseMock({ id: "owner-1", email: OWNER_EMAIL }, async (url, init, headers) => {
      assert.equal(headers.get("authorization"), USER_TOKEN);
      if (url.pathname.endsWith("/rest/v1/payments") && (init.method || "GET") === "GET") {
        if (url.search.includes("id=eq.42")) return jsonResponse([{ id: 42, user_id: "reader-1", status: "pending" }]);
        if (url.search.includes("status=eq.approved")) return jsonResponse([]);
      }
      if (url.pathname.endsWith("/rest/v1/subscriptions") && (init.method || "GET") === "GET") {
        return jsonResponse(currentSubscription ? [currentSubscription] : []);
      }
      if (url.pathname.endsWith("/rest/v1/subscriptions") && init.method === "POST") {
        const body = JSON.parse(init.body);
        updates.push({ table: "subscriptions", body });
        return new Response(null, { status: 201 });
      }
      if (url.pathname.endsWith("/rest/v1/subscriptions") && init.method === "PATCH") {
        updates.push({ table: "subscriptions", body: JSON.parse(init.body) });
        return new Response(null, { status: 204 });
      }
      if (url.pathname.endsWith("/rest/v1/payments") && init.method === "PATCH") {
        updates.push({ table: "payments", body: JSON.parse(init.body) });
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected request: ${url} ${init.method || "GET"}`);
    }, async () => {
      const request = apiRequest("/admin/payment?id=42", {
        method: "PATCH",
        headers: { authorization: USER_TOKEN, "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = await handleRequest(request);
      assert.equal(result.status, 200);
      const data = await result.json();
      assert.equal(data.status, action === "approve" ? "approved" : "rejected");
      if (action === "approve") {
        assert.equal(data.subscription.months, 2);
        assert.equal(updates.find((item) => item.table === "subscriptions").body.status, "active");
      } else {
        assert.equal(updates.find((item) => item.table === "payments").body.status, "rejected");
        assert.equal(updates.find((item) => item.table === "subscriptions").body.status, "expired");
      }
    });
    return updates;
  };

  await review("approve", null);
  await review("reject", { id: 7, status: "pending", access_ends_at: null });
});

test("supports user cancellation and owner subscription extension", async () => {
  const endDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
  await withSupabaseMock({ id: "reader-1", email: "reader@example.test" }, async (url, init, headers) => {
    assert.equal(headers.get("authorization"), USER_TOKEN);
    if (url.pathname.endsWith("/rest/v1/subscriptions") && (init.method || "GET") === "GET") {
      return jsonResponse([{ id: 5, status: "active", access_ends_at: endDate }]);
    }
    if (url.pathname.endsWith("/rest/v1/subscriptions") && init.method === "PATCH") {
      assert.equal(JSON.parse(init.body).status, "cancelled");
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${url}`);
  }, async () => {
    const result = await handleRequest(apiRequest("/subscription", {
      method: "POST",
      headers: { authorization: USER_TOKEN, "content-type": "application/json" },
      body: "{}",
    }));
    assert.equal(result.status, 200);
    assert.equal((await result.json()).status, "cancelled");
  });

  let extendedUntil = "";
  await withSupabaseMock({ id: "owner-1", email: OWNER_EMAIL }, async (url, init, headers) => {
    assert.equal(headers.get("authorization"), USER_TOKEN);
    if (url.pathname.endsWith("/rest/v1/subscriptions") && (init.method || "GET") === "GET") {
      return jsonResponse([{ id: 5, status: "cancelled", access_ends_at: endDate }]);
    }
    if (url.pathname.endsWith("/rest/v1/subscriptions") && init.method === "PATCH") {
      const body = JSON.parse(init.body);
      assert.equal(body.status, "active");
      extendedUntil = body.access_ends_at;
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${url}`);
  }, async () => {
    const result = await handleRequest(apiRequest("/admin/subscriptions?id=5", {
      method: "PATCH",
      headers: { authorization: USER_TOKEN, "content-type": "application/json" },
      body: '{"action":"extend"}',
    }));
    assert.equal(result.status, 200);
    assert.equal((await result.json()).action, "extend");
    assert.ok(new Date(extendedUntil) > new Date(endDate));
  });
});

test("validates and performs owner news create, update, and delete operations", async () => {
  const mutations = [];
  const validFields = {
    category: "World", titleEn: "Headline", titleUr: "سرخی", excerptEn: "English summary",
    excerptUr: "اردو خلاصہ", imageUrl: "https://images.example.test/story.png",
    sourceName: "Source", sourceUrl: "https://publisher.example.test/story", dailyRank: "1",
  };
  await withSupabaseMock({ id: "owner-1", email: OWNER_EMAIL }, async (url, init, headers) => {
    assert.equal(headers.get("authorization"), USER_TOKEN);
    if (!url.pathname.endsWith("/rest/v1/news_posts")) throw new Error(`Unexpected request: ${url}`);
    mutations.push({ method: init.method, body: init.body ? JSON.parse(init.body) : null });
    return new Response(null, { status: init.method === "POST" ? 201 : 204 });
  }, async () => {
    const invalid = await handleRequest(apiRequest("/admin/news", {
      method: "POST",
      headers: { authorization: USER_TOKEN, "content-type": "application/json" },
      body: JSON.stringify({ ...validFields, sourceUrl: "http://publisher.example.test/story" }),
    }));
    assert.equal(invalid.status, 422);
    assert.equal(mutations.length, 0);

    const create = await handleRequest(apiRequest("/admin/news", {
      method: "POST",
      headers: { authorization: USER_TOKEN, "content-type": "application/json" },
      body: JSON.stringify(validFields),
    }));
    assert.equal(create.status, 201);
    assert.equal(mutations[0].body.title_en, validFields.titleEn);
    assert.equal(mutations[0].body.published_by, "owner-1");

    const update = await handleRequest(apiRequest("/admin/news?id=12", {
      method: "PATCH",
      headers: { authorization: USER_TOKEN, "content-type": "application/json" },
      body: JSON.stringify(validFields),
    }));
    assert.equal(update.status, 200);
    assert.equal(mutations[1].method, "PATCH");

    const remove = await handleRequest(apiRequest("/admin/news?id=12", {
      method: "DELETE",
      headers: { authorization: USER_TOKEN },
    }));
    assert.equal(remove.status, 200);
    assert.equal(mutations[2].method, "DELETE");
  });
});
