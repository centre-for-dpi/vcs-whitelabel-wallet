import type { WalletAgent } from '../setup';
import { generateDeviceKey } from './generateDeviceKey';
import { buildPossessionProof } from './buildPossessionProof';

/* eslint-disable no-console */
const log = __DEV__ ? console.log.bind(console) : () => {};

export type MdlIssueResult = {
  credentialBase64Url: string;
  keyId: string;
};

type StepOneResponse = { c_nonce: string; c_nonce_expires_in: number };
type StepTwoResponse = { credential: string };

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    let message = `mDL issuance request failed (${resp.status})`;
    try {
      const errBody = await resp.json() as { error?: string };
      if (errBody.error) message = errBody.error;
    } catch {
      // response body wasn't JSON — keep the generic message
    }
    throw new Error(message);
  }
  return resp.json() as Promise<T>;
}

/**
 * Runs the full two-step OID4VCI proof-of-possession flow against
 * verifiably-go's POST /api/v1/credentials/mdl/issue:
 *   1. Send the access_token alone, get back a c_nonce.
 *   2. Generate a device key, prove possession of it over that exact nonce,
 *      send the proof, get back the signed mdoc.
 *
 * The device key generated here is the one bound into the returned
 * credential's MSO (deviceKeyInfo) — the server never sees any other key for
 * this request, which is what keeps the §AD-2 binding rule true from the
 * wallet's side.
 */
export async function requestMdl(
  agent: WalletAgent,
  issuerBaseUrl: string,
  accessToken: string,
): Promise<MdlIssueResult> {
  const endpoint = `${issuerBaseUrl}/api/v1/credentials/mdl/issue`;

  log('[mdl] requesting c_nonce, endpoint:', endpoint);
  const step1 = await postJson<StepOneResponse>(endpoint, { access_token: accessToken });

  const deviceKey = await generateDeviceKey(agent);
  const proofJwt = await buildPossessionProof(agent, deviceKey, endpoint, step1.c_nonce);

  log('[mdl] submitting proof for keyId:', deviceKey.keyId);
  const step2 = await postJson<StepTwoResponse>(endpoint, {
    access_token: accessToken,
    proof: { proof_type: 'jwt', jwt: proofJwt },
  });

  return { credentialBase64Url: step2.credential, keyId: deviceKey.keyId };
}
