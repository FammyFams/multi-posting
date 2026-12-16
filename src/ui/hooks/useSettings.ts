import { useCallback, useEffect, useState } from 'react';
import type { AccountGroup } from '@/core/types';
import type { AppSettings } from '@/services/appServices.types';
import { useAppServices, useDataRefresh } from '@/ui/AppServicesContext';
import { extractErrorMessage } from '@/ui/utils/format';

export function useSettings() {
  const services = useAppServices();
  const { dataVersion, notifyDataChanged } = useDataRefresh();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [diagnostics, setDiagnostics] = useState<Record<string, string | number>>({});
  const [deletingAll, setDeletingAll] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([services.settings.get(), services.groups.list(), services.settings.diagnostics()])
      .then(([loadedSettings, loadedGroups, loadedDiagnostics]) => {
        if (!cancelled) {
          setSettings(loadedSettings);
          setGroups(loadedGroups);
          setDiagnostics(loadedDiagnostics);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Failed to load settings.'));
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
  }, [services.settings, services.groups, dataVersion, reloadTick]);

  const updateSetting = useCallback(
    async (patch: Partial<AppSettings>) => {
      setActionError(null);
      try {
        const updated = await services.settings.update(patch);
        setSettings(updated);
        notifyDataChanged();
      } catch (err) {
        setActionError(extractErrorMessage(err, 'Failed to save setting.'));
      }
    },
    [services.settings, notifyDataChanged],
  );

  const refreshDiagnostics = useCallback(async () => {
    setActionError(null);
    try {
      const next = await services.settings.diagnostics();
      setDiagnostics(next);
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Failed to refresh diagnostics.'));
    }
  }, [services.settings]);

  const deleteAllData = useCallback(async (): Promise<boolean> => {
    setActionError(null);
    setDeletingAll(true);
    try {
      await services.settings.deleteAllData();
      notifyDataChanged();
      await reload();
      return true;
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Failed to delete all data.'));
      return false;
    } finally {
      setDeletingAll(false);
    }
  }, [services.settings, notifyDataChanged, reload]);

  return {
    loading,
    error,
    actionError,
    settings,
    groups,
    diagnostics,
    deletingAll,
    reload,
    updateSetting,
    refreshDiagnostics,
    deleteAllData,
  };
}
