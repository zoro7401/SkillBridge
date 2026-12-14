import { supabase } from "../config/supabase.js";

// GET /api/skills/trending?limit=10
export const getTrendingSkills = async (req, res) => {
  try {
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

    const { data, error } = await supabase
      .from("opportunities")
      .select("skills")
      .eq("status", "Active");

    if (error) {
      console.error("Fetch trending skills error:", error);
      return res.status(500).json({ error: "Failed to load trending skills" });
    }

    const counts = new Map();
    for (const row of data ?? []) {
      const rawSkills = Array.isArray(row.skills)
        ? row.skills
        : typeof row.skills === "string"
          ? row.skills.split(",")
          : [];

      for (const item of rawSkills) {
        if (typeof item !== "string") continue;
        const normalized = item.trim().replace(/\s+/g, " ").toLowerCase();
        if (!normalized) continue;
        counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
      }
    }

    const trending = Array.from(counts.entries())
      .map(([skill, count]) => ({ skill, count }))
      .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill))
      .slice(0, limit);

    return res.status(200).json(trending);
  } catch (error) {
    console.error("Get trending skills error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};
