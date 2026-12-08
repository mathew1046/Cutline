# Cutline product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js App Router, React, TypeScript, CSS Modules, OpenAI Responses with Zod, and browser-native media playback. A single page holds local state; there is no account or database in this release.

## Users

Editors at a small AI film and music studio who prepare titles, descriptions, thumbnails, and openings for a YouTube release.

## Product Purpose

Turn a short release brief into three comparable pitches. An editor should be able to check what each pitch promises against a specific moment, correct misleading copy, and leave with an upload package.

## Operating Context

Keep the release brief next to the selected pitch on desktop; present the same work in order on mobile. Open the first pitch when a generation succeeds so the editor can immediately preview, edit, or copy it.

## Capabilities and Constraints

- A topic is enough to generate pitches; without approved footage, openings are storyboard suggestions.
- Film and Song releases can use approved timestamped scene notes or lyric cues. Preview and review evidence resolve against the source notes in the app.
- Local media stays in the browser. Exclude cues ending after the spoiler cutoff before sending text to OpenAI. Append approved credits without rewriting them.
- The built-in example is an original short, The Last Ferry, with two approved openings and a withheld reveal.

## Product Principles

- Compare three genuinely different promises, not three paraphrases.
- Separate what the viewer expects from what the available material supports.
- Make every model output editable and every evidence claim traceable to a cue.
