import { beforeAll, describe, it } from 'vitest';
import vectors from '../../../testdata/crypto-vectors.json' with { type: 'json' };
import { ready } from './sodium.ts';
import { vectorChecks } from './vectorChecks.ts';

/**
 * Every check in vectorChecks.ts. vectors.test.ts runs it on
 * libsodium-wrappers; sodium.native.test.ts runs it through sodium.native.ts.
 */
export function vectorSuite(name: string): void {
  beforeAll(ready);

  describe(name, () => {
    // Built inside the describe so the checks see whichever binding is in use.
    const checks = vectorChecks(vectors as never);
    it.each(checks.map((c) => [c.name, c] as const))('%s', (_name, c) => c.run());
  });
}
