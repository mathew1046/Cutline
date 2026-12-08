# Cutline proof capture

**OpenMontage `screen-demo` → `real_capture`**, not a mockup. Headless Playwright records the integrated app at desktop size. Fixture mode runs through a local Responses HTTP stub; the recording says **FIXTURE DEMO · NO LIVE MODEL CALLS** throughout. The clicks, two video excerpts, checked title and copied package are real app behavior. No cloud rendering, generated media, narration, music or publishing. Cost: **$0** for the fixture run.

## 1. Set up the app

Install this repository's dependencies and Playwright Chromium (`npx playwright install chromium` if needed). Build with `npm run build` before starting the app to avoid development indicators in the shot.

### Fixture mode (no key)

Start the stub and a **dedicated fixture-configured** app; don't run the E2E suite in parallel with the capture. Capture checks the stub call trace before and after the walkthrough, but only the app startup environment can prevent an independently configured Next server from reaching a live provider.

In terminal 1:

```sh
node tests/e2e/fixtures/openai-stub.mjs
```

In terminal 2 (with the app already built; this avoids Next dev indicators in the shot):

```sh
OPENAI_BASE_URL=http://127.0.0.1:3421/v1 \
OPENAI_API_KEY=cutline-test-key OPENAI_MODEL=gpt-4.1-mini \
NEXT_TELEMETRY_DISABLED=1 npm run start -- --hostname 127.0.0.1 --port 3420
```

`npm run dev` with the same environment/port also works if no production build exists. If overriding the stub port, set `CUTLINE_STUB_PORT` for both the stub and capture, and update `OPENAI_BASE_URL` for Next. Capture also accepts `CUTLINE_STUB_ORIGIN` (loopback only).

### Live mode (OpenAI key required)

With `OPENAI_API_KEY` configured in `.env.local` or the server environment, start a separate production app. This example uses GPT‑6 Luna and the OpenAI API, not the fixture:

```sh
OPENAI_MODEL=gpt-6-luna OPENAI_BASE_URL=https://api.openai.com/v1 \
NEXT_TELEMETRY_DISABLED=1 npm run start -- --hostname 127.0.0.1 --port 3440
```

## 2. Review the plan and record

Use the OpenMontage venv and a local FFmpeg with `libx264` and `libass`. Preflight found FFmpeg available; Remotion is not installed, and HyperFrames adds no benefit for this literal screen capture with simple external callouts.

```sh
export OPENMONTAGE_ROOT="$HOME/.config/opencode/skills/openmontage"
export PYTHONDONTWRITEBYTECODE=1
export CUTLINE_DEMO_OUTPUT_DIR=/tmp/opencode/cutline-demo
"$OPENMONTAGE_ROOT/.venv/bin/python" scripts/demo/prepare.py
```

This initializes the first OpenMontage checkpoint under `$OPENMONTAGE_ROOT/projects/cutline-proof`. `timeline.json` is the proposed on-screen script and beat plan. The `idea` checkpoint awaits human approval; don't mark it or the script, scene or assets gates approved without the actual sign-off (or recorded explicit full-run authorization). The fixture capture itself runs as a headless batch once the plan is approved. No publish stage is requested.

```sh
CUTLINE_BASE_URL=http://127.0.0.1:3420 CUTLINE_DEMO_MODE=fixture node scripts/demo/capture.mjs
```

For a live take instead, explicitly allow model usage:

```sh
CUTLINE_BASE_URL=http://127.0.0.1:3440 CUTLINE_DEMO_MODE=live CUTLINE_ALLOW_LIVE=1 \
node scripts/demo/capture.mjs
```

The script prints an absolute `take-…/capture.json` path. It checks the three successful route responses, plays the sample around 00:04 and 00:42, applies the returned title rewrite, verifies the corrected title and exact sample credits on the clipboard, and confirms the topic result has no native media. Fixture mode also checks the generate/review/generate sequence against the stub's trace. A failing take keeps diagnostics without emitting a successful manifest. A live take can stop if the model does not select both sample cues.

## 3. Review the raw take, then compose locally

Set `TAKE` to the printed absolute capture manifest path. Sample the raw asset before the OpenMontage assets gate; this does not render a draft:

```sh
"$OPENMONTAGE_ROOT/.venv/bin/python" scripts/demo/assemble.py "$TAKE" --review-only
```

After approval, compose and inspect:

```sh
"$OPENMONTAGE_ROOT/.venv/bin/python" scripts/demo/assemble.py "$TAKE"
```

For a live take, add `--model gpt-6-luna` to label the export if that is the model the recorded server actually used.

- **Frame and callouts:** FFmpeg adds a 1920×1080 matte and chapter text from `timeline.json` outside the app viewport. It removes only an 8 px bottom timing rail, never rearranges the UI, and preserves the desktop view at 1:1 pixels. Chapter timing comes from actual coded frames, not an assumed wall clock start.
- **Sound:** Playwright WebM has no page audio. FFmpeg extracts the matching original excerpts using the observed media clock. OpenMontage registry `audio_mixer` places them at the video’s playing markers; there is no audio bed. The visible callout discloses this resync.
- **Assembly:** OpenMontage registry `video_compose` (`operation: render`, `renderer_family: screen-demo`, `render_runtime: ffmpeg`) trims the take and joins it with the preview audio. It trims long model waits, not the actual actions or previews. The output directory receives `cutline-proof.mp4` in fixture mode or `cutline-proof-live.mp4` in live mode. It never overwrites an existing export.
- **Verify before presenting:** The assembly checks duration (60–120 s), resolution/codec, decodes the whole export, probes preview audio windows and uses OpenMontage registry `frame_sampler` for key moments. Review `edit/verification.json` next to the take and inspect the sampled frames. Play the draft through once: confirm the actual UI text is legible; both source excerpts are audible at the right moments; the rewrite and copied state are visible; and the mode label is never cropped or omitted. Keep intermediates and the MP4 outside Git.
