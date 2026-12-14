import { untilAborted } from "@/commons/abort.ts";

/** Model traffic uses the same key checks as the public port. Dashboard sessions never enter this path. */
interface LocalGateway {
  url: string;
  modelRequest?: (request: Request) => Response | Promise<Response>;
}

const POST = new Set(["/openai/v1/chat/completions", "/anthropic/v1/messages"]);
const GET = new Set(["/openai/v1/models", "/anthropic/v1/models"]);

/** The stores open before the gateway. Resolve it on each request, including after a live switch. */
export class LocalModels {
  current?: () => LocalGateway | null;

  constructor(private readonly network = fetch) {}

  readonly fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const gateway = this.current?.();
    if (gateway?.modelRequest && typeof input === "string" && input.startsWith(gateway.url + "/")) {
      const path = input.slice(gateway.url.length);
      const method = init?.method ?? "GET";
      if ((method === "GET" && GET.has(path)) || (method === "POST" && POST.has(path))) {
        const request = new Request(input, init);
        request.headers.delete("cookie");
        return await localResponse(request, gateway.modelRequest);
      }
    }
    return await this.network(input, init);
  }) as typeof fetch;
}

/** Preserve fetch's deadline before headers and backpressure and cancellation after headers. */
async function localResponse(request: Request, send: NonNullable<LocalGateway["modelRequest"]>): Promise<Response> {
  const { signal } = request;
  signal.throwIfAborted();
  const pending = Promise.resolve(send(request)).then((res) => {
    if (signal.aborted) void res.body?.cancel(signal.reason).catch(() => {});
    return res;
  });
  const response = await untilAborted(pending, signal);
  signal.throwIfAborted();
  if (!response.body) return response;
  const body = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>(), { signal });
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}
