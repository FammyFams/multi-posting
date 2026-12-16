import type { AccountGroup, ConnectedAccount, AccountSnapshot, AuthStatus } from './types';
export function resolveDestinations(
  groups: readonly Pick<AccountGroup, 'id' | 'memberAccountIds'>[],
  accounts: readonly ConnectedAccount[],
  selectedGroupIds: Iterable<string>,
  deselectedAccountIds: Iterable<string>,
) {
  const selected = new Set(selectedGroupIds);
  const seen = new Set(deselectedAccountIds);
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const destinations: ConnectedAccount[] = [];
  const blocked: { account: ConnectedAccount; reason: Exclude<AuthStatus, 'ok'> }[] = [];
  for (const group of groups) {
    if (!selected.has(group.id)) continue;
    for (const id of group.memberAccountIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const account = byId.get(id);
      if (!account) continue;
      if (account.authStatus === 'ok') destinations.push(account);
      else blocked.push({ account, reason: account.authStatus });
    }
  }
  return { destinations, blocked };
}
export function buildSnapshot({
  id,
  platform,
  mode,
  remoteId,
  displayName,
  handle,
}: ConnectedAccount): AccountSnapshot {
  return { accountId: id, platform, mode, remoteId, displayName, handle };
}
