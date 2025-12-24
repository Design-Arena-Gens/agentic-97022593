<div align="center">
  <h1>LunarFrame Studio</h1>
  <p><strong>Generate AI-directed concept reels from a single prompt.</strong></p>
</div>

LunarFrame Studio is a Next.js application that orchestrates an autonomous agent for AI-generated video creation. Provide a creative brief, choose pacing and aspect ratio, and the agent synthesises keyframes, stages cinematic motion, and produces a downloadable MP4 reel—ready for ideation decks, mood boards, or pitch materials.

## ✨ Features

- 🔮 Prompt-to-video pipeline with adaptive motion pacing
- 🖼️ Procedural keyframe synthesis powered by Pollinations diffusion models
- 🎞️ Server-side rendering pipeline that composes frames into H.264 MP4 videos
- 🧠 Creative assistant UI with progress telemetry and artifact history
- 📦 Deploy-ready Next.js 14 + App Router + Tailwind stack

## 🚀 Quick Start

```bash
npm install
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) to launch the studio.

## ⚙️ Configuration

The default setup uses the public [Pollinations](https://image.pollinations.ai/) text-to-image endpoint—no API keys required.

To plug in your own diffusion or video backends:

1. Fork `src/app/api/generate/route.ts`
2. Swap the `POLLINATIONS_ENDPOINT` fetcher with your provider call
3. Return `{ video: { base64, mimeType }, poster: { base64, mimeType } }`

## 🧪 Scripts

| Command        | Description                          |
| -------------- | ------------------------------------ |
| `npm run dev`  | Start the development server         |
| `npm run lint` | Lint the project with ESLint         |
| `npm run build`| Create a production build            |
| `npm start`    | Launch the production build locally  |

## 📦 Deployment

The app is primed for Vercel. After setting up a project (or using the provided deployment token), run:

```bash
npm run build
vercel deploy --prod --yes --token $VERCEL_TOKEN --name agentic-97022593
```

Then verify the deployment:

```bash
curl https://agentic-97022593.vercel.app
```

## 📝 License

Licensed under the MIT License. Feel free to adapt, remix, and integrate into your own creative tooling.
