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
        <p>
          For debugging, copy X-Request-ID from a response to find its JSON
          logs. When tracing is enabled, X-Trace-ID links the request, Prisma
          operations and queued notification processing in Jaeger. The local
          trace viewer runs at http://localhost:16686. Unsampled trace IDs
          remain in logs.
        </p>
        <section id="realtime" className="mb-12">
          <h2>Live dispatcher updates</h2>
          <p>
            Connect a native WebSocket to /api/realtime on Vercel (same origin),
            or ws://localhost:3001/api/realtime locally. This is a read-only
            subscription; use the REST endpoints below for changes.
          </p>
          <ul>
            <li>
              <code>{'{"type":"ready"}'}</code>: subscription established; fetch
              a complete snapshot, including after reconnect.
            </li>
            <li>
              <code>{'{"type":"dispatch.changed"}'}</code>: a booking or
              ambulance change committed; re-fetch the current board, fleet,
              summary and open booking.
            </li>
            <li>
              <code>{'{"type":"heartbeat"}'}</code>: connection health, sent
              every 25 seconds.
            </li>
          </ul>
          <p>
            Signals contain no patient data. Reconnect with backoff and refresh
            on ready to recover missed changes. HTTP requests without an upgrade
            return 426, rejected origins return 403, and client messages close
            the socket with code 1008. Sockets close on database failure or
            function expiry; reconnect rather than treating them as permanent.
          </p>
        </section>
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
