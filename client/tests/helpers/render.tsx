import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export const renderWithProviders = (ui: ReactElement) => {
    // Retries would turn a single asserted failure into several fetch calls.
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
    });

    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
};
