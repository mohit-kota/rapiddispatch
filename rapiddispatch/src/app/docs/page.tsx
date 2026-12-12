import {
  DocsPage,
  DocsTitle,
  DocsDescription,
  DocsBody,
} from "fumadocs-ui/page";
import { ApiReference } from "@/components/docs/api-reference";
import { apiOperations, openApiDocument } from "@/lib/openapi/document";

export default function ApiDocs() {
  return (
    <DocsPage full>
      <DocsTitle>RapidDispatch API reference</DocsTitle>
      <DocsDescription>
        Explore request schemas, responses, status rules and examples. Click an
        endpoint method/path bar to open the playground. Requests target this
        deployment; use fictional data only.
      </DocsDescription>
      <DocsBody>
        {apiOperations.map(({ path, method, operation }) => (
          <section
            key={`${method}:${path}`}
            id={operation.operationId}
            className="mb-16"
          >
            <h2>{operation.summary}</h2>
            {operation.description && <p>{operation.description}</p>}
            <ApiReference
              document="rapiddispatch"
              operations={[{ path, method }]}
              payload={{ bundled: openApiDocument }}
            />
          </section>
        ))}
      </DocsBody>
    </DocsPage>
  );
}
