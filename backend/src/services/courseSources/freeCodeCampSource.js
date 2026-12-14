import { isAllowedByRobots, sleep, USER_AGENT } from "./sourceUtils.js";

const ROBOTS_URL = "https://www.freecodecamp.org/robots.txt";
const RSS_URL = "https://www.freecodecamp.org/news/rss/";

function extractTag(xml, tag) {
  const match = xml.match(
    new RegExp(`<${tag}[^>]*>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))\\s*<\\/${tag}>`, "i")
  );
  return (match?.[1] ?? match?.[2] ?? "").trim();
}

function decodeXmlText(value) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchCourses() {
  const allowed = await isAllowedByRobots(ROBOTS_URL, "/news/rss/");
  if (!allowed) {
    console.warn("[CourseScraper:freeCodeCamp] RSS path disallowed by robots.txt.");
    return [];
  }

  await sleep(500);
  const response = await fetch(RSS_URL, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`freeCodeCamp RSS returned HTTP ${response.status}`);
  }

  const xml = await response.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  return items.slice(0, 20).map((itemXml) => ({
    title: decodeXmlText(extractTag(itemXml, "title")),
    provider: "freeCodeCamp",
    url: decodeXmlText(extractTag(itemXml, "link")),
    description: decodeXmlText(extractTag(itemXml, "description")).slice(0, 400) || null,
    skills: [],
    level: null,
    duration: null,
    price: null,
    rating: null,
    image: null,
  }));
}
