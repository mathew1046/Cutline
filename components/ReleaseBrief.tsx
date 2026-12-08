import { ArrowRight, CircleAlert, Film, LoaderCircle, Music2, Paperclip, X } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent } from "react";
import type { useCutline } from "./useCutline";
import styles from "./ReleaseBrief.module.css";

const releaseTypes = [
  { value: "film", label: "Film", Icon: Film },
  { value: "song", label: "Song", Icon: Music2 },
] as const;

const OPTIONAL = <span className={styles.optional}>Optional</span>;
const MAX_VISIBLE_CUE_ERRORS = 4;

export default function ReleaseBrief({ engine }: { engine: ReturnType<typeof useCutline> }) {
  const id = useId();
  const mediaInput = useRef<HTMLInputElement>(null);
  const [attemptedName, setAttemptedName] = useState("");
  const {
    brief, updateBrief, source, attachMedia, mediaError, generate, generating, generateError,
    cueErrors, cutoffError, approvedCount, excludedCount, pitches,
  } = engine;
  const isFilm = brief.type === "film";
  const remainingCueErrors = Math.max(0, cueErrors.length - MAX_VISIBLE_CUE_ERRORS);

  function chooseMedia({ currentTarget }: ChangeEvent<HTMLInputElement>) {
    const file = currentTarget.files?.[0];
    // Reset the picker, not the attachment, so the same file can be chosen again.
    currentTarget.value = "";
    if (!file) return;
    setAttemptedName(file.name);
    attachMedia(file);
  }

  return (
    <section className={styles.releaseBrief} aria-labelledby={`${id}-heading`}>
      <header className={styles.header}>
        <h2 id={`${id}-heading`}>Release brief</h2>
        <p>A topic is enough to start.</p>
      </header>

      <form onSubmit={(event) => {
        event.preventDefault();
        if (!generating) void generate();
      }}>
        <div className={styles.coreFields}>
          <fieldset className={styles.releaseType}>
            <legend className={styles.visuallyHidden}>Release type</legend>
            <div className={styles.segments}>
              {releaseTypes.map(({ value, label, Icon }) => (
                <label key={value} className={styles.segment}>
                  <input
                    type="radio"
                    name={`${id}-type`}
                    value={value}
                    checked={brief.type === value}
                    onChange={() => updateBrief("type", value)}
                  />
                  <span>
                    <Icon size={16} aria-hidden="true" />
                    {label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className={styles.field}>
            <label htmlFor={`${id}-brief`}>Brief</label>
            <textarea
              id={`${id}-brief`}
              className={styles.control}
              rows={4}
              required
              maxLength={6_000}
              value={brief.brief}
              placeholder={isFilm
                ? "A short documentary about a cinema on its last night."
                : "A synth ballad about a voicemail recorded but never sent."}
              onChange={(event) => updateBrief("brief", event.currentTarget.value)}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor={`${id}-audience`}>Audience</label>
              {OPTIONAL}
            </div>
            <input
              id={`${id}-audience`}
              className={styles.control}
              maxLength={500}
              value={brief.audience}
              placeholder={isFilm ? "e.g. Documentary fans" : "e.g. Synth-pop listeners"}
              onChange={(event) => updateBrief("audience", event.currentTarget.value)}
            />
          </div>

          <div className={styles.generate}>
            <button className={styles.primary} type="submit" aria-disabled={generating}>
              {generating ? "Generating pitches…" : "Generate pitches"}
              {generating
                ? <LoaderCircle className={styles.spinner} size={17} aria-hidden="true" />
                : <ArrowRight size={17} aria-hidden="true" />}
            </button>
            <span className={styles.visuallyHidden} role="status">{generating ? "Generating pitches." : ""}</span>
            {generateError ? (
              <p className={styles.error} role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                {generateError}
              </p>
            ) : null}
            {pitches.length > 0 && !generating ? (
              <a className={styles.pitchJump} href="#pitch-board">View pitches <ArrowRight size={15} aria-hidden="true" /></a>
            ) : null}
          </div>
        </div>

        <section className={styles.source} aria-labelledby={`${id}-source-heading`}>
          <h3 id={`${id}-source-heading`}>Source material</h3>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <span>Local media</span>
              {OPTIONAL}
            </div>
            <div className={styles.mediaActions}>
              <label className={styles.filePicker}>
                <Paperclip size={15} aria-hidden="true" />
                {source ? "Replace media" : "Attach media"}
                <input
                  ref={mediaInput}
                  type="file"
                  accept="audio/*,video/*"
                  aria-invalid={Boolean(mediaError) || undefined}
                  aria-describedby={mediaError ? `${id}-media-help ${id}-media-error` : `${id}-media-help`}
                  onChange={chooseMedia}
                />
              </label>
              {source ? (
                <button
                  className={styles.remove}
                  type="button"
                  aria-label="Remove media"
                  onClick={() => {
                    attachMedia(null);
                    mediaInput.current?.focus();
                  }}
                >
                  <X size={15} aria-hidden="true" />
                  Remove
                </button>
              ) : null}
            </div>
            <p id={`${id}-media-help`} className={styles.hint} role="status">
              {source ? <span className={styles.fileName}>{source.name}</span> : null}
              Files stay in this browser.
            </p>
            {mediaError ? (
              <p id={`${id}-media-error`} className={styles.error} role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                <span>{attemptedName ? `“${attemptedName}”: ` : ""}{mediaError}</span>
              </p>
            ) : null}
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor={`${id}-cues`}>{isFilm ? "Scene notes" : "Lyric cues"}</label>
              {OPTIONAL}
            </div>
            <p id={`${id}-cues-help`} className={styles.hint}>
              One cue per line: <code>START-END | cue text</code>
            </p>
            <textarea
              id={`${id}-cues`}
              className={`${styles.control} ${styles.timed}`}
              rows={5}
              maxLength={32_000}
              value={brief.cueText}
              placeholder={isFilm ? "00:04-00:10 | The lights go out." : "00:12-00:18 | The chorus comes in."}
              aria-invalid={cueErrors.length > 0 || undefined}
              aria-describedby={cueErrors.length ? `${id}-cues-help ${id}-cues-errors` : `${id}-cues-help`}
              onChange={(event) => updateBrief("cueText", event.currentTarget.value)}
            />
            {cueErrors.length > 0 ? (
              <ul id={`${id}-cues-errors`} className={styles.cueErrors}>
                {cueErrors.slice(0, MAX_VISIBLE_CUE_ERRORS).map((error) => <li key={error}>{error}</li>)}
                {remainingCueErrors > 0 ? (
                  <li>{remainingCueErrors} more {remainingCueErrors === 1 ? "line needs" : "lines need"} fixing.</li>
                ) : null}
              </ul>
            ) : null}
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor={`${id}-cutoff`}>Spoiler cutoff</label>
              {OPTIONAL}
            </div>
            <input
              id={`${id}-cutoff`}
              className={`${styles.control} ${styles.timed}`}
              maxLength={64}
              value={brief.cutoff}
              placeholder="00:45"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(cutoffError) || undefined}
              aria-describedby={cutoffError ? `${id}-cutoff-help ${id}-cutoff-error` : `${id}-cutoff-help`}
              onChange={(event) => updateBrief("cutoff", event.currentTarget.value)}
            />
            <p id={`${id}-cutoff-help`} className={styles.hint}>
              Cues ending after this time are withheld.
            </p>
            {cutoffError ? <p id={`${id}-cutoff-error`} className={styles.error}>{cutoffError}</p> : null}
            <p className={styles.cueCounts} role="status" aria-atomic="true">
              <span><strong>{cutoffError ? "—" : approvedCount}</strong> approved</span>
              <span><strong>{cutoffError ? "—" : excludedCount}</strong> withheld</span>
            </p>
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <label htmlFor={`${id}-credits`}>Approved credits</label>
              {OPTIONAL}
            </div>
            <textarea
              id={`${id}-credits`}
              className={styles.control}
              rows={3}
              value={brief.credits}
              placeholder="Directed by…"
              aria-describedby={`${id}-credits-help`}
              onChange={(event) => updateBrief("credits", event.currentTarget.value)}
            />
            <p id={`${id}-credits-help`} className={styles.hint}>
              Appended to the description exactly as entered.
            </p>
          </div>
        </section>
      </form>
    </section>
  );
}
