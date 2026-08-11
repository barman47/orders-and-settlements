import express, { Router } from 'express';
import { Auth } from '@app/controllers/Auth';
import { asyncHandler } from '@app/middleware/errorHandler';

class AuthRoutes {
    private router: Router;

    constructor() {
        this.router = express.Router();
    }

    public routes(): Router {
        this.router.post('/auth/register', asyncHandler(Auth.prototype.register));
        this.router.post('/auth/login', asyncHandler(Auth.prototype.login));

        return this.router;
    }
}

export const authRoutes: AuthRoutes = new AuthRoutes();
