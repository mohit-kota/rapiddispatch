export class ApiError extends Error {
  constructor(
    message: string,
    public readonly details: { field: string; message: string }[] = [],
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...options?.headers },
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "name" in error &&
      error.name === "AbortError"
    )
      throw error;
    throw new ApiError(
      "Could not connect to dispatch. Check your connection and try again.",
    );
  }
  const requestId = response.headers.get("X-Request-ID") ?? undefined;
  let body;
  try {
    body = await response.json();
  } catch {
    throw new ApiError(
      "Dispatch returned an unexpected response. Please try again.",
      [],
      requestId,
    );
  }
  if (!response.ok) {
    const failure: Record<string, unknown> =
      body && typeof body === "object" ? body : {};
    const details = Array.isArray(failure.details)
      ? failure.details.filter(
          (item) =>
            item &&
            typeof item.field === "string" &&
            typeof item.message === "string",
        )
      : [];
    throw new ApiError(
      typeof failure.error === "string"
        ? failure.error
        : "Request failed. Please try again.",
      details,
      typeof failure.requestId === "string" ? failure.requestId : requestId,
    );
  }
  return body as T;
}
