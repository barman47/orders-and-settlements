import { createFileRoute } from '@tanstack/react-router';

import { redirectIfSignedIn } from '../utils/session';

import LoginPage from '../pages/Login';

export const Route = createFileRoute('/login')({ beforeLoad: redirectIfSignedIn, component: LoginPage });
