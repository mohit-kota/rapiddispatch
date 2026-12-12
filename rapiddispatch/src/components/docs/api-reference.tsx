"use client";
import { createOpenAPIPage } from "fumadocs-openapi/ui";
import Playground from "fumadocs-openapi/ui/playground/client";

export const ApiReference = createOpenAPIPage({
  // Hydrate controls with their reference, avoiding a separately lazy trigger.
  playground: { render: () => <Playground /> },
});
