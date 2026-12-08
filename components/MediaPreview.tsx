"use client";

import { AudioLines, Film, Pause, Play } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState, type SyntheticEvent } from "react";
import { formatTimestamp, type Cue } from "@/lib/cues";
import styles from "./MediaPreview.module.css";

export type MediaSource = { url: string; name: string; kind: "video" | "audio"; poster?: string };

type PreviewProps = {
  source: MediaSource | null;
  openingCue: Cue | null;
  evidenceCue: Cue | null;
};

type CueKind = "opening" | "evidence";
type PlaybackRange = { start: number; end: number };
type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; duration: number }
  | { kind: "error"; message: string };
type PlaybackState =
  | { phase: "idle" }
  | { phase: "error"; message: string }
  | { phase: "starting" | "playing" | "paused" | "finished"; kind: CueKind; range: PlaybackRange };
type PlaybackRun = {
  cue: Cue;
  kind: CueKind;
  range: PlaybackRange;
  started: boolean;
  timer?: number;
};

const PREVIEW_SECONDS = 6;
const CHECK_INTERVAL_MS = 16;
const labels = { opening: "Opening", evidence: "Evidence" } as const;

function cueRange(cue: Cue | null, duration: number): PlaybackRange | null {
  if (!cue || !Number.isFinite(duration) || duration <= 0) return null;
  const { start, end } = cue;
  // The entire approved cue must fit the file, even if the preview is shorter.
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > duration) {
    return null;
  }
  return { start, end: Math.min(end, start + PREVIEW_SECONDS, duration) };
}

function cueProblem(kind: CueKind, cue: Cue | null, duration: number) {
  if (!cue || !Number.isFinite(duration) || duration <= 0 || cueRange(cue, duration)) return null;
  return cue.end > duration
    ? `${labels[kind]} cue extends past the end of the media.`
    : `${labels[kind]} cue has an invalid time range.`;
}

function mediaProblem(error: MediaError | null) {
  if (error?.code === 4) return "This media format is unavailable or unsupported. Try a different file.";
  if (error?.code === 3) return "The browser could not decode this media. Try a different file.";
  return "The media could not be loaded. Try a different file.";
}

function clock(seconds: number) {
  return Number.isSafeInteger(seconds) ? formatTimestamp(seconds) : `${Number(seconds.toFixed(3))}s`;
}

export default function MediaPreview(props: PreviewProps) {
  const { source, openingCue, evidenceCue } = props;
  const cueKey = (cue: Cue | null) => cue && [cue.id, cue.start, cue.end, cue.text];
  // A changed approval or source gets a fresh native element and no pending play request.
  const sessionKey = JSON.stringify([source?.url, source?.kind, source?.name, cueKey(openingCue), cueKey(evidenceCue)]);
  return <PreviewSession key={sessionKey} {...props} />;
}

function PreviewSession({ source, openingCue, evidenceCue }: PreviewProps) {
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const runRef = useRef<PlaybackRun | null>(null);
  const [load, setLoad] = useState<LoadState>({ kind: "loading" });
  const [playback, setPlayback] = useState<PlaybackState>({ phase: "idle" });
  const hasMedia = Boolean(source?.url.trim());

  const bindMedia = useCallback((media: HTMLMediaElement | null) => {
    mediaRef.current = media;
  }, []);

  const stopMedia = useCallback((media: HTMLMediaElement) => {
    window.clearTimeout(runRef.current?.timer);
    runRef.current = null;
    // Don't retain a frame at the end boundary: it may belong to the next shot.
    delete media.dataset.previewFrame;
    if (!media.paused) media.pause();
  }, []);

  const pausePreview = useCallback(() => {
    const media = mediaRef.current;
    const run = runRef.current;
    if (!media || !run) return;
    stopMedia(media);
    setPlayback({ phase: "paused", kind: run.kind, range: run.range });
  }, [stopMedia]);

  useLayoutEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    function pauseWhenHidden() {
      if (document.visibilityState === "hidden") pausePreview();
    }

    document.addEventListener("visibilitychange", pauseWhenHidden);
    window.addEventListener("pagehide", pausePreview);
    return () => {
      // Layout cleanup pauses the old element even when its DOM ref gets detached.
      stopMedia(media);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      window.removeEventListener("pagehide", pausePreview);
    };
  }, [pausePreview, stopMedia]);

  function checkPlayback(media: HTMLMediaElement, run: PlaybackRun) {
    if (runRef.current !== run) return false;
    if (!cueRange(run.cue, media.duration)) {
      stopMedia(media);
      setPlayback({ phase: "error", message: `${labels[run.kind]} cue no longer fits this media.` });
      return false;
    }
    if (media.seeking) {
      delete media.dataset.previewFrame;
      return true;
    }

    const time = media.currentTime;
    if (time >= run.range.end || media.ended) {
      stopMedia(media);
      if (time > run.range.end) {
        try {
          media.currentTime = run.range.end;
        } catch {
          // A detached or newly unavailable source can refuse the final seek. It is paused.
        }
      }
      setPlayback({ phase: "finished", kind: run.kind, range: run.range });
      return false;
    }
    if (!Number.isFinite(time) || time < run.range.start) {
      stopMedia(media);
      setPlayback({ phase: "error", message: `The player could not reach the ${run.kind} cue. Try a different file.` });
      return false;
    }
    if (!media.paused && media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      if (!media.dataset.previewFrame) media.dataset.previewFrame = "visible";
      if (!run.started) {
        run.started = true;
        setPlayback({ phase: "playing", kind: run.kind, range: run.range });
      }
    }
    return true;
  }

  function checkActive({ currentTarget: media }: SyntheticEvent<HTMLMediaElement>) {
    const run = runRef.current;
    if (run) checkPlayback(media, run);
  }

  function readDuration({ currentTarget: media }: SyntheticEvent<HTMLMediaElement>) {
    const { duration } = media;
    if (Number.isFinite(duration) && duration > 0) setLoad({ kind: "ready", duration });
    else if (media.readyState >= HTMLMediaElement.HAVE_METADATA) {
      setLoad({ kind: "error", message: "This media does not have a finite, playable duration." });
    }
    const run = runRef.current;
    if (run) checkPlayback(media, run);
  }

  function startPreview(kind: CueKind, cue: Cue | null) {
    const media = mediaRef.current;
    if (!media || !cue) return;

    stopMedia(media);
    const range = cueRange(cue, media.duration);
    if (!range) {
      setPlayback({
        phase: "error",
        message: cueProblem(kind, cue, media.duration) ?? "This media is not ready to preview.",
      });
      return;
    }

    const run: PlaybackRun = { cue, kind, range, started: false };
    runRef.current = run;
    setPlayback({ phase: "starting", kind, range });

    function rejectPlay(error: unknown) {
      if (!media || runRef.current !== run) return;
      stopMedia(media);
      const message =
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "The browser blocked playback. Press Play to try again."
          : error instanceof DOMException && error.name === "NotSupportedError"
            ? "This media format is not supported by the browser. Try a different file."
            : "Playback could not start. Try again or choose a different file.";
      setPlayback({ phase: "error", message });
    }

    try {
      media.currentTime = range.start;
      // Keep play() in the button gesture for browsers that restrict audible playback.
      void media.play().catch(rejectPlay);
    } catch (error) {
      rejectPlay(error);
      return;
    }

    function tick() {
      if (!media || !checkPlayback(media, run)) return;
      // timeupdate alone can arrive hundreds of milliseconds after the boundary.
      const remainingMs = ((run.range.end - media.currentTime) * 1000) / Math.max(1, media.playbackRate);
      run.timer = window.setTimeout(tick, Math.max(4, Math.min(CHECK_INTERVAL_MS, remainingMs)));
    }
    tick();
  }

  const nativeProps = {
    ref: bindMedia,
    "data-testid": "preview-media",
    "aria-label": source?.name,
    src: source?.url,
    preload: "metadata" as const,
    onLoadedMetadata: readDuration,
    onDurationChange: readDuration,
    onPlay(event: SyntheticEvent<HTMLMediaElement>) {
      if (runRef.current) checkActive(event);
      else stopMedia(event.currentTarget);
    },
    onPlaying: checkActive,
    onTimeUpdate: checkActive,
    onSeeking: checkActive,
    onSeeked: checkActive,
    onEnded: checkActive,
    onPause({ currentTarget: media }: SyntheticEvent<HTMLMediaElement>) {
      const run = runRef.current;
      if (run && media.paused && checkPlayback(media, run)) pausePreview();
    },
    onError({ currentTarget: media }: SyntheticEvent<HTMLMediaElement>) {
      stopMedia(media);
      setLoad({ kind: "error", message: mediaProblem(media.error) });
      setPlayback({ phase: "idle" });
    },
  };

  const duration = load.kind === "ready" ? load.duration : null;
  const openingRange = duration === null ? null : cueRange(openingCue, duration);
  const evidenceRange = duration === null ? null : cueRange(evidenceCue, duration);
  const active = playback.phase === "starting" || playback.phase === "playing";
  const usePoster = hasMedia && source?.kind === "video" && (openingRange || evidenceRange) && source.poster;
  const MonitorIcon = source?.kind === "audio" ? AudioLines : Film;

  let monitorLabel = !source ? "No media loaded" : source.kind === "audio" ? "Audio preview" : "Video preview";
  let notice = "Play up to six seconds from a cue.";
  if (!source) notice = "Add a video or audio file to preview a cue.";
  else if (!hasMedia) notice = "This media is unavailable. Try a different file.";
  else if (load.kind === "loading") notice = "Loading media…";
  else if (load.kind === "error") notice = load.message;
  else if (playback.phase === "error") notice = playback.message;
  else if (playback.phase !== "idle") {
    const { kind, range, phase } = playback;
    if (phase === "starting") notice = `Seeking to ${kind} cue…`;
    else if (phase === "playing") notice = `Playing ${kind} · ${clock(range.start)}–${clock(range.end)}`;
    else if (phase === "paused") notice = `${labels[kind]} paused. Press Play to replay from the cue start.`;
    else notice = `${labels[kind]} preview complete.`;
    if (source.kind === "audio" && phase === "playing") monitorLabel = `Playing ${kind}`;
  } else if (!openingCue) {
    notice = evidenceCue ? "No approved opening cue. You can still play the evidence cue." : "Choose an approved cue to preview it here.";
  }

  const cueProblems = duration === null
    ? ""
    : [cueProblem("opening", openingCue, duration), cueProblem("evidence", evidenceCue, duration)].filter(Boolean).join(" ");
  const status = !cueProblems ? notice : playback.phase === "idle" ? cueProblems : `${notice} ${cueProblems}`;

  return (
    <div className={styles.preview}>
      <div className={styles.transport}>
        <div className={styles.actions}>
          {openingCue ? (
            <button type="button" className={`${styles.button} ${styles.playOpening}`} onClick={() => startPreview("opening", openingCue)} disabled={!openingRange}>
              <Play size={15} aria-hidden="true" />
              Play opening
            </button>
          ) : null}
          {evidenceCue ? (
            <button type="button" className={styles.button} onClick={() => startPreview("evidence", evidenceCue)} disabled={!evidenceRange}>
              <Play size={15} aria-hidden="true" />
              Play evidence
            </button>
          ) : null}
          <button type="button" className={styles.button} onClick={pausePreview} aria-disabled={!active} tabIndex={active ? 0 : -1}>
            <Pause size={15} aria-hidden="true" />
            Pause
          </button>
        </div>
        <p className={styles.notice} role="status">{status}</p>
      </div>

      <div className={styles.monitor}>
        {usePoster ? (
          <div className={styles.poster} style={{ backgroundImage: `url(${JSON.stringify(source.poster)})` }} />
        ) : (
          <div className={styles.placeholder} aria-hidden="true">
            <MonitorIcon size={27} strokeWidth={1.5} />
            <span>{monitorLabel}</span>
          </div>
        )}
        {hasMedia && source?.kind === "video" ? (
          <video {...nativeProps} className={styles.video} playsInline disablePictureInPicture disableRemotePlayback />
        ) : hasMedia && source?.kind === "audio" ? (
          <audio {...nativeProps} className={styles.audio} />
        ) : null}
      </div>

    </div>
  );
}
