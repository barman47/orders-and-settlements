import express, { Router } from 'express';
import { Order } from '@app/controllers/Order';
import { asyncHandler } from '@app/middleware/errorHandler';
import { AuthMiddleware } from '@app/services/auth-middleware';

class OrderRoutes {
    private router: Router;

    constructor() {
        this.router = express.Router();
    }

    public routes(): Router {
        this.router.post('/orders', AuthMiddleware.prototype.protect, asyncHandler(Order.prototype.create));
        this.router.get('/orders', asyncHandler(Order.prototype.getOrders));
        this.router.get('/orders/:id', asyncHandler(Order.prototype.getOrder));
        this.router.patch('/orders/:id', asyncHandler(Order.prototype.updateOrder));
        this.router.delete('/orders/:id', asyncHandler(Order.prototype.deleteOrder));

        return this.router;
    }
}

export const orderRoutes: OrderRoutes = new OrderRoutes();
