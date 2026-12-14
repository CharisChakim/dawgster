import { expect, test } from "bun:test";
import { LocalModels } from "@/boot/local-models.ts";

const url = "http://127.0.0.1:25431";
const chat = url + "/openai/v1/chat/completions";
const post = { method: "POST", headers: { authorization: "Bearer test" }, body: "{}" };

test("only the running gateway's exact model routes use the shared handler, with normal key checks", async () => {
  const sent: Request[] = [];
  const network = (async () => new Response("network")) as unknown as typeof fetch;
  const models = new LocalModels(network);
  expect(await (await models.fetch(chat, post)).text()).toBe("network");
  models.current = () => ({ url, modelRequest: (request) => {
    sent.push(request);
    return request.headers.has("authorization") ? new Response("ok") : new Response(null, { status: 401 });
  } });
  for (const address of [chat.replace("25431", "25432"), url + "/api/settings", chat + "?x=1", chat + "/other"]) {
    expect(await (await models.fetch(address, post)).text()).toBe("network");
  }
  expect((await models.fetch(chat, { method: "POST" })).status).toBe(401);
  expect((await models.fetch(url + "/anthropic/v1/models")).status).toBe(401);
  expect(await (await models.fetch(url + "/anthropic/v1/messages", post)).text()).toBe("ok");
  await Promise.all([models.fetch(chat, post), models.fetch(chat, post)]);
  expect(sent.length).toBe(5);
  expect(sent[3]).not.toBe(sent[4]);
  expect(await sent[3]!.text()).toBe("{}");
  expect(await sent[4]!.text()).toBe("{}");
  models.current = () => null;
  expect(await (await models.fetch(chat, post)).text()).toBe("network");
});

test("a local timeout stops waiting for headers and cancellation reaches a streaming body", async () => {
  const models = new LocalModels();
  const first = new AbortController();
  models.current = () => ({ url, modelRequest: () => new Promise<Response>(() => {}) });
  const waiting = models.fetch(chat, { ...post, signal: first.signal });
  first.abort(new Error("timeout"));
  await expect(waiting).rejects.toThrow("timeout");
  let canceled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(new TextEncoder().encode("first")); },
    cancel() { canceled = true; },
  });
  const second = new AbortController();
  models.current = () => ({ url, modelRequest: () => new Response(stream, { status: 201 }) });
  const response = await models.fetch(chat, { ...post, signal: second.signal });
  expect(response.status).toBe(201);
  const reader = response.body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toBe("first");
  second.abort(new Error("stop"));
  await expect(reader.read()).rejects.toThrow("stop");
  expect(canceled).toBe(true);
});
