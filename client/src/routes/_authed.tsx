import { Outlet, createFileRoute } from '@tanstack/react-router';

import AppHeader from '../components/AppHeader';
import { requireSession } from '../utils/session';

/**
 * A pathless layout route: the leading underscore means it adds no segment, so
 * every URL beneath it is unchanged. It exists to hold the guard in one place —
 * a page is protected by where its file sits rather than by remembering to
 * repeat `beforeLoad`, which is the kind of thing that fails silently.
 */
export const Route = createFileRoute('/_authed')({
    beforeLoad: requireSession,
    component: () => (
        <>
            <AppHeader />
            <Outlet />
        </>
    )
});
