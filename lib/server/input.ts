import { z } from "zod";
import type { ReleaseType } from "../contracts";
import { approvedCues, parseCues, parseTimestamp, type Cue } from "../cues";
import { ApiError } from "./http";

const releaseTypes = ["film", "song"] as const satisfies readonly ReleaseType[];
const cutoffMessage = "Enter the spoiler cutoff as MM:SS or HH:MM:SS (for example, 00:45).";

export const releaseSchema = z.object({
  type: z.enum(releaseTypes, "Choose Film or Song."),
  brief: z.string("Enter a release brief.").trim().min(1, "Enter a release brief.")
    .max(6_000, "Keep the release brief to 6,000 characters or fewer."),
  audience: z.string("Enter the audience as text.").trim()
    .max(500, "Keep the audience to 500 characters or fewer.").optional(),
  // Keep blank lines: cue IDs are based on the original line numbers.
  cueText: z.string("Enter cues as plain text.")
    .max(32_000, "Keep the cue sheet to 32,000 characters or fewer.").optional(),
  cutoff: z.string(cutoffMessage).trim().max(64, cutoffMessage).optional(),
}, "Send a JSON object with a release type and brief.");

export const reviewRequestSchema = releaseSchema.extend({
  title: z.string("Enter a title to review.").trim().min(1, "Enter a title to review.")
    .max(500, "Keep the title to 500 characters or fewer."),
  thumbnail: z.string("Describe the thumbnail to review.").trim().min(1, "Describe the thumbnail to review.")
    .max(1_000, "Keep the thumbnail description to 1,000 characters or fewer."),
});

type ReleaseInput = z.infer<typeof releaseSchema>;

export async function readReleaseInput<T extends ReleaseInput>(request: Request, schema: z.ZodType<T>) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "Send a valid JSON request body.");
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(400, parsed.error.issues[0].message);
  }

  const release = parsed.data;
  const cutoff = release.cutoff ? parseTimestamp(release.cutoff) : null;
  if (release.cutoff && cutoff === null) {
    throw new ApiError(400, cutoffMessage);
  }

  const { cues, errors } = parseCues(release.cueText ?? "");
  if (errors.length > 0) {
    throw new ApiError(400, `Fix the cue sheet. ${errors[0]}`);
  }

  return { release, cues: approvedCues(cues, cutoff) };
}

export function releasePromptInput(release: ReleaseInput, cues: readonly Cue[]) {
  return {
    type: release.type,
    brief: release.brief,
    ...(release.audience ? { audience: release.audience } : {}),
    approvedCues: cues.map(({ id, text }) => ({ id, text })),
  };
}
