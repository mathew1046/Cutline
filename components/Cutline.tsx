"use client";

import Image from "next/image";
import {
  Aperture, ArrowDownRight, AudioLines, Check, Clapperboard, Clock3, CloudFog,
  Film, LockKeyhole, MessageSquareQuote, Music2, Radio, Scissors, SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import type { Cue } from "@/lib/cues";
import { formatTimestamp } from "@/lib/cues";
import { SAMPLE } from "@/lib/sample";
import MediaPreview from "./MediaPreview";
import PitchEditor from "./PitchEditor";
import ReleaseBrief from "./ReleaseBrief";
import { useCutline, type PitchDraft } from "./useCutline";
import styles from "./Cutline.module.css";

type Engine = ReturnType<typeof useCutline>;

const lenses = {
  film: [
    { label: "Premise", note: "Sell the central hook.", Icon: Film },
    { label: "Atmosphere", note: "Sell how it feels.", Icon: CloudFog },
    { label: "Craft", note: "Sell how it was made.", Icon: Aperture },
  ],
  song: [
    { label: "Lyric", note: "Lead with the line that sticks.", Icon: MessageSquareQuote },
    { label: "Chorus", note: "Lead with the melodic hook.", Icon: Music2 },
    { label: "Production", note: "Lead with the sound.", Icon: SlidersHorizontal },
  ],
} satisfies Record<Engine["brief"]["type"], { label: string; note: string; Icon: LucideIcon }[]>;

function Wordmark() {
  return (
    <div className={styles.wordmark}>
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <rect width="36" height="36" rx="8" fill="currentColor" />
        <path fill="var(--deep)" d="M8 9h13l-5.3 8H8zm20 10h-7.7L15 27h13z" />
        <path stroke="var(--deep)" strokeLinecap="round" strokeWidth="1.7" d="m13 25 10-14" />
      </svg>
      <span>Cutline</span>
    </div>
  );
}

function Header({ loadSample, loadTopic }: Pick<Engine, "loadSample" | "loadTopic">) {
  return (
    <header className={styles.masthead}>
      <div className={`${styles.frame} ${styles.headerInner}`}>
        <div className={styles.brand}>
          <Wordmark />
          <span className={styles.brandContext}>Studio workbench</span>
        </div>
        <div className={styles.examples} aria-label="Examples" role="group">
          <button type="button" className={styles.topicButton} onClick={loadTopic}>
            <Music2 size={16} aria-hidden="true" /> Load topic example
          </button>
          <button type="button" className={styles.sampleButton} onClick={loadSample}>
            <Clapperboard size={16} aria-hidden="true" /> Load sample
          </button>
        </div>
      </div>
    </header>
  );
}

function SamplePlate() {
  return (
    <figure className={styles.samplePlate}>
      <div className={styles.sampleImage}>
        <Image
          src={SAMPLE.posterUrl}
          alt="Cabin windows of a ferry glowing through dense harbor fog"
          fill
          preload
          unoptimized
          sizes="(max-width: 780px) 94vw, (max-width: 1200px) 42vw, 530px"
        />
        <span className={styles.sampleTag}><span aria-hidden="true" /> Built-in sample</span>
      </div>
      <figcaption className={styles.sampleInfo}>
        <strong>The Last Ferry</strong>
        <div className={styles.sampleCues} aria-label="Sample opening and spoiler timecodes">
          <span title="Fog opening"><CloudFog size={14} aria-hidden="true" /> <time>00:04</time></span>
          <span title="Radio opening"><Radio size={14} aria-hidden="true" /> <time>00:42</time></span>
          <span title="Spoiler cutoff"><Scissors size={14} aria-hidden="true" /> <time>{SAMPLE.cutoff}</time></span>
        </div>
      </figcaption>
    </figure>
  );
}

function PitchCard({ pitch, cue, index, selected, onSelect }: {
  pitch: PitchDraft; cue: Cue | null; index: number; selected: boolean; onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.pitchCard}
      data-testid="pitch-card"
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className={styles.cardTop}>
        <strong className={styles.cardTitle}>{pitch.title || "Untitled pitch"}</strong>
        <span className={styles.cardArrow} aria-hidden="true">
          {selected ? <Check size={15} /> : <ArrowDownRight size={15} />}
        </span>
      </span>
      <span className={styles.angle}>{pitch.angle || `Pitch ${index + 1}`}</span>
      <span className={styles.cardFoot}>
        {cue ? <><Clock3 size={14} aria-hidden="true" /> {formatTimestamp(cue.start)}–{formatTimestamp(cue.end)}</>
          : <span>{pitch.cueId ? "Cue unavailable" : "Storyboard opening"}</span>}
      </span>
    </button>
  );
}

function PitchBoard({ engine }: { engine: Engine }) {
  const { pitches, pitchCues, selectPitch, selectedIndex, generating, brief, source } = engine;
  const isSample = source?.url === SAMPLE.mediaUrl;
  return (
    <section aria-labelledby="pitch-board-title" id="pitch-board" className={styles.board} tabIndex={-1}>
      <div className={styles.boardHeader}>
        <div>
          <h2 id="pitch-board-title">Pitch board</h2>
          <p>{isSample ? <><strong>The Last Ferry</strong> sample. </> : null}
            {pitches.length > 0 ? "Pick an angle to open its preview and copy." : "Three distinct angles for the same release."}</p>
        </div>
        <span className={styles.boardCount} role="status">
          {generating ? "Drafting pitches…" : `${pitches.length} / 3 pitches`}
        </span>
      </div>

      {pitches.length > 0 ? (
        <>
          <div className={styles.pitchGrid} role="group" aria-label={isSample ? "The Last Ferry sample pitches" : "Generated pitches"}>
            {pitches.map((pitch, index) => (
              <PitchCard
                key={index}
                pitch={pitch}
                cue={pitchCues[index]}
                index={index}
                selected={index === selectedIndex}
                onSelect={() => selectPitch(index)}
              />
            ))}
          </div>
          <a href="#upload-metadata" className={styles.editorJump}>
            Edit &amp; copy <ArrowDownRight size={15} aria-hidden="true" />
          </a>
        </>
      ) : (
        <ul className={styles.pitchGrid} aria-label="Example pitch angles">
          {lenses[brief.type].map(({ label, note, Icon }, index) => (
            <li key={label} className={styles.emptyPitch}>
              <span className={styles.emptyHeading}>
                <Icon size={19} strokeWidth={1.55} aria-hidden="true" />
                <span className={styles.cardNumber} aria-hidden="true">0{index + 1}</span>
              </span>
              <strong>{label}</strong>
              <span>{note}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CueMonitor({ engine }: { engine: Engine }) {
  const { source, openingCue, evidenceCue, selectedPitch, previewInvalidated } = engine;
  const posterCue = openingCue ?? evidenceCue;
  const showingMedia = Boolean(source && posterCue);
  const showingStoryboard = Boolean(selectedPitch && !(source && openingCue));
  const cueTime = openingCue && `${formatTimestamp(openingCue.start)}–${formatTimestamp(openingCue.end)}`;
  const previewSource = source?.url === SAMPLE.mediaUrl
    ? { ...source, poster: posterCue
      ? SAMPLE.openingStills.find(({ time }) => time >= posterCue.start && time < posterCue.end)?.url
      : undefined }
    : source;

  return (
    <section id="opening-preview" className={styles.cueMonitor} aria-labelledby="opening-preview-title">
      <div className={styles.monitorHeader}>
        <h2 id="opening-preview-title">Opening preview</h2>
        {cueTime ? (
          <span className={styles.timecode}><span aria-hidden="true" />{cueTime}</span>
        ) : showingStoryboard ? <span className={styles.storyLabel}>Storyboard</span> : null}
      </div>

      {showingMedia ? (
        <MediaPreview source={previewSource} openingCue={openingCue} evidenceCue={evidenceCue} />
      ) : null}
      {showingStoryboard || !selectedPitch ? (
        <div className={`${styles.storyboard} ${showingStoryboard ? styles.hasStory : ""} ${showingMedia ? styles.afterMedia : ""}`}>
          <span className={styles.cropMarks} aria-hidden="true" />
          {showingStoryboard ? (
            <>
              <Aperture size={23} strokeWidth={1.55} aria-hidden="true" />
              <p>{selectedPitch?.opening || "Add an opening idea in the editor."}</p>
            </>
          ) : (
            <>
              <AudioLines size={30} strokeWidth={1.4} aria-hidden="true" />
              <p>The opening goes here</p>
              <span>Generate pitches to try a cue or storyboard.</span>
            </>
          )}
        </div>
      ) : null}

      {openingCue ? (
        <div className={styles.cueNote}>
          <p>Approved cue</p>
          <blockquote>{openingCue.text}</blockquote>
          {!source ? <span>No media attached. The cue is shown for reference.</span> : null}
        </div>
      ) : previewInvalidated ? (
        <p className={styles.previewMessage} role="status">This opening is no longer approved for this source or cutoff. Generate new pitches to link a new cue.</p>
      ) : showingStoryboard ? (
        <p className={styles.previewMessage}>{source
          ? "No cue was selected for this opening. The storyboard above is a suggestion."
          : "A suggested opening, not a moment from uploaded media."}</p>
      ) : null}
    </section>
  );
}

export default function Cutline() {
  const engine = useCutline();
  return (
    <>
      <a className={styles.skip} href="#release-workbench">Skip to release workbench</a>
      <Header loadSample={engine.loadSample} loadTopic={engine.loadTopic} />

      <main className={styles.frame}>
        <section className={styles.intro} aria-labelledby="cutline-title">
          <div className={styles.introCopy}>
            <h1 id="cutline-title">Find the angle.<br /><span>Prove the opening.</span></h1>
            <p>Compare three ways to pitch a film or song. Hear the moment behind each idea, then copy your YouTube upload package.</p>
          </div>
          <SamplePlate />
        </section>

        <div id="release-workbench" className={styles.workbench}>
          <aside className={styles.rail} aria-label="Release inputs">
            <ReleaseBrief engine={engine} />
          </aside>
          <div className={styles.workArea}>
            <PitchBoard engine={engine} />
            <div className={styles.selectedArea}>
              <CueMonitor engine={engine} />
              {engine.selectedPitch ? <PitchEditor engine={engine} /> : (
                <section className={styles.emptyEditor} aria-labelledby="empty-editor-title">
                  <h2 id="empty-editor-title">Upload metadata</h2>
                  <p>The selected pitch will be ready to edit, check, and copy.</p>
                  <dl>
                    <div><dt>Title &amp; description</dt><dd>Write the promise</dd></div>
                    <div><dt>Thumbnail &amp; hashtags</dt><dd>Package the release</dd></div>
                    <div><dt>Title check</dt><dd>Check it against the cues</dd></div>
                  </dl>
                </section>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className={`${styles.frame} ${styles.footer}`}>
        <p><LockKeyhole size={15} aria-hidden="true" /> Media stays in this browser. Only release text goes to OpenAI.</p>
        <span>Cutline</span>
      </footer>
    </>
  );
}
