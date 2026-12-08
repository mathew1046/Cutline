export type Cue = { id: string; start: number; end: number; text: string };

// Use whole seconds and require minutes and seconds in the range 00–59.
export function parseTimestamp(raw: string): number | null {
  const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)$/.exec(raw.trim());
  if (!match) return null;

  const [, hours, minutes, seconds] = match;
  const total = Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds);
  return Number.isSafeInteger(total) ? total : null;
}

export function formatTimestamp(seconds: number): string {
  if (!Number.isSafeInteger(seconds) || seconds < 0) {
    throw new RangeError("Timestamp must be a non-negative whole number of seconds.");
  }

  const pad = (field: number) => String(field).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const clock = `${pad(minutes)}:${pad(seconds % 60)}`;
  return hours === 0 ? clock : `${pad(hours)}:${clock}`;
}

export function parseCues(raw: string): { cues: Cue[]; errors: string[] } {
  const cues: Cue[] = [];
  const errors: string[] = [];

  for (const [index, line] of raw.split(/\r\n?|\n/).entries()) {
    if (line.trim() === "") continue;

    const lineNumber = index + 1;
    const pipe = line.indexOf("|");
    const range = pipe === -1 ? [] : line.slice(0, pipe).split("-");
    if (range.length !== 2) {
      errors.push(`Line ${lineNumber}: expected START-END | cue text.`);
      continue;
    }

    const start = parseTimestamp(range[0]);
    const end = parseTimestamp(range[1]);
    if (start === null || end === null) {
      const field = start === null && end === null ? "start and end" : start === null ? "start" : "end";
      errors.push(
        `Line ${lineNumber}: invalid ${field} time; use MM:SS or HH:MM:SS with minutes and seconds from 00 to 59.`,
      );
      continue;
    }
    if (end <= start) {
      errors.push(`Line ${lineNumber}: end time must be after start time.`);
      continue;
    }

    const text = line.slice(pipe + 1).trim();
    if (text === "") {
      errors.push(`Line ${lineNumber}: add cue text after |.`);
      continue;
    }

    cues.push({ id: `cue-${lineNumber}`, start, end, text });
  }

  return { cues, errors };
}

export function approvedCues(cues: readonly Cue[], cutoff: number | null): Cue[] {
  return cues.filter((cue) => cutoff === null || cue.end <= cutoff);
}

export function resolveCue(cues: readonly Cue[], id: string | null | undefined): Cue | null {
  return cues.find((cue) => cue.id === id) ?? null;
}
