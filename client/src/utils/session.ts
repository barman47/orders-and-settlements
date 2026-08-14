import { redirect } from '@tanstack/react-router';

import { queryClient } from '../queryClient';
import type { AuthUser } from '../types';
import { apiRequest } from './api';

export const sessionQueryKey = ['session'] as const;

export const fetchSession = async (): Promise<AuthUser> =>
    (await apiRequest<AuthUser>({ method: 'get', url: '/auth/me' }, 'Could not confirm your session.')) as AuthUser;

const sessionQuery = { queryKey: sessionQueryKey, queryFn: fetchSession, retry: false };


export const requireSession = async (): Promise<void> => {
    try {
        await queryClient.ensureQueryData(sessionQuery);
    } catch {
        throw redirect({ to: '/login' });
    }
};

export const redirectIfSignedIn = async (): Promise<void> => {
    try {
        await queryClient.ensureQueryData(sessionQuery);
    } catch {
        return;
    }

    throw redirect({ to: '/dashboard' });
};
