'use client';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { MINUTE_MS } from '@kataar/shared';
import { logFailure } from '@/common/helpers/log-failure';
import { clearPrivateQueries } from '@/common/hooks/use-api-query';
import { ACCOUNT_QUERY_KEY } from '@/common/services/account';
import { statusOf } from '@/common/services/api';

const KEEP_UNUSED_MS = 30 * MINUTE_MS;

const isLockedOut = (error: unknown) => statusOf(error) === 401 || statusOf(error) === 403;

const createQueryClient = (): QueryClient => {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        logFailure(error);
        if (!isLockedOut(error)) {
          return;
        }
        // What they saw before is not for whoever sits here now. The frame of the page then finds out who that is
        clearPrivateQueries(client);
        void client.invalidateQueries({ queryKey: [ACCOUNT_QUERY_KEY] });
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
        gcTime: typeof window === 'undefined' ? Infinity : KEEP_UNUSED_MS,
      },
    },
  });
  return client;
};

/** One for each request on the server, or a visitor would get the answers of another. */
export const QueryProvider = ({ children }: { children: ReactNode }) => {
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};
