import test from "node:test";
import assert from "node:assert/strict";
import { adaptNodeHandler } from "../lib/netlify-adapter.mjs";

test("adapts JSON requests, query parameters, headers, and JSON responses", async () => {
  const handler = adaptNodeHandler(async (req, res) => {
    assert.equal(req.method, "POST");
    assert.equal(req.headers.authorization, "Bearer test-token");
    assert.equal(req.query.id, "42");
    assert.deepEqual(req.body, { title: "Test" });
    res.status(201).json({ ok: true });
  });
  const request = new Request("https://example.net/api/admin/news?id=42", {
    method: "POST",
    headers: { authorization: "Bearer test-token", "content-type": "application/json" },
    body: JSON.stringify({ title: "Test" }),
  });
  const response = await handler(request, { ip: "127.0.0.1" });
  assert.equal(response.status, 201);
  assert.match(response.headers.get("content-type"), /application\/json/);
  assert.deepEqual(await response.json(), { ok: true });
});

test("preserves raw multipart request bytes for existing upload parsers", async () => {
  const raw = Buffer.from("--boundary\r\nproof-bytes\r\n--boundary--");
  const handler = adaptNodeHandler(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.deepEqual(Buffer.concat(chunks), raw);
    res.status(200).json({ received: true });
  });
  const response = await handler(new Request("https://example.net/api/payments", {
    method: "POST",
    headers: { "content-type": "multipart/form-data; boundary=boundary" },
    body: raw,
  }), {});
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { received: true });
});

test("supports empty 204 responses", async () => {
  const handler = adaptNodeHandler(async (_req, res) => {
    res.status(204).end();
  });
  const response = await handler(new Request("https://example.net/api/news", { method: "OPTIONS" }), {});
  assert.equal(response.status, 204);
  assert.equal(await response.text(), "");
});
