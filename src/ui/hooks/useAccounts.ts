import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ConnectedAccount } from '@/core/types';
import type { InstagramConnectSession } from '@/services/appServices.types';
import { useAppServices, useDataRefresh } from '@/ui/AppServicesContext';
import { extractErrorMessage } from '@/ui/utils/format';

export function useAccounts() {
  const services = useAppServices();
  const { dataVersion, notifyDataChanged } = useDataRefresh();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void services.accounts
      .list()
      .then((list) => {
        if (!cancelled) {
          setAccounts(list);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Failed to load connected accounts.'));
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
  }, [services.accounts, dataVersion, reloadTick]);

  const youtubeAccounts = useMemo(() => accounts.filter((a) => a.platform === 'youtube'), [accounts]);

  const instagramAccounts = useMemo(() => accounts.filter((a) => a.platform === 'instagram'), [accounts]);

  const isYouTubeConfigured = services.accounts.isYouTubeConfigured();
  const isInstagramConfigured = services.accounts.isInstagramConfigured();

  const connectYouTube = useCallback(async (): Promise<ConnectedAccount | null> => {
    setActionError(null);
    setConnecting(true);
    try {
      const connected = await services.accounts.connectYouTube();
      notifyDataChanged();
      return connected;
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Could not connect YouTube channel.'));
      return null;
    } finally {
      setConnecting(false);
    }
  }, [services.accounts, notifyDataChanged]);

  const beginInstagramConnect = useCallback(async (): Promise<InstagramConnectSession | null> => {
    setActionError(null);
    setConnecting(true);
    try {
      return await services.accounts.beginInstagramConnect();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Could not sign in to Instagram.'));
      return null;
    } finally {
      setConnecting(false);
    }
  }, [services.accounts]);

  const beginInstagramConnectWithToken = useCallback(
    async (userToken: string): Promise<InstagramConnectSession | null> => {
      setActionError(null);
      setConnecting(true);
      try {
        return await services.accounts.beginInstagramConnectWithToken(userToken);
      } catch (err) {
        setActionError(extractErrorMessage(err, 'Could not use this token.'));
        return null;
      } finally {
        setConnecting(false);
      }
    },
    [services.accounts],
  );

  const completeInstagramConnect = useCallback(
    async (session: InstagramConnectSession, igUserIds: string[]): Promise<ConnectedAccount[]> => {
      setActionError(null);
      setConnecting(true);
      try {
        const connected = await session.connect(igUserIds);
        notifyDataChanged();
        return connected;
      } catch (err) {
        setActionError(extractErrorMessage(err, 'Could not connect selected Instagram accounts.'));
        return [];
      } finally {
        setConnecting(false);
      }
    },
    [notifyDataChanged],
  );

  const reauthorize = useCallback(
    async (accountId: string) => {
      setActionError(null);
      setBusyAccountId(accountId);
      try {
        await services.accounts.reauthorize(accountId);
        notifyDataChanged();
      } catch (err) {
        setActionError(extractErrorMessage(err, 'Reauthorization failed.'));
      } finally {
        setBusyAccountId(null);
      }
    },
    [services.accounts, notifyDataChanged],
  );

  const disconnect = useCallback(
    async (accountId: string) => {
      setActionError(null);
      setBusyAccountId(accountId);
      try {
        await services.accounts.disconnect(accountId);
        notifyDataChanged();
      } catch (err) {
        setActionError(extractErrorMessage(err, 'Could not disconnect account.'));
      } finally {
        setBusyAccountId(null);
      }
    },
    [services.accounts, notifyDataChanged],
  );

  const addDemoAccounts = useCallback(async () => {
    setActionError(null);
    setConnecting(true);
    try {
      await services.accounts.addDemoAccounts();
      notifyDataChanged();
    } catch (err) {
      setActionError(extractErrorMessage(err, 'Could not add demo accounts.'));
    } finally {
      setConnecting(false);
    }
  }, [services.accounts, notifyDataChanged]);

  return {
    loading,
    error,
    actionError,
    clearActionError: () => setActionError(null),
    accounts,
    youtubeAccounts,
    instagramAccounts,
    isYouTubeConfigured,
    isInstagramConfigured,
    busyAccountId,
    connecting,
    reload,
    connectYouTube,
    beginInstagramConnect,
    beginInstagramConnectWithToken,
    completeInstagramConnect,
    reauthorize,
    disconnect,
    addDemoAccounts,
  };
}
