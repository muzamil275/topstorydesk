const test = require("node:test");
const assert = require("node:assert/strict");

test("sitemap declares the image namespace and emits bilingual story URLs", async (t) => {
  const previous = { ...process.env };
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  process.env.OWNER_EMAIL = "owner@example.com";
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    assert.match(String(url), /news_posts\?/);
    return new Response(JSON.stringify([{
      id: 123,
      published_on: "2026-12-05",
      updated_at: "2026-12-05T10:00:00Z",
      image_url: "https://images.example/story.jpg"
    }]), { status: 200, headers: { "content-type": "application/json" } });
  };
  t.after(() => {
    global.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  });
  const handler = require("../api/sitemap.js");
  const headers = {};
  const res = {
    statusCode: 200,
    setHeader(name, value) { headers[name.toLowerCase()] = value; },
    end(value) { this.body = value; }
  };
  await handler({ method: "GET" }, res);
  assert.equal(res.statusCode, 200);
  assert.match(headers["content-type"], /application\/xml/);
  assert.match(res.body, /xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1"/);
  assert.match(res.body, /<image:image><image:loc>https:\/\/images\.example\/story\.jpg/);
  assert.match(res.body, /https:\/\/topstorydesk\.tech\/ur\/story\/123/);
  assert.doesNotMatch(res.body, /\\n/);
});

test("subscription cancellation uses the authenticated atomic RPC", async (t) => {
  const previous = { ...process.env };
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
  process.env.OWNER_EMAIL = "owner@example.com";
  process.env.FRONTEND_ORIGIN = "https://topstorydesk.tech";
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/auth/v1/user")) {
      return new Response(JSON.stringify({
        id: "subscriber-1",
        email: "reader@example.com",
        email_confirmed_at: "2026-01-01T00:00:00Z"
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    assert.match(String(url), /\/rest\/v1\/rpc\/cancel_own_subscription$/);
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer user-access-token");
    assert.deepEqual(JSON.parse(init.body), {});
    return new Response(JSON.stringify([{
      status: "cancelled",
      access_ends_at: "2026-12-31T23:59:59Z"
    }]), { status: 200, headers: { "content-type": "application/json" } });
  };
  t.after(() => {
    global.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  });
  const handler = require("../api/subscription.js");
  const headers = {};
  const res = {
    statusCode: 200,
    setHeader(name, value) { headers[name.toLowerCase()] = value; },
    end(value) { this.body = value; }
  };
  await handler({ method: "POST", headers: { authorization: "Bearer user-access-token", origin: "https://topstorydesk.tech" } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).status, "cancelled");
  assert.equal(calls.length, 2);
});
