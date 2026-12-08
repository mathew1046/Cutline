import { expect, test, type Locator, type Page } from "@playwright/test";
import { SAMPLE } from "../../lib/sample";
import { callsSince, modelCursor, stubModel, type ModelCall } from "./fixtures/harness";

const freshBrief = "A film essay about how miniature sets make a moon base feel lived-in.";
const unsafeTitle = "A Ferry That Travels Through Time";
const safeTitle = "The Ferry That Heard Tomorrow’s Forecast";

const briefInput = (page: Page) => page.getByRole("textbox", { name: /^Brief\b/i });
const titleInput = (page: Page) => page.getByRole("textbox", { name: /^YouTube title\b/i });
const pitchCards = (page: Page) => page.getByTestId("pitch-card");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function generate(page: Page) {
  await button(page, "Generate pitches").click();
  await expect(pitchCards(page)).toHaveCount(3);
}

function modelInput(call: ModelCall, name: "cutline_pitches" | "cutline_review") {
  expect(call.body.model).toBe(stubModel);
  expect(call.body.text.format).toMatchObject({ name, type: "json_schema", strict: true });
  expect(typeof call.body.input).toBe("string");
  // This is the actual wire `input` recorded by the HTTP stub, not the browser's
  // payload to Next or a regenerated representation of its prompt.
  return JSON.parse(call.body.input);
}

async function expectPlaybackAt(player: Locator, start: number) {
  await expect.poll(async () => player.evaluate((element, seconds) => {
    const media = element as HTMLMediaElement;
    return !media.paused && !media.seeking && media.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
      && media.currentTime > seconds + 0.03 && media.currentTime < seconds + 3;
  }, start), { message: `native media is playing near ${start}s` }).toBe(true);
}

test("generates three complete storyboard pitches from a fresh topic", async ({ page, request }) => {
  const cursor = await modelCursor(request);
  await page.goto("/");
  await briefInput(page).fill(freshBrief);
  await generate(page);

  const titles = [
    "How Miniatures Make a Moon Base Feel Real",
    "Inside the Making of a Tiny Moon Base",
    "The Moon Base Looks Bigger From Down Here",
  ];
  await expect(titleInput(page)).toHaveValue(titles[0]);
  for (const [index, title] of titles.entries()) {
    const card = pitchCards(page).nth(index);
    await expect(card).toContainText(title);
    await card.click();
    await expect(titleInput(page)).toHaveValue(title);
    for (const name of [/^Angle\b/i, /^Description\b/i, /^Thumbnail\b/i, /^Opening\b/i]) {
      await expect(page.getByRole("textbox", { name })).toHaveValue(/\S/);
    }
    await expect(page.getByRole("textbox", { name: /^Hashtags\b/i })).toHaveValue(/#\w+\s+#\w+\s+#\w+/);
  }
  await expect(page.getByText(/storyboard/i).first()).toBeVisible();
  await expect(page.locator("video, audio")).toHaveCount(0);

  const calls = await callsSince(request, cursor);
  expect(calls).toHaveLength(1);
  expect(modelInput(calls[0], "cutline_pitches")).toEqual({
    type: "film",
    brief: freshBrief,
    approvedCues: [],
  });
});

test("generation and review exclude later and cutoff-straddling cues from the real model inputs", async ({ page, request }) => {
  const cursor = await modelCursor(request);
  const straddler = "Do not send: the straddler reveals a second vessel.";
  const boundary = "Keep this: the radio fades on the exact cutoff.";
  const localCredits = "Private credits for this cutoff check";
  const [first, second, later] = SAMPLE.cueText.split("\n").map((line) => line.split(" | ")[1]);

  await page.goto("/");
  await button(page, "Load sample").click();
  await expect(page.getByRole("textbox", { name: /^Spoiler cutoff\b/i })).toHaveValue("00:50");
  await page.getByRole("textbox", { name: /^Approved credits\b/i }).fill(localCredits);
  await page.getByRole("textbox", { name: /^Scene notes\b/i }).fill([
    SAMPLE.cueText,
    `00:49-00:51 | ${straddler}`,
    `00:48-00:50 | ${boundary}`,
  ].join("\n"));
  await generate(page);
  await titleInput(page).fill(unsafeTitle);
  await button(page, "Check title").click();
  await expect(button(page, "Apply rewrite")).toBeVisible();

  const calls = await callsSince(request, cursor);
  expect(calls).toHaveLength(2);
  const generation = modelInput(calls[0], "cutline_pitches");
  const review = modelInput(calls[1], "cutline_review");
  for (const [index, input] of [generation, review].entries()) {
    expect(input.approvedCues).toEqual([
      { id: "cue-1", text: first },
      { id: "cue-2", text: second },
      { id: "cue-5", text: boundary },
    ]);
    const raw = JSON.stringify(calls[index].body);
    for (const privateText of [later, straddler, localCredits]) {
      expect(raw).not.toContain(privateText);
    }
  }
  expect(review).toMatchObject({ title: unsafeTitle, thumbnail: expect.stringMatching(/\S/) });
});

test("plays distinct sample openings, applies a reviewed title and copies credits verbatim", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const credits = "  Directed by Ari  \nMusic:  Lin\t\n\nLicensed for this edit.  \n";
  await page.goto("/");
  await button(page, "Load sample").click();
  await page.getByRole("textbox", { name: /^Approved credits\b/i }).fill(credits);
  await generate(page);

  const video = page.locator("video");
  await pitchCards(page).nth(0).click();
  await expect(titleInput(page)).toHaveValue("What the Fog Won’t Let Us See");
  await button(page, "Play opening").click();
  await expectPlaybackAt(video, 4);

  await pitchCards(page).nth(1).click();
  await expect(titleInput(page)).toHaveValue("The Last Ferry Hears Tomorrow’s Forecast");
  await button(page, "Play opening").click();
  await expectPlaybackAt(video, 42);

  // Start the evidence check away from the cue so it must seek, not just keep playing.
  await video.evaluate((element: HTMLVideoElement) => {
    element.pause();
    element.currentTime = 0;
  });
  await titleInput(page).fill(unsafeTitle);
  await button(page, "Check title").click();
  await expect(page.getByText(/the approved radio cue supports the forecast/i)).toBeVisible();
  await expect(page.getByText("Unsupported", { exact: true })).toBeVisible();
  await button(page, "Play evidence").click();
  await expectPlaybackAt(video, 42);
  await button(page, "Apply rewrite").click();
  await expect(titleInput(page)).toHaveValue(safeTitle);

  await button(page, "Copy upload package").click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(
    `\n\n${credits}\n\nHashtags:\n`,
  );
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(`Title:\n${safeTitle}\n\nDescription:\n`);
  expect(copied).toContain("\n\nThumbnail:\n");
  expect(copied).toContain("\n\nOpening:\n");
  expect(copied).toContain("\n\nAngle:\nThe wrong date on the radio");
  expect(copied).not.toContain(unsafeTitle);
});

test("tightening the cutoff and changing the source invalidate stale evidence", async ({ page }) => {
  await page.goto("/");
  await button(page, "Load sample").click();
  await generate(page);
  await pitchCards(page).nth(1).click();
  await button(page, "Check title").click();
  await button(page, "Play evidence").click();
  const video = page.locator("video");
  await expectPlaybackAt(video, 42);
  const previousPlayer = await video.evaluateHandle((element) => element as HTMLVideoElement);
  await page.getByRole("textbox", { name: /^Spoiler cutoff\b/i }).fill("00:41");

  const actionable = page.locator(':not(:disabled):not([aria-disabled="true"])');
  await expect(button(page, "Play evidence").and(actionable)).toHaveCount(0);
  await expect(button(page, "Play opening").and(actionable)).toHaveCount(0);
  const preview = page.getByRole("region", { name: "Opening preview" });
  await expect(preview.getByText("Storyboard", { exact: true })).toBeVisible();
  await expect(preview.getByText(/let the marine forecast play long enough/i)).toBeVisible();
  // Check the original player too: removing it from the DOM must stop playback.
  await expect.poll(() => previousPlayer.evaluate((element) => element.paused)).toBe(true);
  await previousPlayer.dispose();

  await button(page, "Load topic example").click();
  await expect(briefInput(page)).toHaveValue(/After the Beep/);
  await expect(page.locator("video, audio")).toHaveCount(0);
  await expect(pitchCards(page)).toHaveCount(0);
});

test("keeps pitches comparable on desktop and links the stacked mobile workflow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await button(page, "Load sample").click();
  await generate(page);
  const positions = () => pitchCards(page).evaluateAll((cards) => cards.map((card) => {
    const { x, y } = card.getBoundingClientRect();
    return { x, y };
  }));
  const desktop = await positions();
  expect(new Set(desktop.map(({ x }) => x)).size).toBe(3);
  expect(new Set(desktop.map(({ y }) => y)).size).toBe(1);
  await expect(button(page, "Play opening")).toBeInViewport();

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await positions();
  expect(new Set(mobile.map(({ x }) => x)).size).toBe(1);
  expect(mobile[0].y).toBeLessThan(mobile[1].y);
  expect(mobile[1].y).toBeLessThan(mobile[2].y);
  await page.getByRole("link", { name: "View pitches", exact: true }).click();
  await expect(page).toHaveURL(/#pitch-board$/);
  await page.getByRole("link", { name: "Edit & copy", exact: true }).click();
  await expect(page).toHaveURL(/#upload-metadata$/);
  await expect(titleInput(page)).toBeInViewport();
  await page.getByRole("link", { name: "Back to pitches", exact: true }).click();
  await expect(page).toHaveURL(/#pitch-board$/);

  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await expect(briefInput(page)).toBeInViewport();
  await expect(page.getByRole("figure").getByText("00:50")).toBeInViewport({ ratio: 1 });
});

test("auditions a local audio file from a blob URL only within its approved cue", async ({ page, request }) => {
  const cursor = await modelCursor(request);
  // Four seconds of mono PCM silence, enough to exercise native audio without a fixture download.
  const samples = 4 * 8_000 * 2;
  const wav = Buffer.alloc(44 + samples);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8_000, 24);
  wav.writeUInt32LE(16_000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);

  await page.goto("/");
  await button(page, "Load topic example").click();
  const brief = "A studio song about returning home after the last train.";
  const cue = "An instrumental beat opens with just the drum machine.";
  await briefInput(page).fill(brief);
  await page.getByRole("textbox", { name: /^Lyric cues\b/i }).fill(`00:01-00:02 | ${cue}`);
  await page.locator('input[type="file"]').setInputFiles({ name: "studio-private.wav", mimeType: "audio/wav", buffer: wav });
  await generate(page);

  const audio = page.locator("audio");
  await button(page, "Play opening").click();
  await expectPlaybackAt(audio, 1);
  const blob = await audio.evaluate((element: HTMLAudioElement) => element.currentSrc);
  expect(blob).toMatch(/^blob:/);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused ? element.currentTime : null)).toBe(2);

  const calls = await callsSince(request, cursor);
  expect(calls).toHaveLength(1);
  expect(modelInput(calls[0], "cutline_pitches")).toEqual({ type: "song", brief, approvedCues: [{ id: "cue-1", text: cue }] });
  await button(page, "Load topic example").click();
  await expect(audio).toHaveCount(0);
  expect(await page.evaluate((url) => fetch(url).then(() => true, () => false), blob)).toBe(false);
});

test("the real routes reject invalid inputs before calling the model and reject invalid model output", async ({ request }) => {
  const cursor = await modelCursor(request);
  const release = { type: "film", brief: freshBrief };

  const cutoff = await request.post("/api/generate", { data: { ...release, cutoff: "00:60" } });
  expect(cutoff.status()).toBe(400);
  expect(await cutoff.json()).toMatchObject({ error: expect.stringMatching(/cutoff/i) });
  const sheet = await request.post("/api/generate", { data: { ...release, cueText: "00:08-00:04 | Runs backwards" } });
  expect(sheet.status()).toBe(400);
  expect(await sheet.json()).toMatchObject({ error: expect.stringMatching(/line 1/i) });
  const review = await request.post("/api/review", { data: { ...release, title: "", thumbnail: "Moon base" } });
  expect(review.status()).toBe(400);
  expect(await review.json()).toMatchObject({ error: expect.stringMatching(/title/i) });
  expect(await callsSince(request, cursor)).toHaveLength(0);

  const invalidOutput = await request.post("/api/generate", {
    data: { ...release, brief: "Fixture exercise: invalid structured output" },
  });
  expect(invalidOutput.status()).toBe(502);
  expect(await invalidOutput.json()).toMatchObject({ error: expect.stringMatching(/invalid response format/i) });
  expect(await callsSince(request, cursor)).toHaveLength(1);
});
