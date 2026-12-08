import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { config, type Aspect, type Brand, type Language } from "./config.ts";

const run = promisify(execFile);

export const frameSize: Record<Aspect, { w: number; h: number }> = {
  "9x16": { w: 1080, h: 1920 },
  "16x9": { w: 1920, h: 1080 },
};

export const assetsDir = (brand: Brand = "loveathome", brandsDir = config.brandsDir) => path.join(brandsDir, brand, "assets");

/** Outro clip per brand, language and aspect: outro_<LANG>_<aspect>.mov wins over .mp4 (the .mov ones have a voice-over). */
export function outroPath(language: Language, aspect: Aspect, brand: Brand = "loveathome", brandsDir = config.brandsDir): string {
  const dir = assetsDir(brand, brandsDir);
  for (const ext of ["mov", "mp4"]) {
    const p = path.join(dir, `outro_${language}_${aspect}.${ext}`);
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`No outro for ${language} ${aspect} in ${dir}`);
}

export function watermarkPath(brand: Brand = "loveathome", brandsDir = config.brandsDir): string {
  const p = path.join(assetsDir(brand, brandsDir), "watermark_badge.png");
  if (!fs.existsSync(p)) throw new Error(`Watermark not found: ${p}`);
  return p;
}

export interface Probe {
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export async function probe(file: string): Promise<Probe> {
  const { stdout } = await run("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration:stream=codec_type,width,height",
    "-of", "json",
    file,
  ]);
  const j = JSON.parse(stdout) as {
    format: { duration: string };
    streams: { codec_type: string; width?: number; height?: number }[];
  };
  const v = j.streams.find((s) => s.codec_type === "video");
  return {
    duration: Number(j.format.duration),
    width: v?.width ?? 0,
    height: v?.height ?? 0,
    hasAudio: j.streams.some((s) => s.codec_type === "audio"),
  };
}

export interface FrameStat {
  t: number; // seconds from the start of the video
  spread: number; // YHIGH - YLOW: small means a near-uniform frame
}

/**
 * NotebookLM ends every Video Overview with a plain card (white or dark) showing its own logo.
 * That card is a run of near-uniform frames at the very end. Return where it starts, or the
 * full duration when there is none.
 */
export function findEndCardStart(frames: FrameStat[], duration: number, maxSpread = 12, minCard = 1): number {
  let start = duration;
  for (let i = frames.length - 1; i >= 0; i--) {
    if (frames[i].spread <= maxSpread) start = frames[i].t;
    else break;
  }
  return duration - start >= minCard ? start : duration;
}

export function parseSignalstats(output: string, offset: number): FrameStat[] {
  const frames: FrameStat[] = [];
  let t: number | null = null;
  let low: number | null = null;
  for (const line of output.split("\n")) {
    const pts = line.match(/pts_time:([\d.]+)/);
    if (pts) {
      t = Number(pts[1]) + offset;
      low = null;
      continue;
    }
    const lo = line.match(/lavfi\.signalstats\.YLOW=([\d.]+)/);
    if (lo) low = Number(lo[1]);
    const hi = line.match(/lavfi\.signalstats\.YHIGH=([\d.]+)/);
    if (hi && t !== null && low !== null) frames.push({ t, spread: Number(hi[1]) - low });
  }
  return frames;
}

export async function detectEndCard(file: string, duration: number): Promise<number> {
  const window = Math.min(10, duration);
  const offset = duration - window;
  const { stdout } = await run(
    "ffmpeg",
    [
      "-v", "error",
      "-ss", offset.toFixed(3),
      "-i", file,
      "-vf", "fps=10,scale=360:-2,signalstats,metadata=print:file=-",
      "-an", "-f", "null", "-",
    ],
    { maxBuffer: 32 * 1024 * 1024 },
  );
  return findEndCardStart(parseSignalstats(stdout, offset), duration);
}

export interface ComposeInput {
  raw: string;
  cut: number; // keep raw video up to this many seconds
  rawHasAudio: boolean;
  outro: string;
  outroDuration: number;
  outroHasAudio: boolean;
  watermark: string;
  aspect: Aspect;
  out: string;
}

/** ffmpeg arguments: trim the NotebookLM end card, fit to frame, watermark bottom-right, append outro. */
export function buildComposeArgs(c: ComposeInput): string[] {
  const { w, h } = frameSize[c.aspect];
  const fit = `scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=white,fps=30,setsar=1,format=yuv420p`;
  const badgeW = Math.round(w * (c.aspect === "9x16" ? 0.26 : 0.16));
  const margin = Math.round(w * 0.03);
  const audioFmt = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";
  const cut = c.cut.toFixed(3);

  const filters = [
    `[0:v]trim=0:${cut},setpts=PTS-STARTPTS,${fit}[main]`,
    `[2:v]scale=${badgeW}:-1[badge]`,
    // shortest=1: the watermark input loops forever, so end when the main video ends
    `[main][badge]overlay=W-w-${margin}:H-h-${margin}:shortest=1[v0]`,
    `[1:v]${fit}[v1]`,
    c.rawHasAudio
      ? `[0:a]atrim=0:${cut},asetpts=PTS-STARTPTS,${audioFmt}[a0]`
      : `anullsrc=r=48000:cl=stereo,atrim=0:${cut}[a0]`,
    c.outroHasAudio
      ? `[1:a]${audioFmt},apad,atrim=0:${c.outroDuration.toFixed(3)}[a1]`
      : `anullsrc=r=48000:cl=stereo,atrim=0:${c.outroDuration.toFixed(3)}[a1]`,
    `[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]`,
  ];

  return [
    "-y", "-v", "error",
    "-i", c.raw,
    "-i", c.outro,
    "-loop", "1", "-i", c.watermark,
    "-filter_complex", filters.join(";"),
    "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20",
    "-c:a", "aac", "-b:a", "160k",
    "-movflags", "+faststart",
    c.out,
  ];
}

export async function composeVideo(opts: {
  raw: string;
  language: Language;
  aspect: Aspect;
  out: string;
  brand?: Brand;
  onProgress?: (msg: string) => void;
}): Promise<{ cut: number; duration: number }> {
  const raw = await probe(opts.raw);
  const cut = await detectEndCard(opts.raw, raw.duration);
  opts.onProgress?.(
    cut < raw.duration
      ? `Trimming NotebookLM end card: keeping 0–${cut.toFixed(1)}s of ${raw.duration.toFixed(1)}s`
      : "No NotebookLM end card detected; keeping the whole video",
  );
  const outro = outroPath(opts.language, opts.aspect, opts.brand);
  const outroInfo = await probe(outro);
  const args = buildComposeArgs({
    raw: opts.raw,
    cut,
    rawHasAudio: raw.hasAudio,
    outro,
    outroDuration: outroInfo.duration,
    outroHasAudio: outroInfo.hasAudio,
    watermark: watermarkPath(opts.brand),
    aspect: opts.aspect,
    out: opts.out,
  });
  opts.onProgress?.(`Adding watermark and outro (${path.basename(outro)})`);
  await run("ffmpeg", args, { maxBuffer: 32 * 1024 * 1024 });
  const final = await probe(opts.out);
  return { cut, duration: final.duration };
}
