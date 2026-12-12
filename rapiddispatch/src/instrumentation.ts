import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerTracing } = await import("./server/observability/register");
    registerTracing("rapiddispatch-api");
  }
}
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  requestContext,
) => {
  const { logger } = await import("./server/observability/logger");
  logger.error(
    { err: error, route: requestContext.routePath },
    "next.request_failed",
  );
};
