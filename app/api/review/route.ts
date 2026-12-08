import { jsonReply } from "../../../lib/server/http";
import { readReleaseInput, releasePromptInput, reviewRequestSchema } from "../../../lib/server/input";
import { requestStructuredOutput } from "../../../lib/server/openai";
import { reviewOutputSchema, withApprovedCue } from "../../../lib/server/output";
import { reviewInstructions } from "../../../lib/server/prompts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return jsonReply(async () => {
    const { release, cues } = await readReleaseInput(request, reviewRequestSchema);
    const { review } = await requestStructuredOutput(
      reviewOutputSchema, "cutline_review", reviewInstructions, {
        ...releasePromptInput(release, cues),
        title: release.title,
        thumbnail: release.thumbnail,
      }, request.signal,
    );
    return { review: withApprovedCue(review, cues) };
  });
}
