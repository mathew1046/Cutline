// Deterministic local test/demo double, not an AI model. No outbound requests.
// Run with node tests/e2e/fixtures/openai-stub.mjs (CUTLINE_STUB_PORT defaults to 3421).
import { createServer } from "node:http";

const port = Number(process.env.CUTLINE_STUB_PORT ?? 3421);
const testKey = "cutline-test-key";
const model = "gpt-4.1-mini";
const calls = [];
let lastId = 0;

const ferry = {
  fog: {
    angle: "An atmospheric mystery",
    title: "What the Fog Won’t Let Us See",
    description: "On the last crossing of the night, a ferry slips into a harbor the crew can barely see. The fog sets the mood before the story asks its first question.",
    hashtags: ["#TheLastFerry", "#ShortFilm", "#Mystery"],
    thumbnail: "LAST CROSSING — let the lit cabin windows sit alone in the fog.",
    opening: "Start on the low horn and the row of cabin lights drifting into the fog.",
    cueId: "cue-1",
  },
  radio: {
    angle: "The wrong date on the radio",
    title: "The Last Ferry Hears Tomorrow’s Forecast",
    description: "A routine weather report on the night’s final harbor crossing gets one familiar detail wrong: the date. Listen for the moment the ordinary turns strange.",
    hashtags: ["#TheLastFerry", "#Thriller", "#ShortFilm"],
    thumbnail: "TOMORROW, LIVE — isolate the radio dial against dark water.",
    opening: "Let the marine forecast play long enough for the announcer to say tomorrow’s date.",
    cueId: "cue-2",
  },
  sound: {
    angle: "The sound of an empty harbor",
    title: "Listen Closely on the Last Crossing",
    description: "Wind, water and one low horn give the night crossing its uneasy rhythm. This tease lets the harbor do the talking.",
    hashtags: ["#TheLastFerry", "#SoundDesign", "#ShortFilm"],
    thumbnail: "LISTEN CLOSE — frame the smallest bright window in a sea of fog.",
    opening: "Use the horn over water and wind before bringing in the title.",
    cueId: "cue-1",
  },
};

const miniature = [
  {
    angle: "A place that feels lived-in",
    title: "How Miniatures Make a Moon Base Feel Real",
    description: "A closer look at how miniature sets can give an imagined moon base the texture and scale of a real place.",
    hashtags: ["#Miniatures", "#ProductionDesign", "#FilmEssay"],
    thumbnail: "SMALL SET, BIG WORLD — pair a detail of the miniature with a wide view.",
    opening: "Start the storyboard on a worn detail, then pull back to reveal the size of the model.",
    cueId: null,
  },
  {
    angle: "The craft behind the illusion",
    title: "Inside the Making of a Tiny Moon Base",
    description: "See how surfaces, light and proportion can sell a big science-fiction setting at model scale.",
    hashtags: ["#MiniatureSets", "#Filmmaking", "#ScienceFiction"],
    thumbnail: "BUILT BY HAND — use a hand beside the model to establish scale.",
    opening: "Plan a cut from the bare model to the same surface under finished lighting.",
    cueId: null,
  },
  {
    angle: "A miniature’s point of view",
    title: "The Moon Base Looks Bigger From Down Here",
    description: "What changes when the camera gets down to the model’s level? Follow a simple shift in perspective that can make a set feel bigger.",
    hashtags: ["#VisualEffects", "#Miniatures", "#FilmEssay"],
    thumbnail: "CHANGE THE ANGLE — contrast eye-level and overhead views of the same model.",
    opening: "Storyboard two views of the same set: one from above, then one from inside its world.",
    cueId: null,
  },
];

const afterTheBeep = [
  {
    angle: "The message left unsent",
    title: "After the Beep: The Voicemail That Never Got Sent",
    description: "A late-night synth ballad about the things we almost say. After the Beep stays with the moment between recording and sending.",
    hashtags: ["#AfterTheBeep", "#SynthBallad", "#NewMusic"],
    thumbnail: "NEVER SENT — pair the song title with a phone screen left on a draft.",
    opening: "Storyboard a phone screen with a recorded message and a thumb hovering over Send.",
    cueId: null,
  },
  {
    angle: "A song for late-night listening",
    title: "After the Beep — A Late-Night Synth Ballad",
    description: "For the still hours when there is nobody left to call. After the Beep gives that feeling the shape of a synth ballad.",
    hashtags: ["#AfterTheBeep", "#LateNightMusic", "#SynthMusic"],
    thumbnail: "AFTER MIDNIGHT — frame a single lit window against a dark street.",
    opening: "Plan a slow hold on that window as the track begins.",
    cueId: null,
  },
  {
    angle: "The decision not to call",
    title: "After the Beep | What Would You Say?",
    description: "A song built around a question: if you could leave one last message, would you actually send it?",
    hashtags: ["#AfterTheBeep", "#SynthBallad", "#IndieMusic"],
    thumbnail: "WHAT WOULD YOU SAY? — show an empty message field under the question.",
    opening: "Storyboard the question over a blank message field, then reveal the song title.",
    cueId: null,
  },
];

function genericPitches(cueIds) {
  return [
    {
      angle: "Lead with the question",
      title: "The Detail That Changes the Story",
      description: "Start with one detail that raises a question, then give viewers a reason to keep watching for the answer.",
      hashtags: ["#CreativeProcess", "#Storytelling", "#ReleaseTeaser"],
      thumbnail: "LOOK CLOSER — put the key detail at the center of the frame.",
      opening: "Introduce the detail without explaining it, then cut to your central question.",
      cueId: cueIds[0] ?? null,
    },
    {
      angle: "Show the craft",
      title: "How the Pieces Fit Together",
      description: "Give curious viewers a way into the creative choices behind the work, one clear example at a time.",
      hashtags: ["#BehindTheScenes", "#CreativeProcess", "#MakingOf"],
      thumbnail: "THE MAKING OF — pair a process detail with the finished result.",
      opening: "Plan a close look at one choice that makes the finished piece work.",
      cueId: cueIds[1] ?? null,
    },
    {
      angle: "Offer a different perspective",
      title: "See the Story From a Different Angle",
      description: "Revisit the same idea from a fresh perspective, showing what the first look leaves out.",
      hashtags: ["#Storytelling", "#CreativeWork", "#ReleaseTeaser"],
      thumbnail: "A SECOND LOOK — contrast two views of the same idea.",
      opening: "Plan a pair of shots that introduce the idea, then reframe it.",
      cueId: cueIds[0] ?? null,
    },
  ];
}

function fixture(format, { brief, approvedCues, title }) {
  const cueIds = approvedCues.map(({ id }) => id);
  const isFerry = /\bThe Last Ferry\b/i.test(brief);
  const isMiniature = /\bminiature\b/i.test(brief) && /\bmoon base\b/i.test(brief);
  const isBeep = /\bAfter the Beep\b/i.test(brief);
  if (format.name === "cutline_pitches") {
    if (brief === "Fixture exercise: invalid structured output") {
      return { pitches: [{ ...miniature[0], hashtags: ["no-hash"] }, miniature[1], miniature[2]] };
    }
    if (isFerry) {
      const pitches = [ferry.fog, ferry.radio, ferry.sound].map((pitch) => ({
        ...pitch,
        cueId: cueIds.includes(pitch.cueId) ? pitch.cueId : null,
      }));
      return { pitches };
    }
    return { pitches: isMiniature ? miniature : isBeep ? afterTheBeep : genericPitches(cueIds) };
  }
  if (format.name === "cutline_review") {
    const hasRadio = isFerry && cueIds.includes("cue-2");
    const promisesTimeTravel = hasRadio && title === "A Ferry That Travels Through Time";
    const cueId = hasRadio ? "cue-2" : (cueIds[0] ?? null);
    const review = {
      expectation: promisesTimeTravel
        ? "Viewers would expect to see the ferry itself travel to another time."
        : "Viewers expect the title and thumbnail to identify a concrete moment the source actually shows.",
      support: promisesTimeTravel ? "unsupported" : cueId ? "partial" : "unverified",
      rationale: promisesTimeTravel
        ? "The approved radio cue supports the forecast coming from tomorrow, not the ferry traveling through time."
        : hasRadio
        ? "The approved radio cue supports the forecast and its unusual date, but cannot establish a bigger reveal."
        : cueId
          ? "The approved cue supports the setup, but does not establish the title’s bigger claim."
          : "There are no approved cues to verify the claim against. Keep the title tied to the topic rather than a specific moment.",
      cueId,
      rewrite: isFerry
        ? (hasRadio ? "The Ferry That Heard Tomorrow’s Forecast" : "The Last Ferry Into the Fog")
        : (isMiniature ? miniature[0].title : isBeep ? afterTheBeep[0].title : "A Closer Look at the Story"),
    };
    return { review };
  }
  return null;
}

function reply(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

function failure(response, status, message) {
  reply(response, status, { error: { type: "invalid_request_error", message } });
}

createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    reply(response, 200, { service: "cutline-local-test-demo-stub" });
    return;
  }
  if (request.headers.authorization !== `Bearer ${testKey}`) {
    failure(response, 401, "This local test/demo stub accepts only the fake Cutline test key.");
    return;
  }
  if (request.method === "GET" && request.url === "/__cutline_test/requests") {
    reply(response, 200, { calls });
    return;
  }
  if (request.method !== "POST" || request.url !== "/v1/responses") {
    failure(response, 404, "This local test/demo stub only implements POST /v1/responses.");
    return;
  }

  let body;
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes > 256 * 1024) {
        failure(response, 413, "Fixture request is too large.");
        return;
      }
      chunks.push(chunk);
    }
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    failure(response, 400, "Expected a JSON request body.");
    return;
  }

  const id = ++lastId;
  calls.push({ id, body });
  if (calls.length > 64) calls.shift();
  const format = body?.text?.format;
  if (body?.model !== model || body.stream || typeof body.input !== "string" || format?.type !== "json_schema") {
    failure(response, 400, "Expected gpt-4.1-mini, an input string, and a non-streaming JSON Schema response.");
    return;
  }
  let input;
  try {
    input = JSON.parse(body.input);
  } catch {
    failure(response, 400, "Expected a string containing the model input JSON.");
    return;
  }
  if (typeof input?.brief !== "string" || !Array.isArray(input.approvedCues)
    || !input.approvedCues.every((cue) => typeof cue?.id === "string")) {
    failure(response, 400, "Expected a brief and an array of approved cues in the model input.");
    return;
  }
  const result = fixture(format, input);
  if (!result) {
    failure(response, 400, `Unexpected Cutline response schema: ${format.name ?? "unnamed"}.`);
    return;
  }
  // The SDK receives JSON in an ordinary output_text part and does the actual
  // Structured Outputs/Zod parsing, as it would with the OpenAI Responses API.
  reply(response, 200, {
    id: `resp_cutline_${id}`,
    object: "response",
    status: "completed",
    created_at: 0,
    model,
    error: null,
    incomplete_details: null,
    output: [{
      id: `msg_cutline_${id}`,
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: JSON.stringify(result), annotations: [], logprobs: [] }],
    }],
  });
}).listen(port, "127.0.0.1", () => {
  console.log(`Cutline deterministic test/demo stub: http://127.0.0.1:${port}/v1`);
});
