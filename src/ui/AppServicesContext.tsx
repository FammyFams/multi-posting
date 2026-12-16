import React, { createContext, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { AppServices } from '@/services/appServices.types';

interface AppServicesContextValue {
  services: AppServices;
  dataVersion: number;
  notifyDataChanged: () => void;
}

const AppServicesContext = createContext<AppServicesContextValue | null>(null);

export interface AppServicesProviderProps {
  services: AppServices;
  children: ReactNode;
}

export function AppServicesProvider({ services, children }: AppServicesProviderProps) {
  const [dataVersion, setDataVersion] = useState(0);

  const notifyDataChanged = useCallback(() => {
    setDataVersion((current) => current + 1);
  }, []);

  const value = useMemo<AppServicesContextValue>(
    () => ({ services, dataVersion, notifyDataChanged }),
    [services, dataVersion, notifyDataChanged],
  );

  return <AppServicesContext value={value}>{children}</AppServicesContext>;
}

export function useAppServices(): AppServices {
  const ctx = React.use(AppServicesContext);
  if (!ctx) {
    throw new Error('useAppServices must be used inside AppServicesProvider');
  }
  return ctx.services;
}

export function useDataRefresh(): { dataVersion: number; notifyDataChanged: () => void } {
  const ctx = React.use(AppServicesContext);
  if (!ctx) {
    throw new Error('useDataRefresh must be used inside AppServicesProvider');
  }
  return { dataVersion: ctx.dataVersion, notifyDataChanged: ctx.notifyDataChanged };
}
