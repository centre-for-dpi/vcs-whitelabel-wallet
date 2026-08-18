import { Kms } from '@credo-ts/core';
import type { WalletAgent } from '../setup';

export type DeviceKey = {
  keyId: string;
  publicJwk: { kty: string; crv: string; x: string; y: string };
};

/**
 * Generates the ES256/P-256 key pair that will be bound into the mDL's MSO
 * (deviceKeyInfo). Uses the same Kms.KeyManagementApi Credo-TS exposes for
 * the existing OID4VCI credential binding — see credentialBinding.ts and
 * requestCredentials.ts's buildProofJwt, which this module's proof builder
 * mirrors exactly.
 *
 * The returned JWK is stripped of Credo-internal bookkeeping fields (kid,
 * key_ops, use, ext): the server-side proof verifier expects a bare
 * kty/crv/x/y object, and strict JWT parsers on the issuer side (as with
 * INJI in the existing OID4VCI flow) reject unrecognized jwk fields.
 */
export async function generateDeviceKey(agent: WalletAgent): Promise<DeviceKey> {
  const kms = agent.dependencyManager.resolve(Kms.KeyManagementApi);
  const { keyId, publicJwk } = await kms.createKeyForSignatureAlgorithm({ algorithm: 'ES256' });
  const { kty, crv, x, y } = publicJwk as { kty: string; crv: string; x: string; y: string };
  return { keyId, publicJwk: { kty, crv, x, y } };
}
