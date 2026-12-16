import { useCallback, useEffect, useState } from 'react';
import type { AccountGroup, ConnectedAccount, GroupDefaults } from '@/core/types';
import { useAppServices, useDataRefresh } from '@/ui/AppServicesContext';
import { extractErrorMessage } from '@/ui/utils/format';

export function useGroups() {
  const services = useAppServices();
  const { dataVersion, notifyDataChanged } = useDataRefresh();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);

  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([services.groups.list(), services.accounts.list()])
      .then(([loadedGroups, loadedAccounts]) => {
        if (!cancelled) {
          setGroups(loadedGroups);
          setAccounts(loadedAccounts);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Failed to load groups.'));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [services.groups, services.accounts, dataVersion, reloadTick]);

  const createGroup = useCallback(
    async (name: string, memberAccountIds: string[], defaults: GroupDefaults) => {
      const created = await services.groups.create(name, defaults);
      if (memberAccountIds.length > 0) {
        await services.groups.setMembers(created.id, memberAccountIds);
      }
      await services.groups.updateDefaults(created.id, defaults);
      notifyDataChanged();
      return created;
    },
    [services.groups, notifyDataChanged],
  );

  const saveGroup = useCallback(
    async (groupId: string, name: string, memberAccountIds: string[], defaults: GroupDefaults) => {
      await services.groups.rename(groupId, name);
      await services.groups.setMembers(groupId, memberAccountIds);
      await services.groups.updateDefaults(groupId, defaults);
      notifyDataChanged();
    },
    [services.groups, notifyDataChanged],
  );

  const removeGroup = useCallback(
    async (groupId: string) => {
      await services.groups.remove(groupId);
      notifyDataChanged();
    },
    [services.groups, notifyDataChanged],
  );

  const defaultGroupDefaults = useCallback(() => services.groups.defaultGroupDefaults(), [services.groups]);

  return {
    loading,
    error,
    groups,
    accounts,
    reload,
    createGroup,
    saveGroup,
    removeGroup,
    defaultGroupDefaults,
  };
}
