import { describe, expect, it } from "vitest";
import path from "node:path";
import { buildComposeArgs, findEndCardStart, outroPath, parseSignalstats, watermarkPath } from "./compose.ts";

describe("findEndCardStart", () => {
  it("returns where the trailing run of uniform frames begins", () => {
    const frames = [
      { t: 58, spread: 120 },
      { t: 58.5, spread: 90 },
      { t: 59, spread: 3 },
      { t: 60, spread: 5 },
      { t: 61, spread: 4 },
    ];
    expect(findEndCardStart(frames, 61.8)).toBe(59);
  });

  it("keeps the whole video when the uniform run is too short to be a card", () => {
    const frames = [
      { t: 60, spread: 100 },
      { t: 61.5, spread: 2 },
    ];
    expect(findEndCardStart(frames, 61.8)).toBe(61.8);
  });

  it("ignores uniform frames that are not at the end", () => {
    const frames = [
      { t: 55, spread: 1 },
      { t: 56, spread: 1 },
      { t: 61, spread: 80 },
    ];
    expect(findEndCardStart(frames, 61.8)).toBe(61.8);
  });
});

describe("parseSignalstats", () => {
  it("pairs YLOW and YHIGH per frame and adds the seek offset", () => {
    const out = [
      "frame:0    pts:0       pts_time:0",
      "lavfi.signalstats.YLOW=20",
      "lavfi.signalstats.YHIGH=200",
      "frame:1    pts:1       pts_time:0.1",
      "lavfi.signalstats.YLOW=240",
      "lavfi.signalstats.YHIGH=243",
    ].join("\n");
    expect(parseSignalstats(out, 50)).toEqual([
      { t: 50, spread: 180 },
      { t: 50.1, spread: 3 },
    ]);
  });
});

describe("buildComposeArgs", () => {
  const base = {
    raw: "raw.mp4",
    cut: 58.8,
    rawHasAudio: true,
    outro: "outro.mp4",
    outroDuration: 6,
    outroHasAudio: false,
    watermark: "badge.png",
    aspect: "9x16" as const,
    out: "final.mp4",
  };

  it("trims, watermarks bottom-right and concatenates the outro", () => {
    const args = buildComposeArgs(base);
    const graph = args[args.indexOf("-filter_complex") + 1];
    expect(graph).toContain("trim=0:58.800");
    expect(graph).toContain("scale=1080:1920");
    expect(graph).toContain("overlay=W-w-32:H-h-32:shortest=1");
    expect(graph).toContain("anullsrc=r=48000:cl=stereo,atrim=0:6.000[a1]");
    expect(graph).toContain("concat=n=2:v=1:a=1");
    expect(args.at(-1)).toBe("final.mp4");
  });

  it("uses the outro's own audio when it has a voice-over", () => {
    const graph = buildComposeArgs({ ...base, outroHasAudio: true }).join(" ");
    expect(graph).toContain("[1:a]aresample=48000");
  });

  it("fits landscape videos to 1920x1080", () => {
    const graph = buildComposeArgs({ ...base, aspect: "16x9" }).join(" ");
    expect(graph).toContain("scale=1920:1080");
  });
});

describe("brand assets", () => {
  it("prefers the .mov outro (voice-over) and falls back to .mp4", () => {
    expect(path.basename(outroPath("ZH", "9x16", "loveathome"))).toBe("outro_ZH_9x16.mov");
    expect(path.basename(outroPath("EN", "16x9", "loveathome"))).toBe("outro_EN_16x9.mp4");
  });

  it("uses the brand's own outro and watermark", () => {
    expect(outroPath("ZH", "9x16", "yunyun")).toContain(path.join("brands", "yunyun", "assets"));
    expect(watermarkPath("yunyun")).toContain(path.join("brands", "yunyun", "assets"));
    expect(watermarkPath()).toContain(path.join("brands", "loveathome", "assets"));
  });

  it("fails clearly when a brand has no outro for that format", () => {
    expect(() => outroPath("EN", "16x9", "yunyun")).toThrow(/No outro for EN 16x9/);
  });
});
