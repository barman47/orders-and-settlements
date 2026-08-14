import { createFileRoute } from '@tanstack/react-router';

import Register from '../pages/Register';
import { pageTitle } from '../utils/pageTitle';
import { redirectIfSignedIn } from '../utils/session';

export const Route = createFileRoute('/')({
    beforeLoad: redirectIfSignedIn,
    head: () => ({ meta: [{ title: pageTitle('Create your account') }] }),
    component: Register
});
