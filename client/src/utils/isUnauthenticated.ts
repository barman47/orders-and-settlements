import axios from 'axios';

/**
 * There is no session endpoint to consult, so a rejected read or write is the
 * only signal that the access-token cookie is missing or expired. The original
 * AxiosError travels on the thrown error's `cause`.
 */
export const isUnauthenticated = (error: Error | null): boolean =>
    axios.isAxiosError(error?.cause) && error.cause.response?.status === 401;
