import { v4 as uuidv4 } from "uuid";
import type { ZodType } from "zod";
import { JarsError } from "../domain/errors";
import type { Origin } from "../domain/types";
import { nowIso, toVnIso } from "../time";

export interface ServiceContext {
  origin: Origin;
  /** ISO 8601 UTC with milliseconds. */
  now: () => string;
  newId: () => string;
}

/** Default context: real clock, uuid v4 (client polyfills getRandomValues, ADR 15). */
export function createContext(
  origin: Origin,
  overrides?: Partial<Omit<ServiceContext, "origin">>,
): ServiceContext {
  return {
    origin,
    now: overrides?.now ?? nowIso,
    newId: overrides?.newId ?? (() => uuidv4()),
  };
}

/**
 * Instant stored as Vietnam time `+07:00` (string-compared by month /
 * balance queries). Unparseable → `JarsError("VALIDATION")` naming `field`.
 */
export function normalizeVnInstant(iso: string, field: string): string {
  try {
    return toVnIso(iso);
  } catch (e) {
    throw new JarsError("VALIDATION", `Invalid ${field}`, { cause: e });
  }
}

/** Parse with zod; any failure becomes `JarsError("VALIDATION")`. */
export function parseOrThrow<T>(schema: ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) {
    throw new JarsError("VALIDATION", r.error.message, {
      details: r.error.issues,
    });
  }
  return r.data;
}
