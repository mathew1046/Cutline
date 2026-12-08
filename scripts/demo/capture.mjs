import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { setTimeout as hold } from 'node:timers/promises';

const mode = process.env.CUTLINE_DEMO_MODE ?? 'fixture';
assert(['fixture', 'live'].includes(mode), 'CUTLINE_DEMO_MODE must be fixture or live');
const baseUrl = new URL(process.env.CUTLINE_BASE_URL ?? `http://127.0.0.1:${mode === 'fixture' ? 3420 : 3000}`);
assert(['http:', 'https:'].includes(baseUrl.protocol) && !baseUrl.username && !baseUrl.password,
  'CUTLINE_BASE_URL must be an HTTP(S) URL without credentials');
assert(mode !== 'fixture' || ['127.0.0.1', 'localhost', '[::1]'].includes(baseUrl.hostname),
  'Fixture capture must target a loopback app backed by the local Responses fixture');
assert(mode !== 'live' || process.env.CUTLINE_ALLOW_LIVE === '1',
  'Live captures may incur model usage; set CUTLINE_ALLOW_LIVE=1 only for an authorized live app');

const root = resolve(process.env.CUTLINE_DEMO_OUTPUT_DIR ?? '/tmp/opencode/cutline-demo');
await mkdir(root, { recursive: true });
const output = await mkdtemp(join(root, 'take-'));
const raw = join(output, 'capture.webm');
const viewport = { width: 1440, height: 908 }; // Last 8px are cropped in assembly (timing strip).
const badTitle = 'A Ferry That Travels Through Time';
const timeout = mode === 'live' ? 120_000 : 20_000;
const fixtureOrigin = new URL(process.env.CUTLINE_STUB_ORIGIN
  ?? `http://127.0.0.1:${process.env.CUTLINE_STUB_PORT ?? '3421'}`);
const stubHeaders = { Authorization: 'Bearer cutline-test-key' };

async function fixtureCalls() {
  assert(fixtureOrigin.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(fixtureOrigin.hostname),
    'CUTLINE_STUB_ORIGIN must identify a loopback HTTP fixture');
  const trace = await fetch(new URL('/__cutline_test/requests', fixtureOrigin), {
    headers: stubHeaders, redirect: 'error', signal: AbortSignal.timeout(3_000),
  });
  assert(trace.ok, `Expected the local Cutline Responses fixture to be running at ${fixtureOrigin.origin}`);
  return (await trace.json()).calls;
}

const fixtureCursor = mode === 'fixture' ? (await fixtureCalls()).at(-1)?.id ?? 0 : null;

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: 1,
  recordVideo: { dir: join(output, 'recordings'), size: viewport },
  reducedMotion: 'reduce',
  colorScheme: 'dark',
});
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl.origin });
const page = await context.newPage();
page.setDefaultTimeout(timeout);
const button = (name, within = page) => within.getByRole('button', { name });
const cards = page.getByTestId('pitch-card');
const title = page.getByRole('textbox', { name: /^YouTube title\b/i });
const playback = page.getByTestId('preview-media').filter({ visible: true });
const marks = [];
const previews = [];
const previewSources = new Map();
let lastAction = 'navigate';

// The cursor and binary sync strip are capture instrumentation, not app UI.
// The strip's white/black guard + 6 bits survive WebM's color conversion.
async function instrument() {
  await page.evaluate(() => {
    const strip = document.createElement('div');
    strip.id = 'cutline-proof-sync';
    strip.setAttribute('aria-hidden', 'true');
    strip.style.cssText = 'position:fixed;bottom:0;left:0;display:flex;width:128px;height:8px;pointer-events:none;z-index:2147483647';
    for (let n = 0; n < 8; n++) {
      const cell = document.createElement('span');
      cell.style.cssText = 'flex:0 0 16px;height:8px;background:#000';
      strip.append(cell);
    }
    const cursor = document.createElement('span');
    cursor.setAttribute('aria-hidden', 'true');
    cursor.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none;z-index:2147483646;opacity:0;filter:drop-shadow(0 2px 2px #000a)';
    cursor.innerHTML = '<svg width="27" height="31" viewBox="0 0 27 31" fill="none"><path d="M3 2v23l6-6 5 10 5-3-5-9h9L3 2Z" fill="#83ddbd" stroke="#081412" stroke-width="2" stroke-linejoin="round"/></svg>';
    document.documentElement.append(cursor, strip);
    document.addEventListener('pointermove', ({ clientX, clientY }) => {
      cursor.style.opacity = '1';
      cursor.style.transform = `translate(${clientX - 3}px, ${clientY - 2}px)`;
    }, true);
    document.addEventListener('pointerdown', () => cursor.animate([
      { scale: '1' }, { scale: '0.78' }, { scale: '1' },
    ], { duration: 210, easing: 'ease-out' }), true);
  });
}

async function mark(name) {
  lastAction = name;
  const code = marks.length + 1;
  assert(code < 64, 'Too many capture markers');
  await page.evaluate((bits) => {
    const cells = document.getElementById('cutline-proof-sync').children;
    [...bits].forEach((bit, n) => { cells[n].style.background = bit === '1' ? '#fff' : '#000'; });
  }, '10' + code.toString(2).padStart(6, '0'));
  marks.push({ name, code });
  console.log(`[${mode}] ${name}`);
}

async function moveTo(locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.hover();
  await hold(310); // Brief on-screen cursor hold before the click.
}

async function click(locator) {
  await moveTo(locator);
  await locator.click();
}

async function submit(locator, endpoint) {
  const [response] = await Promise.all([
    page.waitForResponse((response) => response.url() === new URL(`/api/${endpoint}`, baseUrl).href
      && response.request().method() === 'POST', { timeout: 30_000 }),
    locator.click(),
  ]);
  const result = await response.json();
  assert(response.ok(), `Cutline /api/${endpoint} returned HTTP ${response.status()}: ${result.error ?? 'Unexpected response'}`);
  return result;
}

async function choosePitch(label, cueRange) {
  const anchored = cards.filter({ hasText: cueRange });
  assert(await anchored.count() > 0, `No pitch opens on the ${label} cue. Regenerate the sample and try again.`);
  return anchored.first();
}

async function play(label, card) {
  await mark(label);
  // A Play opening action can live on a card or in a shared editor shown after selecting it.
  let playButton = button(/^Play opening$/i, card);
  if (!(await playButton.isVisible())) {
    await click(card);
    playButton = button(/^Play opening$/i).filter({ visible: true });
  }
  await expect(playButton).toBeEnabled({ timeout });
  await moveTo(playButton);
  await playButton.click();
  await expect(playback).toBeVisible({ timeout });
  await playback.scrollIntoViewIfNeeded();
  // Observe the actual running media clock; don't seek or simulate playback.
  const expectedStart = label === 'fog' ? 4 : 42;
  const media = await playback.evaluate((video, expected) => new Promise((done, fail) => {
    const deadline = performance.now() + 8_000;
    const check = () => {
      if (video.error) return fail(new Error(video.error.message));
      if (!video.paused && !video.seeking && video.readyState >= 2 && video.currentSrc
          && video.currentTime > expected + 0.03 && video.currentTime < expected + 1) return done({
        url: video.currentSrc, inSeconds: video.currentTime, rate: video.playbackRate,
        muted: video.muted, volume: video.volume,
      });
      if (performance.now() >= deadline) return fail(new Error(`Preview never played near ${expected}s`));
      requestAnimationFrame(check);
    };
    check();
  }), expectedStart);
  assert.equal(media.rate, 1, 'Preview resync requires normal-speed playback');
  await mark(`${label}-playing`);
  await hold(7_000);
  const sourceOut = await playback.evaluate((video) => video.currentTime);
  assert(sourceOut - media.inSeconds > 0.5, `${label} preview did not advance`);
  await mark(`${label}-done`);
  const source = new URL(media.url);
  assert.equal(source.origin, baseUrl.origin,
    `Expected locally bundled preview media for ${label}; got ${source.origin}`);
  let file = previewSources.get(source.href);
  if (!file) {
    const response = await context.request.get(source.href, { timeout: 8_000, maxRedirects: 0 });
    assert(response.ok(), `Preview asset for ${label} returned HTTP ${response.status()}`);
    const suffix = extname(source.pathname).toLowerCase();
    file = join(output, `${label}-source${['.mp4', '.webm', '.mov'].includes(suffix) ? suffix : '.mp4'}`);
    await writeFile(file, await response.body());
    await response.dispose();
    previewSources.set(source.href, file);
  }
  previews.push({ label, file: basename(file), sourceIn: media.inSeconds, sourceOut,
    volume: media.muted ? 0 : media.volume });
  await hold(650);
}

async function generate(prefix) {
  const generateButton = button(/^Generate pitches$/i);
  await moveTo(generateButton);
  await mark(`${prefix}-request`);
  const { pitches } = await submit(generateButton, 'generate');
  assert.equal(pitches?.length, 3, 'Expected three pitches from the generation route');
  await hold(230); // Ensure the request marker reaches the screencast, even on a fast stub.
  await expect(cards).toHaveCount(3, { timeout });
  await expect(cards.first()).toBeVisible({ timeout });
  await cards.first().scrollIntoViewIfNeeded();
  await mark(`${prefix}-result`);
}

async function capture() {
  await page.goto(baseUrl.href, { waitUntil: 'domcontentloaded', timeout });
  const sample = button(/^Load sample$/i);
  await expect(sample).toBeVisible({ timeout });
  await page.evaluate(() => document.fonts.ready.then(() => null));
  await instrument();
  await mark('start');
  await hold(3_200);

  await mark('sample');
  await click(sample);
  const credits = await page.getByRole('textbox', { name: /^Approved credits\b/i }).inputValue();
  assert(credits.trim(), 'The loaded sample must supply approved credits');
  await hold(4_100);
  await generate('pitches');
  await hold(5_400);

  await play('fog', await choosePitch('fog', /\b00:04–00:10\b/));
  await play('radio', await choosePitch('radio', /\b00:42–00:48\b/));

  await mark('challenge');
  await click(title);
  await title.press('ControlOrMeta+a');
  await title.pressSequentially(badTitle, { delay: 51 });
  await expect(title).toHaveValue(badTitle);
  await hold(3_200);

  const check = button(/^Check title$/i);
  await moveTo(check);
  await mark('review-request');
  const { review } = await submit(check, 'review');
  assert(review?.rewrite && review.support !== 'supported', 'Expected the review to flag the time-travel claim');
  await hold(230);
  const apply = button(/^Apply rewrite$/i);
  await expect(apply).toBeEnabled({ timeout });
  await apply.scrollIntoViewIfNeeded();
  await mark('review-result');
  await hold(5_500);

  await mark('apply');
  await click(apply);
  await expect(title).not.toHaveValue(badTitle);
  const correctedTitle = (await title.inputValue()).trim();
  assert.equal(correctedTitle, review.rewrite, 'The title should match the review’s exact rewrite');
  await title.scrollIntoViewIfNeeded();
  await hold(5_200);

  await mark('copy');
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await click(button(/^Copy upload package$/i));
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { timeout: 5_000 })
    .toContain(correctedTitle);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert(!copied.includes(badTitle), 'Upload package still contains the title flagged for rewrite');
  assert(copied.includes(`\n\n${credits}\n\nHashtags:\n`), 'Upload package does not contain the exact sample credits');
  await hold(5_500);

  await mark('topic');
  await click(button(/^Load topic example$/i));
  await expect(cards).toHaveCount(0, { timeout });
  await hold(3_900);
  await generate('topic');
  await expect(button(/^Play opening$/i).and(page.locator(':not(:disabled):not([aria-disabled="true"])')))
    .toHaveCount(0, { timeout });
  await expect(page.locator('video, audio')).toHaveCount(0, { timeout });
  await hold(7_000);
  await mark('end');
  await hold(450);

  const evidence = { correctedTitle, titleSupport: review.support, evidenceCueId: review.cueId,
    copiedPackageVerified: true, copiedCreditsVerified: true, sourcePitchCount: 3, topicPitchCount: 3 };
  if (mode === 'fixture') {
    const calls = (await fixtureCalls()).filter(({ id }) => id > fixtureCursor);
    const names = calls.map(({ body }) => body.text.format.name);
    assert.deepEqual(names, ['cutline_pitches', 'cutline_review', 'cutline_pitches'],
      'Expected three calls through the local Responses fixture (run without other fixture traffic)');
    assert.equal(JSON.parse(calls[1].body.input).title, badTitle);
    assert.deepEqual(JSON.parse(calls[2].body.input).approvedCues, []);
    assert.equal(correctedTitle, 'The Ferry That Heard Tomorrow’s Forecast');
    evidence.fixtureRequests = names;
  }
  return evidence;
}

try {
  console.log(`Take: ${output}`);
  const evidence = await capture();
  await context.close(); // Playlist video is only complete after context shutdown.
  await page.video().saveAs(raw);
  const take = { version: 1, mode, raw: basename(raw), viewport, marks, previews, evidence };
  await writeFile(join(output, 'capture.json'), `${JSON.stringify(take, null, 2)}\n`);
  console.log(`Capture verified: ${join(output, 'capture.json')}`);
} catch (error) {
  await page.screenshot({ path: join(output, 'failed.png'), timeout: 2_000 }).catch(() => {});
  console.error(`Capture stopped at "${lastAction}"; diagnostic files: ${output}`);
  throw error;
} finally {
  await context.close();
  await browser.close();
}
