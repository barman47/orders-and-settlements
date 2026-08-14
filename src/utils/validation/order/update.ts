import isEmpty from '@app/utils/isEmpty';
import { ErrorObject, Order, UpdateOrderPayload } from '@app/types';
import { validateCreateOrder } from './create';

// Fields the client may not send: assigned from the JWT, recomputed by the
// schema, or owned by a later status transition. Every `Order` key that is not
// in `UpdateOrderPayload` must be listed, so a field added to `Order` will not
// compile until it has been classified one way or the other.
const SERVER_OWNED: Record<Exclude<keyof Order, keyof UpdateOrderPayload>, true> = {
    _id: true,
    status: true,
    subTotal: true,
    total: true,
    user: true,
    createdAt: true
};

const SERVER_OWNED_FIELDS = Object.keys(SERVER_OWNED) as (keyof Order)[];

export type UpdateOrderErrors = Partial<Record<keyof Order, unknown>>;

export const validateUpdateOrder = (data: UpdateOrderPayload): ErrorObject<UpdateOrderErrors> => {
    const { errors } = validateCreateOrder(data);
    const updateErrors: UpdateOrderErrors = { ...errors };

    if (typeof data === 'object' && data !== null) {
        SERVER_OWNED_FIELDS
            .filter((field) => field in data)
            .forEach((field) => {
                updateErrors[field] = `Order ${field} cannot be updated`;
            });
    }

    return {
        errors: updateErrors,
        isValid: isEmpty(updateErrors)
    };
};
