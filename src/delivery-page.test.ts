import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { deliveryEntry, driveLinks, renderDeliveryPage, renderIndex, videoExpiresAt, writeDeliverySite } from "./delivery-page.ts";
import { parseVideoId } from "./drive-upload.ts";

const platform = (s: string) => ({ title: `${s} title`, caption: `${s} caption </script><b>`, cta: `${s} cta`, hashtags: ["NDIS"], cover_text: `${s} cover` });
const set = (s: string) => ({ youtube: platform(s), facebook: platform(s), xiaohongshu: platform(s), wechat_channels: platform(s) });
const publishing = { zh: set("中"), en: set("en") };
const job = {
  id: "2026-12-01-m25kax",
  topic: "NDIS 参与者满65岁：必须转到老年护理吗？",
  language: "ZH",
  aspect: "9x16",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T01:00:00Z",
} as never;

/** The JSON the page renders from. */
const pageData = (html: string) => JSON.parse(html.match(/<script type="application\/json" id="data">(.*?)<\/script>/s)![1]);

describe("videoExpiresAt / deliveryEntry", () => {
  it("expires retentionDays after the last update, like retention.ts", () => {
    expect(videoExpiresAt(job, 30).toISOString()).toBe("2026-12-31T01:00:00.000Z");
    expect(deliveryEntry(job, "abc", 30)).toMatchObject({ id: "2026-12-01-m25kax", expiresAt: "2026-12-31T01:00:00.000Z", driveFileId: "abc" });
  });
});

describe("renderDeliveryPage", () => {
  const html = renderDeliveryPage(deliveryEntry(job, "FILE_1", 30), publishing);

  it("embeds both languages, all platforms and the Drive links", () => {
    const data = pageData(html);
    expect(data.publishing.zh.xiaohongshu.title).toBe("中 title");
    expect(data.publishing.en.wechat_channels.caption).toContain("en caption");
    expect(data.platformOrder).toEqual(["youtube", "facebook", "xiaohongshu", "wechat_channels"]);
    expect(data.links).toEqual(driveLinks("FILE_1"));
    expect(data.links.download).toBe("https://drive.google.com/uc?export=download&id=FILE_1");
  });

  it("cannot be broken out of by copy text, and is not indexed", () => {
    expect(html).not.toContain("</script><b>");
    expect(html).toContain('<meta name="robots" content="noindex,nofollow" />');
    expect(html).toContain('data-lang="en"');
  });

  it("has no video links when the upload is missing", () => {
    expect(pageData(renderDeliveryPage(deliveryEntry(job, null, 30), publishing)).links).toBeNull();
  });
});

describe("writeDeliverySite", () => {
  it("writes the page and keeps one manifest entry per job", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lah-site-"));
    writeDeliverySite(dir, deliveryEntry(job, null, 30), publishing);
    writeDeliverySite(dir, deliveryEntry(job, "FILE_2", 30), publishing);
    writeDeliverySite(dir, { ...deliveryEntry(job, "X", 30), id: "older", date: "2026-11-01" }, publishing);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, "videos.json"), "utf8"));
    expect(manifest.map((e: { id: string }) => e.id).sort()).toEqual(["2026-12-01-m25kax", "older"]);
    expect(manifest.find((e: { id: string }) => e.id === "2026-12-01-m25kax").driveFileId).toBe("FILE_2");
    expect(fs.existsSync(path.join(dir, "2026-12-01-m25kax", "index.html"))).toBe(true);
    const index = pageData(fs.readFileSync(path.join(dir, "index.html"), "utf8"));
    expect(index.map((e: { id: string }) => e.id)).toEqual(["2026-12-01-m25kax", "older"]); // newest first
  });

  it("renders an empty index", () => {
    expect(pageData(renderIndex([]))).toEqual([]);
  });
});

describe("parseVideoId", () => {
  it("takes the first file id from rclone lsjson", () => {
    expect(parseVideoId('[{"Name":"a.mp4","IsDir":false,"ID":"1Ahk"}]')).toBe("1Ahk");
    expect(parseVideoId("[]")).toBeNull();
    expect(parseVideoId("")).toBeNull();
  });
});
