import { supabase } from "../config/supabase.js";

const MS_LEARN_ROBOTS_URL = "https://learn.microsoft.com/robots.txt";
const MS_LEARN_CATALOG_URL = "https://learn.microsoft.com/api/catalog/?type=learningPaths&locale=en-us";
const USER_AGENT = "SkillBridge-CourseScraper/1.0";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function isAllowedByRobots(robotsUrl, targetPath) {
  try {
    const res = await fetch(robotsUrl, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) return true;
    const text = await res.text();
    const lines = text.split(/\r?\n/);
    let inWildcard = false;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      if (/^User-agent:\s*\*/i.test(line)) {
        inWildcard = true;
      } else if (/^User-agent:/i.test(line)) {
        inWildcard = false;
      } else if (inWildcard && /^Disallow:/i.test(line)) {
        const disallowed = line.replace(/^Disallow:\s*/i, "").trim();
        if (disallowed && targetPath.startsWith(disallowed)) {
          return false;
        }
      }
    }
    return true;
  } catch {
    return true;
  }
}

function normalizeLearningPath(item) {
  if (!item || !item.title || !item.url) return null;
  const durationMinutes = Number(item.duration_in_minutes) || 0;
  const hours = Math.max(1, Math.round(durationMinutes / 60));
  const skills = Array.isArray(item.roles) && item.roles.length > 0
    ? item.roles.slice(0, 6).map((r) => String(r))
    : Array.isArray(item.products)
      ? item.products.slice(0, 6).map((p) => String(p))
      : [];

  return {
    id: `mslearn-${String(item.uid || item.title).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48)}`,
    title: String(item.title).trim(),
    provider: "Microsoft Learn",
    url: String(item.url).trim(),
    description: item.summary ? String(item.summary).trim() : null,
    skills,
    level: Array.isArray(item.levels) && item.levels[0] ? String(item.levels[0]) : "Beginner",
    duration: durationMinutes > 0 ? `${hours}h` : null,
    price: "Free",
    rating: null,
    image: item.icon_url ? String(item.icon_url).trim() : null,
    scraped_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export async function runCourseScraper({ limit = 25 } = {}) {
  console.log("[CourseScraper] Checking robots.txt...");
  const allowed = await isAllowedByRobots(MS_LEARN_ROBOTS_URL, "/api/catalog/");
  if (!allowed) {
    console.warn("[CourseScraper] Disallowed by robots.txt. Aborting.");
    return { inserted: 0, skipped: 0, error: "Disallowed by robots.txt" };
  }

  await sleep(500);

  let payload;
  try {
    console.log("[CourseScraper] Fetching Microsoft Learn catalog...");
    const res = await fetch(MS_LEARN_CATALOG_URL, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    payload = await res.json();
  } catch (err) {
    console.error("[CourseScraper] Failed to fetch catalog:", err.message);
    return { inserted: 0, skipped: 0, error: err.message };
  }

  const rawItems = Array.isArray(payload?.learningPaths) ? payload.learningPaths.slice(0, limit) : [];
  const records = [];
  let skipped = 0;

  for (const item of rawItems) {
    const normalized = normalizeLearningPath(item);
    if (normalized) {
      records.push(normalized);
    } else {
      skipped += 1;
    }
  }

  if (records.length === 0) {
    console.warn("[CourseScraper] No valid course records found.");
    return { inserted: 0, skipped };
  }

  const { data, error } = await supabase
    .from("courses")
    .upsert(records, { onConflict: "url" })
    .select("id");

  if (error) {
    console.error("[CourseScraper] Supabase upsert failed:", error.message);
    return { inserted: 0, skipped, error: error.message };
  }

  const inserted = data?.length ?? records.length;
  console.log(`[CourseScraper] Upserted ${inserted} Microsoft Learn courses (skipped ${skipped}).`);
  return { source: "Microsoft Learn", inserted, skipped };
}

const FCC_ROBOTS_URL = "https://www.freecodecamp.org/robots.txt";
const FCC_RSS_URL = "https://www.freecodecamp.org/news/rss/";

function extractTag(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, "i"));
  return match ? match[1].trim() : "";
}

export async function runFreeCodeCampScraper({ limit = 20 } = {}) {
  console.log("[CourseScraper] Checking freeCodeCamp robots.txt...");
  const allowed = await isAllowedByRobots(FCC_ROBOTS_URL, "/news/rss/");
  if (!allowed) {
    console.warn("[CourseScraper] freeCodeCamp disallowed by robots.txt.");
    return { source: "freeCodeCamp", inserted: 0, skipped: 0, error: "Disallowed by robots.txt" };
  }

  await sleep(500);

  let xml;
  try {
    console.log("[CourseScraper] Fetching freeCodeCamp RSS...");
    const res = await fetch(FCC_RSS_URL, { headers: { "User-Agent": USER_AGENT } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    xml = await res.text();
  } catch (err) {
    console.error("[CourseScraper] Failed to fetch freeCodeCamp RSS:", err.message);
    return { source: "freeCodeCamp", inserted: 0, skipped: 0, error: err.message };
  }

  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const records = [];
  let skipped = 0;

  for (const itemXml of items.slice(0, limit)) {
    const title = extractTag(itemXml, "title");
    const url = extractTag(itemXml, "link");
    const description = extractTag(itemXml, "description").replace(/<[^>]+>/g, "").slice(0, 300);
    if (!title || !url) {
      skipped += 1;
      continue;
    }

    records.push({
      id: `fcc-${Buffer.from(url).toString("base64url").slice(0, 24)}`,
      title,
      provider: "freeCodeCamp",
      url,
      description: description || null,
      skills: ["Programming", "Web Development"],
      level: "Beginner",
      duration: "Self-paced",
      price: "Free",
      rating: null,
      image: null,
      scraped_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  if (records.length === 0) {
    return { source: "freeCodeCamp", inserted: 0, skipped };
  }

  const { data, error } = await supabase
    .from("courses")
    .upsert(records, { onConflict: "url" })
    .select("id");

  if (error) {
    console.error("[CourseScraper] freeCodeCamp upsert failed:", error.message);
    return { source: "freeCodeCamp", inserted: 0, skipped, error: error.message };
  }

  const inserted = data?.length ?? records.length;
  console.log(`[CourseScraper] Upserted ${inserted} freeCodeCamp courses (skipped ${skipped}).`);
  return { source: "freeCodeCamp", inserted, skipped };
}

export async function runAllCourseScrapers({ limit = 20 } = {}) {
  const results = await Promise.allSettled([
    runCourseScraper({ limit }),
    runFreeCodeCampScraper({ limit }),
  ]);

  return results.map((res, idx) =>
    res.status === "fulfilled"
      ? res.value
      : { source: idx === 0 ? "Microsoft Learn" : "freeCodeCamp", inserted: 0, error: res.reason?.message || "Unknown error" }
  );
}
