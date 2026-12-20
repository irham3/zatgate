import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canRead } from '../web/src/viewers.ts';

test('the public sees nothing that is shielded and the merchant never sees the payer', () => {
  assert.deepEqual((['from', 'amount', 'memo'] as const).filter((f) => canRead(f, 'public')), []);
  assert.equal(canRead('from', 'merchant'), false);
});
