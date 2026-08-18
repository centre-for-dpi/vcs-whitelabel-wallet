// Mock @credo-ts/core before any imports so the real (native, ESM-only)
// package is never loaded — storeMdoc.ts imports MdocRecord from it. Same
// reason generateDeviceKey.test.ts, buildPossessionProof.test.ts and
// requestMdl.test.ts mock it. MdocRecord.fromMdoc is stubbed to build the
// same credentialInstances shape the real one produces, since storeMdoc.ts
// mutates credentialInstances[0].kmsKeyId on whatever this returns.
jest.mock('@credo-ts/core', () => ({
  MdocRecord: {
    fromMdoc: jest.fn().mockImplementation((mdoc: { docType: string }) => ({
      credentialInstances: [{ issuerSignedBase64Url: 'issuer-signed-placeholder', kmsKeyId: undefined }],
      docType: mdoc.docType,
    })),
  },
}));

import { storeMdoc } from '../agent/mdl/storeMdoc';

// Building a structurally real IssuerSigned-shaped CBOR is out of scope for
// a unit test here — that's exactly what the cross-repo interop vectors
// (verifiably-go's internal/mdl/testdata/vectors/mdl_full.cbor) are for.
// This test verifies the STORAGE contract against Credo's real API shape:
// given a base64url string, agent.mdoc is asked to parse and store it, and
// the resulting record carries the device key binding and issuer tag.
function fakeAgent(mdocOverrides: Partial<{ docType: string }> = {}) {
  const fakeMdoc = { docType: mdocOverrides.docType ?? 'org.iso.18013.5.1.mDL' };
  const fromBase64Url = jest.fn().mockReturnValue(fakeMdoc);
  const store = jest.fn().mockResolvedValue({
    credentialInstances: [{ issuerSignedBase64Url: 'x', kmsKeyId: undefined }],
    setTag: jest.fn(),
  });
  const update = jest.fn().mockResolvedValue(undefined);
  return {
    mdoc: { fromBase64Url, store, update },
  } as unknown as import('../agent/setup').WalletAgent;
}

describe('storeMdoc', () => {
  test('parses via agent.mdoc.fromBase64Url and stores the result', async () => {
    const agent = fakeAgent();
    await storeMdoc(agent, 'YmFzZTY0dXJs', 'key-abc', { issuerName: 'INTRANT' });

    expect(agent.mdoc.fromBase64Url).toHaveBeenCalledWith('YmFzZTY0dXJs');
    expect(agent.mdoc.store).toHaveBeenCalled();
  });

  test('binds the stored record to the exact keyId that requested it', async () => {
    const agent = fakeAgent();
    await storeMdoc(agent, 'YmFzZTY0dXJs', 'key-abc', { issuerName: 'INTRANT' });

    const storeCall = (agent.mdoc.store as jest.Mock).mock.calls[0][0];
    expect(storeCall.record.credentialInstances[0].kmsKeyId).toBe('key-abc');
  });

  test('tags the record with the issuer name and calls update to persist tags', async () => {
    const agent = fakeAgent();
    await storeMdoc(agent, 'YmFzZTY0dXJs', 'key-abc', { issuerName: 'INTRANT' });

    const stored = await (agent.mdoc.store as jest.Mock).mock.results[0].value;
    expect(stored.setTag).toHaveBeenCalledWith('issuerName', 'INTRANT');
    expect(agent.mdoc.update).toHaveBeenCalledWith(stored);
  });
});
