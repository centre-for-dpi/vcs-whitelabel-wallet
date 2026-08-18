import { MdocRecord } from '@credo-ts/core';
import type { WalletAgent } from '../setup';

/**
 * Parses and stores an mdoc received from verifiably's mDL issuance
 * endpoint, using Credo-TS's native mdoc support (agent.mdoc / MdocRecord) —
 * NOT a hand-rolled record type. Credo-TS 0.6.3 already has this; an earlier
 * draft of this module assumed it didn't and planned to reinvent it, which
 * would have silently dropped the keyId binding below.
 *
 * The keyId is the device key generateDeviceKey() created for this exact
 * issuance (Task 1/3) — recording it in credentialInstances[0].kmsKeyId is
 * what lets a later presentation (Task 8) find the right signing key for
 * this credential. Without it, the binding the server enforces (§AD-2) would
 * have no counterpart on the wallet side.
 */
export async function storeMdoc(
  agent: WalletAgent,
  credentialBase64Url: string,
  keyId: string,
  meta: { issuerName: string },
): Promise<void> {
  const mdoc = agent.mdoc.fromBase64Url(credentialBase64Url);
  const record = MdocRecord.fromMdoc(mdoc);
  record.credentialInstances[0].kmsKeyId = keyId;

  const stored = await agent.mdoc.store({ record });
  stored.setTag('issuerName', meta.issuerName);
  await agent.mdoc.update(stored);
}
