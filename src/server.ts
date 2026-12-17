import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import archiver from "archiver";
import { createReadStream } from "node:fs";
import { existsSync } from "node:fs";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { downloadAndProcess, type DownloadMode, type OutputMode } from "./audio.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
const packagedPublic = resourcesPath ? path.join(resourcesPath, "public") : "";
const publicDir = packagedPublic && existsSync(packagedPublic) ? packagedPublic : path.join(root, "public");
const defaultDownloadDir = resourcesPath ? path.join(path.dirname(resourcesPath), "downloads") : path.join(root, "downloads");
const downloadsRoot = path.resolve(process.env.DOWNLOAD_DIR || defaultDownloadDir);
const ytdlpPath = process.env.YTDLP_PATH || "yt-dlp";
const ffmpegPath = process.env.FFMPEG_PATH || "ffmpeg";
const app = Fastify({ logger: true });

type Job = { id: string; state: "queued" | "running" | "done" | "error"; detail: string; percent: number | null; files: string[]; destination: string; error?: string };
const jobs = new Map<string, Job>();
const supportedUrl = z.string().trim().refine((value) => {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    return parsed.protocol === "https:" && (
      host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtu.be" ||
      host === "soundcloud.com" || host.endsWith(".soundcloud.com")
    );
  } catch {
    return false;
  }
}, "Masukkan URL https YouTube atau SoundCloud, bukan lokasi file/folder Windows.");
const playlistId = z.string().trim().regex(/^[A-Za-z0-9_-]{8,}$/, "ID playlist YouTube tidak valid.");
const inputSchema = z.object({ url: supportedUrl, mode: z.enum(["normal", "fast"]), outputMode: z.enum(["single", "dj"]).default("single"), playlistId: playlistId.optional().or(z.literal("")), saveDir: z.string().trim().refine((value) => value === "" || path.isAbsolute(value), "Folder penyimpanan tidak valid.").default("") });

function isYouTubeMix(url: string, listId?: string) {
  const id = listId || new URL(url).searchParams.get("list") || "";
  return id.toUpperCase().startsWith("RD");
}

await mkdir(downloadsRoot, { recursive: true });
await app.register(cors, {
  origin: process.env.ALLOWED_ORIGIN?.split(",").map((origin) => origin.trim()).filter(Boolean) || true,
});
await app.register(fastifyStatic, { root: publicDir, prefix: "/" });

app.post("/api/downloads", async (request, reply) => {
  const parsed = inputSchema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: "Masukkan URL YouTube atau SoundCloud yang valid." });
  if (isYouTubeMix(parsed.data.url, parsed.data.playlistId)) return reply.code(400).send({ error: "YouTube Mix/Radio (ID RD...) berisi rekomendasi dinamis. Gunakan playlist biasa seperti PL... atau PLe..." });
  const id = randomUUID();
  const destination = parsed.data.saveDir ? path.join(parsed.data.saveDir, `OGG Fetcher - ${id}`) : path.join(downloadsRoot, id);
  const sourceUrl = parsed.data.playlistId
    ? (() => { const playlistUrl = new URL(parsed.data.url); playlistUrl.searchParams.set("list", parsed.data.playlistId); return playlistUrl.toString(); })()
    : parsed.data.url;
  const job: Job = { id, state: "queued", detail: "Menunggu proses…", percent: 0, files: [], destination };
  jobs.set(id, job);
  void (async () => {
    try {
      job.state = "running";
      job.files = await downloadAndProcess({
        ...parsed.data, url: sourceUrl, destination, ytdlpPath, ffmpegPath,
        onProgress: ({ percent, detail }) => { job.percent = percent; job.detail = detail; },
      });
      job.state = "done";
      job.detail = `${job.files.length} file siap diunduh.`;
    } catch (error) {
      job.state = "error";
      job.error = error instanceof Error ? error.message : "Proses gagal.";
      job.detail = "Proses gagal.";
    }
  })();
  return reply.code(202).send({ id });
});

app.get("/api/downloads/:id", async (request, reply) => {
  const id = (request.params as { id: string }).id;
  const job = jobs.get(id);
  if (!job) return reply.code(404).send({ error: "Job tidak ditemukan." });
  return { id: job.id, state: job.state, detail: job.detail, percent: job.percent, count: job.files.length, destination: job.destination, error: job.error };
});

app.get("/api/downloads/:id/file", async (request, reply) => {
  const id = (request.params as { id: string }).id;
  const job = jobs.get(id);
  if (!job || job.state !== "done") return reply.code(404).send({ error: "File belum siap." });
  if (job.files.length > 1) {
    reply.header("Content-Disposition", 'attachment; filename="playlist-ogg.zip"').type("application/zip");
    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("error", (error) => reply.raw.destroy(error));
    for (const file of job.files) archive.file(file, { name: path.basename(file) });
    void archive.finalize();
    return reply.send(archive);
  }
  const file = job.files[0];
  const size = (await stat(file)).size;
  reply.header("Content-Disposition", `attachment; filename="${path.basename(file)}"`).type("audio/ogg").header("Content-Length", size);
  return reply.send(createReadStream(file));
});

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  reply.code(500).send({ error: "Terjadi kesalahan pada server." });
});

export async function startServer(port = Number(process.env.PORT || 3000)) {
  await app.listen({ port, host: "127.0.0.1" });
  return port;
}

export async function stopServer() {
  await app.close();
}
