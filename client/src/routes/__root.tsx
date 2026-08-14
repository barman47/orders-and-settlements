import { Outlet, createRootRoute } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';

// No header here: it belongs to the _authed layout, so the sign-in and register
// pages neither render it nor ask who is signed in to decide not to.
export const Route = createRootRoute({
    component: () => (
        <>
            <Outlet />
            {import.meta.env.DEV && <TanStackRouterDevtools position="bottom-right" />}
        </>
    )
});
