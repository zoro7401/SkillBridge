import { isAllowedByRobots, sleep, USER_AGENT } from "./sourceUtils.js";

const ROBOTS_URL = "https://learn.microsoft.com/robots.txt";
const CATALOG_URL = "https://learn.microsoft.com/api/catalog/?type=learningPaths&locale=en-us";

function normalizeLearningPath(item) {
  if (!item || !item.title || !item.url) return null;

  const durationMinutes = Number(item.duration_in_minutes);
  const skills = Array.isArray(item.roles) && item.roles.length > 0
    ? item.roles.slice(0, 6).map(String)
    : Array.isArray(item.products)
      ? item.products.slice(0, 6).map(String)
      : [];

  return {
    title: String(item.title).trim(),
    provider: "Microsoft Learn",
    url: String(item.url).trim(),
    description: item.summary ? String(item.summary).trim() : null,
    skills,
    level: Array.isArray(item.levels) && item.levels[0] ? String(item.levels[0]) : null,
    duration: Number.isFinite(durationMinutes) && durationMinutes > 0
      ? `${Math.max(1, Math.round(durationMinutes / 60))}h`
      : null,
    price: "Free",
    rating: null,
    image: item.icon_url ? String(item.icon_url).trim() : null,
  };
}

export async function fetchCourses() {
  const allowed = await isAllowedByRobots(ROBOTS_URL, "/api/catalog/");
  if (!allowed) {
    console.warn("[CourseScraper:Microsoft Learn] Catalog path disallowed by robots.txt.");
    return [];
  }

  await sleep(500);
  const response = await fetch(CATALOG_URL, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`Microsoft Learn catalog returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  const learningPaths = Array.isArray(payload?.learningPaths) ? payload.learningPaths.slice(0, 20) : [];
  return learningPaths.map(normalizeLearningPath);
}
