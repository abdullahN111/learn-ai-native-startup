/**
 * Step 31: Cross-Tenant Isolation Proof for Privacy Placeholder Mappings
 * (`venture/product/test/cross-tenant/step31-placeholder-cross-tenant.workers.test.ts`).
 *
 * Ensures the placeholder-mapping store (`privacy_placeholder_mappings` / `InMemoryPrivacyPlaceholderStore`)
 * is explicitly covered by `test/cross-tenant/` in CI alongside Step 30's store walls.
 */

import { describe, expect, it } from 'vitest';
import {
  InMemoryPrivacyPlaceholderStore,
  maskAndRestore,
  restorePlaceholdersFromStore,
  type PrivacyFilterClient,
} from '../../src/privacy/index.js';

const FAKE_CLIENT: PrivacyFilterClient = {
  async detect({ text, operatingPoint }) {
    const idx = text.indexOf('Ayesha CrossTenant');
    const spans =
      idx >= 0
        ? [
            {
              label: 'private_person' as const,
              text: 'Ayesha CrossTenant',
              start: idx,
              end: idx + 'Ayesha CrossTenant'.length,
              score: 0.96,
              source: 'model' as const,
            },
          ]
        : [];
    return {
      modelId: 'openai/privacy-filter',
      dtype: 'q4',
      operatingPoint,
      spans,
      durationMs: 5,
      charCount: text.length,
    };
  },
};

describe('Step 31 Cross-Tenant Suite: Privacy Placeholder Mappings Wall', () => {
  it('XTEN-PRIV-01: Company B cannot read, restore, or overwrite Company A placeholder mappings even with identical conversationId', async () => {
    const store = new InMemoryPrivacyPlaceholderStore();
    const orgA = 'org_xten_priv_a';
    const orgB = 'org_xten_priv_b';
    const sharedConv = 'conv_shared_01';

    const maskedA = await maskAndRestore({
      orgId: orgA,
      conversationId: sharedConv,
      flowId: 'FLOW-03',
      text: 'Salary paid to Ayesha CrossTenant for November.',
      client: FAKE_CLIENT,
      store,
    });
    expect(maskedA.maskedText).toContain('[PRIVATE_PERSON_1]');
    expect(maskedA.maskedText).not.toContain('Ayesha CrossTenant');

    // Company A restores its own placeholder
    expect(await maskedA.restore('Payee is [PRIVATE_PERSON_1]')).toBe(
      'Payee is Ayesha CrossTenant',
    );

    // Company B gets zero mappings and cannot expand Company A's placeholder
    expect(await store.listMappings(orgB, sharedConv)).toEqual([]);
    expect(
      await restorePlaceholdersFromStore({
        orgId: orgB,
        conversationId: sharedConv,
        text: 'Payee is [PRIVATE_PERSON_1]',
        store,
      }),
    ).toBe('Payee is [PRIVATE_PERSON_1]');

    // Cross-tenant write attempt throws immediately
    await expect(
      store.saveMappings(orgB, maskedA.mappings),
    ).rejects.toThrow(/Cross-tenant placeholder write refused/);

    // Deleting Company B leaves Company A untouched; deleting Company A wipes Company A to 0
    expect(await store.deleteByOrg(orgB)).toBe(0);
    expect((await store.listMappings(orgA, sharedConv)).length).toBe(1);
    expect(await store.deleteByOrg(orgA)).toBe(1);
    expect((await store.listMappings(orgA, sharedConv)).length).toBe(0);
  });
});
