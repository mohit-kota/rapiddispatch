/** Prisma errors may embed query arguments in their message; retain safe diagnostics. */
export function errorMetadata(error: unknown): {
  type: string;
  code?: string;
  stack?: string;
} {
  if (!(error instanceof Error)) return { type: typeof error };
  const code =
    "code" in error && typeof error.code === "string" ? error.code : undefined;
  return {
    type: error.name,
    ...(code && { code }),
    stack: error.stack
      ?.split("\n")
      .filter((line) => /^\s+at /.test(line))
      .join("\n"),
  };
}
