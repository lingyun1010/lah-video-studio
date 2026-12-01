import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  buildArgs,
  childEnv,
  interpretResult,
  parseJsonText,
  progressFrom,
  runClaude,
  runClaudeJson,
} from "./claude-cli.ts";

describe("buildArgs", () => {
  it("runs headless with no tools by default", () => {
    const args = buildArgs({ model: "claude-opus-5-5", effort: "medium" });
    expect(args.slice(0, 4)).toEqual(["-p", "--output-format", "stream-json", "--verbose"]);
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(args).not.toContain("--allowedTools");
    expect(args).toEqual(expect.arrayContaining(["--model", "claude-opus-5-5", "--effort", "medium", "--safe-mode"]));
  });

  it("allows only the named tools and passes the JSON schema", () => {
    const args = buildArgs({ model: "m", tools: ["WebSearch", "WebFetch"], jsonSchema: { type: "object" } });
    expect(args[args.indexOf("--tools") + 1]).toBe("WebSearch,WebFetch");
    expect(args[args.indexOf("--allowedTools") + 1]).toBe("WebSearch,WebFetch");
    expect(args[args.indexOf("--json-schema") + 1]).toBe('{"type":"object"}');
  });
});

describe("childEnv", () => {
  it("drops API keys and Claude session variables so the subscription login is used", () => {
    const env = childEnv({ PATH: "/bin", ANTHROPIC_API_KEY: "x", ANTHROPIC_BASE_URL: "y", CLAUDECODE: "1", CLAUDE_CODE_X: "1" });
    expect(env).toEqual({ PATH: "/bin" });
  });

  it("keeps the subscription OAuth token used in GitHub Actions", () => {
    const env = childEnv({ PATH: "/bin", CLAUDE_CODE_OAUTH_TOKEN: "t", CLAUDECODE: "1" });
    expect(env).toEqual({ PATH: "/bin", CLAUDE_CODE_OAUTH_TOKEN: "t" });
  });
});

describe("progressFrom", () => {
  it("reports web searches and fetches", () => {
    const ev = (name: string, input: object) => ({
      type: "assistant",
      message: { content: [{ type: "tool_use", name, input }] },
    });
    expect(progressFrom(ev("WebSearch", { query: "My Aged Care fees" }))).toBe("Searching: My Aged Care fees");
    expect(progressFrom(ev("WebFetch", { url: "https://ndis.gov.au" }))).toBe("Reading: https://ndis.gov.au");
    expect(progressFrom({ type: "user" })).toBeUndefined();
  });
});

describe("interpretResult", () => {
  it("returns text and structured output", () => {
    const r = interpretResult({ type: "result", subtype: "success", result: " hi ", structured_output: { a: 1 } });
    expect(r).toEqual({ text: "hi", structured: { a: 1 } });
  });

  it("turns auth errors into a login hint", () => {
    expect(() =>
      interpretResult({ type: "result", subtype: "success", is_error: true, result: "Failed to authenticate" }),
    ).toThrow(/claude auth login/);
  });

  it("rejects non-success results", () => {
    expect(() => interpretResult({ type: "result", subtype: "error_max_turns" })).toThrow(/error_max_turns/);
  });
});

describe("parseJsonText", () => {
  it("accepts plain or fenced JSON", () => {
    expect(parseJsonText('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonText('Here:\n```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(() => parseJsonText("no json")).toThrow(/did not return JSON/);
  });
});

/** A stand-in `claude` binary: echoes stdin into a stream-json transcript. */
function fakeClaude(script: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fake-claude-"));
  const bin = path.join(dir, "claude");
  fs.writeFileSync(bin, `#!/usr/bin/env node\n${script}\n`, { mode: 0o755 });
  return bin;
}

describe("runClaude (spawn)", () => {
  it("sends the prompt on stdin, streams progress and returns the result", async () => {
    const bin = fakeClaude(`
      let input = "";
      process.stdin.on("data", (d) => (input += d));
      process.stdin.on("end", () => {
        const out = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
        out({ type: "system", subtype: "init" });
        out({ type: "assistant", message: { content: [{ type: "tool_use", name: "WebSearch", input: { query: "q1" } }] } });
        const schema = process.argv[process.argv.indexOf("--json-schema") + 1];
        if (process.argv.includes("--json-schema") && JSON.parse(schema).$schema) { console.error("bad $schema"); process.exit(1); }
        out({ type: "result", subtype: "success", is_error: false, result: "echo: " + input,
              structured_output: process.argv.includes("--json-schema") ? { topics: ["x"] } : undefined });
      });
    `);
    const progress: string[] = [];
    const res = await runClaude({ bin, prompt: "long prompt", model: "m", onProgress: (m) => progress.push(m) });
    expect(res.text).toBe("echo: long prompt");
    expect(progress).toEqual(["Searching: q1"]);

    const json = await runClaudeJson(z.object({ topics: z.array(z.string()) }), { bin, prompt: "p", model: "m" });
    expect(json).toEqual({ topics: ["x"] });
  });

  it("explains a missing binary", async () => {
    await expect(runClaude({ bin: "/nonexistent/claude", prompt: "p", model: "m" })).rejects.toThrow(/not found/);
  });

  it("reports a crash without a result line", async () => {
    const bin = fakeClaude(`process.stdin.resume(); process.stdin.on("end", () => { console.error("boom"); process.exit(3); });`);
    await expect(runClaude({ bin, prompt: "p", model: "m" })).rejects.toThrow(/code 3.*boom/);
  });
});
