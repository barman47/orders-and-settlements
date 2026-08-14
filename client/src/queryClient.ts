import { QueryClient } from '@tanstack/react-query';

/**
 * A module singleton rather than a value created inside main.tsx, so route
 * `beforeLoad` guards can read the cached session without React having rendered.
 */
export const queryClient = new QueryClient();
