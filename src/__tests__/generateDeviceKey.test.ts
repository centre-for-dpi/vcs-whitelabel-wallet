// Mock @credo-ts/core before any imports so the real (native) package is never loaded.
jest.mock('@credo-ts/core', () => ({
  Kms: {
    KeyManagementApi: class {},
  },
}));

import { generateDeviceKey } from '../agent/mdl/generateDeviceKey';

function fakeAgent(overrides: Partial<{ createKeyForSignatureAlgorithm: jest.Mock }> = {}) {
  const createKeyForSignatureAlgorithm = overrides.createKeyForSignatureAlgorithm ??
    jest.fn().mockResolvedValue({
      keyId: 'key-abc',
      publicJwk: { kty: 'EC', crv: 'P-256', x: 'xval', y: 'yval', kid: 'internal', use: 'sig' },
    });
  const kms = { createKeyForSignatureAlgorithm };
  return {
    dependencyManager: { resolve: jest.fn().mockReturnValue(kms) },
  } as unknown as import('../agent/setup').WalletAgent;
}

describe('generateDeviceKey', () => {
  test('requests a P-256 key from the KMS', async () => {
    const agent = fakeAgent();
    await generateDeviceKey(agent);
    const kms = (agent.dependencyManager.resolve as jest.Mock).mock.results[0].value;
    expect(kms.createKeyForSignatureAlgorithm).toHaveBeenCalledWith({ algorithm: 'ES256' });
  });

  test('returns the keyId and a JWK stripped of Credo-internal fields', async () => {
    const agent = fakeAgent();
    const result = await generateDeviceKey(agent);
    expect(result.keyId).toBe('key-abc');
    // kid/use/key_ops/ext are Credo bookkeeping — the server-side proof
    // verifier only expects kty/crv/x/y, and INJI-style strict parsers
    // reject unknown jwk header fields (same reason requestCredentials.ts
    // strips them before sending).
    expect(result.publicJwk).toEqual({ kty: 'EC', crv: 'P-256', x: 'xval', y: 'yval' });
    expect(result.publicJwk).not.toHaveProperty('kid');
    expect(result.publicJwk).not.toHaveProperty('use');
  });

  test('propagates a KMS failure instead of swallowing it', async () => {
    const agent = fakeAgent({
      createKeyForSignatureAlgorithm: jest.fn().mockRejectedValue(new Error('kms unavailable')),
    });
    await expect(generateDeviceKey(agent)).rejects.toThrow('kms unavailable');
  });
});
