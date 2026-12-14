import { tavily } from "@tavily/core";
import { sleep } from "./sourceUtils.js";

export const SEARCH_QUERIES = [
  "free python course",
  "web development course",
  "machine learning course",
  "data structures and algorithms course",
  "SQL course",
  "React course",
];

const COURSE_DOMAINS = [
  "freecodecamp.org",
  "coursera.org",
  "edx.org",
  "nptel.ac.in",
  "udemy.com",
  "khanacademy.org",
  "ocw.mit.edu",
  "futurelearn.com",
  "udacity.com",
  "codecademy.com",
];
const RESULTS_PER_QUERY = 5;
const MAX_API_CALLS_PER_RUN = 6;
const REQUEST_DELAY_MS = 600;
const REQUEST_TIMEOUT_SECONDS = 30;

const PROVIDERS_BY_DOMAIN = {
  "freecodecamp.org": "freeCodeCamp",
  "coursera.org": "Coursera",
  "edx.org": "edX",
  "nptel.ac.in": "NPTEL",
  "udemy.com": "Udemy",
  "khanacademy.org": "Khan Academy",
  "ocw.mit.edu": "MIT OpenCourseWare",
  "futurelearn.com": "FutureLearn",
  "udacity.com": "Udacity",
  "codecademy.com": "Codecademy",
};

const COURSE_PATHS_BY_DOMAIN = {
  "freecodecamp.org": /^\/learn\/[^/]+\/?$/i,
  "coursera.org": /^\/(?:learn|specializations|professional-certificates|projects)\/[^/]+\/?$/i,
  "edx.org": /^\/(?:course|courses|learn|professional-certificate)\/[^/]+\/?$/i,
  "nptel.ac.in": /^(?:\/noc\d+_[^/]+\/(?:preview|course)|\/courses\/\d+)\/?$/i,
  "udemy.com": /^\/course\/[^/]+\/?$/i,
  "khanacademy.org": /^\/(?:math|science|computing|humanities|economics-finance-domain)\/[^/]+(?:\/[^/]+)?\/?$/i,
  "ocw.mit.edu": /^\/courses\/[^/]+\/?$/i,
  "futurelearn.com": /^\/courses\/[^/]+\/?$/i,
  "udacity.com": /^\/(?:course|courses)\/[^/]+\/?$/i,
  "codecademy.com": /^\/learn\/(?:paths|courses|skills)\/[^/]+\/?$/i,
};

const SKILL_KEYWORDS = [
  ["Python", /\bpython\b/i],
  ["React", /\breact\b/i],
  ["SQL", /\bsql\b/i],
  ["Java", /\bjava\b/i],
  ["Machine Learning", /\bmachine learning\b/i],
  ["Data Structures", /\bdata structures?\b/i],
  ["Algorithms", /\balgorithms?\b/i],
  ["Web Development", /\bweb development\b/i],
  ["JavaScript", /\bjavascript\b/i],
  ["TypeScript", /\btypescript\b/i],
  ["HTML", /\bhtml\b/i],
  ["CSS", /\bcss\b/i],
  ["Node.js", /\bnode\.js\b/i],
  ["C++", /(^|[^a-z0-9])c\+\+(?=$|[^a-z0-9])/i],
  ["C#", /(^|[^a-z0-9])c#(?=$|[^a-z0-9])/i],
  ["AWS", /\baws\b/i],
  ["Cloud Computing", /\bcloud computing\b/i],
  ["Cybersecurity", /\bcyber\s?security\b/i],
  ["Computer Science", /\bcomputer science\b/i],
  ["Statistics", /\bstatistics\b/i],
  ["Tableau", /\btableau\b/i],
];

function deriveProvider(url) {
  const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  const domain = Object.keys(PROVIDERS_BY_DOMAIN)
    .find((candidate) => hostname === candidate || hostname.endsWith(`.${candidate}`));
  return domain ? PROVIDERS_BY_DOMAIN[domain] : hostname;
}

function isCoursePage(url) {
  try {
    const parsedUrl = new URL(url);
    const hostname = parsedUrl.hostname.toLowerCase().replace(/^www\./, "");
    const domain = Object.keys(COURSE_PATHS_BY_DOMAIN)
      .find((candidate) => hostname === candidate || hostname.endsWith(`.${candidate}`));
    return Boolean(domain && COURSE_PATHS_BY_DOMAIN[domain].test(parsedUrl.pathname));
  } catch {
    return false;
  }
}

function inferSkills(text) {
  return SKILL_KEYWORDS
    .filter(([, pattern]) => pattern.test(text))
    .map(([skill]) => skill);
}

function inferLevel(text) {
  const match = text.match(/\b(beginner|intermediate|advanced)\b/i);
  return match ? `${match[1][0].toUpperCase()}${match[1].slice(1).toLowerCase()}` : null;
}

function inferDuration(text) {
  const match = text.match(/\b\d+(?:\.\d+)?\s*(?:hours?|hrs?|minutes?|mins?|weeks?|months?|days?)\b/i);
  return match ? match[0].replace(/\s+/g, " ").trim() : null;
}

function inferPrice(text) {
  if (/\bfree\b/i.test(text)) return "Free";
  const match = text.match(/(?:USD|INR|EUR|GBP)\s?\d+(?:[.,]\d{1,2})?|[$€£₹]\s?\d+(?:[.,]\d{1,2})?/i);
  return match ? match[0].replace(/\s+/g, " ").trim() : null;
}

function getImage(result) {
  const firstImage = Array.isArray(result?.images) ? result.images[0] : null;
  if (typeof firstImage === "string") return firstImage;
  return typeof firstImage?.url === "string" ? firstImage.url : null;
}

function toCourse(result) {
  const title = typeof result?.title === "string" ? result.title : "";
  const description = typeof result?.content === "string" ? result.content : "";
  const combinedText = `${title} ${description}`;
  const url = result?.url;
  const isCourse = isCoursePage(url);

  let provider = null;
  try {
    provider = deriveProvider(url);
  } catch {
    provider = null;
  }

  return {
    title: isCourse ? title : null,
    provider,
    url,
    description: description.slice(0, 500) || null,
    skills: inferSkills(combinedText),
    level: inferLevel(combinedText),
    duration: inferDuration(combinedText),
    price: inferPrice(combinedText),
    rating: null,
    image: getImage(result),
  };
}

export async function fetchCourses() {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("TAVILY_API_KEY is missing. Add it to backend/.env; no Tavily searches were made.");
  }

  const client = tavily({ apiKey });
  const courses = [];
  let totalResultsReturned = 0;
  const queries = SEARCH_QUERIES.slice(0, MAX_API_CALLS_PER_RUN);

  for (const [index, query] of queries.entries()) {
    if (index > 0) await sleep(REQUEST_DELAY_MS);
    const response = await client.search(query, {
      searchDepth: "basic",
      maxResults: RESULTS_PER_QUERY,
      includeDomains: COURSE_DOMAINS,
      includeDomainsMode: "restrict",
      includeImages: true,
      includeUsage: true,
      timeout: REQUEST_TIMEOUT_SECONDS,
    });
    const results = Array.isArray(response?.results) ? response.results.slice(0, RESULTS_PER_QUERY) : [];
    totalResultsReturned += results.length;
    console.log(`[CourseScraper:Tavily] "${query}" returned ${results.length} results.`);
    courses.push(...results.map(toCourse));
  }

  console.log(
    `[CourseScraper:Tavily] Returned ${totalResultsReturned} search results in ${queries.length} API calls.`
  );
  return courses;
}
