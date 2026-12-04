// RS256 = RSASSA-PKCS1-v1_5 + SHA-256 on native BigInt + CRT (ADR 14, spike F-03).
// Only SHA-256 comes from a library (@noble/hashes). Signing is deterministic and
// cross-checked against node:crypto in tools/src/rs256-crosscheck.test.ts.
// Not constant-time: acceptable, we only sign our own JWTs with our own key.
import { sha256 } from "@noble/hashes/sha2.js";
import { base64Decode } from "./base64url";

/** Signs the JWS signing input (`b64(header).b64(payload)`, ASCII) -> raw signature bytes. */
export type Rs256Signer = (signingInput: string) => Uint8Array;

function readTlv(
  d: Uint8Array,
  pos: number,
): { tag: number; start: number; end: number } {
  const tag = d[pos] as number;
  let len = d[pos + 1] as number;
  let start = pos + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + (d[start + i] as number);
    start += n;
  }
  return { tag, start, end: start + len };
}

function bytesToBigInt(b: Uint8Array): bigint {
  let hex = "";
  for (const x of b) hex += x.toString(16).padStart(2, "0");
  return hex ? BigInt(`0x${hex}`) : 0n;
}

export interface RsaCrtKey {
  n: bigint;
  e: bigint;
  d: bigint;
  p: bigint;
  q: bigint;
  dp: bigint;
  dq: bigint;
  qinv: bigint;
}

/** Parse a PKCS#8 ("BEGIN PRIVATE KEY") or PKCS#1 RSA private key PEM. */
export function parseRsaPrivateKeyPem(pem: string): RsaCrtKey {
  let der = base64Decode(pem.replace(/-----[^-]+-----/g, ""));
  let top = readTlv(der, 0);
  if (top.tag !== 0x30) throw new Error("not a DER SEQUENCE");
  // PKCS#8: SEQ { INTEGER 0, SEQ { OID rsaEncryption, NULL }, OCTET STRING { RSAPrivateKey } }
  const first = readTlv(der, top.start);
  const second = readTlv(der, first.end);
  if (second.tag === 0x30) {
    const octet = readTlv(der, second.end);
    if (octet.tag !== 0x04) throw new Error("bad PKCS#8");
    der = der.subarray(octet.start, octet.end);
    top = readTlv(der, 0);
  }
  // RSAPrivateKey: SEQ { version, n, e, d, p, q, dp, dq, qinv }
  const ints: bigint[] = [];
  let pos = top.start;
  while (pos < top.end && ints.length < 9) {
    const t = readTlv(der, pos);
    if (t.tag !== 0x02) throw new Error("expected INTEGER");
    ints.push(bytesToBigInt(der.subarray(t.start, t.end)));
    pos = t.end;
  }
  const [, n, e, d, p, q, dp, dq, qinv] = ints;
  if (qinv === undefined) throw new Error("incomplete RSA key");
  return {
    n: n as bigint,
    e: e as bigint,
    d: d as bigint,
    p: p as bigint,
    q: q as bigint,
    dp: dp as bigint,
    dq: dq as bigint,
    qinv,
  };
}

/** 4-bit fixed-window modular exponentiation. */
function modPow(base: bigint, exp: bigint, m: bigint): bigint {
  const b = base % m;
  const table: bigint[] = [1n, b];
  for (let i = 2; i < 16; i++) table.push(((table[i - 1] as bigint) * b) % m);
  let r = 1n;
  for (const ch of exp.toString(16)) {
    r = (r * r) % m;
    r = (r * r) % m;
    r = (r * r) % m;
    r = (r * r) % m;
    const w = Number.parseInt(ch, 16);
    if (w) r = (r * (table[w] as bigint)) % m;
  }
  return r;
}

// DER DigestInfo prefix for SHA-256 (RFC 8017 §9.2 note 1)
const SHA256_PREFIX = [
  0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04,
  0x02, 0x01, 0x05, 0x00, 0x04, 0x20,
];

export function signPkcs1Sha256(key: RsaCrtKey, msg: Uint8Array): Uint8Array {
  const k = Math.ceil(key.n.toString(16).length / 2);
  const t = [...SHA256_PREFIX, ...sha256(msg)];
  const em = new Uint8Array(k);
  em[1] = 0x01;
  em.fill(0xff, 2, k - t.length - 1);
  em.set(t, k - t.length);
  const m = bytesToBigInt(em);
  const m1 = modPow(m, key.dp, key.p);
  const m2 = modPow(m, key.dq, key.q);
  let h = (key.qinv * (m1 - m2)) % key.p;
  if (h < 0n) h += key.p;
  const hex = (m2 + h * key.q).toString(16).padStart(k * 2, "0");
  const out = new Uint8Array(k);
  for (let i = 0; i < k; i++)
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function createBigIntRs256Signer(pemPkcs8: string): Rs256Signer {
  const key = parseRsaPrivateKeyPem(pemPkcs8);
  return (input) => {
    const bytes = new Uint8Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i);
      if (c > 0x7f) throw new Error("JWS signing input must be ASCII");
      bytes[i] = c;
    }
    return signPkcs1Sha256(key, bytes);
  };
}
