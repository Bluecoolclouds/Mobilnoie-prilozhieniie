export type CreditState =
  | { status: 'ready'; balance: number }
  | { status: 'loading' }
  | { status: 'error' };

export function creditState(
  accountId: string | undefined,
  ledgerBalance: number | undefined,
  profileBalance: number | undefined,
  failed: boolean,
): CreditState {
  if (!accountId) return { status: 'loading' };
  if (failed) return { status: 'error' };
  const balance = ledgerBalance ?? profileBalance;
  if (balance !== undefined) return { status: 'ready', balance };
  return { status: failed ? 'error' : 'loading' };
}