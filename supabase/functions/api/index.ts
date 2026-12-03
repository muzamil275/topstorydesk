const newsRate = new Map<string, { startedAt: number; count: number }>();
const paymentRate = new Map<string, { startedAt: number; count: number }>();
let lastRatePruneAt = 0;

type User = { id: string; email?: string; phone?: string };
type ProofFile = { name: string; type: string; bytes: Uint8Array };

function config() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  const ownerEmail = (Deno.env.get("OWNER_EMAIL") || "").toLowerCase();
  if (!url || !key || !ownerEmail) throw new Error("Supabase function configuration is incomplete.");
  return { url: url.replace(/\/$/, ""), key, ownerEmail };
}

function response(body: unknown, status = 200, headers?: HeadersInit) {
  const resultHeaders = new Headers(headers);
  if (body !== null && body !== undefined && !(body instanceof Uint8Array) && typeof body !== "string") {
    resultHeaders.set("Content-Type", "application/json; charset=utf-8");
    body = JSON.stringify(body);
  }
  return new Response(body as BodyInit, { status, headers: resultHeaders });
}

function corsHeaders(req: Request) {
  const headers = new Headers({
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  const origin = req.headers.get("origin");
  const allowed = (Deno.env.get("FRONTEND_ORIGINS") || Deno.env.get("FRONTEND_ORIGIN") || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  if (origin && allowed.includes(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
}

function jsonResponse(req: Request, body: unknown, status = 200, extra?: HeadersInit) {
  const headers = corsHeaders(req);
  new Headers(extra).forEach((value, key) => headers.set(key, value));
  return response(body, status, headers);
}

function envConfig() {
  return config();
}

async function db(path: string, req?: Request, init: RequestInit = {}) {
  const env = envConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", env.key);
  const authorization = req?.headers.get("authorization");
  if (authorization) headers.set("Authorization", authorization);
  if (init.body && !(init.body instanceof Uint8Array) && !headers.has("content-type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(`${env.url}/rest/v1/${path}`, { ...init, headers });
}

async function dbJson(res: Response) {
  return await res.json().catch(() => ({}));
}

async function getUser(req: Request): Promise<User | null> {
  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return null;
  const { url, key } = envConfig();
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: key, Authorization: authorization },
  });
  if (!res.ok) return null;
  return await res.json();
}

function isOwner(user: User) {
  return Boolean(user.email && user.email.toLowerCase() === envConfig().ownerEmail);
}

async function signedIn(req: Request): Promise<User | Response> {
  const user = await getUser(req);
  return user || jsonResponse(req, { error: "Please sign in first." }, 401);
}

function karachiDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function limited(map: Map<string, { startedAt: number; count: number }>, key: string, limit: number, windowMs: number) {
  const now = Date.now();
  if (now - lastRatePruneAt >= 60_000) {
    for (const [bucketKey, bucket] of map) {
      if (bucket.startedAt + windowMs <= now) map.delete(bucketKey);
    }
    while (map.size >= 5_000) map.delete(map.keys().next().value!);
    lastRatePruneAt = now;
  }
  const current = map.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    map.set(key, { startedAt: now, count: 1 });
    return { allowed: true, retryAfter: 0 };
  }
  current.count += 1;
  return {
    allowed: current.count <= limit,
    retryAfter: Math.max(1, Math.ceil((windowMs - (now - current.startedAt)) / 1000)),
  };
}

function safeText(value: unknown, limit: number) {
  return typeof value === "string" && value.trim() && value.trim().length <= limit ? value.trim() : null;
}

function safeUrl(value: unknown) {
  if (!value) return null;
  try {
    const url = new URL(String(value).trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

async function parseBody(req: Request) {
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const fields: Record<string, FormDataEntryValue> = {};
    const files: ProofFile[] = [];
    for (const [name, value] of form.entries()) {
      if (value instanceof File) {
        files.push({ name, type: value.type, bytes: new Uint8Array(await value.arrayBuffer()) });
      } else fields[name] = value;
    }
    return { fields, files };
  }
  return { fields: await req.json().catch(() => ({})) as Record<string, unknown>, files: [] as ProofFile[] };
}

function hasMagic(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
  if (type === "application/pdf") return bytes.length >= 5 &&
    [0x25, 0x50, 0x44, 0x46, 0x2d].every((value, index) => bytes[index] === value);
  return false;
}

export function validProof(file: ProofFile | undefined) {
  if (!file || file.bytes.length === 0 || file.bytes.length > 5 * 1024 * 1024) return false;
  return ["image/jpeg", "image/png", "application/pdf"].includes(file.type) && hasMagic(file.type, file.bytes);
}

export function validProofPath(path: string, userId: string) {
  const [ownerId, filename, ...extraPath] = path.split("/");
  return ownerId === userId && extraPath.length === 0 && /^[\da-f-]{36}\.(?:jpg|png|pdf)$/i.test(filename || "");
}

function randomName(ext: string) {
  return `${crypto.randomUUID()}.${ext}`;
}

async function storage(path: string, req: Request, init: RequestInit = {}) {
  const { url, key } = envConfig();
  const safePath = path.split("/").map(encodeURIComponent).join("/");
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", req.headers.get("authorization") || "");
  return fetch(`${url}/storage/v1/object/payment-proofs/${safePath}`, {
    ...init,
    headers,
  });
}

async function removeProof(path: string, req: Request) {
  await storage(path, req, { method: "DELETE" });
}

function extFor(type: string) {
  return type === "image/jpeg" ? "jpg" : type === "image/png" ? "png" : type === "application/pdf" ? "pdf" : "";
}

function popularShiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function popularTraffic(value: unknown) {
  const text = String(value || "").toUpperCase();
  const amount = Number.parseFloat(text.replace(/,/g, ""));
  return Number.isFinite(amount) ? amount * (text.includes("M") ? 1_000_000 : text.includes("K") ? 1_000 : 1) : 0;
}

function popularNormalize(value: unknown) {
  return String(value || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function aggregatePopularNews(rows: Record<string, any>[]) {
  const groups = new Map<string, any>();
  for (const row of rows) {
    const key = popularNormalize(row.google_query);
    if (!key) continue;
    const item = groups.get(key) || {
      ...row, countries: new Set<string>(), trend_count: 0, rank_score: 0,
      traffic_score: 0, latest_date: row.trend_date,
    };
    item.countries.add(row.country);
    item.trend_count += 1;
    item.rank_score += Math.max(1, 6 - Number(row.daily_rank || 5));
    item.traffic_score += popularTraffic(row.approx_traffic);
    if (row.trend_date > item.latest_date) Object.assign(item, {
      latest_date: row.trend_date, title_en: row.title_en, title_ur: row.title_ur,
      excerpt_en: row.excerpt_en, excerpt_ur: row.excerpt_ur, category: row.category,
      source_name: row.source_name, source_url: row.source_url, image_url: row.image_url,
      country: row.country,
    });
    groups.set(key, item);
  }
  return [...groups.values()].map((item) => ({ ...item, countries: [...item.countries] }))
    .sort((a, b) => b.trend_count - a.trend_count || b.rank_score - a.rank_score || b.traffic_score - a.traffic_score)
    .slice(0, 5);
}

async function popularNews(req: Request, url: URL) {
  const window = url.searchParams.get("window") || "24h";
  if (!["24h", "7d"].includes(window)) return jsonResponse(req, { error: "Use window=24h or window=7d." }, 400);
  const today = karachiDate();
  const start = popularShiftDate(today, -6);
  const result = await db(
    `popular_news?is_published=eq.true&trend_date=gte.${encodeURIComponent(start)}` +
      "&select=trend_date,country,google_query,approx_traffic,category,title_en,title_ur,excerpt_en,excerpt_ur,source_name,source_url,image_url,daily_rank,created_at,updated_at&order=trend_date.desc,daily_rank.asc&limit=100",
  );
  const data = await dbJson(result);
  if (!result.ok) return jsonResponse(req, { error: "Popular news is temporarily unavailable." }, 503);
  const records = Array.isArray(data) ? data : [];
  if (!records.length) return jsonResponse(req, { window, stories: [], updated_at: null, date: null });
  const latest = records[0].trend_date;
  const stories = window === "24h"
    ? records.filter((row: Record<string, any>) => row.trend_date === latest)
      .sort((a: Record<string, any>, b: Record<string, any>) => Number(a.daily_rank) - Number(b.daily_rank))
      .slice(0, 5).map((row: Record<string, any>) => ({ ...row, countries: [row.country], trend_count: 1 }))
    : aggregatePopularNews(records);
  const timestamp = records.reduce((max: number, row: Record<string, any>) =>
    Math.max(max, Date.parse(row.updated_at || row.created_at || "") || 0), 0);
  return jsonResponse(req, {
    window, stories, date: latest, updated_at: timestamp ? new Date(timestamp).toISOString() : null,
    range_start: window === "7d" ? start : latest, range_end: latest,
  });
}

async function news(req: Request, url: URL) {
  if (req.method !== "GET") return jsonResponse(req, { error: "Method not allowed." }, 405);
  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown").split(",")[0].trim();
  const limit = limited(newsRate, ip, 300, 60_000);
  if (!limit.allowed) return jsonResponse(req, { error: "Too many news requests. Please try again in a minute." }, 429, { "Retry-After": "60" });
  const lang = url.searchParams.get("lang");
  if (lang && !["en", "ur"].includes(lang)) return jsonResponse(req, { error: "Unsupported language. Use lang=en or lang=ur." }, 400);
  if (url.searchParams.get("popular") === "1") {
    try {
      return await popularNews(req, url);
    } catch (error) {
      return jsonResponse(req, { error: error instanceof Error ? error.message : "Popular news request failed." }, 500);
    }
  }
  const today = karachiDate();
  const requestedDate = url.searchParams.get("date") || today;
  const hasExplicitDate = url.searchParams.has("date");
  if (hasExplicitDate) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(requestedDate);
    if (!match) return jsonResponse(req, { error: "Invalid date. Use YYYY-MM-DD." }, 400);
    const [year, month, day] = match.slice(1).map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
      return jsonResponse(req, { error: "Invalid calendar date." }, 400);
    }
  }
  const targetDate = hasExplicitDate ? requestedDate : today;
  if (targetDate > today) return jsonResponse(req, { error: "Future editions are not available." }, 400);
  if (url.searchParams.get("datesOnly") === "1") {
    const datesResponse = await db("rpc/get_available_news_dates");
    const dateRows = await dbJson(datesResponse);
    const availableDates = datesResponse.ok && Array.isArray(dateRows)
      ? dateRows.map((row: Record<string, any>) => row?.published_on).filter(Boolean).sort((a: string, b: string) => b.localeCompare(a))
      : [];
    return jsonResponse(req, {
      posts: [], date: today, requestedDate: today, isLatestAvailable: false, availableDates,
      language: lang === "ur" ? "ur" : "en",
    });
  }
  const select = "id,category,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,daily_rank,updated_at";
  let queryDate = targetDate;
  if (!hasExplicitDate) {
    const latestResponse = await db("rpc/get_latest_complete_news_date");
    const latestRows = await dbJson(latestResponse);
    const latest = latestResponse.ok && Array.isArray(latestRows)
      ? latestRows.map((row: Record<string, any>) => row?.published_on).filter(Boolean).sort().at(-1)
      : null;
    if (latest) queryDate = latest;
  }
  const result = await db(
    `news_posts?published_on=eq.${encodeURIComponent(queryDate)}&is_published=eq.true&select=${select}&order=daily_rank.asc&limit=5`,
  );
  let posts = await dbJson(result);
  if (!result.ok) return jsonResponse(req, { error: "News is temporarily unavailable." }, 503);
  if (!Array.isArray(posts)) posts = [];
  let effectiveDate = queryDate;
  if (!hasExplicitDate && posts.length !== 5) {
    const latestResponse = await db("rpc/get_latest_complete_news_date");
    const latestRows = await dbJson(latestResponse);
    const latest = latestResponse.ok && Array.isArray(latestRows)
      ? latestRows.map((row: Record<string, any>) => row?.published_on).filter(Boolean).sort().at(-1)
      : null;
    if (latest && latest !== queryDate) {
      const latestResponse = await db(
        `news_posts?published_on=eq.${encodeURIComponent(latest)}&is_published=eq.true&select=${select}&order=daily_rank.asc&limit=5`,
      );
      const latestPosts = await dbJson(latestResponse);
      if (latestResponse.ok && Array.isArray(latestPosts) && latestPosts.length === 5) {
        posts = latestPosts;
        effectiveDate = latest;
      } else posts = [];
    } else posts = [];
  }
  let availableDates: string[] = [];
  if (url.searchParams.get("includeDates") !== "0") {
    const datesResponse = await db("rpc/get_available_news_dates");
    const dateRows = await dbJson(datesResponse);
    if (datesResponse.ok && Array.isArray(dateRows)) {
      availableDates = dateRows.map((row: Record<string, any>) => row?.published_on).filter(Boolean)
        .sort((a: string, b: string) => b.localeCompare(a));
    }
  }
  posts = posts.map((post: Record<string, any>) => ({
    ...post,
    image_url: /^https:\/\//i.test(String(post.image_url || "")) &&
      !/^\/api\/news-image(?:\?|$)/.test(String(post.image_url || "")) ? post.image_url : null,
  }));
  return jsonResponse(req, {
    posts, date: effectiveDate, requestedDate: targetDate, isLatestAvailable: effectiveDate !== targetDate,
    availableDates, language: lang === "ur" ? "ur" : "en",
  });
}

function escapeXml(value: unknown) {
  return String(value ?? "").replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
  })[char]!);
}

async function newsImage(req: Request, url: URL) {
  if (req.method !== "GET") return jsonResponse(req, { error: "Method not allowed." }, 405);
  const id = url.searchParams.get("id") || "";
  if (!/^\d+$/.test(id)) return jsonResponse(req, { error: "Invalid story id." }, 400);
  const result = await db(
    `news_posts?id=eq.${encodeURIComponent(id)}&is_published=eq.true&select=id,title_en,category,daily_rank,published_on&limit=1`,
  );
  const rows = await dbJson(result);
  if (!result.ok || !Array.isArray(rows) || !rows[0]) return jsonResponse(req, { error: "Story not found." }, 404);
  const post = rows[0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 760" role="img" aria-label="${escapeXml(post.title_en)}"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#0a1020"/><stop offset="1" stop-color="#18243a"/></linearGradient></defs><rect width="760" height="760" rx="34" fill="url(#bg)"/><circle cx="610" cy="220" r="160" fill="#f4a62a" opacity=".18"/><rect x="38" y="38" width="684" height="26" rx="13" fill="#f4a62a"/><rect x="45" y="500" width="670" height="205" rx="24" fill="#050812" opacity=".92"/><text x="70" y="550" fill="#f4a62a" font-family="sans-serif" font-size="18" font-weight="700">${escapeXml(post.category || "NEWS").toUpperCase()}</text><foreignObject x="70" y="570" width="620" height="100"><div xmlns="http://www.w3.org/1999/xhtml" style="color:#f8fafc;font:700 28px/1.25 sans-serif">${escapeXml(post.title_en)}</div></foreignObject><text x="70" y="680" fill="#9fb0c7" font-family="sans-serif" font-size="14">${escapeXml(post.published_on)} • Story ${escapeXml(post.daily_rank)}</text></svg>`;
  const headers = corsHeaders(req);
  headers.set("Content-Type", "image/svg+xml; charset=utf-8");
  headers.set("X-Content-Type-Options", "nosniff");
  return response(svg, 200, headers);
}

async function me(req: Request) {
  if (req.method !== "GET") return jsonResponse(req, { error: "Method not allowed." }, 405);
  const user = await signedIn(req);
  if (user instanceof Response) return user;
  const owner = isOwner(user);
  const authHeader = req.headers.get("authorization") || "";
  const subResult = await db(`subscriptions?user_id=eq.${encodeURIComponent(user.id)}&select=plan,status,access_ends_at&limit=1`, req);
  const rows = subResult.ok ? await dbJson(subResult) : [];
  const sub = rows[0] || null;
  const pendingResult = await db(`payments?user_id=eq.${encodeURIComponent(user.id)}&status=eq.pending&select=id&limit=1`, req);
  const pending = pendingResult.ok && (await dbJson(pendingResult)).length > 0;
  const active = owner || Boolean(sub && ["provisional", "active", "cancelled"].includes(sub.status) &&
    sub.access_ends_at && new Date(sub.access_ends_at).getTime() > Date.now());
  return jsonResponse(req, {
    user: { id: user.id, email: user.email || null, phone: user.phone || null, isAdmin: owner, isOwner: owner },
    pendingPayment: pending,
    subscription: owner
      ? { plan: "premium", status: "active", access_ends_at: null, active: true, owner: true }
      : sub ? { ...sub, active } : null,
  });
}

async function subscription(req: Request, url: URL) {
  const signedUser = await signedIn(req);
  if (signedUser instanceof Response) return signedUser;
  const user = signedUser;
  const authHeader = req.headers.get("authorization") || "";
  if (req.method === "GET") {
    const found = await db(
      `subscriptions?user_id=eq.${encodeURIComponent(user.id)}&select=id,plan,status,access_ends_at,created_at,updated_at&limit=1`,
      req,
    );
    if (!found.ok) return jsonResponse(req, { error: "Could not load your Premium subscription." }, 503);
    const subRows = await dbJson(found);
    const sub = subRows[0] || null;
    const paymentsFound = await db(
      `payments?user_id=eq.${encodeURIComponent(user.id)}&select=id,method,transaction_id,amount,status,created_at,reviewed_at&order=created_at.desc&limit=20`,
      req,
    );
    const payments = paymentsFound.ok ? await dbJson(paymentsFound) : [];
    if (isOwner(user)) return jsonResponse(req, {
      owner: true, subscription: { plan: "premium", status: "active", access_ends_at: null, active: true, owner: true },
      payments: Array.isArray(payments) ? payments : [],
    });
    const active = Boolean(sub && ["active", "provisional", "cancelled"].includes(sub.status) &&
      sub.access_ends_at && new Date(sub.access_ends_at).getTime() > Date.now());
    return jsonResponse(req, {
      owner: false, subscription: sub ? { ...sub, active } : null,
      payments: Array.isArray(payments) ? payments : [],
    });
  }
  if (req.method !== "POST") return jsonResponse(req, { error: "Method not allowed." }, 405);
  if (isOwner(user)) return jsonResponse(req, { error: "Owner accounts are managed separately." }, 403);
  const found = await db(`subscriptions?user_id=eq.${encodeURIComponent(user.id)}&select=id,status,access_ends_at&limit=1`, req);
  if (!found.ok) return jsonResponse(req, { error: "Could not load your Premium subscription." }, 503);
  const rows = await dbJson(found);
  const sub = rows[0] || null;
  if (!sub || !["active", "provisional"].includes(sub.status) || !sub.access_ends_at ||
    new Date(sub.access_ends_at).getTime() <= Date.now()) {
    return jsonResponse(req, { error: "There is no active Premium subscription to cancel." }, 409);
  }
  const updated = await db(`subscriptions?id=eq.${encodeURIComponent(sub.id)}`, req, {
    method: "PATCH", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ status: "cancelled", updated_at: new Date().toISOString() }),
  });
  if (!updated.ok) return jsonResponse(req, { error: "Could not cancel Premium. Please try again." }, 503);
  return jsonResponse(req, {
    ok: true, status: "cancelled", access_ends_at: sub.access_ends_at,
    message: "Premium has been cancelled. Your access remains available until the current expiry date.",
  });
}

async function payments(req: Request) {
  if (req.method !== "POST") return jsonResponse(req, { error: "Method not allowed." }, 405);
  const signedUser = await signedIn(req);
  if (signedUser instanceof Response) return signedUser;
  const user = signedUser;
  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "unknown").split(",")[0].trim();
  const ipLimit = limited(paymentRate, `ip:${ip}`, 15, 10 * 60_000);
  if (!ipLimit.allowed) return jsonResponse(req, {
    error: "Too many payment attempts from this network. Please try again later.",
  }, 429, { "Retry-After": String(ipLimit.retryAfter) });
  const userLimit = limited(paymentRate, `user:${user.id}`, 5, 10 * 60_000);
  if (!userLimit.allowed) return jsonResponse(req, {
    error: "Payment attempt limit reached. Please wait before trying again.",
  }, 429, { "Retry-After": String(userLimit.retryAfter) });
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (contentLength > 5 * 1024 * 1024 + 64 * 1024) {
    return jsonResponse(req, { error: "Use a valid transaction ID and a genuine JPG, PNG, or PDF proof under 5 MB." }, 422);
  }
  const { fields, files } = await parseBody(req);
  const method = String(fields.method || "").trim();
  const transactionId = String(fields.transactionId || "").trim();
  const file = files.find((item) => item.name === "proof");
  const ext = extFor(file?.type || "");
  const price = Number(Deno.env.get("PREMIUM_PRICE") || 500);
  if (!["easypaisa", "ubl"].includes(method) || !/^[A-Za-z0-9-]{6,80}$/.test(transactionId) ||
    !validProof(file) || !ext || !Number.isFinite(price) || price <= 0) {
    return jsonResponse(req, { error: "Use a valid transaction ID and a genuine JPG, PNG, or PDF proof under 5 MB." }, 422);
  }
  const active = await db(
    `subscriptions?user_id=eq.${encodeURIComponent(user.id)}&status=in.(active,provisional,cancelled)&access_ends_at=gt.${encodeURIComponent(new Date().toISOString())}&select=id&limit=1`,
    req,
  );
  if (active.ok && (await dbJson(active)).length) return jsonResponse(req, { error: "Your Premium access is already active." }, 409);
  const pending = await db(`payments?user_id=eq.${encodeURIComponent(user.id)}&status=eq.pending&select=id&limit=1`, req);
  if (pending.ok && (await dbJson(pending)).length) {
    return jsonResponse(req, { error: "You already have a payment awaiting owner verification." }, 409);
  }
  const duplicate = await db(
    `payments?transaction_id=eq.${encodeURIComponent(transactionId)}&status=in.(pending,approved)&select=id&limit=1`,
    req,
  );
  if (duplicate.ok && (await dbJson(duplicate)).length) {
    return jsonResponse(req, { error: "This transaction ID has already been submitted. Please use the correct transaction ID." }, 409);
  }
  const path = `${user.id}/${randomName(ext)}`;
  const upload = await storage(path, req, {
    method: "POST",
    headers: { "Content-Type": file!.type, "x-upsert": "false" },
    body: file!.bytes.buffer as ArrayBuffer,
  });
  if (!upload.ok) {
    await removeProof(path, req).catch(() => {});
    return jsonResponse(req, { error: "Could not save the payment proof. Nothing was submitted; please try again." }, 503);
  }
  const saved = await db("payments", req, {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      user_id: user.id, method, transaction_id: transactionId, proof_path: path, amount: price, status: "pending",
    }),
  });
  const paymentRows = await dbJson(saved);
  if (!saved.ok) {
    await removeProof(path, req).catch(() => {});
    if (saved.status === 409 || paymentRows?.code === "23505") {
      return jsonResponse(req, { error: "This transaction ID has already been submitted. Please check the transaction ID and try again." }, 409);
    }
    return jsonResponse(req, { error: "Could not save your payment submission. Your proof was not kept. Please try again." }, 503);
  }
  return jsonResponse(req, {
    message: "Payment proof submitted. Premium will be activated after owner verification.",
  }, 201);
}

async function adminNews(req: Request, url: URL) {
  const signedUser = await signedIn(req);
  if (signedUser instanceof Response) return signedUser;
  const user = signedUser;
  if (!isOwner(user)) return jsonResponse(req, { error: "Owner access required." }, 403);
  const authHeader = req.headers.get("authorization") || "";
  if (req.method === "GET") {
    const result = await db(
      `news_posts?published_on=eq.${encodeURIComponent(karachiDate())}&select=id,category,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,daily_rank,updated_at&order=daily_rank.asc`,
      req,
    );
    const rows = await dbJson(result);
    return result.ok ? jsonResponse(req, { posts: Array.isArray(rows) ? rows : [] }) :
      jsonResponse(req, { error: "Owner news list unavailable." }, 503);
  }
  const id = url.searchParams.get("id") || "";
  const body = await parseBody(req);
  const fields = body.fields || {};
  const imageRaw = String(fields.imageUrl || "").trim();
  const sourceRaw = String(fields.sourceUrl || "").trim();
  const item = {
    category: safeText(fields.category, 40), titleEn: safeText(fields.titleEn, 160),
    titleUr: safeText(fields.titleUr, 160), excerptEn: safeText(fields.excerptEn, 500),
    excerptUr: safeText(fields.excerptUr, 500), imageUrl: imageRaw ? safeUrl(imageRaw) : null,
    sourceName: safeText(fields.sourceName, 80), sourceUrl: sourceRaw ? safeUrl(sourceRaw) : null,
    rank: Number(fields.dailyRank), invalidImage: Boolean(imageRaw && !safeUrl(imageRaw)),
    invalidSource: Boolean(sourceRaw && !safeUrl(sourceRaw)),
  };
  const valid = item.category && item.titleEn && item.titleUr && item.excerptEn && item.excerptUr &&
    Number.isInteger(item.rank) && item.rank >= 1 && item.rank <= 5 && !item.invalidImage && !item.invalidSource;
  if (req.method === "POST" || req.method === "PATCH") {
    if (req.method === "PATCH" && !/^\d+$/.test(id)) return jsonResponse(req, { error: "A valid news ID is required." }, 422);
    if (!valid) return jsonResponse(req, {
      error: "Complete the bilingual fields, use a rank from 1 to 5, and provide valid HTTPS URLs.",
    }, 422);
    const record = {
      category: item.category, title_en: item.titleEn, title_ur: item.titleUr,
      excerpt_en: item.excerptEn, excerpt_ur: item.excerptUr, image_url: item.imageUrl,
      source_name: item.sourceName, source_url: item.sourceUrl, daily_rank: item.rank,
    };
    const result = req.method === "POST"
      ? await db("news_posts", req, {
        method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          ...record, published_on: karachiDate(), is_published: true, published_by: user.id,
        }),
      })
      : await db(`news_posts?id=eq.${encodeURIComponent(id)}&published_on=eq.${encodeURIComponent(karachiDate())}`, req, {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ ...record, updated_at: new Date().toISOString() }),
      });
    if (!result.ok) return jsonResponse(req, {
      error: req.method === "POST" ? "That rank is already used today, or publishing failed." : "News update failed. The rank may already be in use.",
    }, 409);
    return jsonResponse(req, { ok: true }, req.method === "POST" ? 201 : 200);
  }
  if (req.method === "DELETE") {
    if (!/^\d+$/.test(id)) return jsonResponse(req, { error: "A valid news ID is required." }, 422);
    const result = await db(
      `news_posts?id=eq.${encodeURIComponent(id)}&published_on=eq.${encodeURIComponent(karachiDate())}`,
      req, { method: "DELETE", headers: { Prefer: "return=minimal" } },
    );
    return result.ok ? jsonResponse(req, { ok: true }) : jsonResponse(req, { error: "News deletion failed." }, 503);
  }
  return jsonResponse(req, { error: "Method not allowed." }, 405);
}

async function adminPayments(req: Request) {
  if (req.method !== "GET") return jsonResponse(req, { error: "Method not allowed." }, 405);
  const signedUser = await signedIn(req);
  if (signedUser instanceof Response) return signedUser;
  if (!isOwner(signedUser)) return jsonResponse(req, { error: "Owner access required." }, 403);
  const result = await db(
    "payments?status=eq.pending&select=id,user_id,method,transaction_id,proof_path,amount,status,created_at&order=created_at.asc",
    req,
  );
  const data = await dbJson(result);
  return !result.ok ? jsonResponse(req, { error: "Payment queue unavailable." }, 503) :
    jsonResponse(req, { payments: data });
}

async function adminPayment(req: Request, url: URL) {
  const signedUser = await signedIn(req);
  if (signedUser instanceof Response) return signedUser;
  const user = signedUser;
  if (!isOwner(user)) return jsonResponse(req, { error: "Owner access required." }, 403);
  const id = url.searchParams.get("id") || "";
  if (!/^\d+$/.test(id)) return jsonResponse(req, { error: "Invalid payment ID." }, 422);
  if (req.method === "GET") {
    const found = await db(`payments?id=eq.${encodeURIComponent(id)}&select=proof_path,user_id&limit=1`, req);
    const payment = found.ok ? (await dbJson(found))[0] : null;
    const proofPath = String(payment?.proof_path || "");
    if (!payment?.proof_path || !validProofPath(proofPath, String(payment.user_id))) {
      return jsonResponse(req, { error: "Proof not found." }, 404);
    }
    const file = await storage(proofPath, req);
    if (!file.ok) return jsonResponse(req, { error: "Proof file not found." }, 404);
    const headers = corsHeaders(req);
    headers.set("Content-Type", file.headers.get("content-type") || "application/octet-stream");
    headers.set("Content-Disposition", "inline");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(await file.arrayBuffer(), { status: 200, headers });
  }
  if (req.method !== "PATCH") return jsonResponse(req, { error: "Method not allowed." }, 405);
  const { fields } = await parseBody(req);
  const action = String(fields.action || "");
  if (!["approve", "reject"].includes(action)) return jsonResponse(req, { error: "Invalid review action." }, 422);
  const found = await db(`payments?id=eq.${encodeURIComponent(id)}&select=id,user_id,status&limit=1`, req);
  const payment = found.ok ? (await dbJson(found))[0] : null;
  if (!payment || payment.status !== "pending") return jsonResponse(req, { error: "This payment cannot be reviewed." }, 404);
  const reviewedAt = new Date().toISOString();
  const existing = await db(
    `subscriptions?user_id=eq.${encodeURIComponent(payment.user_id)}&select=id,status,access_ends_at&limit=1`,
    req,
  );
  const rows = existing.ok ? await dbJson(existing) : [];
  const currentSub = rows[0] || null;
  if (action === "reject") {
    const updated = await db(`payments?id=eq.${encodeURIComponent(id)}`, req, {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ status: "rejected", reviewed_at: reviewedAt, reviewed_by: user.id }),
    });
    if (!updated.ok) return jsonResponse(req, { error: "Could not reject payment." }, 503);
    if (currentSub?.status === "pending") {
      const sub = await db(`subscriptions?id=eq.${encodeURIComponent(currentSub.id)}`, req, {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ status: "expired", access_ends_at: reviewedAt, updated_at: reviewedAt }),
      });
      if (!sub.ok) return jsonResponse(req, {
        ok: true, status: "rejected",
        warning: "Payment was rejected, but the old pending subscription record could not be cleared.",
      });
    }
    return jsonResponse(req, { ok: true, status: "rejected" });
  }
  const prior = await db(
    `payments?user_id=eq.${encodeURIComponent(payment.user_id)}&status=eq.approved&id=neq.${encodeURIComponent(id)}&select=id&limit=1`,
    req,
  );
  const months = prior.ok && (await dbJson(prior)).length === 0 ? 2 : 1;
  const now = new Date();
  if (currentSub && ["active", "provisional", "cancelled"].includes(currentSub.status) &&
    currentSub.access_ends_at && new Date(currentSub.access_ends_at).getTime() > now.getTime()) {
    return jsonResponse(req, { error: "This user already has unexpired Premium access." }, 409);
  }
  const ends = new Date(now);
  ends.setMonth(ends.getMonth() + months);
  const subBody = { plan: "premium", status: "active", access_ends_at: ends.toISOString(), updated_at: now.toISOString() };
  const sub = currentSub
    ? await db(`subscriptions?id=eq.${encodeURIComponent(currentSub.id)}`, req, {
      method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(subBody),
    })
    : await db("subscriptions", req, {
      method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: payment.user_id, ...subBody }),
    });
  if (!sub.ok) return jsonResponse(req, { error: "Could not activate Premium for this user." }, 503);
  const updated = await db(`payments?id=eq.${encodeURIComponent(id)}`, req, {
    method: "PATCH", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ status: "approved", reviewed_at: reviewedAt, reviewed_by: user.id }),
  });
  if (!updated.ok) {
    if (currentSub) {
      await db(`subscriptions?id=eq.${encodeURIComponent(currentSub.id)}`, req, {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          status: currentSub.status, access_ends_at: currentSub.access_ends_at, updated_at: reviewedAt,
        }),
      });
    } else {
      await db(
        `subscriptions?user_id=eq.${encodeURIComponent(payment.user_id)}&status=eq.active&access_ends_at=eq.${encodeURIComponent(ends.toISOString())}`,
        req, { method: "DELETE" },
      );
    }
    return jsonResponse(req, { error: "Payment review could not be finalized. Please refresh the queue and try again." }, 503);
  }
  return jsonResponse(req, {
    ok: true, status: "approved",
    subscription: { plan: "premium", status: "active", access_ends_at: ends.toISOString(), months },
  });
}

function addOneMonth(date: Date) {
  const result = new Date(date);
  result.setMonth(result.getMonth() + 1);
  return result;
}

async function adminSubscriptions(req: Request, url: URL) {
  const signedUser = await signedIn(req);
  if (signedUser instanceof Response) return signedUser;
  if (!isOwner(signedUser)) return jsonResponse(req, { error: "Owner access required." }, 403);
  if (req.method === "GET") {
    const subsResult = await db(
      "subscriptions?select=id,user_id,plan,status,access_ends_at,created_at,updated_at&order=updated_at.desc&limit=100",
      req,
    );
    if (!subsResult.ok) return jsonResponse(req, { error: "Could not load Premium customers." }, 503);
    const subs = await dbJson(subsResult);
    const profilesResult = await db("profiles?select=id,display_name,preferred_language&limit=1000", req);
    const profiles = profilesResult.ok ? await dbJson(profilesResult) : [];
    const byId = new Map((Array.isArray(profiles) ? profiles : []).map((profile: Record<string, any>) => [profile.id, profile]));
    const customers = (Array.isArray(subs) ? subs : []).map((sub: Record<string, any>) => ({
      ...sub,
      display_name: byId.get(sub.user_id)?.display_name || "Premium user",
      preferred_language: byId.get(sub.user_id)?.preferred_language || "en",
    }));
    const counts = customers.reduce((result: Record<string, number>, sub: Record<string, any>) => {
      result.total++;
      result[sub.status] = (result[sub.status] || 0) + 1;
      return result;
    }, { total: 0, active: 0, provisional: 0, cancelled: 0, expired: 0, pending: 0 });
    return jsonResponse(req, { customers, counts });
  }
  if (req.method !== "PATCH") return jsonResponse(req, { error: "Method not allowed." }, 405);
  const id = url.searchParams.get("id") || "";
  if (!/^\d+$/.test(id)) return jsonResponse(req, { error: "Invalid subscription ID." }, 422);
  const { fields } = await parseBody(req);
  const action = String(fields.action || "");
  if (!["cancel", "extend"].includes(action)) return jsonResponse(req, { error: "Invalid subscription action." }, 422);
  const found = await db(`subscriptions?id=eq.${encodeURIComponent(id)}&select=id,user_id,status,access_ends_at&limit=1`, req);
  const sub = found.ok ? (await dbJson(found))[0] : null;
  if (!sub) return jsonResponse(req, { error: "Subscription not found." }, 404);
  const now = new Date();
  if (action === "cancel") {
    if (!["active", "provisional"].includes(sub.status) || !sub.access_ends_at ||
      new Date(sub.access_ends_at).getTime() <= now.getTime()) {
      return jsonResponse(req, { error: "This Premium subscription is not currently active." }, 409);
    }
    const updated = await db(`subscriptions?id=eq.${encodeURIComponent(id)}`, req, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status: "cancelled", updated_at: now.toISOString() }),
    });
    if (!updated.ok) return jsonResponse(req, { error: "Could not cancel this Premium subscription." }, 503);
    return jsonResponse(req, { ok: true, action: "cancel", subscription: { ...sub, status: "cancelled" } });
  }
  if (!sub.access_ends_at) return jsonResponse(req, { error: "This subscription has no expiry date to extend." }, 409);
  const base = new Date(sub.access_ends_at).getTime() > now.getTime() ? new Date(sub.access_ends_at) : now;
  const ends = addOneMonth(base);
  const updated = await db(`subscriptions?id=eq.${encodeURIComponent(id)}`, req, {
    method: "PATCH", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ status: "active", access_ends_at: ends.toISOString(), updated_at: now.toISOString() }),
  });
  if (!updated.ok) return jsonResponse(req, { error: "Could not extend this Premium subscription." }, 503);
  return jsonResponse(req, {
    ok: true, action: "extend", subscription: { ...sub, status: "active", access_ends_at: ends.toISOString() },
  });
}

export function routePath(url: URL) {
  return url.pathname.replace(/^\/functions\/v1\/api/, "").replace(/^\/api/, "") || "/";
}

export async function handleRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return response(null, 204, corsHeaders(req));
  try {
    const path = routePath(url);
    if (path === "/news") return await news(req, url);
    if (path === "/news-image") return await newsImage(req, url);
    if (path === "/me") return await me(req);
    if (path === "/subscription") return await subscription(req, url);
    if (path === "/payments") return await payments(req);
    if (path === "/admin/news") return await adminNews(req, url);
    if (path === "/admin/payments") return await adminPayments(req);
    if (path === "/admin/payment") return await adminPayment(req, url);
    if (path === "/admin/subscriptions") return await adminSubscriptions(req, url);
    return jsonResponse(req, { error: "Not found." }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed.";
    return jsonResponse(req, { error: message }, 500);
  }
}

if (import.meta.main) Deno.serve(handleRequest);
