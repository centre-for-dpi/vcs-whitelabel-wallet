// Mock @credo-ts/core before any imports so the real (native, ESM-only) package
// is never loaded — same reason generateDeviceKey.test.ts mocks it. Only the
// TypedArrayEncoder members buildPossessionProof.ts actually calls are provided,
// backed by Node's Buffer to match the real base64url semantics exactly.
jest.mock('@credo-ts/core', () => ({
  Kms: {
    KeyManagementApi: class {},
  },
  TypedArrayEncoder: {
    fromString: (str: string) => Buffer.from(str, 'utf-8'),
    toBase64URL: (buffer: Uint8Array) => Buffer.from(buffer).toString('base64url'),
  },
}));

import { buildPossessionProof } from '../agent/mdl/buildPossessionProof';

function fakeAgent(sign = jest.fn().mockResolvedValue({ signature: new Uint8Array(64).fill(7) })) {
  const kms = { sign };
  return {
    dependencyManager: { resolve: jest.fn().mockReturnValue(kms) },
  } as unknown as import('../agent/setup').WalletAgent;
}

const deviceKey = {
  keyId: 'key-abc',
  publicJwk: { kty: 'EC', crv: 'P-256', x: 'xval', y: 'yval' },
};

describe('buildPossessionProof', () => {
  test('produces a three-segment compact JWT', async () => {
    const agent = fakeAgent();
    const jwt = await buildPossessionProof(agent, deviceKey, 'https://issuer.example/mdl', 'nonce-1');
    expect(jwt.split('.')).toHaveLength(3);
  });

  test('header carries alg, typ and the stripped JWK', async () => {
    const agent = fakeAgent();
    const jwt = await buildPossessionProof(agent, deviceKey, 'https://issuer.example/mdl', 'nonce-1');
    const [h64] = jwt.split('.');
    // TypedArrayEncoder.fromBase64 decodes standard base64, not base64url —
    // the proof is built with toBase64URL, so decode with Buffer's base64url
    // mode here, not TypedArrayEncoder (which has no fromBase64URL method).
    const header = JSON.parse(Buffer.from(h64, 'base64url').toString('utf-8'));
    expect(header).toEqual({
      alg: 'ES256',
      typ: 'openid4vci-proof+jwt',
      jwk: { kty: 'EC', crv: 'P-256', x: 'xval', y: 'yval' },
    });
  });

  test('payload carries aud and the exact nonce passed in', async () => {
    const agent = fakeAgent();
    const jwt = await buildPossessionProof(agent, deviceKey, 'https://issuer.example/mdl', 'nonce-xyz');
    const [, p64] = jwt.split('.');
    const payload = JSON.parse(Buffer.from(p64, 'base64url').toString('utf-8'));
    expect(payload.aud).toBe('https://issuer.example/mdl');
    expect(payload.nonce).toBe('nonce-xyz');
    expect(typeof payload.iat).toBe('number');
  });

  test('signs with the exact same keyId the device key carries', async () => {
    const sign = jest.fn().mockResolvedValue({ signature: new Uint8Array(64) });
    const agent = fakeAgent(sign);
    await buildPossessionProof(agent, deviceKey, 'https://issuer.example/mdl', 'nonce-1');
    expect(sign).toHaveBeenCalledWith(expect.objectContaining({ keyId: 'key-abc', algorithm: 'ES256' }));
  });
});
