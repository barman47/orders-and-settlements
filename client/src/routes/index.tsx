import { createFileRoute } from '@tanstack/react-router';

import { redirectIfSignedIn } from '../utils/session';

import Register from '../pages/Register';

export const Route = createFileRoute('/')({ beforeLoad: redirectIfSignedIn, component: Register });
