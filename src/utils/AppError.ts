/**
 * Base class for all application errors that carry an HTTP status code.
 *
 * Throw an `AppError` (or one of its subclasses) from anywhere in the service
 * layer and the central sink (`sendErrorResponse`) or the global error
 * middleware will translate it into the correct HTTP response — no need to pass
 * a status code down through controllers.
 *
 * `isOperational` distinguishes expected, client-facing failures (bad input,
 * missing resource, conflict) from unexpected programmer/infrastructure faults.
 * Operational errors are not reported to an logging or monitoring tool.
 */
export class AppError extends Error {
    public readonly statusCode: number;
    public readonly msg: string;
    public readonly errorCode?: string;
    public readonly errors?: object;
    public readonly isOperational: boolean;

    constructor(msg: string, statusCode: number, options?: { errorCode?: string; errors?: object; isOperational?: boolean }) {
        super(msg);
        this.name = this.constructor.name;
        this.statusCode = statusCode;
        this.msg = msg;
        this.errorCode = options?.errorCode;
        this.errors = options?.errors;
        this.isOperational = options?.isOperational ?? true;

        // Restore prototype chain (needed when targeting ES5/ES2015 with TS).
        Object.setPrototypeOf(this, new.target.prototype);
        Error.captureStackTrace?.(this, this.constructor);
    }
}


export class BadRequestError extends AppError {
    constructor(msg = 'Bad request', options?: { errorCode?: string; errors?: object }) {
        super(msg, 400, options);
    }
}

export class ValidationError extends AppError {
    constructor(msg = 'Validation failed', options?: { errorCode?: string; errors?: object; }) {
        super(msg, 400, options);
    }
}

export class UnauthorizedError extends AppError {
    constructor(msg = 'Unauthorized', options?: { errorCode?: string; errors?: object }) {
        super(msg, 401, options);
    }
}

export class ForbiddenError extends AppError {
    constructor(msg = 'Forbidden', options?: { errorCode?: string; errors?: object }) {
        super(msg, 403, options);
    }
}

export class NotFoundError extends AppError {
    constructor(msg = 'Resource not found', options?: { errorCode?: string; errors?: object }) {
        super(msg, 404, options);
    }
}

export class ConflictError extends AppError {
    constructor(msg = 'Conflict', options?: { errorCode?: string; errors?: object }) {
        super(msg, 409, options);
    }
}

export class TooManyRequestsError extends AppError {
    constructor(msg = 'Too many requests', options?: { errorCode?: string; errors?: object }) {
        super(msg, 429, options);
    }
}

export class InternalServerError extends AppError {
    constructor(msg = 'Internal server error', options?: { errorCode?: string; errors?: object }) {
        super(msg, 500, { ...options, isOperational: false });
    }
}
