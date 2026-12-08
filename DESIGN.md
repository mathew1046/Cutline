---
version: alpha
name: Cutline
description: Signal Almanac, a chart-stock workbench for comparing release pitches against source cues.
colors:
  primary: "#dceb77"
  accent-ink: "#163626"
  canvas: "#f4f4ea"
  panel: "#fbfcf4"
  rail: "#edf1e3"
  ink: "#142c28"
  muted: "#4d6259"
  deep: "#102b26"
  line: "#cbd6c8"
  wash: "#e5ebdb"
  pitch: "#f4f6ed"
  pitch-selected: "#e7efcd"
  monitor: "#191c1e"
  danger: "#9a3228"
  focus: "#356450"
typography:
  display:
    fontFamily: "Onest, system-ui, sans-serif"
    fontWeight: 760
    lineHeight: 0.99
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1.55rem"
    fontWeight: 735
    lineHeight: 1.15
    letterSpacing: "-0.026em"
  title:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 735
    lineHeight: 1.15
  body:
    fontFamily: "Onest, system-ui, sans-serif"
    lineHeight: 1.5
  label:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 650
    lineHeight: 1.4
  timecode:
    fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace'
    fontSize: "0.71rem"
    lineHeight: 1.25
rounded:
  control: "0.25rem"
  masthead-action: "0.5rem"
  pitch: "0.65rem"
  sample-plate: "0.875rem"
  workbench: "1rem"
spacing:
  control-gap: "0.25rem"
  action-gap: "0.5rem"
  field-stack: "1rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
  button-package:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0.5rem 0.75rem"
  button-copy-field:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    width: "2.75rem"
  field-brief:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0.5625rem 0.625rem"
  masthead:
    backgroundColor: "{colors.deep}"
    textColor: "{colors.panel}"
  release-type-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
  verdict-supported:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    padding: "0.125rem 0.5rem"
  pitch-card:
    backgroundColor: "{colors.pitch}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pitch}"
    padding: "0.8rem"
  pitch-card-selected:
    backgroundColor: "{colors.pitch-selected}"
  media-monitor:
    backgroundColor: "{colors.monitor}"
---

# Design System: Cutline

## Overview

**Creative North Star: "Signal Almanac"**

Cutline looks like a studio workbench on pale chart stock. Strong Onest headings, spruce ink, and fine rules make pitches and source evidence easy to scan together. Citrine acts as a signal, not a backdrop.

The media stays distinct from the tools: dark framing gives the source image and timecodes their own register, while the brief and editor stay light and readable.

**Key Characteristics:**
- Pale chart stock, spruce ink, and a restrained citrine signal.
- Ruled working groups with large, legible titles and mono timecodes.
- Dark media frames; visibly different empty, playable, and storyboard states.

## Colors

### Primary
- **Citrine** (`primary`) marks generation, opening playback, package copy, and approval. Use **Accent Ink** on solid citrine.

### Neutral
- **Chart Stock** (`canvas`) surrounds the **Panel** and greener **Brief Rail**. **Spruce Ink** carries text and the selected release type; **Muted** carries secondary text.
- **Deep Spruce** anchors the masthead, sample caption, and timecode. **Monitor** is the media well. **Line** divides groups; **Wash** marks secondary status and hover.

**Brick** marks errors and unsupported verdicts. **Focus Green** rings light-surface controls; the dark masthead uses citrine focus.

**The Citrine Signal Rule.** Use citrine for primary actions, approval signals, and selected high-contrast details, not as a general surface fill.

## Typography

Onest is a locally hosted variable sans for headings, prose, labels, and actions. Display size uses `clamp(2.65rem, 4.5vw, 4.55rem)` above 640px, `clamp(2.3rem, 9vw, 3.45rem)` through 640px, and `clamp(1.8rem, 9.4vw, 2.1rem)` through 360px. Intro copy caps at 49ch.

**The Timecode Rule.** Set timestamps, timed inputs, pitch indices and counts, and transport notices in system mono. Use tabular figures where counts or time values update; keep ordinary labels in Onest.

## Layout

- The frame caps at 86rem; total horizontal inset is 4.5rem, then 2.5rem at 1160px and 1.6rem at 640px.
- On wide screens, the brief sits left of three pitch cards, with preview and editor sharing the row below. At 1160px and below, preview stacks over editor and jump links connect the board and editor. At 780px the intro and workbench stack, the masthead stops sticking, and the brief offers a post-generation jump to pitches. At 640px the pitch cards stack.

## Elevation & Depth

Soft shadows lift the workbench and sample plate. Inside, use strokes and tonal shifts; the media well relies on contrast.

**The Ruled Interior Rule.** Separate neighboring working groups with hairline rules and tonal shifts instead of nested raised cards.

## Shapes

Controls and verdict chips have compact corners (0.25–0.3rem). Pitches, preview, and storyboard share a 0.65rem radius. The sample plate clips its art. Fields and actions are at least 2.75rem tall; Generate pitches uses 2.875rem and field copy buttons are 2.75rem square.

## Components

- **Controls.** Film/Song is a radio pair with ink selection. Fields use panel fill, 1px borders, and 2px focus rings, with 1rem brief text on coarse pointers. Check title and attach are outlined; per-field copy is icon-only. Reduced motion stops the generate spinner without hiding status.
- **Pitch board.** Dashed placeholders are non-interactive. The first pitch opens automatically. Each card leads with its title, then angle and cue range or storyboard state. The active card adds a tinted fill, stronger edge, and check. The sample strip names two openings and separates the citrine cutoff with a rule.
- **Opening preview.** Transport sits over the dark 16:9 well, which contains video without cropping or shows a labeled icon for audio or missing art. Approved opening or evidence playback runs on demand for at most six seconds; replay starts at the cue. Without a playable opening, show the storyboard separately from cue text. The shipped `@public/media/last-ferry-poster.webp` is a spoiler-free frame from the original code-authored demo, not stock or provider-generated; see `@scripts/sample/README.md`.
- **Editor.** Check title and thumbnail together. Keep verdict labels, approved evidence, and the optional rewrite in ruled groups. Keep credits separate while editing and append them unchanged on copy. If clipboard access fails, offer manual copy.

Implementation: `@app/globals.css`, `@components/Cutline.module.css`, `@components/ReleaseBrief.module.css`, `@components/PitchEditor.module.css`, `@components/MediaPreview.module.css`.

## Do's and Don'ts

- Do keep the cue time, evidence text, and playback action close together.
- Do show selection and verdicts with labels or marks as well as color.
- Don't present placeholder angles or a storyboard as generated proof or playable footage.
- Don't add stacked card treatments or turn citrine into a general-purpose panel color.
