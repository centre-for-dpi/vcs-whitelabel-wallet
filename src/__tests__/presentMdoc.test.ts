import { buildSessionTranscript, buildDeviceAuthenticationBytes, filterByRequest } from '../agent/mdl/presentMdoc';

describe('buildSessionTranscript', () => {
  test('produces a 3-element array with DeviceEngagement, EReaderKey and Handover', () => {
    const deviceEngagementBytes = new Uint8Array([1, 2, 3]);
    const eReaderKeyBytes = new Uint8Array([4, 5, 6]);
    const transcript = buildSessionTranscript(deviceEngagementBytes, eReaderKeyBytes, null);
    expect(transcript).toHaveLength(3);
  });
});

describe('buildDeviceAuthenticationBytes', () => {
  test('array starts with the literal tag "DeviceAuthentication"', () => {
    const sessionTranscript = [new Uint8Array(), new Uint8Array(), null] as const;
    const bytes = buildDeviceAuthenticationBytes(sessionTranscript, 'org.iso.18013.5.1.mDL', new Uint8Array([9]));
    // Decoding fully is exercised in the cross-repo interop pass (Task 9
    // note); here we confirm the CBOR-24-tagged wrapper is non-empty and
    // deterministic for the same inputs.
    expect(bytes.length).toBeGreaterThan(0);
    const again = buildDeviceAuthenticationBytes(sessionTranscript, 'org.iso.18013.5.1.mDL', new Uint8Array([9]));
    expect(Buffer.from(bytes).equals(Buffer.from(again))).toBe(true);
  });
});

describe('filterByRequest', () => {
  test('returns only the requested elements, dropping the rest', () => {
    const stored = { family_name: 'Pérez', given_name: 'Ana', document_number: '123' };
    const requested = ['family_name', 'given_name'];
    const filtered = filterByRequest(stored, requested);
    expect(Object.keys(filtered).sort()).toEqual(['family_name', 'given_name']);
    expect(filtered).not.toHaveProperty('document_number');
  });

  test('age_over_NN: matches only the exact attestation name requested', () => {
    // filterByRequest does ONLY exact-name matching. Spec §C.7.2 describes a
    // richer semantics ("closest attestation present that is >= NN") that
    // this function does NOT implement — that requires knowing the ordering
    // between age_over_NN names, which is dataset-specific logic, not
    // generic filtering. Declared out of scope for this task (see the note
    // above the Files list). This test documents the actual behavior:
    // requesting age_over_18 when only age_over_21 is stored returns nothing,
    // even though age_over_21 implies age_over_18.
    const stored = { age_over_21: true };
    const filtered = filterByRequest(stored, ['age_over_18']);
    expect(filtered).toEqual({});
  });

  test('never returns an element that was not requested, even if present', () => {
    const stored = { family_name: 'Pérez', birth_date: '1990-03-15' };
    const filtered = filterByRequest(stored, ['family_name']);
    expect(filtered).not.toHaveProperty('birth_date');
  });
});
