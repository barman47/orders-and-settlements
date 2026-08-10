import {
    ErrorPayload,
    InfoMessage,
    LogPayload,
    WarnMessage,
    WarnPayload
} from '@app/types/logger';

const debug = (message: string, payload?: LogPayload) => {
    console.debug(message, payload);
};

const log = (message: InfoMessage, payload?: LogPayload) => {
    if (process.env.NODE_ENV === 'development') {
        console.log(message, payload);
    } else {
        console.log(message, payload);
    }
};

const error = (message: string, payload?: ErrorPayload) => {
    if (process.env.NODE_ENV === 'development') {
        console.error(message, payload);
    } else {
        console.error(message, payload);
    }
};

const warn = (message: WarnMessage, payload?: WarnPayload) => {
    console.warn(message, payload);
};

export const logger = {
    debug,
    log,
    error,
    warn
};