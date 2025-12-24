import { NextRequest, NextResponse } from "next/server";
import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";
import { tmpdir } from "os";
import path from "path";
import fs from "fs/promises";
import { randomUUID, createHash } from "crypto";
import { z } from "zod";

if (!ffmpegPath) {
  throw new Error("FFmpeg binary could not be resolved.");
}
ffmpeg.setFfmpegPath(ffmpegPath);

const motionOptions = ["slow", "medium", "fast"] as const;
const resolutionOptions = [
  "landscape",
  "portrait",
  "square",
  "widescreen",
] as const;

const requestSchema = z.object({
  prompt: z.string().min(5).max(400),
  frames: z.number().int().min(4).max(12).optional(),
  motion: z.enum(motionOptions).optional(),
  resolution: z.enum(resolutionOptions).optional(),
});

type ResolutionPreset = {
  width: number;
  height: number;
};

type ResolutionOption = (typeof resolutionOptions)[number];
type MotionOption = (typeof motionOptions)[number];

const RESOLUTION_PRESETS: Record<ResolutionOption, ResolutionPreset> = {
  landscape: { width: 960, height: 540 },
  portrait: { width: 768, height: 1024 },
  square: { width: 768, height: 768 },
  widescreen: { width: 1280, height: 720 },
};

const MOTION_SPEED: Record<MotionOption, { holdSeconds: number }> = {
  slow: { holdSeconds: 3 },
  medium: { holdSeconds: 2 },
  fast: { holdSeconds: 1 },
};

const FRAME_FETCH_CONCURRENCY = 2;
const POLLINATIONS_ENDPOINT = "https://image.pollinations.ai/prompt";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const tempRoot = path.join(tmpdir(), `video-agent-${randomUUID()}`);
  const framesDir = path.join(tempRoot, "frames");
  const outputPath = path.join(tempRoot, "output.mp4");

  try {
    const payload = requestSchema.parse(await request.json());

    const prompt = payload.prompt.trim();
    const frameCount = payload.frames ?? 6;
    const motion = payload.motion ?? "medium";
    const resolution = payload.resolution ?? "widescreen";
    const { width, height } = RESOLUTION_PRESETS[resolution];
    const holdSeconds = MOTION_SPEED[motion].holdSeconds;

    await fs.mkdir(framesDir, { recursive: true });

    const seeds = Array.from({ length: frameCount }, (_, index) =>
      Math.abs(
        parseInt(
          createHash("sha256")
            .update(`${prompt}-${index}-${Date.now()}`)
            .digest("hex")
            .slice(0, 12),
          16,
        ),
      ),
    );

    const frameTasks = seeds.map((seed, index) => async () => {
      const imageUrl = `${POLLINATIONS_ENDPOINT}/${encodeURIComponent(prompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true&smooth=1`;
      const response = await fetch(imageUrl);

      if (!response.ok) {
        throw new Error(
          `Image generation failed for frame ${index + 1}: ${response.status} ${response.statusText}`,
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const framePath = path.join(
        framesDir,
        `frame_${String(index + 1).padStart(4, "0")}.jpg`,
      );
      await fs.writeFile(framePath, buffer);

      return {
        position: index,
        framePath,
        seed,
        source: imageUrl,
      };
    });

    const results: Array<
      Awaited<ReturnType<typeof frameTasks[number]>>
    > = new Array(frameCount);
    await runConcurrently(frameTasks, FRAME_FETCH_CONCURRENCY, (result) => {
      results[result.position] = result;
    });

    const orderedFrames = results.map((frame, index) => {
      if (!frame) {
        throw new Error(`Missing frame at position ${index + 1}`);
      }
      return frame;
    });

    await createVideoFromFrames({
      framesDir,
      outputPath,
      width,
      height,
      holdSeconds,
    });

    const videoBuffer = await fs.readFile(outputPath);
    const posterBuffer = await fs.readFile(
      path.join(framesDir, "frame_0001.jpg"),
    );

    const responsePayload = {
      prompt,
      frameCount,
      motion,
      resolution,
      frames: orderedFrames.map((frame) => ({
        seed: frame.seed,
        source: frame.source,
      })),
      video: {
        base64: videoBuffer.toString("base64"),
        mimeType: "video/mp4",
      },
      poster: {
        base64: posterBuffer.toString("base64"),
        mimeType: "image/jpeg",
      },
      createdAt: new Date().toISOString(),
    };

    return NextResponse.json(responsePayload);
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected error while generating video",
      },
      { status: 500 },
    );
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {
      // Ignore cleanup errors
    });
  }
}

interface CreateVideoParams {
  framesDir: string;
  outputPath: string;
  width: number;
  height: number;
  holdSeconds: number;
}

async function createVideoFromFrames({
  framesDir,
  outputPath,
  width,
  height,
  holdSeconds,
}: CreateVideoParams) {
  await new Promise<void>((resolve, reject) => {
    ffmpeg()
      .addInput(path.join(framesDir, "frame_%04d.jpg"))
      .inputOptions(["-framerate", (1 / holdSeconds).toFixed(4)])
      .videoCodec("libx264")
      .outputOptions([
        "-preset",
        "medium",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "24",
        "-crf",
        "18",
        "-vf",
        `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,eq=contrast=1.05:brightness=0.02`,
      ])
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .save(outputPath);
  });
}

async function runConcurrently<T>(
  tasks: Array<() => Promise<T>>,
  concurrency: number,
  onTaskFinished: (result: T) => void,
) {
  const pending = tasks.slice();
  const active: Promise<void>[] = [];

  const consume = async () => {
    while (pending.length > 0) {
      const task = pending.shift();
      if (!task) {
        return;
      }
      const result = await task();
      onTaskFinished(result);
    }
  };

  for (let i = 0; i < concurrency; i += 1) {
    active.push(
      consume().catch((error) => {
        pending.length = 0;
        throw error;
      }),
    );
  }

  await Promise.all(active);
}
