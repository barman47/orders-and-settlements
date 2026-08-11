import express, { Router } from 'express';
import { Auth } from '@app/controllers/Auth';
import { asyncHandler } from '@app/middleware/errorHandler';

const PATH = '/auth';

class AuthRoutes {
    private router: Router;

    constructor() {
        this.router = express.Router();
    }

    public routes(): Router {
        this.router.post(`${PATH}/register`, asyncHandler(Auth.prototype.register));
        this.router.post(`${PATH}/login`, asyncHandler(Auth.prototype.login));

        return this.router;
    }
}

export const authRoutes: AuthRoutes = new AuthRoutes();
