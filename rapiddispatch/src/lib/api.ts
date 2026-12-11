export class ApiError extends Error {
  constructor(
    message: string,
    public readonly details: { field: string; message: string }[] = [],
  ) {
    super(message);
  }
}
export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  const body = await response.json();
  if (!response.ok)
    throw new ApiError(
      body.error ?? "Request failed. Please try again.",
      body.details,
    );
  return body as T;
}
