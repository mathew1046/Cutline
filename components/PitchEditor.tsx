"use client";

import { ArrowUp, Check, Copy } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type Ref } from "react";
import type { PitchCopy, PitchDraft, useCutline } from "./useCutline";
import type { TitleReview } from "@/lib/contracts";
import { formatTimestamp, type Cue } from "@/lib/cues";
import { uploadPackage, withCredits } from "@/lib/package";
import styles from "./PitchEditor.module.css";

type Engine = ReturnType<typeof useCutline>;
type CopyTarget = keyof PitchCopy | "package";

const FIELD_LABELS = {
  title: "YouTube title",
  description: "Description",
  hashtags: "Hashtags",
  thumbnail: "Thumbnail concept",
  opening: "Opening idea",
  angle: "Angle",
} as const satisfies Record<keyof PitchCopy, string>;

const OTHER_FIELDS = ["description", "hashtags", "thumbnail", "opening", "angle"] as const;
const FIELD_ROWS: Partial<Record<keyof PitchCopy, number>> = { description: 5, thumbnail: 3, opening: 3 };
// Match the trimmed title limit in lib/server/input.ts. Never truncate a draft.
const TITLE_REVIEW_LIMIT = 500;

const VERDICTS = {
  supported: { label: "Supported", detail: "The brief or approved cues support the promise." },
  partial: { label: "Partial support", detail: "The material supports some of the promise, but not all of it." },
  unsupported: { label: "Unsupported", detail: "The material contradicts the main promise or establishes something different." },
  unverified: { label: "Unverified", detail: "The available material neither confirms nor rules out the promise." },
} satisfies Record<TitleReview["support"], { label: string; detail: string }>;

function copyName(target: CopyTarget) {
  if (target === "package") return "Upload package";
  return target === "title" ? "Title" : FIELD_LABELS[target];
}

export default function PitchEditor({ engine }: { engine: ReturnType<typeof useCutline> }) {
  if (!engine.selectedPitch) return null;
  return <SelectedPitchEditor key={engine.selectedIndex} engine={engine} pitch={engine.selectedPitch} />;
}

function SelectedPitchEditor({ engine, pitch }: { engine: Engine; pitch: PitchDraft }) {
  const id = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const manualDialogRef = useRef<HTMLDialogElement>(null);
  const manualTextRef = useRef<HTMLTextAreaElement>(null);
  const copySequence = useRef(0);
  const [copied, setCopied] = useState<{ target: CopyTarget; sequence: number } | null>(null);
  const { brief: { credits }, reviewing, review, reviewError, evidenceCue, source, approvedCount } = engine;
  const titleLength = pitch.title.trim().length;
  const titleTooLong = titleLength > TITLE_REVIEW_LIMIT;

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function copyText(target: CopyTarget, text: string) {
    const sequence = ++copySequence.current;
    try {
      if (window.isSecureContext && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        if (copySequence.current === sequence) setCopied({ target, sequence });
        return;
      }
    } catch {
      // An unavailable or denied clipboard still allows a manual copy.
    }

    const dialog = manualDialogRef.current;
    const field = manualTextRef.current;
    if (copySequence.current !== sequence || !dialog || !field) return;
    setCopied(null);
    field.value = text;
    if (!dialog.open) dialog.showModal();
    field.focus();
    field.select();
  }

  function renderField(field: keyof PitchCopy) {
    const isTitle = field === "title";
    const text = field === "description" ? withCredits(pitch.description, credits) : pitch[field];
    return (
      <MetadataField
        field={field}
        id={`${id}-${field}`}
        value={pitch[field]}
        onEdit={(value) => engine.editPitch(field, value)}
        onCopy={() => void copyText(field, text)}
        canCopy={text !== ""}
        copied={copied?.target === field}
        inputRef={isTitle ? titleRef : undefined}
        describedBy={isTitle ? `${id}-count${titleTooLong ? ` ${id}-title-limit` : ""}` : undefined}
        invalid={isTitle && titleTooLong}
      />
    );
  }

  return (
    <section id="upload-metadata" className={styles.editor} aria-labelledby={`${id}-heading`} tabIndex={-1}>
      <div className={styles.editorHeader}>
        <h2 className={styles.heading} id={`${id}-heading`}>Upload metadata</h2>
        <a className={styles.backLink} href="#pitch-board"><ArrowUp size={14} aria-hidden="true" /> Back to pitches</a>
      </div>

      <div className={styles.titleGroup}>
        {renderField("title")}
        <div className={styles.titleActions}>
          <p className={styles.count} id={`${id}-count`} data-over-limit={titleTooLong || undefined}>
            <span className={styles.countNumber}>{titleLength} / {TITLE_REVIEW_LIMIT}</span> for review
          </p>
          <button
            type="button"
            className={styles.button}
            onClick={() => void engine.checkTitle()}
            disabled={reviewing || titleTooLong}
            aria-describedby={`${id}-check-hint`}
          >
            Check title
          </button>
        </div>
        <p className={styles.hint} id={`${id}-check-hint`} role="status">
          {reviewing ? "Checking title and thumbnail…" : "Checks the title and thumbnail together."}
          {review ? <span className={styles.srOnly}> Title review ready: {VERDICTS[review.support].label}.</span> : null}
        </p>
        {titleTooLong ? (
          <p className={styles.error} id={`${id}-title-limit`}>Shorten the title to {TITLE_REVIEW_LIMIT} characters or fewer to check it.</p>
        ) : null}
        {reviewError ? <p className={styles.error} role="alert">{reviewError}</p> : null}
        {review ? (
          <ReviewPanel
            review={review}
            cue={evidenceCue}
            hasSource={Boolean(source)}
            hasApprovedCues={approvedCount > 0}
            applyRewrite={() => {
              engine.applyRewrite();
              titleRef.current?.focus();
            }}
          />
        ) : null}
      </div>

      <div className={styles.fields}>
        {OTHER_FIELDS.map((field) => (
          <div className={styles.fieldGroup} key={field}>
            {renderField(field)}
            {field === "description" && credits !== "" ? (
              <div className={styles.credits}>
                <p className={styles.label}>Approved credits</p>
                <p className={styles.hint}>Appended when you copy the description or package.</p>
                <p className={styles.creditText}>{credits}</p>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className={styles.packageActions}>
        <button
          type="button"
          className={`${styles.button} ${styles.packageButton}`}
          onClick={() => void copyText("package", uploadPackage(pitch, credits))}
        >
          {copied?.target === "package" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          Copy upload package
        </button>
        <p className={styles.copyStatus} role="status">
          {copied ? <span key={copied.sequence}>{copyName(copied.target)} copied.</span> : null}
        </p>
      </div>

      <dialog
        className={styles.manualDialog}
        ref={manualDialogRef}
        aria-labelledby={`${id}-manual-heading`}
        aria-describedby={`${id}-manual-hint`}
        onClose={() => { if (manualTextRef.current) manualTextRef.current.value = ""; }}
      >
        <h3 className={styles.reviewHeading} id={`${id}-manual-heading`}>Copy manually</h3>
        <p className={styles.hint} id={`${id}-manual-hint`}>
          Automatic copying is unavailable. Use your device’s Copy command on the selected text.
        </p>
        <textarea className={styles.control} ref={manualTextRef} readOnly rows={8} aria-label="Text to copy" />
        <form method="dialog" className={styles.manualActions}>
          <button type="submit" className={styles.button}>Done</button>
        </form>
      </dialog>
    </section>
  );
}

function MetadataField({ field, id, value, onEdit, onCopy, canCopy, copied, inputRef, describedBy, invalid }: {
  field: keyof PitchCopy;
  id: string;
  value: string;
  onEdit: (value: string) => void;
  onCopy: () => void;
  canCopy: boolean;
  copied: boolean;
  inputRef?: Ref<HTMLInputElement>;
  describedBy?: string;
  invalid?: boolean;
}) {
  const rows = FIELD_ROWS[field];
  const copyLabel = `Copy ${copyName(field).toLowerCase()}`;
  const controlProps = {
    id,
    value,
    className: styles.control,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onEdit(event.currentTarget.value),
    "aria-describedby": describedBy,
    "aria-invalid": invalid || undefined,
  };

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{FIELD_LABELS[field]}</label>
      <div className={styles.controlRow}>
        {rows ? <textarea {...controlProps} rows={rows} /> : <input {...controlProps} ref={inputRef} type="text" />}
        <button
          type="button"
          className={styles.copyButton}
          onClick={onCopy}
          disabled={!canCopy}
          aria-label={copyLabel}
          title={copyLabel}
        >
          {copied ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

function ReviewPanel({ review, cue, hasSource, hasApprovedCues, applyRewrite }: {
  review: TitleReview;
  cue: Cue | null;
  hasSource: boolean;
  hasApprovedCues: boolean;
  applyRewrite: () => void;
}) {
  const verdict = VERDICTS[review.support];
  return (
    <div className={styles.review}>
      <div className={styles.reviewHeader}>
        <h3 className={styles.reviewHeading}>Title review</h3>
        <span className={styles.verdict} data-support={review.support}>{verdict.label}</span>
      </div>
      <p className={styles.hint}>{verdict.detail}</p>

      <dl className={styles.findings}>
        <div>
          <dt className={styles.label}>Viewer expectation</dt>
          <dd>{review.expectation}</dd>
        </div>
        <div>
          <dt className={styles.label}>Rationale</dt>
          <dd>{review.rationale}</dd>
        </div>
      </dl>

      <div className={styles.evidence}>
        {cue ? (
          <>
            <div className={styles.evidenceHeader}>
              <p className={styles.label}>Approved cue</p>
              <span className={styles.timecode}>{formatTimestamp(cue.start)}–{formatTimestamp(cue.end)}</span>
            </div>
            <p className={styles.quote}><q>{cue.text}</q></p>
            {hasSource ? (
              <a className={styles.previewLink} href="#opening-preview">View cue in preview</a>
            ) : (
              <p className={styles.hint}>No source media is attached. You can read the cue, but can’t play it.</p>
            )}
          </>
        ) : (
          <p className={styles.hint}>
            {hasApprovedCues
              ? "The check didn’t cite an approved cue. There’s no source moment to verify here."
              : "No approved cues were available. The check used the brief, not a timestamped moment."}
            {!hasSource ? " No source media is attached for playback." : ""}
          </p>
        )}
      </div>

      <div className={styles.rewrite}>
        <p className={styles.label}>Suggested title</p>
        <p className={styles.suggestion}>{review.rewrite}</p>
        <button type="button" className={styles.button} onClick={applyRewrite}>Apply rewrite</button>
      </div>
    </div>
  );
}
