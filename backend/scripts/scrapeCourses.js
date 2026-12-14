import "dotenv/config";
import { runAllCourseScrapers } from "../src/services/courseScraper.js";

runAllCourseScrapers()
  .then((summary) => {
    console.log("Course scrape complete:", JSON.stringify(summary, null, 2));
    if (summary.databaseError || summary.sources.some((source) => source.error)) {
      process.exitCode = 1;
    }
  })
  .catch((error) => {
    console.error("Course scrape failed:", error);
    process.exitCode = 1;
  });
