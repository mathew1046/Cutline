import { z } from "zod";
import type { Pitch, TitleReview } from "../contracts";
import { resolveCue, type Cue } from "../cues";

// Refinements check rules locally during the SDK's Zod parse, without sending
// unsupported JSON Schema keywords to the provider.
const nonBlank = z.string().trim().refine((text) => text.length > 0);
const hashtag = nonBlank.refine((text) => /^#[\p{L}\p{M}\p{N}_]+$/u.test(text));

function uniqueLabels(values: readonly string[]) {
  const keys = values.map((value) => value.normalize("NFKC").toLowerCase().replace(/\s+/g, " "));
  return new Set(keys).size === values.length;
}

const pitchSchema = z.object({
  angle: nonBlank,
  title: nonBlank,
  description: nonBlank,
  hashtags: z.array(hashtag).min(3).max(5).refine(uniqueLabels),
  thumbnail: nonBlank,
  opening: nonBlank,
  cueId: z.string().nullable(),
}) satisfies z.ZodType<Pitch>;

export const pitchesOutputSchema = z.object({
  pitches: z.array(pitchSchema).length(3).refine((pitches) => uniqueLabels(pitches.map(({ angle }) => angle))),
});

export const reviewOutputSchema = z.object({
  review: z.object({
    expectation: nonBlank,
    support: z.enum(["supported", "partial", "unsupported", "unverified"]),
    rationale: nonBlank,
    cueId: z.string().nullable(),
    rewrite: nonBlank,
  }) satisfies z.ZodType<TitleReview>,
});

export function withApprovedCue<T extends Pitch | TitleReview>(result: T, cues: readonly Cue[]): T {
  return { ...result, cueId: resolveCue(cues, result.cueId)?.id ?? null };
}
