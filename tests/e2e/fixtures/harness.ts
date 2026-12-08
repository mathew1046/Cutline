import { expect, type APIRequestContext } from "@playwright/test";

function localPort(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} must be a valid TCP port.`);
  }
  return value;
}

export const appPort = localPort("CUTLINE_E2E_PORT", 3420);
export const stubPort = localPort("CUTLINE_STUB_PORT", 3421);
export const appOrigin = `http://127.0.0.1:${appPort}`;
export const stubOrigin = `http://127.0.0.1:${stubPort}`;
export const stubKey = "cutline-test-key";
export const stubModel = "gpt-4.1-mini";

export type ModelCall = {
  id: number;
  body: {
    model: string;
    input: string;
    instructions?: string;
    text: {
      format: {
        name: string;
        type: string;
        schema: { properties: Record<string, unknown> };
      };
    };
  };
};

export async function modelCalls(request: APIRequestContext): Promise<ModelCall[]> {
  const response = await request.get(`${stubOrigin}/__cutline_test/requests`, {
    headers: { Authorization: `Bearer ${stubKey}` },
  });
  await expect(response).toBeOK();
  return (await response.json()).calls;
}

export async function modelCursor(request: APIRequestContext): Promise<number> {
  return (await modelCalls(request)).at(-1)?.id ?? 0;
}

export async function callsSince(request: APIRequestContext, cursor: number): Promise<ModelCall[]> {
  return (await modelCalls(request)).filter(({ id }) => id > cursor);
}
