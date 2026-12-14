import { createHash } from "node:crypto";
import { supabase } from "../config/supabase.js";
import { fetchCourses as fetchTavilyCourses } from "./courseSources/tavilySource.js";
import { fetchCourses as fetchMicrosoftLearnCourses } from "./courseSources/microsoftLearnSource.js";
import { fetchCourses as fetchFreeCodeCampCourses } from "./courseSources/freeCodeCampSource.js";

const SOURCES = [
  { name: "Tavily", fetchCourses: fetchTavilyCourses },
  { name: "Microsoft Learn", fetchCourses: fetchMicrosoftLearnCourses },
  { name: "freeCodeCamp", fetchCourses: fetchFreeCodeCampCourses },
];

function cleanText(value, maxLength) {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim().slice(0, maxLength);
  return cleaned || null;
}

function parseHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export function normalizeCourse(item) {
  if (!item || typeof item !== "object") return null;

  const title = cleanText(item.title, 255);
  const parsedUrl = parseHttpUrl(item.url);
  if (!title || !parsedUrl) return null;

  const url = parsedUrl.toString();
  const provider = cleanText(item.provider, 100) || parsedUrl.hostname.replace(/^www\./i, "");
  const skills = Array.isArray(item.skills)
    ? [...new Set(item.skills.map((skill) => cleanText(skill, 80)).filter(Boolean))].slice(0, 12)
    : [];
  const ratingValue = item.rating === null || item.rating === undefined || item.rating === ""
    ? null
    : Number(item.rating);
  const imageUrl = parseHttpUrl(item.image);
  const id = `course-${createHash("sha256").update(url).digest("hex").slice(0, 32)}`;

  return {
    id,
    title,
    provider,
    url,
    description: cleanText(item.description, 500),
    skills,
    level: cleanText(item.level, 80),
    duration: cleanText(item.duration, 80),
    price: cleanText(item.price, 80),
    rating: Number.isFinite(ratingValue) && ratingValue >= 0 && ratingValue <= 5 ? ratingValue : null,
    image: imageUrl ? imageUrl.toString() : null,
    scraped_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function createSourceStats(name) {
  return {
    source: name,
    resultsReturned: 0,
    inserted: 0,
    updated: 0,
    skippedInvalid: 0,
    skippedDuplicate: 0,
    skipped: 0,
  };
}

function summarizeSources(sourceRuns) {
  const sources = sourceRuns.map(({ stats }) => ({
    ...stats,
    skipped: stats.skippedInvalid + stats.skippedDuplicate,
  }));
  const totals = sources.reduce(
    (sum, source) => ({
      resultsReturned: sum.resultsReturned + source.resultsReturned,
      inserted: sum.inserted + source.inserted,
      updated: sum.updated + source.updated,
      skippedInvalid: sum.skippedInvalid + source.skippedInvalid,
      skippedDuplicate: sum.skippedDuplicate + source.skippedDuplicate,
    }),
    { resultsReturned: 0, inserted: 0, updated: 0, skippedInvalid: 0, skippedDuplicate: 0 }
  );
  totals.skipped = totals.skippedInvalid + totals.skippedDuplicate;

  return {
    sources,
    totals,
    tavilyResultsReturned: sources.find((source) => source.source === "Tavily")?.resultsReturned ?? 0,
  };
}

async function saveFetchedCourses(sourceRuns) {
  const coursesByUrl = new Map();
  for (const { stats, candidates } of sourceRuns) {
    for (const candidate of candidates) {
      const course = normalizeCourse(candidate);
      if (!course) {
        stats.skippedInvalid += 1;
        continue;
      }
      if (coursesByUrl.has(course.url)) {
        stats.skippedDuplicate += 1;
        continue;
      }
      coursesByUrl.set(course.url, { course, stats });
    }
  }

  const entries = [...coursesByUrl.values()];
  if (entries.length === 0) return summarizeSources(sourceRuns);

  const urls = entries.map(({ course }) => course.url);
  const { data: existingCourses, error: lookupError } = await supabase
    .from("courses")
    .select("id, url")
    .in("url", urls);

  if (lookupError) {
    const databaseError = `Could not check existing courses: ${lookupError.message}`;
    console.error(`[CourseScraper] ${databaseError}`);
    return { ...summarizeSources(sourceRuns), databaseError };
  }

  const existingByUrl = new Map((existingCourses || []).map((course) => [course.url, course.id]));
  const records = entries.map(({ course }) => ({
    ...course,
    id: existingByUrl.get(course.url) || course.id,
  }));

  const { error: upsertError } = await supabase
    .from("courses")
    .upsert(records, { onConflict: "url" });

  if (upsertError) {
    const databaseError = `Could not save courses: ${upsertError.message}`;
    console.error(`[CourseScraper] ${databaseError}`);
    return { ...summarizeSources(sourceRuns), databaseError };
  }

  for (const { course, stats } of entries) {
    if (existingByUrl.has(course.url)) {
      stats.updated += 1;
    } else {
      stats.inserted += 1;
    }
  }

  return summarizeSources(sourceRuns);
}

export async function runAllCourseScrapers() {
  const sourceRuns = await Promise.all(
    SOURCES.map(async ({ name, fetchCourses }) => {
      const stats = createSourceStats(name);
      try {
        const candidates = await fetchCourses();
        if (!Array.isArray(candidates)) {
          throw new Error("Source fetchCourses() must return an array.");
        }
        stats.resultsReturned = candidates.length;
        return { stats, candidates };
      } catch (error) {
        stats.error = error.message || "Unknown source error";
        console.error(`[CourseScraper:${name}] Failed; continuing with other sources: ${stats.error}`);
        return { stats, candidates: [] };
      }
    })
  );

  const summary = await saveFetchedCourses(sourceRuns);
  console.log("[CourseScraper] Run summary:", JSON.stringify(summary));
  return summary;
}
