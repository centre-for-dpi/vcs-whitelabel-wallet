import { isMdocOffer } from '../agent/mdl/isMdocOffer';

describe('isMdocOffer', () => {
  test('true when any offered config has format mso_mdoc', () => {
    const offer = {
      offeredCredentialConfigurations: {
        'org.iso.18013.5.1.mDL': { format: 'mso_mdoc', doctype: 'org.iso.18013.5.1.mDL' },
      },
    };
    expect(isMdocOffer(offer)).toBe(true);
  });

  test('false for a normal SD-JWT offer', () => {
    const offer = {
      offeredCredentialConfigurations: {
        PID: { format: 'dc+sd-jwt', vct: 'https://issuer.example/PID' },
      },
    };
    expect(isMdocOffer(offer)).toBe(false);
  });

  test('false when offeredCredentialConfigurations is missing', () => {
    expect(isMdocOffer({})).toBe(false);
  });

  test('true when mso_mdoc is mixed with other formats in the same offer', () => {
    const offer = {
      offeredCredentialConfigurations: {
        PID: { format: 'dc+sd-jwt' },
        mDL: { format: 'mso_mdoc' },
      },
    };
    expect(isMdocOffer(offer)).toBe(true);
  });
});
