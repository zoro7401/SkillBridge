export const USER_AGENT = "SkillBridge-CourseScraper/1.0";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function isAllowedByRobots(robotsUrl, targetPath) {
  try {
    const response = await fetch(robotsUrl, { headers: { "User-Agent": USER_AGENT } });
    if (!response.ok) return true;

    const lines = (await response.text()).split(/\r?\n/);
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
        if (disallowed && targetPath.startsWith(disallowed)) return false;
      }
    }
    return true;
  } catch (error) {
    console.warn(`[CourseScraper] Could not read ${robotsUrl}: ${error.message}. Continuing.`);
    return true;
  }
}
