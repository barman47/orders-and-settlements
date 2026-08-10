import { ApiResponse } from '@app/types';
import { Response } from 'express';

export const sendServerResponse = (res: Response, data: ApiResponse): void => {
    const { statusCode, ...rest } = data;

    res.status(statusCode).json({ ...rest });
}