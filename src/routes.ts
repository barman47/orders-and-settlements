import { Application } from 'express';

import { authRoutes } from './routes/Auth';
import { orderRoutes } from './routes/Order';

const BASE_PATH = '/api/v1';

export const appRoutes = (app: Application): void => {
    app.use(BASE_PATH, authRoutes.routes());
    app.use(BASE_PATH, orderRoutes.routes());
};