import { AuthPayload, CustomerAuthPayload } from '@/types';
declare global {
    namespace Express {
        interface Request {
            user: AuthPayload;
        }
    }
}