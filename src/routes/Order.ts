import express, { Router } from 'express';
import { Order } from '@app/controllers/Order';
import { asyncHandler } from '@app/middleware/errorHandler';
import { AuthMiddleware } from '@app/services/auth-middleware';

const PATH = '/orders';

class OrderRoutes {
    private router: Router;

    constructor() {
        this.router = express.Router();
    }

    public routes(): Router {
        this.router.post(`${PATH}`, AuthMiddleware.prototype.protect, asyncHandler(Order.prototype.create));
        this.router.get(`${PATH}`, AuthMiddleware.prototype.protect, asyncHandler(Order.prototype.getOrders));
        this.router.get(`${PATH}/export`, AuthMiddleware.prototype.protect, asyncHandler(Order.prototype.exportOrders));
        this.router.get(`${PATH}/:id`, AuthMiddleware.prototype.protect, asyncHandler(Order.prototype.getOrder));
        this.router.patch(`${PATH}/:id`, AuthMiddleware.prototype.protect, asyncHandler(Order.prototype.updateOrder));
        this.router.delete(`${PATH}/:id`, AuthMiddleware.prototype.protect, asyncHandler(Order.prototype.deleteOrder));

        return this.router;
    }
}

export const orderRoutes: OrderRoutes = new OrderRoutes();
