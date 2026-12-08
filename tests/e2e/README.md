# Cutline end-to-end tests

```sh
npx playwright install chromium  # first run only
npm run test:e2e
```

The suite boots Next and a loopback-only, deterministic Responses API stub. It does not need an OpenAI account, key, or network access to OpenAI. Next still runs its real API routes and the OpenAI SDK parses the structured output. The tests report to the terminal; traces and screenshots from failures go in `test-results/`.

Use `CUTLINE_E2E_SERVER=production npm run test:e2e` after `npm run build` to test the built app. `CUTLINE_E2E_PORT` and `CUTLINE_STUB_PORT` override the default ports (3420 and 3421). The suite will not reuse a running server.

For a local demo, run this stub in a separate terminal and start the app with the fake credentials:

```sh
node tests/e2e/fixtures/openai-stub.mjs
```

```sh
OPENAI_BASE_URL=http://127.0.0.1:3421/v1 OPENAI_API_KEY=cutline-test-key OPENAI_MODEL=gpt-4.1-mini npm run dev
```

This stub does not generate AI content or forward requests. For test assertions only, `GET /__cutline_test/requests` on the stub (bearer `cutline-test-key`) exposes its in-memory log of the last 64 upstream request bodies. Do not point a deployed app at the stub or enter real secrets in it.
