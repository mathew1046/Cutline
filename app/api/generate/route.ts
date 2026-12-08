import { jsonReply } from "../../../lib/server/http";
import { readReleaseInput, releasePromptInput, releaseSchema } from "../../../lib/server/input";
import { requestStructuredOutput } from "../../../lib/server/openai";
import { pitchesOutputSchema, withApprovedCue } from "../../../lib/server/output";
import { pitchInstructions } from "../../../lib/server/prompts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return jsonReply(async () => {
    const { release, cues } = await readReleaseInput(request, releaseSchema);
    const { pitches } = await requestStructuredOutput(
      pitchesOutputSchema, "cutline_pitches", pitchInstructions, releasePromptInput(release, cues), request.signal,
    );
    return { pitches: pitches.map((pitch) => withApprovedCue(pitch, cues)) };
  });
}
