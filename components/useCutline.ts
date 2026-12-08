"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MediaSource } from "@/components/MediaPreview";
import type { Pitch, ReleaseType, TitleReview } from "@/lib/contracts";
import { approvedCues, parseCues, parseTimestamp, resolveCue } from "@/lib/cues";
import { SAMPLE } from "@/lib/sample";

export type BriefForm = {
  type: ReleaseType;
  brief: string;
  audience: string;
  credits: string;
  cueText: string;
  cutoff: string;
};

export type PitchCopy = {
  angle: string;
  title: string;
  description: string;
  hashtags: string;
  thumbnail: string;
  opening: string;
};

export type PitchDraft = PitchCopy & { cueId: Pitch["cueId"] };

const EMPTY_BRIEF: BriefForm = {
  type: "film", brief: "", audience: "", credits: "", cueText: "", cutoff: "",
};

export const TOPIC_EXAMPLE: BriefForm = {
  ...EMPTY_BRIEF,
  type: "song",
  brief: "After the Beep is a late-night synth ballad about a voicemail recorded and never sent.",
};

type CheckedTitle = {
  result: TitleReview;
  pitchIndex: number;
  title: string;
  thumbnail: string;
};

type State = {
  brief: BriefForm;
  source: MediaSource | null;
  mediaError: string | null;
  cueVersion: number;
  pitchesCueVersion: number | null;
  pitches: PitchDraft[];
  selectedIndex: number;
  generating: boolean;
  generateError: string | null;
  reviewing: boolean;
  checkedTitle: CheckedTitle | null;
  reviewError: string | null;
};

const IDLE_REVIEW = { reviewing: false, checkedTitle: null, reviewError: null };
const IDLE_REQUESTS = { generating: false, generateError: null, ...IDLE_REVIEW };
const INITIAL_STATE: State = {
  brief: EMPTY_BRIEF,
  source: null,
  mediaError: null,
  cueVersion: 0,
  pitchesCueVersion: null,
  pitches: [],
  selectedIndex: 0,
  ...IDLE_REQUESTS,
};

const REQUESTS = {
  generate: {
    pending: "generating",
    error: "generateError",
    fallback: "Couldn't generate pitches. Try again.",
  },
  review: {
    pending: "reviewing",
    error: "reviewError",
    fallback: "Couldn't check the title. Try again.",
  },
} as const;

type RequestKind = keyof typeof REQUESTS;
type ReleasePayload = Omit<BriefForm, "credits">;
type ReviewPayload = ReleasePayload & Pick<PitchCopy, "title" | "thumbnail">;

function parseCutoff(raw: string) {
  const cutoff = raw.trim();
  const seconds = cutoff ? parseTimestamp(cutoff) : null;
  const error = cutoff && seconds === null
    ? "Enter the spoiler cutoff as MM:SS or HH:MM:SS (for example, 00:45)."
    : null;
  return { seconds, error };
}

function releaseInput({ type, brief, audience, cueText, cutoff }: BriefForm) {
  const timing = parseCutoff(cutoff);
  if (timing.error) return { error: timing.error } as const;
  const { cues, errors } = parseCues(cueText);
  if (errors.length) return { error: `Fix the cue sheet. ${errors[0]}` } as const;
  if (!brief.trim()) return { error: "Enter a release brief." } as const;

  return { payload: { type, brief, audience, cueText, cutoff }, cues: approvedCues(cues, timing.seconds) };
}

function mediaKind(file: File): MediaSource["kind"] | null {
  const mime = file.type.trim().toLowerCase();
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime) return null;
  if (/\.(aac|aiff?|flac|m4a|mp3|oga|ogg|opus|wav|weba)$/i.test(file.name)) return "audio";
  if (/\.(avi|m4v|mkv|mov|mp4|mpe?g|ogv|webm)$/i.test(file.name)) return "video";
  return null;
}

export function useCutline() {
  const [state, setState] = useState(INITIAL_STATE);
  // Actions and fetch completions share the latest snapshot, even before React
  // renders a batch of edits. Only the React state is read during rendering.
  const latest = useRef(INITIAL_STATE);
  const active = useRef<Partial<Record<RequestKind, AbortController>>>({});
  const ownedUrl = useRef<string | null>(null);

  useEffect(() => () => {
    const requests = active.current;
    active.current = {};
    for (const request of Object.values(requests)) request.abort();
    if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
    ownedUrl.current = null;
  }, []);

  const { brief, source, pitches, selectedIndex } = state;
  const selectedPitch = pitches[selectedIndex] ?? null;
  const review = state.checkedTitle?.result ?? null;
  const { cues, errors: cueErrors } = useMemo(() => parseCues(brief.cueText), [brief.cueText]);
  const { seconds: cutoff, error: cutoffError } = parseCutoff(brief.cutoff);
  const approved = cutoffError ? [] : approvedCues(cues, cutoff);
  const pitchCues = pitches.map((pitch) => state.pitchesCueVersion === state.cueVersion
    ? resolveCue(approved, pitch.cueId)
    : null);
  const openingCue = pitchCues[selectedIndex] ?? null;
  const evidenceCue = resolveCue(approved, review?.cueId);

  function commit(patch: Partial<State>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setState(next);
  }

  function abort(kind: RequestKind) {
    const controller = active.current[kind];
    delete active.current[kind];
    controller?.abort();
  }

  function abortBoth() {
    abort("generate");
    abort("review");
  }

  function updateBrief(field: keyof BriefForm, value: string) {
    if (field === "type" && value !== "film" && value !== "song") return;
    const current = latest.current;
    if (current.brief[field] === value) return;
    const brief = { ...current.brief, [field]: value };
    if (field === "credits") {
      commit({ brief });
      return;
    }

    abortBoth();
    // Cue IDs are physical line numbers. Never reuse a draft's binding after
    // editing or reverting the cue sheet, even if the line number still exists.
    commit({
      ...IDLE_REQUESTS,
      brief,
      cueVersion: current.cueVersion + (field === "cueText" ? 1 : 0),
    });
  }

  function replaceOwnedUrl(url: string | null) {
    const previous = ownedUrl.current;
    ownedUrl.current = url;
    if (previous) URL.revokeObjectURL(previous);
  }

  function replaceMedia(source: MediaSource | null, objectUrl: string | null) {
    abortBoth();
    replaceOwnedUrl(objectUrl);
    commit({ ...IDLE_REQUESTS, source, mediaError: null, cueVersion: latest.current.cueVersion + 1 });
  }

  function attachMedia(file: File | null) {
    if (!file) {
      if (latest.current.source) replaceMedia(null, null);
      else commit({ mediaError: null });
      return;
    }

    const kind = mediaKind(file);
    if (!kind) {
      commit({ mediaError: "Choose an audio or video file, such as an MP3 or MP4." });
      return;
    }

    let url: string;
    try {
      url = URL.createObjectURL(file);
    } catch {
      commit({ mediaError: "Couldn't attach this file. Try another audio or video file." });
      return;
    }
    replaceMedia({ url, name: file.name, kind }, url);
  }

  function resetTo(brief: BriefForm, source: MediaSource | null) {
    abortBoth();
    replaceOwnedUrl(null);
    commit({ ...INITIAL_STATE, brief, source, cueVersion: latest.current.cueVersion + 1 });
  }

  function loadSample() {
    const { brief, audience, credits, cueText, cutoff, mediaUrl, posterUrl, name } = SAMPLE;
    resetTo({ type: "film", brief, audience, credits, cueText, cutoff }, {
      url: mediaUrl, name, kind: "video", poster: posterUrl,
    });
  }

  function loadTopic() {
    resetTo(TOPIC_EXAMPLE, null);
  }

  function selectPitch(index: number) {
    const current = latest.current;
    if (!Number.isInteger(index) || !current.pitches[index] || current.selectedIndex === index) return;
    abort("review");
    commit({ ...IDLE_REVIEW, selectedIndex: index });
  }

  function editPitch(field: keyof PitchCopy, value: string) {
    const { pitches, selectedIndex } = latest.current;
    const pitch = pitches[selectedIndex];
    if (!pitch || pitch[field] === value) return;

    const next = pitches.slice();
    next[selectedIndex] = { ...pitch, [field]: value };
    if (field === "title" || field === "thumbnail") {
      abort("review");
      commit({ ...IDLE_REVIEW, pitches: next });
    } else {
      commit({ pitches: next });
    }
  }

  async function runRequest<Result>(
    kind: RequestKind,
    payload: ReleasePayload | ReviewPayload,
    receive: (result: Result) => Partial<State>,
  ) {
    abort(kind);
    const controller = new AbortController();
    active.current[kind] = controller;
    const { pending, error, fallback } = REQUESTS[kind];
    commit({ [pending]: true, [error]: null });
    try {
      const response = await fetch(`/api/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const result = await response.json() as Result & { error?: unknown };
      if (active.current[kind] !== controller) return;
      if (response.ok) commit({ ...receive(result), [pending]: false });
      else commit({ [pending]: false, [error]: typeof result?.error === "string" ? result.error : fallback });
    } catch {
      if (active.current[kind] === controller) commit({ [pending]: false, [error]: fallback });
    } finally {
      if (active.current[kind] === controller) delete active.current[kind];
    }
  }

  async function generate() {
    const { brief, cueVersion } = latest.current;
    const input = releaseInput(brief);
    if (input.error !== undefined) {
      abort("generate");
      commit({ generating: false, generateError: input.error });
      return;
    }

    await runRequest<{ pitches: Pitch[] }>("generate", input.payload, ({ pitches }) => {
      const drafts = pitches.map((pitch) => ({
        ...pitch,
        hashtags: pitch.hashtags.join(" "),
        cueId: resolveCue(input.cues, pitch.cueId)?.id ?? null,
      }));
      abort("review");
      return { ...IDLE_REVIEW, pitches: drafts, pitchesCueVersion: cueVersion, selectedIndex: 0 };
    });
  }

  async function checkTitle() {
    const { brief, pitches, selectedIndex } = latest.current;
    const pitch = pitches[selectedIndex];
    if (!pitch) return;

    const { title, thumbnail } = pitch;
    const input = releaseInput(brief);
    const error = input.error ?? (!title.trim() ? "Enter a title to review."
      : !thumbnail.trim() ? "Describe the thumbnail to review." : null);
    abort("review");
    commit({ ...IDLE_REVIEW, reviewError: error });
    if (input.error !== undefined || error) return;

    await runRequest<{ review: TitleReview }>("review", { ...input.payload, title, thumbnail }, ({ review }) => ({
      checkedTitle: {
        result: { ...review, cueId: resolveCue(input.cues, review.cueId)?.id ?? null },
        pitchIndex: selectedIndex,
        title,
        thumbnail,
      },
    }));
  }

  function applyRewrite() {
    const { checkedTitle, selectedIndex, pitches } = latest.current;
    const pitch = pitches[selectedIndex];
    if (checkedTitle && pitch && checkedTitle.pitchIndex === selectedIndex
      && checkedTitle.title === pitch.title && checkedTitle.thumbnail === pitch.thumbnail) {
      editPitch("title", checkedTitle.result.rewrite);
    }
  }

  return {
    brief, updateBrief,
    source, attachMedia, mediaError: state.mediaError,
    loadSample, loadTopic,
    pitches, selectedIndex, selectedPitch, selectPitch, editPitch,
    generate, generating: state.generating, generateError: state.generateError,
    checkTitle, reviewing: state.reviewing, review, reviewError: state.reviewError, applyRewrite,
    pitchCues, openingCue, evidenceCue, cueErrors, cutoffError,
    approvedCount: approved.length,
    excludedCount: cutoffError ? 0 : cues.length - approved.length,
    previewInvalidated: Boolean(selectedPitch?.cueId && !openingCue),
  };
}
