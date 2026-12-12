import { RootProvider } from "fumadocs-ui/provider/next";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { apiOperations } from "@/lib/openapi/document";
import type { ReactNode } from "react";
import "./docs.css";
export default function ApiDocsLayout({ children }: { children: ReactNode }) {
  return (
    <RootProvider search={{ enabled: false }} theme={{ enabled: false }}>
      <DocsLayout
        tree={{
          name: "RapidDispatch",
          children: [
            { type: "page", name: "API reference", url: "/docs" },
            ...apiOperations.map(({ operation }) => ({
              type: "page" as const,
              name: operation.summary ?? operation.operationId!,
              url: `/docs#${operation.operationId}`,
            })),
          ],
        }}
        nav={{ title: "RapidDispatch API", url: "/" }}
        links={[
          { text: "Dispatcher board", url: "/" },
          { text: "OpenAPI JSON", url: "/api/openapi" },
        ]}
        searchToggle={{ enabled: false }}
        themeSwitch={{ enabled: false }}
      >
        {children}
      </DocsLayout>
    </RootProvider>
  );
}
