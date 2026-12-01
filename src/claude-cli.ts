// Runs the locally installed Claude Code CLI in headless mode (`claude -p`) instead of calling the
// Anthropic API, so the studio uses the Claude subscription that `claude auth login` set up and
// needs no ANTHROPIC_API_KEY.
import { spawn } from "node:child_process";
import os from "node:os";
import { z } from "zod";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface ClaudeRunOptions {
  prompt: string;
  model: string;
  effort?: Effort;
  /** Built-in tools Claude may use, e.g. ["WebSearch", "WebFetch"]. Empty = no tools. */
  tools?: string[];
  /** JSON Schema for structured output (`--json-schema`). */
  jsonSchema?: object;
  /** Called with a short line whenever Claude starts a tool call (e.g. a web search). */
  onProgress?: (msg: string) => void;
  timeoutMs?: number;
  /** Path to the `claude` binary (default: CLAUDE_BIN or `claude` on PATH). */
  bin?: string;
}

export interface ClaudeRunResult {
  /** Final text answer (`result` field). */
  text: string;
  /** Validated-by-the-CLI structured output when `jsonSchema` was given. */
  structured?: unknown;
}

export function buildArgs(opts: Pick<ClaudeRunOptions, "model" | "effort" | "tools" | "jsonSchema">): string[] {
  const tools = opts.tools ?? [];
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose", // stream-json needs --verbose in print mode
    "--model",
    opts.model,
    // Only the tools we name exist, and nothing that would prompt for permission can run.
    "--tools",
    tools.join(","),
    "--permission-prompts",
    "none",
    // Ignore Lingyun's CLAUDE.md, hooks, plugins and MCP servers: this is a pure text job.
    "--safe-mode",
    "--strict-mcp-config",
    "--no-session-persistence",
  ];
  if (tools.length) args.push("--allowedTools", tools.join(","));
  if (opts.effort) args.push("--effort", opts.effort);
  if (opts.jsonSchema) args.push("--json-schema", JSON.stringify(opts.jsonSchema));
  return args;
}

/**
 * Environment for the child process. Drops ANTHROPIC_* (an API key or base URL would override the
 * subscription login) and CLAUDE* (set when the studio itself is started from a Claude Code session,
 * which would make the child think it is a nested session). Keeps CLAUDE_CODE_OAUTH_TOKEN: the
 * long-lived subscription token from `claude setup-token`, used in GitHub Actions (no API key).
 */
export function childEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(([k]) => k === "CLAUDE_CODE_OAUTH_TOKEN" || !/^(ANTHROPIC_|CLAUDE)/.test(k)),
  );
}

const ResultLine = z.object({
  type: z.literal("result"),
  subtype: z.string().optional(),
  is_error: z.boolean().optional(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  stop_reason: z.string().nullish(),
});

type StreamEvent = { type?: string; message?: { content?: Array<{ type?: string; name?: string; input?: unknown }> } };

/** One line of `stream-json` output → a progress message, if it is a tool call worth showing. */
export function progressFrom(event: StreamEvent): string | undefined {
  if (event.type !== "assistant") return undefined;
  for (const block of event.message?.content ?? []) {
    if (block.type !== "tool_use") continue;
    const input = (block.input ?? {}) as { query?: string; url?: string };
    if (block.name === "WebSearch" && input.query) return `Searching: ${input.query}`;
    if (block.name === "WebFetch" && input.url) return `Reading: ${input.url}`;
  }
  return undefined;
}

const LOGIN_HINT = "Run `claude auth login` in a terminal (sign in with the Claude subscription), then retry.";

/** Turns the final `result` line into a return value or a readable error. */
export function interpretResult(line: unknown): ClaudeRunResult {
  const r = ResultLine.parse(line);
  if (r.is_error || r.subtype !== "success") {
    const msg = r.result || r.subtype || "unknown error";
    const hint = /auth|login|oauth|credential/i.test(msg) ? ` ${LOGIN_HINT}` : "";
    throw new Error(`Claude Code failed: ${msg}${hint}`);
  }
  if (r.stop_reason === "refusal") throw new Error("Claude declined this request (stop_reason: refusal)");
  return { text: (r.result ?? "").trim(), structured: r.structured_output };
}

export function runClaude(opts: ClaudeRunOptions): Promise<ClaudeRunResult> {
  const bin = opts.bin || process.env.CLAUDE_BIN || "claude";
  const timeoutMs = opts.timeoutMs ?? 10 * 60 * 1000;
  return new Promise((resolve, reject) => {
    const child = spawn(bin, buildArgs(opts), {
      // A neutral directory, so no project settings or CLAUDE.md get picked up.
      cwd: os.tmpdir(),
      env: childEnv(),
      stdio: ["pipe", "pipe", "pipe"],
    });
    let buffer = "";
    let stderr = "";
    let result: unknown;
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`Claude Code did not finish within ${Math.round(timeoutMs / 60000)} min`));
    }, timeoutMs);

    const handleLine = (line: string) => {
      if (!line.trim()) return;
      let event: StreamEvent & { type?: string };
      try {
        event = JSON.parse(line);
      } catch {
        return; // not JSON (should not happen with stream-json); ignore
      }
      if (event.type === "result") result = event;
      const msg = progressFrom(event);
      if (msg) opts.onProgress?.(msg);
    };

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        handleLine(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => (stderr += chunk));

    child.on("error", (err: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        err.code === "ENOENT"
          ? new Error(`Claude Code CLI not found ("${bin}"). Install Claude Code or set CLAUDE_BIN. ${LOGIN_HINT}`)
          : err,
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      handleLine(buffer);
      if (result === undefined) {
        reject(new Error(`Claude Code exited with code ${code} and no result. ${stderr.trim().slice(-500)}`));
        return;
      }
      try {
        resolve(interpretResult(result));
      } catch (err) {
        reject(err);
      }
    });

    // Long prompts (the source document goes into the publishing prompt) go through stdin.
    child.stdin.end(opts.prompt);
  });
}

/** Structured output validated with zod. Falls back to parsing the text answer as JSON. */
export async function runClaudeJson<T>(
  schema: z.ZodType<T>,
  opts: Omit<ClaudeRunOptions, "jsonSchema">,
): Promise<T> {
  // The CLI's validator does not know zod's "$schema" (draft 2020-12) URI, so leave it out.
  const { $schema: _drop, ...jsonSchema } = z.toJSONSchema(schema);
  void _drop;
  const res = await runClaude({ ...opts, jsonSchema });
  const raw = res.structured ?? parseJsonText(res.text);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new Error(`Claude's answer did not match the expected format: ${parsed.error.message}`);
  return parsed.data;
}

export function parseJsonText(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  try {
    return JSON.parse((fenced ? fenced[1] : text).trim());
  } catch {
    throw new Error("Claude did not return JSON");
  }
}
