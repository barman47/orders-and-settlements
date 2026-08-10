import { Response } from 'express';

import { ApiResponse } from '@app/types';
import { sendServerResponse } from './sendServerResponse';
import { AppError } from './AppError';

export const sendErrorResponse = (err: unknown, res: Response, status: number, msg: string, errors?: object): void => {
    const isAppError = err instanceof AppError;
    const resolvedStatus = isAppError ? err.statusCode : status;
    const resolvedMsg = isAppError ? err.msg : msg;
    const resolvedErrorCode = isAppError ? err.errorCode : undefined;
    const fieldErrors = isAppError && err.errors ? err.errors : errors;

    const shouldReport = !isAppError || (!err.isOperational && err.statusCode >= 500);
    if (shouldReport) {
        console.error(err);
        // send exception to logging and monitoring tool
    }

    const data: ApiResponse = {
        success: false,
        statusCode: resolvedStatus,
        errors: { msg: resolvedMsg },
    };
    if (resolvedErrorCode) {
        data.errorCode = resolvedErrorCode;
    }
    if (fieldErrors && Object.keys(fieldErrors).length) {
        data.errors = { msg: resolvedMsg, ...fieldErrors };
    }
    sendServerResponse(res, data);
};
