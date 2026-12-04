// ADR 15: Hermes has no `crypto`, but `uuid` (used by core) needs
// `crypto.getRandomValues`. Import this file FIRST in the root layout, before
// anything that imports @jars/core. No Math.random fallback, on purpose.
import { getRandomValues } from "expo-crypto";
import { installCryptoPolyfill } from "./data/crypto-polyfill";

installCryptoPolyfill(globalThis, getRandomValues);
