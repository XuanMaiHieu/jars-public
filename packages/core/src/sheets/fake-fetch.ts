import type { FetchLike } from "./fetch-like";

export interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

export type FakeReply =
  | { status: number; json?: unknown }
  | { throws: unknown };

/** Test double: replies by calling `handler`; every call is recorded. */
export function fakeFetch(
  handler: (call: RecordedCall) => FakeReply | Promise<FakeReply>,
) {
  const calls: RecordedCall[] = [];
  const fetch: FetchLike = async (url, init) => {
    const call: RecordedCall = {
      url,
      method: init.method ?? "GET",
      headers: init.headers ?? {},
      body: init.body,
    };
    calls.push(call);
    const reply = await handler(call);
    if ("throws" in reply) throw reply.throws;
    return {
      status: reply.status,
      ok: reply.status >= 200 && reply.status < 300,
      json: async () => {
        if (reply.json === undefined) throw new SyntaxError("no body");
        return reply.json;
      },
    };
  };
  return { fetch, calls };
}
