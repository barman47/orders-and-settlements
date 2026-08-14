import express, { Router } from 'express';
import { Payment } from '@app/controllers/Payment';
import { asyncHandler } from '@app/middleware/errorHandler';
import { AuthMiddleware } from '@app/services/auth-middleware';

const PATH = '/payments';

class PaymentRoutes {
    private router: Router;

    constructor() {
        this.router = express.Router();
    }

    public routes(): Router {
        this.router.post(`${PATH}`, AuthMiddleware.prototype.protect, asyncHandler(Payment.prototype.create));
        this.router.get(`${PATH}/:orderId`, AuthMiddleware.prototype.protect, asyncHandler(Payment.prototype.get));

        return this.router;
    }
}

export const paymentRoutes: PaymentRoutes = new PaymentRoutes();
