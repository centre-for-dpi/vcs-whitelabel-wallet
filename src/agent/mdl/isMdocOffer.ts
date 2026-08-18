/**
 * Detects whether a normalized OID4VCI offer includes an mso_mdoc (ISO/IEC
 * 18013-5) credential configuration, so app/receive.tsx can branch into the
 * mDL path instead of the standard VC path — same dispatch-by-type
 * principle storeCredential.ts already uses for SD-JWT vs W3C records.
 */
export function isMdocOffer(offer: { offeredCredentialConfigurations?: Record<string, unknown> }): boolean {
  const configs = offer.offeredCredentialConfigurations ?? {};
  return Object.values(configs).some((c) => (c as { format?: string })?.format === 'mso_mdoc');
}
