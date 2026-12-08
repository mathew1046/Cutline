export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function jsonReply(work: () => Promise<object>): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };

  try {
    return Response.json(await work(), { headers });
  } catch (error) {
    const { status, message } = error instanceof ApiError
      ? error
      : new ApiError(500, "Cutline couldn't complete the request. Try again.");
    return Response.json({ error: message }, { status, headers });
  }
}
