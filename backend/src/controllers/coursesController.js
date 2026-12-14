import { supabase } from "../config/supabase.js";
import { runAllCourseScrapers } from "../services/courseScraper.js";

const REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
let lastRefreshAt = 0;

const ALLOWED_SORT_FIELDS = {
  newest: { column: "created_at", ascending: false },
  oldest: { column: "created_at", ascending: true },
  title_asc: { column: "title", ascending: true },
  title_desc: { column: "title", ascending: false },
  rating: { column: "rating", ascending: false },
};

function sanitizeText(val) {
  if (typeof val !== "string") return "";
  return val.trim().replace(/[%_]/g, "").slice(0, 120);
}

/**
 * List courses with search, filters (provider, level, skills, price), sorting, and pagination.
 */
export const getCourses = async (req, res) => {
  try {
    const search = sanitizeText(req.query.search);
    const provider = sanitizeText(req.query.provider);
    const level = sanitizeText(req.query.level);
    const price = sanitizeText(req.query.price);
    const skillsParam = sanitizeText(req.query.skills);
    const sortKey = ALLOWED_SORT_FIELDS[req.query.sort] ? req.query.sort : "newest";
    const sortConfig = ALLOWED_SORT_FIELDS[sortKey];

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from("courses")
      .select("*", { count: "exact" })
      .order(sortConfig.column, { ascending: sortConfig.ascending })
      .range(from, to);

    if (provider) {
      query = query.eq("provider", provider);
    }
    if (level) {
      query = query.eq("level", level);
    }
    if (price) {
      query = query.eq("price", price);
    }
    if (skillsParam) {
      const skillsList = skillsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (skillsList.length > 0) {
        query = query.overlaps("skills", skillsList);
      }
    }
    if (search) {
      query = query.or(
        `title.ilike.%${search}%,description.ilike.%${search}%,skills.cs.{${search}}`
      );
    }

    const { data, error, count } = await query;
    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const total = count ?? 0;
    return res.json({
      courses: data || [],
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch courses" });
  }
};

/**
 * Get a single course by ID.
 */
export const getCourseById = async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabase.from("courses").select("*").eq("id", id).single();
    if (error || !data) {
      return res.status(404).json({ error: "Course not found" });
    }
    return res.json({ course: data });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch course" });
  }
};

/**
 * Enroll the authenticated student in a course.
 */
export const enrollInCourse = async (req, res) => {
  try {
    const userId = req.user.id;
    const { courseId } = req.body;
    if (!courseId) {
      return res.status(400).json({ error: "courseId is required" });
    }

    const { data, error } = await supabase
      .from("course_enrollments")
      .upsert(
        {
          user_id: userId,
          course_id: courseId,
          status: "enrolled",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,course_id" }
      )
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.status(201).json({ enrollment: data });
  } catch (err) {
    return res.status(500).json({ error: "Failed to enroll in course" });
  }
};

/**
 * Get all course enrollments for the authenticated student.
 */
export const getMyEnrollments = async (req, res) => {
  try {
    const userId = req.user.id;
    const { data, error } = await supabase
      .from("course_enrollments")
      .select("*, courses(*)")
      .eq("user_id", userId)
      .order("enrolled_at", { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.json({ enrollments: data || [] });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch enrollments" });
  }
};

/**
 * Scrape/ingest courses from a target URL (admin only).
 */
export const scrapeCourses = async (req, res) => {
  try {
    const { url, category = "General", provider = "External" } = req.body;
    if (!url || typeof url !== "string") {
      return res.status(400).json({ error: "A valid url is required" });
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return res.status(400).json({ error: "Invalid URL format" });
    }

    const response = await fetch(parsedUrl.toString(), {
      headers: { "User-Agent": "SkillBridge-CourseScraper/1.0" },
    });
    if (!response.ok) {
      return res.status(502).json({ error: `Upstream returned ${response.status}` });
    }

    const html = await response.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

    const title = titleMatch ? titleMatch[1].trim() : parsedUrl.hostname;
    const description = descMatch ? descMatch[1].trim() : `Scraped from ${parsedUrl.hostname}`;
    const id = `scraped-${Buffer.from(parsedUrl.toString()).toString("base64url").slice(0, 24)}`;

    const courseRecord = {
      id,
      title,
      provider,
      url: parsedUrl.toString(),
      description,
      skills: [category],
      level: "Intermediate",
      duration: "4 weeks",
      price: "Free",
      scraped_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("courses")
      .upsert(courseRecord, { onConflict: "url" })
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.status(201).json({ course: data });
  } catch (err) {
    return res.status(500).json({ error: "Failed to scrape course" });
  }
};

/**
 * Refresh all configured course scraper sources (admin only, with cooldown).
 */
export const refreshAllCourses = async (req, res) => {
  try {
    const now = Date.now();
    const remainingMs = REFRESH_COOLDOWN_MS - (now - lastRefreshAt);
    if (remainingMs > 0) {
      return res.status(429).json({
        error: `Refresh cooldown active. Try again in ${Math.ceil(remainingMs / 1000)}s.`,
      });
    }

    lastRefreshAt = now;
    const summary = await runAllCourseScrapers();
    return res.json({ refreshedAt: new Date(now).toISOString(), ...summary });
  } catch (err) {
    console.error("[Courses] Failed to refresh course sources:", err.message);
    return res.status(500).json({ error: "Failed to refresh courses" });
  }
};
