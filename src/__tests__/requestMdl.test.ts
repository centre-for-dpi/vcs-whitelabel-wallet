// Mock @credo-ts/core before any imports so the real (native, ESM-only)
// package is never loaded — requestMdl.ts transitively imports it via
// generateDeviceKey.ts/buildPossessionProof.ts even though both are
// spied/mocked below. Same reason generateDeviceKey.test.ts and
// buildPossessionProof.test.ts mock it.
jest.mock('@credo-ts/core', () => ({
  Kms: {
    KeyManagementApi: class {},
  },
  TypedArrayEncoder: {
    fromString: (str: string) => Buffer.from(str, 'utf-8'),
    toBase64URL: (buffer: Uint8Array) => Buffer.from(buffer).toString('base64url'),
  },
}));

import { requestMdl } from '../agent/mdl/requestMdl';
import * as generateDeviceKeyModule from '../agent/mdl/generateDeviceKey';
import * as buildPossessionProofModule from '../agent/mdl/buildPossessionProof';

const ISSUER_BASE = 'https://issuer.example';
const ENDPOINT = `${ISSUER_BASE}/api/v1/credentials/mdl/issue`;

function fakeAgent() {
  return {} as unknown as import('../agent/setup').WalletAgent;
}

beforeEach(() => {
  jest.spyOn(generateDeviceKeyModule, 'generateDeviceKey').mockResolvedValue({
    keyId: 'key-abc',
    publicJwk: { kty: 'EC', crv: 'P-256', x: 'xval', y: 'yval' },
  });
  jest.spyOn(buildPossessionProofModule, 'buildPossessionProof').mockResolvedValue('header.payload.sig');
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  (global.fetch as jest.Mock | undefined)?.mockRestore?.();
});

function mockFetchSequence(responses: Array<{ status: number; body: unknown }>) {
  let call = 0;
  global.fetch = jest.fn().mockImplementation(() => {
    const r = responses[call];
    call += 1;
    return Promise.resolve({
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: () => Promise.resolve(r.body),
      text: () => Promise.resolve(JSON.stringify(r.body)),
    });
  }) as unknown as typeof fetch;
}

describe('requestMdl', () => {
  test('does step 1 then step 2 against the exact endpoint', async () => {
    mockFetchSequence([
      { status: 200, body: { c_nonce: 'nonce-1', c_nonce_expires_in: 300 } },
      { status: 200, body: { credential: 'YmFzZTY0dXJs' } },
    ]);

    const result = await requestMdl(fakeAgent(), ISSUER_BASE, 'access-token-123');

    expect(result.credentialBase64Url).toBe('YmFzZTY0dXJs');
    expect(result.keyId).toBe('key-abc');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    const [step1Call, step2Call] = (global.fetch as jest.Mock).mock.calls;
    expect(step1Call[0]).toBe(ENDPOINT);
    expect(JSON.parse(step1Call[1].body)).toEqual({ access_token: 'access-token-123' });
    expect(step2Call[0]).toBe(ENDPOINT);
    expect(JSON.parse(step2Call[1].body)).toEqual({
      access_token: 'access-token-123',
      proof: { proof_type: 'jwt', jwt: 'header.payload.sig' },
    });
  });

  test('passes the nonce from step 1 into buildPossessionProof', async () => {
    mockFetchSequence([
      { status: 200, body: { c_nonce: 'nonce-specific', c_nonce_expires_in: 300 } },
      { status: 200, body: { credential: 'abc' } },
    ]);
    await requestMdl(fakeAgent(), ISSUER_BASE, 'token');
    expect(buildPossessionProofModule.buildPossessionProof).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ keyId: 'key-abc' }),
      `${ISSUER_BASE}/api/v1/credentials/mdl/issue`,
      'nonce-specific',
    );
  });

  test('throws with the server error message when step 1 fails', async () => {
    mockFetchSequence([{ status: 401, body: { error: 'token verification failed' } }]);
    await expect(requestMdl(fakeAgent(), ISSUER_BASE, 'bad-token')).rejects.toThrow(/token verification failed/);
  });

  test('throws with the server error message when step 2 fails', async () => {
    mockFetchSequence([
      { status: 200, body: { c_nonce: 'nonce-1', c_nonce_expires_in: 300 } },
      { status: 400, body: { error: 'nonce is invalid, expired, or already used' } },
    ]);
    await expect(requestMdl(fakeAgent(), ISSUER_BASE, 'token')).rejects.toThrow(/nonce is invalid/);
  });
});
