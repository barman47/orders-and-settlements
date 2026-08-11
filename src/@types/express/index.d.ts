import { AuthPayload } from '@app/types';

declare global {
    namespace Express {
        interface Request {
            user?: AuthPayload;
        }
    }
}
