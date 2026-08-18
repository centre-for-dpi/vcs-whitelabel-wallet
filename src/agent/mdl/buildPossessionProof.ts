import { Kms, TypedArrayEncoder } from '@credo-ts/core';
import type { WalletAgent } from '../setup';
import type { DeviceKey } from './generateDeviceKey';

/**
 * Builds the OID4VCI proof-of-possession JWT for the mDL issuance endpoint.
 * Mirrors buildProofJwt in ../oid4vci/requestCredentials.ts (same header/
 * payload shape, same jwk-binding path) so the wallet has exactly one
 * pattern for "prove I hold this key" rather than two subtly different ones.
 *
 * The server (verifiably-go, internal/handlers/mdl_proof.go) verifies this
 * exact shape: header {alg, typ, jwk}, payload {aud, nonce, iat}.
 */
export async function buildPossessionProof(
  agent: WalletAgent,
  deviceKey: DeviceKey,
  issuerUrl: string,
  nonce: string,
): Promise<string> {
  const kms = agent.dependencyManager.resolve(Kms.KeyManagementApi);

  const header = { alg: 'ES256', typ: 'openid4vci-proof+jwt', jwk: deviceKey.publicJwk };
  const payload = { aud: issuerUrl, nonce, iat: Math.floor(Date.now() / 1000) };

  const h64 = TypedArrayEncoder.toBase64URL(TypedArrayEncoder.fromString(JSON.stringify(header)));
  const p64 = TypedArrayEncoder.toBase64URL(TypedArrayEncoder.fromString(JSON.stringify(payload)));

  const { signature } = await kms.sign({
    keyId: deviceKey.keyId,
    algorithm: 'ES256',
    data: TypedArrayEncoder.fromString(`${h64}.${p64}`),
  });

  return `${h64}.${p64}.${TypedArrayEncoder.toBase64URL(signature)}`;
}
