import express, { Application } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import http from 'http';
import hpp from 'hpp';
import helmet from 'helmet';
import morgan from 'morgan';


import { appRoutes } from '@app/routes';
import { globalErrorHandler, notFoundHandler } from '@app/middleware/errorHandler';
import { config } from './config';
import { connectDB } from './db';
import { logger } from './utils/logger';


export class AppServer {
    private app: Application;

    constructor(app: Application) {
        this.app = app;
    }
    
    public build(): Application {
        this.securityMiddleware(this.app);
        this.standardMiddleware(this.app);
        this.routesMiddleware(this.app);
        this.app.use(globalErrorHandler);
        return this.app;
    }

    public async start(): Promise<void> {
        await connectDB();
        this.startServer(this.build());
    }

    private securityMiddleware(app: Application): void {
        // app.set('trust proxy', 1);
        // app.use(cookieSession({
        //     name: 'session',
        //     keys: [`${config.SECRET_KEY_ONE}`, `${config.SECRET_KEY_TWO}`],
        //     maxAge: 24 * 7 * 3600000,
        //     secure: config.NODE_ENV !== 'development'
        //     // sameSite: none
        // }));
        app.use(hpp());
        app.use(helmet());
        app.use(cors({
            origin: config.CLIENT_URL,
            credentials: true,
            methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
        }));
    }

    private standardMiddleware(app: Application): void {
        if (config.NODE_ENV !== 'test') {
            app.use(morgan('dev'));
        }
        app.use(express.json());
        app.use(cookieParser());
    }

    private routesMiddleware(app: Application): void {
        appRoutes(app);
        app.use(notFoundHandler);
    }


    private startServer(app: Application): void {
        try {
            const httpServer: http.Server = new http.Server(app);
            this.startHttpServer(httpServer);
        } catch (err) {
            console.error(err);
        }
    }

    private startHttpServer(httpServer: http.Server): void {
        try {
            logger.log(`Server has started with process id ${process.pid}`);
            httpServer.listen(config.PORT, () => {
                console.log(`Server running on port ${config.PORT}`);
            });
        } catch (err) {
            console.error(err);
        }
    }
}