// Weekly topic suggestions (run by launchd every Monday, or by hand): npm run weekly
import { suggestTopics } from "../claude.ts";
import { latestTopics, recentTopicTitles, saveTopics } from "../db.ts";
import { purgeExpiredVideos } from "../retention.ts";
import { config } from "../config.ts";

const topics = await suggestTopics(recentTopicTitles());
saveTopics(
  new Date().toLocaleDateString("en-CA"),
  topics.map((t) => ({ ...t, sources: JSON.stringify(t.sources), time_sensitive: t.time_sensitive ? 1 : 0 })),
);
for (const t of latestTopics()) console.log(`- ${t.title_zh} / ${t.title_en}`);
const purged = await purgeExpiredVideos(config.retentionDays);
if (purged) console.log(`Deleted ${purged} expired video(s)`);
