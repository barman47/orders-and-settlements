import { HeadContent, Outlet, createRootRoute } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';

import { APP_NAME } from '../utils/pageTitle';

export const Route = createRootRoute({
    head: () => ({ meta: [{ title: APP_NAME }] }),
    component: () => (
        <>
            <HeadContent />
            <Outlet />
            {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-right" />}
        </>
    )
});
