import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hashtagLine, renderPostPage, writePostSite, XhsPostSchema, type XhsPost } from "./yunyun-page.ts";

const post: XhsPost = {
  slug: "2026-12-08-test",
  date: "2026-12-08",
  topic: "测试 <script>",
  titles: ["标题一", "标题二"],
  body: "第一段\n第二段 & 更多",
  tags: ["AI落地", "#企业数字化"],
};

describe("yunyun 小红书 page", () => {
  it("joins tags as hashtags without doubling #", () => {
    expect(hashtagLine(post.tags)).toBe("#AI落地 #企业数字化");
  });

  it("escapes text and offers one-click copy of title 1 + body + tags", () => {
    const html = renderPostPage(post);
    expect(html).toContain("测试 &lt;script&gt;");
    expect(html).not.toContain("测试 <script>");
    expect(html).toContain("标题一\n\n第一段\n第二段 &amp; 更多\n\n#AI落地 #企业数字化");
    expect(html).toContain('name="robots" content="noindex"');
  });

  it("rejects slugs that are not URL-safe", () => {
    expect(() => XhsPostSchema.parse({ ...post, slug: "云云 post" })).toThrow();
  });

  it("writes the post, keeps other posts in the list, and replaces a post with the same slug", () => {
    const site = fs.mkdtempSync(path.join(os.tmpdir(), "yy-"));
    const logo = path.join(site, "logo-src.svg");
    fs.writeFileSync(logo, "<svg/>");
    writePostSite(site, { ...post, slug: "a", topic: "A" }, logo);
    writePostSite(site, { ...post, slug: "b", topic: "B" }, logo);
    writePostSite(site, { ...post, slug: "a", topic: "A2" }, logo);
    const manifest = JSON.parse(fs.readFileSync(path.join(site, "yunyun", "posts.json"), "utf8"));
    expect(manifest.map((p: XhsPost) => p.topic).sort()).toEqual(["A2", "B"]);
    expect(fs.existsSync(path.join(site, "yunyun", "a", "index.html"))).toBe(true);
    expect(fs.existsSync(path.join(site, "yunyun", "logo.svg"))).toBe(true);
  });
});
