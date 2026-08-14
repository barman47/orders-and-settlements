import express, { Router } from 'express';
import { Auth } from '@app/controllers/Auth';
import { asyncHandler } from '@app/middleware/errorHandler';
import { AuthMiddleware } from '@app/services/auth-middleware';

const PATH = '/auth';

class AuthRoutes {
    private router: Router;

    constructor() {
        this.router = express.Router();
    }

    public routes(): Router {
        this.router.post(`${PATH}/register`, asyncHandler(Auth.prototype.register));
        this.router.post(`${PATH}/login`, asyncHandler(Auth.prototype.login));
        this.router.post(`${PATH}/logout`, asyncHandler(Auth.prototype.logout));
        this.router.post(`${PATH}/refresh`, asyncHandler(Auth.prototype.refresh));
        this.router.get(`${PATH}/me`, AuthMiddleware.prototype.protect, asyncHandler(Auth.prototype.me));

        return this.router;
    }
}

export const authRoutes: AuthRoutes = new AuthRoutes();
