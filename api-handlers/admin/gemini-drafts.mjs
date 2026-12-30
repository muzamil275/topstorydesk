import api from "../../lib/api.js";

const {
  cors,
  json,
  requireUser,
  isOwner,
  supabaseFetch,
  dbJson,
  parseJsonBody
} = api;

const GEMINI_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.5-flash"];
const TRUSTED_DOMAINS = [
  "dawn.com", "bbc.com", "bbc.co.uk", "reuters.com", "apnews.com",
  "aljazeera.com", "geo.tv", "tribune.com.pk", "thenews.com.pk",
  "theguardian.com", "france24.com", "cnn.com", "nytimes.com",
  "bloomberg.com", "cnbc.com", "espncricinfo.com", "icc-cricket.com",
  "pcb.com.pk", "pmd.gov.pk", "pid.gov.pk", "radio.gov.pk",
  "app.com.pk", "un.org", "who.int", "imf.org", "worldbank.org"
];
const SECTIONS = ["pakistan", "world", "business", "economy", "technology", "sports", "explainers", "factcheck"];
const DEVANAGARI = /[\u0900-\u097F]/u;

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function safeHttps(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "https:" || url.username || url.password) return "";
    url.hash = "";
    return url.href;
  } catch {
    return "";
  }
}

function normalizedUrl(value) {
  try {
    const url = new URL(value);
    url.hash = "";
    url.search = "";
    url.pathname = url.pathname.replace(/\/+$/, "");
    return url.origin.toLowerCase() + url.pathname.toLowerCase();
  } catch {
    return "";
  }
}

function domainOf(value) {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function trusted(value) {
  const host = domainOf(value);
  return TRUSTED_DOMAINS.some(domain => host === domain || host.endsWith("." + domain)) ||
    host.endsWith(".gov.pk") || host.endsWith(".gov") || host.endsWith(".edu.pk");
}

function sourceName(value) {
  const host = domainOf(value);
  const labels = {
    "dawn.com": "Dawn",
    "reuters.com": "Reuters",
    "bbc.com": "BBC News",
    "bbc.co.uk": "BBC News",
    "apnews.com": "Associated Press",
    "tribune.com.pk": "The Express Tribune",
    "thenews.com.pk": "The News",
    "geo.tv": "Geo News",
    "aljazeera.com": "Al Jazeera",
    "theguardian.com": "The Guardian",
    "france24.com": "France 24",
    "espncricinfo.com": "ESPNcricinfo",
    "icc-cricket.com": "ICC"
  };
  return labels[host] || host;
}

function extractMeta(html, names) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const key = (tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
    if (!names.includes(key.toLowerCase())) continue;
    const value = (tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
    if (value) return value.trim();
  }
  return "";
}

function pageMetadata(html) {
  const published = extractMeta(html, ["article:published_time", "datepublished", "date"]);
  const image = extractMeta(html, ["og:image", "twitter:image"]);
  const title = extractMeta(html, ["og:title"]);
  const time = (String(html || "").match(/<time\b[^>]*\bdatetime\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
  const publishedValue = published || time;
  return {
    publishedAt: publishedValue && Number.isFinite(Date.parse(publishedValue)) ? Date.parse(publishedValue) : 0,
    image: image ? safeHttps(new URL(image, "https://topstorydesk.tech").href) : "",
    title
  };
}

async function fetchArticle(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "TopStoryDeskEditorialResearch/1.0 (+https://topstorydesk.tech)",
      "Accept": "text/html,application/xhtml+xml"
    },
    signal: AbortSignal.timeout(10000),
    redirect: "follow"
  });
  if (!response.ok) throw new Error("Publisher returned HTTP " + response.status);
  const html = await response.text();
  if (html.length < 500) throw new Error("Publisher page was too short to verify");
  return pageMetadata(html);
}

function groundingUrls(metadata) {
  const chunks = metadata?.groundingChunks || metadata?.grounding_chunks || [];
  return new Set(chunks.map(chunk => chunk?.web?.uri || chunk?.web?.url || "")
    .map(normalizedUrl).filter(Boolean));
}

function parseModelJson(text) {
  const fence = String.fromCharCode(96).repeat(3);
  const raw = String(text || "").trim()
    .replace(new RegExp("^" + fence + "(?:json)?\\s*", "i"), "")
    .replace(new RegExp("\\s*" + fence + "$"), "");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Gemini returned no JSON object");
  return JSON.parse(raw.slice(start, end + 1));
}

const outputSchema = {
  type: "OBJECT",
  properties: {
    stories: {
      type: "ARRAY",
      minItems: 25,
      maxItems: 25,
      items: {
        type: "OBJECT",
        properties: {
          section: { type: "STRING", enum: SECTIONS },
          category: { type: "STRING" },
          title_en: { type: "STRING" },
          title_ur: { type: "STRING" },
          excerpt_en: { type: "STRING" },
          excerpt_ur: { type: "STRING" },
          source_url: { type: "STRING" },
          verification_url: { type: "STRING" },
          published_at: { type: "STRING" }
        },
        required: [
          "section", "category", "title_en", "title_ur", "excerpt_en", "excerpt_ur",
          "source_url", "verification_url", "published_at"
        ]
      }
    }
  },
  required: ["stories"]
};

async function askGemini(from, to) {
  const key = String(process.env.GEMINI_API_KEY || "").trim();
  if (!key) throw new Error("GEMINI_API_KEY is not configured in the server environment.");

  const prompt = [
    "You are a senior bilingual Pakistan newsroom researcher for TopStoryDesk.",
    "Use the enabled Google Search tool. Search actual historical reporting published from " + from + " through " + to + " inclusive (Asia/Karachi dates).",
    "Return exactly 25 distinct, verifiable news stories across Pakistan, World, Business, Economy, Technology, Sports, Explainers and Fact Check.",
    "Every story must have a direct original publisher article URL and a second independent verification article URL from a different publisher domain.",
    "Both URLs must be among your Google Search grounding sources. Do not invent URLs, publishers, publication dates, quotations, numbers or facts.",
    "The primary article's actual publication date must fall inside the requested range. Do not substitute update dates for publication dates.",
    "Exclude opinion pieces unless clearly labelled, duplicate coverage of the same event, unsupported social posts, and stories without accessible publisher pages.",
    "Write concise original English and natural Pakistani Urdu titles and excerpts. Urdu must use Urdu script, not Hindi or Devanagari.",
    "The source URLs must point to exact articles, not homepages, search pages, category pages or syndicated copies from the same publisher.",
    "Prioritize Pakistan relevance and balanced coverage across the supported sections. Never fabricate stories to reach 25.",
    "Requested archive range: " + from + " to " + to + "."
  ].join("\n");

  let lastError;
  for (const model of GEMINI_MODELS) {
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: {
            maxOutputTokens: 14000,
            responseMimeType: "application/json",
            responseSchema: outputSchema,
            temperature: 0.2
          }
        }),
        signal: AbortSignal.timeout(120000)
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        const error = new Error("Gemini " + model + " returned HTTP " + response.status + ": " +
          String(body?.error?.message || body?.error?.status || "unknown").slice(0, 180));
        error.status = response.status;
        lastError = error;
        if (![408, 429, 500, 502, 503, 504].includes(response.status)) throw error;
        continue;
      }
      const body = await response.json();
      const candidate = body?.candidates?.[0];
      const generated = (candidate?.content?.parts || []).map(part => part.text || "").join("");
      if (!generated.trim()) throw new Error("Gemini returned no generated text.");
      const parsed = parseModelJson(generated);
      const urls = groundingUrls(candidate?.groundingMetadata || candidate?.grounding_metadata);
      if (!urls.size) throw new Error("Gemini Search returned no grounding sources.");
      if (!Array.isArray(parsed.stories) || parsed.stories.length !== 25) {
        throw new Error("Gemini did not return exactly 25 candidate stories.");
      }
      return { stories: parsed.stories, grounding: urls };
    } catch (error) {
      lastError = error;
      if (error.status && ![408, 429, 500, 502, 503, 504].includes(error.status)) throw error;
    }
  }
  throw lastError || new Error("Gemini research failed on all configured models.");
}

async function existingRows(from, to, authHeader) {
  const query = "news_posts?select=id,section,title_en,title_ur,source_url,published_on,daily_rank,is_published,workflow_status" +
    "&published_on=gte." + encodeURIComponent(from) +
    "&published_on=lte." + encodeURIComponent(to) +
    "&order=published_on.asc,daily_rank.asc&limit=2000";
  const response = await supabaseFetch(query, { authHeader });
  const rows = await dbJson(response);
  if (!response.ok || !Array.isArray(rows)) throw new Error("Could not read existing stories for duplicate and rank checks.");
  return rows;
}

function headlineKey(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function overlap(a, b) {
  const left = new Set(headlineKey(a).split(" ").filter(word => word.length > 1));
  const right = new Set(headlineKey(b).split(" ").filter(word => word.length > 1));
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return (2 * shared) / (left.size + right.size);
}

async function verifyCandidates(candidates, grounding, from, to, existing) {
  const seenUrls = new Set(existing.map(row => normalizedUrl(row.source_url)).filter(Boolean));
  const accepted = [];
  for (const candidate of candidates) {
    if (!candidate || !SECTIONS.includes(candidate.section)) continue;
    const fields = ["category", "title_en", "title_ur", "excerpt_en", "excerpt_ur", "source_url", "verification_url", "published_at"];
    if (fields.some(field => typeof candidate[field] !== "string" || !candidate[field].trim())) continue;
    if (DEVANAGARI.test(candidate.title_ur + " " + candidate.excerpt_ur)) continue;
    if ([candidate.title_en, candidate.title_ur].some(value => value.length > 220)) continue;
    if ([candidate.excerpt_en, candidate.excerpt_ur].some(value => value.length > 1200)) continue;

    const primary = safeHttps(candidate.source_url);
    const second = safeHttps(candidate.verification_url);
    if (!primary || !second || !trusted(primary) || !trusted(second)) continue;
    if (domainOf(primary) === domainOf(second)) continue;
    if (!grounding.has(normalizedUrl(primary)) || !grounding.has(normalizedUrl(second))) continue;
    const publishedAt = Date.parse(candidate.published_at);
    if (!Number.isFinite(publishedAt)) continue;
    const publishedDate = new Date(publishedAt).toISOString().slice(0, 10);
    if (publishedDate < from || publishedDate > to) continue;
    const primaryKey = normalizedUrl(primary);
    if (seenUrls.has(primaryKey)) continue;
    if (existing.some(row => overlap(candidate.title_en, row.title_en) >= 0.82 ||
      overlap(candidate.title_ur, row.title_ur) >= 0.82)) continue;
    if (accepted.some(row => overlap(candidate.title_en, row.title_en) >= 0.82 ||
      overlap(candidate.title_ur, row.title_ur) >= 0.82)) continue;

    try {
      const [article, corroboration] = await Promise.all([
        fetchArticle(primary),
        fetchArticle(second)
      ]);
      if (!article.publishedAt || !article.title || !corroboration.title) continue;
      const pageDate = new Date(article.publishedAt).toISOString().slice(0, 10);
      if (pageDate !== publishedDate || pageDate < from || pageDate > to) continue;
      const image = article.image || null;
      accepted.push({
        section: candidate.section,
        category: candidate.category.trim().slice(0, 60),
        title_en: candidate.title_en.trim(),
        title_ur: candidate.title_ur.trim(),
        excerpt_en: candidate.excerpt_en.trim(),
        excerpt_ur: candidate.excerpt_ur.trim(),
        image_url: image,
        image_alt_en: image ? candidate.title_en.trim().slice(0, 240) : null,
        image_alt_ur: image ? candidate.title_ur.trim().slice(0, 240) : null,
        source_name: sourceName(primary),
        source_url: primary,
        published_on: pageDate,
        is_published: false,
        workflow_status: "draft"
      });
      seenUrls.add(primaryKey);
    } catch {
      // A story is not saved unless both publisher pages can be opened and checked.
    }
  }
  return accepted;
}

function allocateRanks(stories, existing) {
  const used = new Map();
  for (const row of existing) {
    const date = row.published_on;
    if (!used.has(date)) used.set(date, new Set());
    used.get(date).add(Number(row.daily_rank));
  }
  const output = [];
  for (const story of stories) {
    const occupied = used.get(story.published_on) || new Set();
    let rank = 6;
    while (rank <= 26 && occupied.has(rank)) rank += 1;
    if (rank > 26) continue;
    occupied.add(rank);
    used.set(story.published_on, occupied);
    output.push({ ...story, daily_rank: rank });
  }
  return output;
}

export async function createGeminiDraftResearch({ from, to, user, authHeader }) {
  if (!validDate(from) || !validDate(to) || from > to) {
    const error = new Error("Provide valid from and to dates in YYYY-MM-DD format.");
    error.status = 422;
    throw error;
  }
  const rangeDays = Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000) + 1;
  if (rangeDays > 31) {
    const error = new Error("A single Gemini research batch may cover at most 31 days.");
    error.status = 422;
    throw error;
  }
  if (!user || typeof user.id !== "string") throw new Error("A verified owner identity is required.");

  const existing = await existingRows(from, to, authHeader || "");
  const result = await askGemini(from, to);
  const verified = await verifyCandidates(result.stories, result.grounding, from, to, existing);
  const ranked = allocateRanks(verified, existing).slice(0, 25);
  if (!ranked.length) {
    return {
      ok: true,
      generated: result.stories.length,
      verified: 0,
      saved_drafts: 0,
      message: "Gemini returned candidates, but none passed the independent publisher, date, grounding and duplicate checks. Nothing was saved."
    };
  }

  const response = await supabaseFetch("news_posts", {
    method: "POST",
    authHeader: authHeader || "",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(ranked.map(story => ({
      ...story,
      published_by: user.id
    })))
  });
  const saved = await dbJson(response);
  if (!response.ok || !Array.isArray(saved) || saved.length !== ranked.length) {
    const error = new Error("Draft insertion could not be confirmed.");
    error.status = 503;
    error.saved_count = Array.isArray(saved) ? saved.length : 0;
    throw error;
  }

  return {
    ok: true,
    generated: result.stories.length,
    verified: verified.length,
    saved_drafts: saved.length,
    ids: saved.map(row => row.id),
    status: "draft",
    published: 0,
    note: "All saved stories remain unpublished drafts. Review and approve them separately."
  };
}

export default async function handler(req, res) {
  cors(req, res);
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return json(res, { error: "Method not allowed." }, 405);
  }

  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!isOwner(user)) return json(res, { error: "Owner access required." }, 403);

    const body = await parseJsonBody(req);
    const result = await createGeminiDraftResearch({
      from: String(body.from || ""),
      to: String(body.to || ""),
      user,
      authHeader: req.headers.authorization || ""
    });
    return json(res, result, result.saved_drafts ? 201 : 200);
  } catch (error) {
    console.error("[TopStoryDesk Gemini draft research] " + String(error?.message || "Research failed").slice(0, 220));
    return json(res, { error: String(error?.message || "Gemini draft research failed").slice(0, 240) }, error.status || 500);
  }
}

export const config = { maxDuration: 300 };
