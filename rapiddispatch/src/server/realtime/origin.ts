export function isAllowedOrigin(
  origin: string | null,
  allowed: string[],
): boolean {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.origin === origin &&
      allowed.includes(origin)
    );
  } catch {
    return false;
  }
}
