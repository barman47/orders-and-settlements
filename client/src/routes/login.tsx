import { createFileRoute } from '@tanstack/react-router';

import LoginPage from '../pages/Login';
import { pageTitle } from '../utils/pageTitle';
import { redirectIfSignedIn } from '../utils/session';

export const Route = createFileRoute('/login')({
    beforeLoad: redirectIfSignedIn,
    head: () => ({ meta: [{ title: pageTitle('Sign in') }] }),
    component: LoginPage
});
