import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creditState } from './credit-state';

test('new account shows loading, then confirmed eight credits', () => {
  assert.deepEqual(creditState('account-a', undefined, undefined, false), { status: 'loading' });
  assert.deepEqual(creditState('account-a', 8, 8, false), { status: 'ready', balance: 8 });
});

test('failed requests show an error, not a fabricated zero; a retry can recover', () => {
  assert.deepEqual(creditState('account-a', undefined, undefined, true), { status: 'error' });
  assert.deepEqual(creditState('account-a', 8, 8, true), { status: 'error' });
  assert.deepEqual(creditState('account-a', 8, undefined, false), { status: 'ready', balance: 8 });
});

test('confirmed zero is real, and missing identity never shows cached balance', () => {
  assert.deepEqual(creditState('account-a', 0, undefined, false), { status: 'ready', balance: 0 });
  assert.deepEqual(creditState(undefined, 8, 8, false), { status: 'loading' });
});