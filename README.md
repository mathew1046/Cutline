# Cutline

Cutline helps a small film or music studio turn one release into three distinct YouTube pitches. Compare the angles, listen to the opening behind each one, check what the title and thumbnail promise, then edit and copy the upload package.

## Run locally

Use Node.js 20.9 or later. Copy `.env.example` to `.env.local` and set `OPENAI_API_KEY` and `OPENAI_MODEL` on the server. `gpt-4.1-mini` is the example model; use a model your account can access that supports Responses Structured Outputs.

```sh
npm ci
cp .env.example .env.local
# Set OPENAI_API_KEY and OPENAI_MODEL in .env.local.
npm run dev
```

Open http://localhost:3000. For a production run, use `npm run build` and then `npm start`.

## Try it

1. **Load sample** opens *The Last Ferry*. Generate pitches and try the fog (`00:04`) and radio (`00:42`) openings. The sample's `00:50` cutoff withholds the later reveal. The two excerpts have different audio.
2. On the radio pitch, replace the title with **A Ferry That Travels Through Time** and select **Check title**. The approved cue supports a forecast from tomorrow, not a ship traveling through time. Apply the proposed title and **Copy upload package**. Your approved credits are appended verbatim to the description in both individual and package copies.
3. **Load topic example** sets a song brief with no media or cues. Generate to get three storyboard openings. A topic is the only required input.

Paste scene notes or lyric cues one per line, for example:

```text
00:42-00:48 | The radio reads tomorrow’s weather forecast.
```

Use `MM:SS` or `HH:MM:SS` for timestamps. A cue ending exactly at the spoiler cutoff is approved; one finishing even a second after it is withheld, including a cue that starts before the cutoff. Keep the brief itself spoiler-safe. The model never sees the media file, credits, or timecodes. It receives the brief, optional audience, approved cue IDs and text, and the edited title and thumbnail on review. The app resolves cue IDs locally and plays up to six seconds inside an approved range. Drafts and media are not persisted.

## Verify without an API key

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run build
CUTLINE_E2E_SERVER=production npm run test:e2e
```

Playwright drives the actual app and server routes against a local Responses fixture, checks the outgoing cue list, and verifies native playback, review, and clipboard contents. This does not verify a live OpenAI call. For a manual no-key demo, see `tests/e2e/README.md`; for the OpenMontage and Playwright proof workflow, see `scripts/demo/README.md`. The original sample and its source credits are documented in `scripts/sample/README.md`.

Next: saved local drafts, a waveform or shot-strip cue editor, and a comparison view that remembers which title review goes with each draft.
