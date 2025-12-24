"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { twMerge } from "tailwind-merge";

type MotionSpeed = "slow" | "medium" | "fast";
type ResolutionOption = "landscape" | "portrait" | "square" | "widescreen";

type GenerationResponse = {
  prompt: string;
  frameCount: number;
  motion: MotionSpeed;
  resolution: ResolutionOption;
  frames: { seed: number; source: string }[];
  video: { base64: string; mimeType: string };
  poster: { base64: string; mimeType: string };
  createdAt: string;
};

type GenerationResult = {
  id: string;
  prompt: string;
  videoUrl: string;
  posterUrl: string;
  frameSources: { seed: number; source: string }[];
  createdAt: string;
  motion: MotionSpeed;
  resolution: ResolutionOption;
};

const MOTION_LABELS: Record<MotionSpeed, string> = {
  slow: "Slow cinematic",
  medium: "Balanced",
  fast: "Fast cut",
};

const RESOLUTION_LABELS: Record<ResolutionOption, string> = {
  widescreen: "Widescreen 16:9",
  landscape: "Landscape 16:9 (960×540)",
  portrait: "Portrait 3:4",
  square: "Square 1:1",
};

const MOTION_OPTIONS: MotionSpeed[] = ["slow", "medium", "fast"];
const RESOLUTION_OPTIONS: ResolutionOption[] = [
  "widescreen",
  "landscape",
  "portrait",
  "square",
];

const STATUS_STEPS = [
  "Scouting moods and palettes",
  "Synthesizing keyframes",
  "Layering motion and parallax",
  "Mastering color and exposure",
  "Encoding final cut",
] as const;

const MAX_HISTORY = 4;

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [motion, setMotion] = useState<MotionSpeed>("medium");
  const [resolution, setResolution] = useState<ResolutionOption>("widescreen");
  const [frames, setFrames] = useState(6);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusIndex, setStatusIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [history, dispatchHistory] = useReducer(
    (
      state: GenerationResult[],
      payload:
        | { type: "add"; result: GenerationResult }
        | { type: "reset" },
    ) => {
      if (payload.type === "reset") {
        state.forEach((item) => {
          URL.revokeObjectURL(item.videoUrl);
          URL.revokeObjectURL(item.posterUrl);
        });
        return [];
      }
      const next = [payload.result, ...state];
      if (next.length > MAX_HISTORY) {
        const removed = next.splice(MAX_HISTORY);
        removed.forEach((item) => {
          URL.revokeObjectURL(item.videoUrl);
          URL.revokeObjectURL(item.posterUrl);
        });
      }
      return next;
    },
    [],
  );

  useEffect(() => {
    return () => {
      dispatchHistory({ type: "reset" });
    };
  }, [dispatchHistory]);

  useEffect(() => {
    if (!isGenerating) {
      setStatusIndex(0);
      return;
    }

    const interval = setInterval(() => {
      setStatusIndex((prev) =>
        prev >= STATUS_STEPS.length - 1 ? prev : prev + 1,
      );
    }, 1200);

    return () => clearInterval(interval);
  }, [isGenerating]);

  const canSubmit = useMemo(
    () => prompt.trim().length >= 5 && !isGenerating,
    [prompt, isGenerating],
  );

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!canSubmit) {
        return;
      }

      setIsGenerating(true);
      setErrorMessage(null);

      try {
        const response = await fetch("/api/generate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prompt, frames, motion, resolution }),
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? "Video generation failed");
        }

        const payload = (await response.json()) as GenerationResponse;
        const id =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : Math.random().toString(36).slice(2, 11);

        const videoBlob = base64ToBlob(
          payload.video.base64,
          payload.video.mimeType,
        );
        const posterBlob = base64ToBlob(
          payload.poster.base64,
          payload.poster.mimeType,
        );

        const result: GenerationResult = {
          id,
          prompt: payload.prompt,
          videoUrl: URL.createObjectURL(videoBlob),
          posterUrl: URL.createObjectURL(posterBlob),
          frameSources: payload.frames,
          createdAt: payload.createdAt,
          motion: payload.motion,
          resolution: payload.resolution,
        };

        dispatchHistory({ type: "add", result });
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : "Unexpected error occurred",
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [canSubmit, prompt, frames, motion, resolution],
  );

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-50">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-48 -left-32 h-96 w-96 rounded-full bg-purple-600/30 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-96 w-[30rem] rounded-full bg-blue-500/20 blur-3xl" />
      </div>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-6 pb-24 pt-16">
        <header className="flex flex-col gap-4">
          <span className="w-fit rounded-full border border-white/10 bg-white/5 px-4 py-1 text-xs uppercase tracking-[0.3em] text-white/70 backdrop-blur">
            LunarFrame Studio
          </span>
          <h1 className="max-w-3xl text-pretty text-5xl font-semibold leading-tight sm:text-6xl">
            Generate cinematic concept reels from a single prompt.
          </h1>
          <p className="max-w-2xl text-lg text-slate-300">
            Our autonomous agent assembles AI-imagined keyframes, enhances them
            with adaptive motion, and stitches them into a shareable video.
            Describe a world you want to see—LunarFrame will direct the rest.
          </p>
        </header>

        <main className="grid gap-12 lg:grid-cols-[1.2fr_1fr]">
          <section className="flex flex-col gap-8 rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl shadow-black/30 backdrop-blur">
            <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
              <label className="flex flex-col gap-3">
                <span className="text-sm font-medium uppercase tracking-[0.2em] text-white/60">
                  Prompt
                </span>
                <textarea
                  className="h-32 resize-none rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-base text-slate-100 shadow-inner shadow-slate-900/60 outline-none transition hover:border-white/20 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/60"
                  placeholder="e.g. A neon-drenched cyberpunk alley coming alive at night, rain reflections, slow dolly forward"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <fieldset className="flex flex-col gap-3">
                  <legend className="text-sm font-medium uppercase tracking-[0.2em] text-white/60">
                    Motion pacing
                  </legend>
                  <div className="flex gap-3">
                    {MOTION_OPTIONS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setMotion(key)}
                        className={twMerge(
                          "flex-1 rounded-2xl border border-white/10 px-4 py-3 text-sm transition",
                          motion === key
                            ? "border-indigo-400 bg-indigo-500/20 text-white shadow-lg shadow-indigo-500/20"
                            : "bg-black/20 text-white/70 hover:border-white/20 hover:text-white",
                        )}
                      >
                        <span className="block font-semibold">
                          {MOTION_LABELS[key]}
                        </span>
                        <span className="block text-xs text-white/60">
                          {motionCopy(key)}
                        </span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="flex flex-col gap-3">
                  <legend className="text-sm font-medium uppercase tracking-[0.2em] text-white/60">
                    Frame count
                  </legend>
                  <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/20 px-5 py-3">
                    <input
                      type="range"
                      min={4}
                      max={12}
                      value={frames}
                      onChange={(event) => setFrames(Number(event.target.value))}
                      className="h-1 flex-1 cursor-pointer accent-indigo-400"
                    />
                    <span className="w-10 text-right text-lg font-semibold text-white">
                      {frames}
                    </span>
                  </div>
                  <p className="text-xs text-white/60">
                    More frames increase variation and length. Recommended: 5–8.
                  </p>
                </fieldset>
              </div>

              <fieldset className="flex flex-col gap-3">
                <legend className="text-sm font-medium uppercase tracking-[0.2em] text-white/60">
                  Aspect & resolution
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {RESOLUTION_OPTIONS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setResolution(key)}
                      className={twMerge(
                        "flex flex-col gap-1 rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-left transition",
                        resolution === key
                          ? "border-indigo-400 bg-indigo-500/20 text-white shadow-lg shadow-indigo-500/20"
                          : "text-white/70 hover:border-white/20 hover:text-white",
                      )}
                    >
                      <span className="text-sm font-semibold uppercase tracking-[0.2em] text-white/60">
                        {key}
                      </span>
                      <span className="text-sm">{RESOLUTION_LABELS[key]}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              {errorMessage && (
                <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className={twMerge(
                  "flex items-center justify-center gap-2 rounded-2xl bg-indigo-500 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-indigo-500/30 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900",
                  !canSubmit && "cursor-not-allowed bg-white/10 text-white/60",
                )}
              >
                {isGenerating ? (
                  <>
                    <span className="h-3 w-3 animate-ping rounded-full bg-white" />
                    Rendering
                    <span className="text-sm font-normal text-white/70">
                      {STATUS_STEPS[statusIndex]}
                    </span>
                  </>
                ) : (
                  "Generate video"
                )}
              </button>
            </form>

            {isGenerating && (
              <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/30 p-4 text-sm text-white/70">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-white/40">
                  Production timeline
                </div>
                <ol className="space-y-3">
                  {STATUS_STEPS.map((step, index) => (
                    <li
                      key={step}
                      className={twMerge(
                        "flex items-center gap-3 rounded-xl border border-white/5 px-3 py-2",
                        statusIndex >= index
                          ? "bg-indigo-500/10 text-white"
                          : "bg-black/20 text-white/50",
                      )}
                    >
                      <span
                        className={twMerge(
                          "flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold",
                          statusIndex > index
                            ? "border-indigo-300 bg-indigo-400/80 text-black"
                            : statusIndex === index
                            ? "border-indigo-200 text-indigo-200"
                            : "border-white/20 text-white/40",
                        )}
                      >
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>

          <aside className="flex flex-col gap-6">
            {history.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-white/20 bg-white/5 px-6 py-12 text-center text-white/60">
                <svg
                  aria-hidden
                  className="h-16 w-16 text-white/20"
                  viewBox="0 0 48 48"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path d="M8 16V8h8" strokeLinecap="round" strokeLinejoin="round" />
                  <path
                    d="M40 32v8h-8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M34.5 32h-21a5.5 5.5 0 0 1-5.5-5.5v-5A5.5 5.5 0 0 1 13.5 16h21a5.5 5.5 0 0 1 5.5 5.5v5a5.5 5.5 0 0 1-5.5 5.5Z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="m20 22 8 5-8 5v-10Z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <p>
                  Your reels will appear here. Generate your first cinematic cut
                  to review, download, or iterate.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {history.map((item) => (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-3xl border border-white/10 bg-black/30 shadow-xl shadow-black/40"
                  >
                    <div className="relative aspect-video w-full bg-black">
                      <video
                        controls
                        poster={item.posterUrl}
                        src={item.videoUrl}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-xs font-medium uppercase tracking-widest text-white/70 backdrop-blur">
                        {MOTION_LABELS[item.motion]}
                        <span className="text-white/40">·</span>
                        {item.resolution}
                      </div>
                    </div>
                    <div className="flex flex-col gap-4 p-5">
                      <div className="space-y-2">
                        <header className="text-sm uppercase tracking-[0.2em] text-white/50">
                          Prompt
                        </header>
                        <p className="text-base text-white/80">{item.prompt}</p>
                      </div>
                      <div className="space-y-3">
                        <p className="text-xs uppercase tracking-[0.25em] text-white/40">
                          Keyframes
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {item.frameSources.slice(0, 6).map((frame, index) => (
                            <Image
                              key={`${frame.seed}-${index}`}
                              src={`${frame.source}&auto=format`}
                              alt={`Generated keyframe ${index + 1}`}
                              width={320}
                              height={180}
                              className="h-20 w-full rounded-xl object-cover"
                            />
                          ))}
                        </div>
                      </div>
                      <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-white/50">
                        <span>
                          {new Date(item.createdAt).toLocaleString(undefined, {
                            hour: "2-digit",
                            minute: "2-digit",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                        <a
                          href={item.videoUrl}
                          download={`${slugify(item.prompt)}.mp4`}
                          className="rounded-full border border-indigo-300/60 bg-indigo-400/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-indigo-100 transition hover:border-indigo-200 hover:text-white"
                        >
                          Download
                        </a>
                      </footer>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </aside>
        </main>
      </div>
    </div>
  );
}

function motionCopy(motion: MotionSpeed) {
  switch (motion) {
    case "slow":
      return "Longer holds, gentle parallax.";
    case "medium":
      return "Balanced pacing with subtle camera moves.";
    case "fast":
      return "Snappier cuts and energetic pacing.";
  }
}

function base64ToBlob(base64: string, mimeType: string) {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let index = 0; index < byteCharacters.length; index += 1) {
    byteNumbers[index] = byteCharacters.charCodeAt(index);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "lunarframe-video";
}
