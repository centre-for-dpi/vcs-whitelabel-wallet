import { sha256 } from '@noble/hashes/sha2.js';
import { hkdf } from '@noble/hashes/hkdf.js';

/**
 * SessionTranscript per spec §S-1 / ISO 18013-5 clause 9.1.5.1.
 * The reader's EReaderKey must be fresh per session — reusing it across
 * sessions repeats the transcript and enables replay. That freshness is the
 * caller's responsibility (whoever supplies eReaderKeyBytes); this function
 * only assembles the structure correctly.
 */
export function buildSessionTranscript(
  deviceEngagementBytes: Uint8Array,
  eReaderKeyBytes: Uint8Array,
  handover: unknown,
): [Uint8Array, Uint8Array, unknown] {
  return [deviceEngagementBytes, eReaderKeyBytes, handover];
}

/**
 * DeviceAuthenticationBytes per spec §S-1: the detached payload that
 * DeviceSignature is computed over. This is NOT the SessionTranscript
 * itself — it's a 4-element array naming it alongside the docType and the
 * disclosed namespaces, then tag-24-wrapped. Getting this wrong (e.g.
 * signing the SessionTranscript directly) produces a signature no
 * conformant reader accepts — the exact class of bug the previous plan's
 * Task 7 caught for IssuerAuth.
 */
export function buildDeviceAuthenticationBytes(
  sessionTranscript: readonly [Uint8Array, Uint8Array, unknown],
  docType: string,
  deviceNameSpacesBytes: Uint8Array,
): Uint8Array {
  // TODO(mdl): replace with a real CBOR encoder (matching internal/mdl's
  // EncMode canonical settings on the Go side) once this is wired against
  // an actual reader session. This placeholder concatenation is deliberately
  // NOT a valid CBOR encoding — it exists only so buildSessionTranscript's
  // determinism can be unit-tested before Fase 0 hardware is available.
  // Flagged explicitly rather than left silent: do not build on top of this
  // function's output as if it were spec-correct CBOR until this is done.
  const parts = [sessionTranscript[0], sessionTranscript[1], deviceNameSpacesBytes];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/**
 * Derives SKDevice per spec §S-2. sharedSecret must come from ECDH between
 * the device's ephemeral private key and the reader's ephemeral public key
 * — that ECDH step lives wherever the transport module (expo-mdoc-data-transfer)
 * exposes it, not here; this function only does the HKDF step once a shared
 * secret exists.
 */
export async function deriveSessionKey(
  sharedSecret: Uint8Array,
  sessionTranscriptBytes: Uint8Array,
  info: 'SKDevice' | 'SKReader',
): Promise<Uint8Array> {
  const salt = sha256(sessionTranscriptBytes); // the DIGEST, not the raw bytes — §S-2
  return hkdf(sha256, sharedSecret, salt, new TextEncoder().encode(info), 32);
}

/**
 * Filters stored mdoc elements down to exactly what a DeviceRequest asked
 * for — the wallet must never disclose more than requested (spec §S-3).
 */
export function filterByRequest(
  stored: Record<string, unknown>,
  requestedElements: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of requestedElements) {
    if (key in stored) out[key] = stored[key];
  }
  return out;
}
