'use client';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { forgetTheirs } from '@/common/hooks/use-answer';
import { WHO } from '@/common/services/account';
import { ApiError } from '@/common/services/api';

const KEPT_MS = 30 * 60_000;

/** They are signed out, or may not see it any more. */
const isLockedOut = (error: unknown) =>
  error instanceof ApiError && (error.status === 401 || error.status === 403);

const newMemory = (): QueryClient => {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (!isLockedOut(error)) {
          return;
        }
        // What they saw before is not for whoever sits here now. The frame of the page then finds out who that is
        forgetTheirs(client);
        void client.invalidateQueries({ queryKey: [WHO] });
      },
    }),
    defaultOptions: {
      queries: {
        // It would wait for a connection, and a page would load for ever where it can say that we could not be reached
        networkMode: 'always',
        // `LoadError` asks again, when somebody presses it or the connection is back
        retry: false,
        refetchOnWindowFocus: false,
        // The server's memory goes with its request. A timer in it would hold it for longer
        gcTime: typeof window === 'undefined' ? Infinity : KEPT_MS,
      },
    },
  });
  return client;
};

/** The answers a page got from the API, for as long as it is not loaded anew. One for each request on the server, or a visitor would get the answers of another. */
export const Memory = ({ children }: { children: ReactNode }) => {
  const [client] = useState(newMemory);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};
