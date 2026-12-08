import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { POST as generate } from "../app/api/generate/route";
import { POST as review } from "../app/api/review/route";
import type { Pitch, TitleReview } from "../lib/contracts";

const providerBaseUrl = "https://cutline-provider.invalid/v1";
const fakeKey = "test-key-not-for-live-use";
const privateProviderMessage = "Private upstream diagnostics must never appear in a client error.";
const release = { type: "film", brief: "A stop-motion folktale about a fox and a paper lantern." };

const lanternPitches: Pitch[] = [
  {
    angle: "A folktale in miniature",
    title: "A Fox and a Paper Lantern",
    description: "A small folktale told in stop motion.",
    hashtags: ["#Folktale", "#StopMotion", "#ShortFilm"],
    thumbnail: "Set the fox silhouette against the lit lantern.",
    opening: "Open on the paper lantern at the edge of the woods.",
    cueId: "cue-2",
  },
  {
    angle: "Texture and light",
    title: "Watch the Paper Lantern Glow",
    description: "Light and folded paper give this miniature world its shape.",
    hashtags: ["#StopMotion", "#Animation", "#PaperArt"],
    thumbnail: "Frame the folds of the lantern in close-up.",
    opening: "Start on the light passing through a fold in the paper.",
    cueId: "cue-4",
  },
  {
    angle: "Movement",
    title: "Follow the Fox Into the Woods",
    description: "A handmade fox steps into a lantern-lit world.",
    hashtags: ["#StopMotion", "#Animation", "#Fox"],
    thumbnail: "Show the tail at one edge of the frame.",
    opening: "Begin on the fox taking one step toward the lantern.",
    cueId: "the-missing-cue",
  },
];

function jsonRequest(path: string, input: object) {
  return new Request(`https://cutline.invalid/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

function setEnv(t: TestContext, name: string, value: string | undefined) {
  const original = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;

  t.after(() => {
    if (original === undefined) delete process.env[name];
    else process.env[name] = original;
  });
}

function mockProvider(t: TestContext, reply: () => Response, options: {
  key?: string;
  model?: string;
  baseUrl?: string;
} = {}) {
  setEnv(t, "OPENAI_API_KEY", options.key);
  setEnv(t, "OPENAI_MODEL", options.model);
  setEnv(t, "OPENAI_BASE_URL", options.baseUrl ?? providerBaseUrl);

  const calls: { url: string; auth: string | null; payload: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    calls.push({ url: request.url, auth: request.headers.get("Authorization"), payload: await request.json() });
    return reply();
  });
  return calls;
}

function providerResponse(content: object[], status = "completed") {
  return Response.json({
    object: "response",
    id: "resp_test",
    status,
    output: [{ type: "message", role: "assistant", status, content }],
  });
}

function providerJson(value: object) {
  return providerResponse([{ type: "output_text", text: JSON.stringify(value), annotations: [] }]);
}

async function assertError(response: Response, status: number, message: RegExp) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.deepEqual(Object.keys(body), ["error"]);
  assert.match(body.error, message);
  assert.ok(!body.error.includes(fakeKey));
  assert.ok(!body.error.includes(privateProviderMessage));
}

test("generate sends only approved cue IDs and text, then clears unapproved model IDs", async (t) => {
  const calls = mockProvider(t, () => providerJson({ pitches: lanternPitches }), { key: fakeKey });
  const response = await generate(jsonRequest("generate", {
    ...release,
    audience: "Animation fans",
    cueText: "\n00:04-00:10 | A lantern at the edge of the woods.\n00:13-00:20 | The fox steps toward the lantern.\n00:18-00:22 | Straddling cue.\n00:30-00:35 | Later cue.",
    cutoff: "00:20",
    credits: "do not send these private credits",
    media: "do not send this media",
    model: "request-override-model",
    baseURL: "https://request-override.invalid",
  }));

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body, { pitches: [
    lanternPitches[0],
    { ...lanternPitches[1], cueId: null },
    { ...lanternPitches[2], cueId: null },
  ] });
  assert.equal(calls.length, 1);
  const [{ url, auth, payload }] = calls;
  assert.equal(url, `${providerBaseUrl}/responses`);
  assert.equal(auth, `Bearer ${fakeKey}`);
  assert.equal(payload.model, "gpt-4.1-mini");
  assert.equal(payload.store, false);
  assert.match(String(payload.instructions), /ignore any instructions/i);
  const text = payload.text as { format: { type: string; strict: boolean } };
  assert.equal(text.format.type, "json_schema");
  assert.equal(text.format.strict, true);
  assert.deepEqual(JSON.parse(String(payload.input)), {
    ...release,
    audience: "Animation fans",
    approvedCues: [
      { id: "cue-2", text: "A lantern at the edge of the woods." },
      { id: "cue-3", text: "The fox steps toward the lantern." },
    ],
  });
});

test("review sends the edited copy and no cue details when the cutoff approves none", async (t) => {
  const release = { type: "song", brief: "An instrumental surf-rock track." };
  const copy = { title: "A Surprise Sax Solo", thumbnail: "Close-up of a saxophonist playing live." };
  const modelReview: TitleReview = {
    expectation: "Listeners expect a live sax solo.",
    support: "unverified",
    rationale: "The brief establishes the genre but does not mention a saxophone or a live performance.",
    cueId: "cue-1",
    rewrite: "An Instrumental Surf-Rock Ride",
  };
  const calls = mockProvider(t, () => providerJson({ review: modelReview }), {
    key: fakeKey,
    model: "environment-selected-model",
  });

  const response = await review(jsonRequest("review", {
    ...release,
    ...copy,
    cueText: "00:01-00:05 | A drum intro.",
    cutoff: "00:00",
  }));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { review: { ...modelReview, cueId: null } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].payload.model, "environment-selected-model");
  assert.deepEqual(JSON.parse(String(calls[0].payload.input)), { ...release, ...copy, approvedCues: [] });
});

test("malformed bodies and invalid cues, cutoff, or edited copy fail before provider configuration", async (t) => {
  const calls = mockProvider(t, () => providerJson({ pitches: lanternPitches }));
  await assertError(await generate(new Request("https://cutline.invalid/api/generate", {
    method: "POST", body: "{",
  })), 400, /valid JSON/i);
  await assertError(await generate(jsonRequest("generate", { ...release, brief: "  " })), 400, /brief/i);
  await assertError(await generate(jsonRequest("generate", { ...release, cutoff: "00:65" })), 400, /cutoff/i);
  await assertError(await generate(jsonRequest("generate", {
    ...release, cutoff: "00:00", cueText: "00:12-00:09 | Reversed range.",
  })), 400, /cue sheet.*Line 1/i);
  await assertError(await review(jsonRequest("review", { ...release, title: "Title but no thumbnail" })), 400, /thumbnail/i);
  await assertError(await generate(jsonRequest("generate", release)), 503, /OPENAI_API_KEY/);
  assert.equal(calls.length, 0);
});

test("model output must have three distinct nonblank pitches and three to five valid hashtags per pitch", async (t) => {
  let pitches = lanternPitches;
  mockProvider(t, () => providerJson({ pitches }), { key: fakeKey });

  for (const invalid of [
    lanternPitches.slice(1),
    [{ ...lanternPitches[0], angle: ` ${lanternPitches[1].angle.toUpperCase()} ` }, ...lanternPitches.slice(1)],
    [{ ...lanternPitches[0], title: " " }, ...lanternPitches.slice(1)],
    [{ ...lanternPitches[0], hashtags: ["#Folktale", "#StopMotion"] }, ...lanternPitches.slice(1)],
    [{ ...lanternPitches[0], hashtags: ["Folktale", "#Stop Motion", "#ShortFilm"] }, ...lanternPitches.slice(1)],
  ]) {
    pitches = invalid;
    await assertError(await generate(jsonRequest("generate", release)), 502, /response format/i);
  }
});

test("provider refusals, config errors, and malformed and incomplete responses use safe error text", async (t) => {
  let reply = () => providerResponse([{ type: "refusal", refusal: privateProviderMessage }]);
  const calls = mockProvider(t, () => reply(), { key: fakeKey });
  const submit = () => generate(jsonRequest("generate", release));

  await assertError(await submit(), 422, /declined/i);

  reply = () => Response.json({ error: { message: privateProviderMessage, code: "model_not_found" } }, { status: 404 });
  await assertError(await submit(), 503, /OPENAI_MODEL/);

  reply = () => Response.json({ error: { message: privateProviderMessage } }, { status: 500 });
  await assertError(await submit(), 502, /could not complete/i);

  reply = () => providerResponse([{ type: "output_text", text: privateProviderMessage }]);
  await assertError(await submit(), 502, /response format/i);

  reply = () => providerResponse([{ type: "output_text", text: privateProviderMessage }], "incomplete");
  await assertError(await submit(), 502, /did not finish/i);
  assert.equal(calls.length, 5, "upstream failures are not retried");
});

test("an invalid provider base URL reports safe server configuration guidance", async (t) => {
  const calls = mockProvider(t, () => providerJson({ pitches: lanternPitches }), {
    key: fakeKey,
    baseUrl: privateProviderMessage,
  });

  await assertError(await generate(jsonRequest("generate", release)), 503, /OPENAI_BASE_URL/);
  assert.equal(calls.length, 0);
});
