import express, { Application } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { existsSync } from 'fs';
import http from 'http';
import hpp from 'hpp';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';


import { appRoutes, BASE_PATH } from '@app/routes';
import { globalErrorHandler, notFoundHandler } from '@app/middleware/errorHandler';
import { config } from './config';
import { connectDB } from './db';
import { logger } from './utils/logger';

const CLIENT_BUILD_DIR = 'client/dist';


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
        app.set('trust proxy', 1);
        app.use(hpp());
        app.use(helmet({
            contentSecurityPolicy: {
                directives: {
                    ...helmet.contentSecurityPolicy.getDefaultDirectives(),
                    // Emotion — MUI's styling engine — inserts style elements at
                    // runtime, and the fonts are Google's. Helmet's default of
                    // 'self' alone would serve the app unstyled.
                    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
                    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
                    'img-src': ["'self'", 'data:']
                }
            }
        }));
        app.use(cors({
            origin: config.CLIENT_URL || false,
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
        this.clientMiddleware(app);
        app.use(notFoundHandler);
    }

    private clientMiddleware(app: Application): void {
        const clientBuild = path.resolve(process.cwd(), CLIENT_BUILD_DIR);

        if (config.NODE_ENV === 'test' || !existsSync(path.join(clientBuild, 'index.html'))) {
            return;
        }

        // Asset filenames carry a content hash, so a stale one is never asked
        // for by name and the response can be cached indefinitely.
        app.use('/assets', express.static(path.join(clientBuild, 'assets'), {
            immutable: true,
            maxAge: '1y'
        }));

        // index: false so that '/' falls through to the handler below rather
        // than being answered here with a cacheable index.html.
        app.use(express.static(clientBuild, { index: false }));

        app.use((req, res, next) => {
            if (req.method !== 'GET' || req.path.startsWith(`${BASE_PATH}/`)) {
                return next();
            }

            res.sendFile(path.join(clientBuild, 'index.html'), (error) => error && next(error));
        });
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