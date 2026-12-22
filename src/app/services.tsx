import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { requestPersistentStorage } from '../shared/platform';
import { bootstrap, type AppServices } from './bootstrap';

const ServicesContext = createContext<AppServices | null>(null);

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
  return services;
}

type State = { status: 'loading' } | { status: 'ready'; services: AppServices } | { status: 'failed'; error: unknown };

let started: Promise<AppServices> | null = null;

/**
 * Bootstraps once per page load (React StrictMode runs effects twice in development).
 * main.tsx calls it before the first render, so opening the database overlaps with React
 * and Ionic starting up instead of waiting for the first effect.
 */
export function startServices(): Promise<AppServices> {
  if (!started) {
    started = bootstrap();
    requestPersistentStorage();
  }
  return started;
}

export function ServicesProvider({ children, fallback }: { children: ReactNode; fallback: (state: 'loading' | 'failed') => ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    startServices().then(
      (services) => {
        if (alive) setState({ status: 'ready', services });
      },
      (error: unknown) => {
        console.error('bootstrap failed', error);
        if (alive) setState({ status: 'failed', error });
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  if (state.status !== 'ready') return <>{fallback(state.status)}</>;
  return <ServicesContext.Provider value={state.services}>{children}</ServicesContext.Provider>;
}
