// Topic picks made on GitHub (decision 12) are turned into NotebookLM videos on this Mac (decision 14).
// The pick lives in the repo as site/pick/<round>/{topics,choice}.json; this reads them from origin/main
// with git (fetch + show), so the working tree is never touched.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export interface PickTopic {
  title: string;
  title_en: string;
  summary: string;
}

export interface PickRound {
  id: string;
  topics: PickTopic[];
  choice: { topic: number; picked_at: string } | null;
}

export interface PendingPick {
  round: string;
  topic: string;
  coreQuestion: string;
}

/**
 * Picks that should become a video now: picked, not handled yet, not a test round, and picked within
 * `maxAgeDays` (an old pick found after the Mac was off for days is skipped; start it by hand instead).
 * Oldest first.
 */
export function pendingPicks(rounds: PickRound[], handled: Set<string>, now: Date, maxAgeDays: number): PendingPick[] {
  const minTime = now.getTime() - maxAgeDays * 24 * 60 * 60 * 1000;
  return rounds
    .filter((r) => r.choice && !handled.has(r.id) && !r.id.startsWith("test-"))
    .filter((r) => new Date(r.choice!.picked_at).getTime() >= minTime)
    .filter((r) => r.topics[r.choice!.topic - 1])
    .sort((a, b) => a.choice!.picked_at.localeCompare(b.choice!.picked_at))
    .map((r) => {
      const t = r.topics[r.choice!.topic - 1]!;
      return { round: r.id, topic: t.title, coreQuestion: t.summary };
    });
}

const git = async (repoDir: string, args: string[]) => (await run("git", args, { cwd: repoDir, timeout: 2 * 60 * 1000 })).stdout;

/** All pick rounds on origin/main (after a fetch). */
export async function readRounds(repoDir: string, ref = "origin/main"): Promise<PickRound[]> {
  await git(repoDir, ["fetch", "-q", "origin", "main"]);
  const names = (await git(repoDir, ["ls-tree", "--name-only", `${ref}:site/pick`])).split("\n").filter(Boolean);
  const rounds: PickRound[] = [];
  for (const id of names) {
    const show = (f: string) => git(repoDir, ["show", `${ref}:site/pick/${id}/${f}`]).then(JSON.parse, () => null);
    const topics = (await show("topics.json")) as PickTopic[] | null;
    if (!Array.isArray(topics)) continue;
    rounds.push({ id, topics, choice: await show("choice.json") });
  }
  return rounds;
}
