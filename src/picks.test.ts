import { describe, expect, it } from "vitest";
import { pendingPicks, type PickRound } from "./picks.ts";

const topics = [
  { title: "题一", title_en: "One", summary: "Q1?" },
  { title: "题二", title_en: "Two", summary: "Q2?" },
];
const round = (id: string, pickedAt: string | null, topic = 2): PickRound => ({
  id,
  topics,
  choice: pickedAt ? { topic, picked_at: pickedAt } : null,
});
const now = new Date("2026-12-08T00:00:00Z");

describe("pendingPicks", () => {
  it("returns a recent pick with its topic", () => {
    expect(pendingPicks([round("20261207-1", "2026-12-07T09:00:00Z")], new Set(), now, 4)).toEqual([
      { round: "20261207-1", topic: "题二", coreQuestion: "Q2?" },
    ]);
  });

  it("skips rounds not picked, already handled, test rounds and stale picks", () => {
    const rounds = [
      round("20261207-a", null),
      round("20261207-b", "2026-12-07T09:00:00Z"),
      round("test-20261207-c", "2026-12-07T09:00:00Z"),
      round("20261201-d", "2026-12-01T04:35:14Z"),
    ];
    expect(pendingPicks(rounds, new Set(["20261207-b"]), now, 4)).toEqual([]);
  });

  it("skips a choice that points at a missing topic", () => {
    expect(pendingPicks([round("20261207-e", "2026-12-07T09:00:00Z", 7)], new Set(), now, 4)).toEqual([]);
  });

  it("returns oldest pick first", () => {
    const rounds = [round("r2", "2026-12-07T10:00:00Z"), round("r1", "2026-12-06T10:00:00Z")];
    expect(pendingPicks(rounds, new Set(), now, 4).map((p) => p.round)).toEqual(["r1", "r2"]);
  });
});
