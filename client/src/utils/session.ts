import { redirect } from '@tanstack/react-router';
import axios from 'axios';

import { queryClient } from '../queryClient';
import type { ApiErrorBody, ApiResponse, AuthUser } from '../types';

export const sessionQueryKey = ['session'] as const;

export const fetchSession = async (): Promise<AuthUser> => {
    try {
        const { data } = await axios.get<ApiResponse<AuthUser>>('/api/v1/auth/me', { withCredentials: true });

        return data.data as AuthUser;
    } catch (error) {
        if (axios.isAxiosError(error) && error.response) {
            const { msg } = ((error.response.data as ApiResponse<AuthUser> | undefined)?.errors ?? {}) as ApiErrorBody;

            throw new Error(msg ?? 'Could not confirm your session.', { cause: error });
        }

        throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
    }
};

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
