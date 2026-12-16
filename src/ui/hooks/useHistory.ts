import { useCallback, useEffect, useState } from 'react';
import type { DestinationStatus } from '@/core/types';
import type { JobWithDestinations } from '@/services/appServices.types';
import { useAppServices, useDataRefresh } from '@/ui/AppServicesContext';
import { extractErrorMessage } from '@/ui/utils/format';

export const CANCELLABLE_STATUSES: readonly DestinationStatus[] = [
  'draft',
  'queued',
  'failed',
  'needs_authorization',
  'needs_verification',
];

export const RETRYABLE_STATUSES: readonly DestinationStatus[] = ['failed', 'needs_authorization'];

export function canCancelDestination(status: DestinationStatus): boolean {
  return CANCELLABLE_STATUSES.includes(status);
}

export function canRetryDestination(status: DestinationStatus): boolean {
  return RETRYABLE_STATUSES.includes(status);
}

export function useHistory(limit = 50) {
  const services = useAppServices();
  const { dataVersion, notifyDataChanged } = useDataRefresh();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<JobWithDestinations[]>([]);
  const [liveProgress, setLiveProgress] = useState<Record<string, number>>({});
  const [busyDestinationId, setBusyDestinationId] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const items = await services.publishing.history(limit);
      setJobs([...items].sort((a, b) => b.job.createdAt - a.job.createdAt));
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load publish history.'));
    } finally {
      setRefreshing(false);
    }
  }, [services.publishing, limit]);

  useEffect(() => {
    let cancelled = false;
    void services.publishing
      .history(limit)
      .then((items) => {
        if (!cancelled) {
          setJobs([...items].sort((a, b) => b.job.createdAt - a.job.createdAt));
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(extractErrorMessage(err, 'Failed to load publish history.'));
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
  }, [services.publishing, limit, dataVersion, reloadTick]);

  useEffect(() => {
    const unsubscribe = services.publishing.subscribe((progress) => {
      setLiveProgress(progress);
      void services.publishing
        .history(limit)
        .then((items) => {
          setJobs([...items].sort((a, b) => b.job.createdAt - a.job.createdAt));
        })
        .catch(() => undefined);
    });
    return unsubscribe;
  }, [services.publishing, limit]);

  const runAction = useCallback(
    async (destinationId: string, action: () => Promise<void>, fallbackMessage: string) => {
      setActionError(null);
      setBusyDestinationId(destinationId);
      try {
        await action();
        notifyDataChanged();
      } catch (err) {
        setActionError(extractErrorMessage(err, fallbackMessage));
      } finally {
        setBusyDestinationId(null);
      }
    },
    [notifyDataChanged],
  );

  const retry = useCallback(
    (destinationId: string) =>
      runAction(
        destinationId,
        () => services.publishing.retry(destinationId),
        'Could not retry destination.',
      ),
    [runAction, services.publishing],
  );

  const cancel = useCallback(
    (destinationId: string) =>
      runAction(
        destinationId,
        async () => {
          const result = await services.publishing.cancel(destinationId);
          if (!result.cancelled) {
            throw new Error(result.reason ?? 'This destination cannot be cancelled right now.');
          }
        },
        'Could not cancel destination.',
      ),
    [runAction, services.publishing],
  );

  const markVerified = useCallback(
    (destinationId: string, permalink?: string) =>
      runAction(
        destinationId,
        () => services.publishing.markVerified(destinationId, permalink),
        'Could not mark destination as published.',
      ),
    [runAction, services.publishing],
  );

  const repost = useCallback(
    (destinationId: string) =>
      runAction(destinationId, () => services.publishing.repost(destinationId), 'Could not create repost.'),
    [runAction, services.publishing],
  );

  return {
    loading,
    refreshing,
    error,
    actionError,
    clearActionError: () => setActionError(null),
    jobs,
    liveProgress,
    busyDestinationId,
    reload,
    refresh,
    retry,
    cancel,
    markVerified,
    repost,
  };
}
