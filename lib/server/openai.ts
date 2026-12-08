import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { ApiError } from "./http";

const timeout = 15_000;
const defaultModel = "gpt-4.1-mini";

function openAIClient() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ApiError(503, "OpenAI is not configured. Set OPENAI_API_KEY on the server and restart Cutline.");
  }

  try {
    // This module is only imported by server routes. The SDK resolves OPENAI_BASE_URL itself.
    const client = new OpenAI({ apiKey, timeout, maxRetries: 0, logLevel: "off" });
    const { protocol } = new URL(client.baseURL);
    if (protocol === "http:" || protocol === "https:") return client;
  } catch {
    // Never forward SDK configuration details or the URL to the client.
  }
  throw new ApiError(503, "OpenAI configuration is invalid. Check the server's OPENAI_API_KEY and OPENAI_BASE_URL.");
}

function formatError() {
  return new ApiError(502, "OpenAI returned an invalid response format. Try again.");
}

function refusalError() {
  return new ApiError(422, "OpenAI declined the request. Revise the submitted text and try again.");
}

function providerFailure() {
  return new ApiError(502, "OpenAI could not complete the request. Try again shortly.");
}

function providerError(error: unknown) {
  if (error instanceof OpenAI.APIConnectionTimeoutError) {
    return new ApiError(504, "OpenAI timed out. Try again or shorten the brief and cue sheet.");
  }
  if (error instanceof OpenAI.APIUserAbortError) {
    return new ApiError(408, "The request was canceled. Try again.");
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return new ApiError(502, "Cutline could not reach OpenAI. Check the server's connection and try again.");
  }
  if (error instanceof OpenAI.APIError) {
    if (error.code === "content_policy_violation") return refusalError();
    switch (error.status) {
      case 401:
      case 403:
        return new ApiError(503, "OpenAI rejected the server's credentials or permissions. Check OPENAI_API_KEY and project access.");
      case 400:
      case 404:
      case 422:
        return new ApiError(503, "OpenAI rejected the model or configuration. Check OPENAI_MODEL and its Structured Outputs support.");
      case 429:
        return new ApiError(503, "OpenAI rate limit or quota reached. Try again shortly or check your OpenAI usage limits.");
    }
  }
  if (error instanceof z.ZodError || error instanceof SyntaxError || error instanceof TypeError) {
    return formatError();
  }
  return providerFailure();
}

export async function requestStructuredOutput<T>(
  schema: z.ZodType<T>,
  name: string,
  instructions: string,
  input: object,
  signal: AbortSignal,
): Promise<T> {
  const client = openAIClient();
  const model = process.env.OPENAI_MODEL?.trim() || defaultModel;

  try {
    const response = await client.responses.parse({
      model,
      instructions,
      input: JSON.stringify(input),
      text: { format: zodTextFormat(schema, name) },
      max_output_tokens: 1_500,
      store: false,
    }, { signal });

    if (response.incomplete_details?.reason === "content_filter" || response.output.some((item) =>
      item.type === "message" && item.content.some((part) => part.type === "refusal")
    )) {
      throw refusalError();
    }
    if (response.status === "failed") throw providerFailure();
    if (response.status && response.status !== "completed") {
      throw new ApiError(502, "OpenAI did not finish its response. Try again.");
    }
    const parsed = response.output_parsed;
    if (parsed == null) throw formatError();
    return parsed;
  } catch (error) {
    throw error instanceof ApiError ? error : providerError(error);
  }
}
