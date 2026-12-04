/**
 * The slice of `fetch` core needs. Declared here so core compiles with no DOM
 * or Node lib types; global `fetch` (Node 18+, React Native) satisfies it
 * structurally. Timeouts are the injector's job.
 */
export type FetchLike = (
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ status: number; ok: boolean; json(): Promise<unknown> }>;
