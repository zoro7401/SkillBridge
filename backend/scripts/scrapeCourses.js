import "dotenv/config";
import { runCourseScraper } from "../src/services/courseScraper.js";

runCourseScraper({ limit: 25 })
  .then((result) => {
    console.log("Scrape complete:", result);
    process.exit(0);
  })
  .catch((err) => {
    console.error("Scrape failed:", err);
    process.exit(1);
  });
