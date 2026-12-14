import { spawn } from "node:child_process";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

export type DownloadMode = "normal" | "fast";
export type OutputMode = "single" | "dj";

export type ProgressEvent = {
  phase: "downloading" | "processing";
  percent: number | null;
  detail: string;
};

const command = (program: string, args: string[], cwd: string, onLine?: (line: string) => void) =>
  new Promise<void>((resolve, reject) => {
    const child = spawn(program, args, { cwd, windowsHide: true });
    let stderr = "";
    child.stdout.on("data", (data) => data.toString().split(/\r?\n/).filter(Boolean).forEach((line: string) => onLine?.(line)));
    child.stderr.on("data", (data) => {
      const text = data.toString();
      stderr += text;
      text.split(/\r?\n/).filter(Boolean).forEach((line: string) => onLine?.(line));
    });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve() : reject(new Error(stderr || `${program} exited with ${code}`)));
  });

export async function downloadAndProcess({
  url, mode, outputMode, destination, ytdlpPath, ffmpegPath, onProgress,
}: {
  url: string; mode: DownloadMode; outputMode: OutputMode; destination: string; ytdlpPath: string; ffmpegPath: string;
  onProgress: (event: ProgressEvent) => void;
}) {
  await mkdir(destination, { recursive: true });
  const template = path.join(destination, "%(playlist_index&{} - |)s%(title)s.%(ext)s");
  onProgress({ phase: "downloading", percent: 0, detail: "Mengambil audio…" });
  await command(ytdlpPath, [
    "--yes-playlist", "--ignore-errors", "--no-warnings", "--newline",
    // Download the source platform's best audio first. FFmpeg converts it to OGG below.
    "-f", "bestaudio/best", "-o", template, url,
  ], destination, (line) => {
    const match = line.match(/(\d{1,3}(?:\.\d+)?)%/);
    onProgress({ phase: "downloading", percent: match ? Number(match[1]) : null, detail: line });
  });

  const entries = await readdir(destination, { withFileTypes: true });
  const sourceFiles = entries
    .filter((entry) => entry.isFile() && !entry.name.endsWith(".part") && !entry.name.startsWith(".processed-"))
    .map((entry) => path.join(destination, entry.name));
  if (!sourceFiles.length) throw new Error("Tidak ada audio yang berhasil diambil dari tautan ini.");

  for (let i = 0; i < sourceFiles.length; i++) {
    const input = sourceFiles[i];
    const output = outputMode === "dj" ? path.join(destination, `.processed-${i}-%03d.ogg`) : path.join(destination, `.processed-${i}.ogg`);
    const filters = [
      // Sped-up mode: increase playback rate, so 2.5× also raises the pitch.
      mode === "fast" ? "aresample=48000,asetrate=120000,aresample=48000" : "anull",
      // Preset reverb: decay 1.2s, density .65, diffusion .75, dry 0 dB, wet -12 dB,
      // high -4 dB and low -2 dB are approximated with FFmpeg's native filters.
      "aecho=0.8:0.88:72|145|290|580:0.26|0.19|0.13|0.08",
      "equalizer=f=180:t=q:w=1:g=-2,equalizer=f=5000:t=q:w=1:g=-4",
    ].join(",");
    onProgress({ phase: "processing", percent: Math.round((i / sourceFiles.length) * 100), detail: `Mengonversi ${i + 1}/${sourceFiles.length} ke OGG…` });
    const outputArgs = outputMode === "dj" ? ["-f", "segment", "-segment_time", "960", "-reset_timestamps", "1", output] : [output];
    await command(ffmpegPath, ["-y", "-i", input, "-af", filters, "-c:a", "libvorbis", "-q:a", "6", ...outputArgs], destination);
    await rm(input);
    const { rename, readdir } = await import("node:fs/promises");
    const baseName = path.basename(input, path.extname(input));
    if (outputMode === "dj") {
      const pieces = (await readdir(destination)).filter((name) => name.startsWith(`.processed-${i}-`) && name.endsWith(".ogg")).sort();
      for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) await rename(path.join(destination, pieces[pieceIndex]), path.join(destination, `${baseName} - DJ ${String(pieceIndex + 1).padStart(2, "0")}.ogg`));
    } else await rename(output, path.join(destination, `${baseName}.ogg`));
  }
  onProgress({ phase: "processing", percent: 100, detail: "Selesai diproses" });
  return (await readdir(destination)).filter((name) => name.toLowerCase().endsWith(".ogg")).map((name) => path.join(destination, name));
}
