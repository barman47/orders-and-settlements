import { useEffect, useMemo, useState, type ChangeEvent, type SubmitEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink, useNavigate } from '@tanstack/react-router';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import SaveIcon from '@mui/icons-material/Save';

import type { ApiErrorBody, ApiResponse, CreateOrderErrors, CreateOrderPayload, Order } from '../types';
import { formatMoney } from '../utils/format';
import { isUnauthenticated } from '../utils/isUnauthenticated';
import { getTotals } from '../utils/orderTotals';
import { validateCreateOrder } from '../utils/validation/order';

/** Inputs hold strings; a half-typed number is not a number yet. */
interface LineItemInput {
    description: string;
    quantity: string;
    unitPrice: string;
}

interface OrderFormState {
    customer: string;
    dueDate: string;
    lineItems: LineItemInput[];
}

const EMPTY_LINE_ITEM: LineItemInput = { description: '', quantity: '1', unitPrice: '' };

const EMPTY_FORM: OrderFormState = { customer: '', dueDate: '', lineItems: [EMPTY_LINE_ITEM] };

const toFormState = (order: Order): OrderFormState => ({
    customer: order.customer,
    // A date input wants yyyy-mm-dd; the API sends a full ISO timestamp.
    dueDate: order.dueDate.slice(0, 10),
    lineItems: order.lineItems.map((lineItem) => ({
        description: lineItem.description,
        quantity: String(lineItem.quantity),
        unitPrice: String(lineItem.unitPrice)
    }))
});

const toPayload = (form: OrderFormState): CreateOrderPayload => ({
    customer: form.customer,
    dueDate: form.dueDate,
    lineItems: form.lineItems.map((lineItem) => ({
        description: lineItem.description,
        // An empty box reads as 0, which the validator reports as "required" —
        // the same answer the API gives for a missing value.
        quantity: Number(lineItem.quantity),
        unitPrice: Number(lineItem.unitPrice)
    }))
});

const asString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/**
 * Order failures nest: `errors.lineItems` is one entry per row, so it cannot go
 * through the flat string-only mapping the auth forms use. The whole AxiosError
 * rides on `cause`, so the body is read back off it here.
 */
const toOrderFieldErrors = (cause: unknown): CreateOrderErrors => {
    if (!axios.isAxiosError(cause)) {
        return {};
    }

    const body = cause.response?.data as ApiResponse<Order> | undefined;
    const source = (body?.errors ?? {}) as Record<string, unknown>;
    const errors: CreateOrderErrors = { customer: asString(source.customer), dueDate: asString(source.dueDate) };

    if (Array.isArray(source.lineItems)) {
        errors.lineItems = source.lineItems.map((entry) => {
            const row = (entry ?? {}) as Record<string, unknown>;

            return {
                description: asString(row.description),
                quantity: asString(row.quantity),
                unitPrice: asString(row.unitPrice)
            };
        });
    }

    return errors;
};

const submitLabel = ({ isEditing, isSubmitting }: { isEditing: boolean; isSubmitting: boolean }): string => {
    if (isSubmitting) {
        return isEditing ? 'Saving…' : 'Creating…';
    }

    return isEditing ? 'Save changes' : 'Create order';
};

interface OrderFormProps {
    /** Absent creates; present edits that order. */
    order?: Order;
}

const OrderForm = ({ order }: OrderFormProps) => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<OrderFormState>(() => (order ? toFormState(order) : EMPTY_FORM));
    const [errors, setErrors] = useState<CreateOrderErrors>({});

    const payload = useMemo(() => toPayload(form), [form]);
    const { subTotal, total } = getTotals(payload.lineItems);

    const create = useMutation({
        mutationFn: async (data: CreateOrderPayload): Promise<Order> => {
            try {
                // Same payload either way: the API recomputes the totals and
                // rejects any server-owned field, so only these three travel.
                const { data: body } = order
                    ? await axios.patch<ApiResponse<Order>>(`/api/v1/orders/${order._id}`, data, {
                          withCredentials: true
                      })
                    : await axios.post<ApiResponse<Order>>('/api/v1/orders', data, { withCredentials: true });

                return body.data as Order;
            } catch (error) {
                if (axios.isAxiosError(error) && error.response) {
                    const body = error.response.data as ApiResponse<Order> | undefined;
                    const { msg } = (body?.errors ?? {}) as ApiErrorBody;

                    throw new Error(
                        msg ?? `Could not ${order ? 'save' : 'create'} the order. Please try again.`,
                        { cause: error }
                    );
                }

                throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
            }
        },
        onSuccess: () => {
            // The dashboard list is now stale.
            void queryClient.invalidateQueries({ queryKey: ['orders'] });

            if (order) {
                void queryClient.invalidateQueries({ queryKey: ['order', order._id] });
                navigate({ to: '/orders/$orderId', params: { orderId: order._id } });

                return;
            }

            navigate({ to: '/dashboard' });
        },
        onError: (error: Error) => {
            setErrors((current) => ({ ...current, ...toOrderFieldErrors(error.cause) }));
        }
    });

    const unauthenticated = isUnauthenticated(create.error);

    useEffect(() => {
        if (unauthenticated) {
            navigate({ to: '/login' });
        }
    }, [unauthenticated, navigate]);

    const clearFailure = () => {
        if (!create.isIdle) {
            create.reset();
        }
    };

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        const { name, value } = event.target;

        setForm((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: '' }));
        clearFailure();
    };

    const handleLineItemChange = (index: number, event: ChangeEvent<HTMLInputElement>) => {
        const { name, value } = event.target;

        setForm((current) => ({
            ...current,
            lineItems: current.lineItems.map((lineItem, position) =>
                position === index ? { ...lineItem, [name]: value } : lineItem
            )
        }));
        setErrors((current) => ({
            ...current,
            lineItems: current.lineItems?.map((rowErrors, position) =>
                position === index ? { ...rowErrors, [name]: undefined } : rowErrors
            )
        }));
        clearFailure();
    };

    const addLineItem = () => {
        setForm((current) => ({ ...current, lineItems: [...current.lineItems, { ...EMPTY_LINE_ITEM }] }));
        clearFailure();
    };

    const removeLineItem = (index: number) => {
        setForm((current) => ({
            ...current,
            lineItems: current.lineItems.filter((_lineItem, position) => position !== index)
        }));
        setErrors((current) => ({
            ...current,
            lineItems: current.lineItems?.filter((_rowErrors, position) => position !== index)
        }));
        clearFailure();
    };

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();

        const { errors: validationErrors, isValid } = validateCreateOrder(payload);
        setErrors(validationErrors);

        if (!isValid) {
            return;
        }

        create.mutate(payload);
    };

    return (
        <Container maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
            <Stack spacing={1} sx={{ mb: 3 }}>
                <Typography variant="h1" component="h1">
                    {order ? 'Edit order' : 'New order'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Totals are worked out from the line items; the server recomputes them on save.
                </Typography>
            </Stack>

            {create.isError && !unauthenticated && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {create.error.message}
                </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit} noValidate>
                <Card variant="outlined" sx={{ mb: 3 }}>
                    <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
                        <Stack spacing={2.5}>
                            <TextField
                                label="Customer"
                                name="customer"
                                value={form.customer}
                                onChange={handleChange}
                                error={Boolean(errors.customer)}
                                helperText={errors.customer || ' '}
                                disabled={create.isPending}
                            />

                            <TextField
                                label="Due date"
                                name="dueDate"
                                type="date"
                                value={form.dueDate}
                                onChange={handleChange}
                                error={Boolean(errors.dueDate)}
                                helperText={errors.dueDate || ' '}
                                disabled={create.isPending}
                                slotProps={{ inputLabel: { shrink: true } }}
                            />
                        </Stack>
                    </CardContent>
                </Card>

                <Card variant="outlined" sx={{ mb: 3 }}>
                    <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
                        <Typography variant="h2" component="h2" sx={{ fontSize: '1.1rem', fontWeight: 600, mb: 2 }}>
                            Line items
                        </Typography>

                        <Stack spacing={2}>
                            {form.lineItems.map((lineItem, index) => {
                                const rowErrors = errors.lineItems?.[index] ?? {};
                                const lineTotal = Number(lineItem.quantity) * Number(lineItem.unitPrice);

                                return (
                                    <Box
                                        key={index}
                                        sx={{
                                            display: 'grid',
                                            gridTemplateColumns: {
                                                xs: '1fr',
                                                sm: 'minmax(0, 1fr) 96px 128px 110px 96px'
                                            },
                                            gap: 2,
                                            alignItems: 'start'
                                        }}
                                    >
                                        <TextField
                                            label="Description"
                                            name="description"
                                            value={lineItem.description}
                                            onChange={(event) =>
                                                handleLineItemChange(index, event as ChangeEvent<HTMLInputElement>)
                                            }
                                            error={Boolean(rowErrors.description)}
                                            helperText={rowErrors.description || ' '}
                                            disabled={create.isPending}
                                        />

                                        <TextField
                                            label="Qty"
                                            name="quantity"
                                            type="number"
                                            value={lineItem.quantity}
                                            onChange={(event) =>
                                                handleLineItemChange(index, event as ChangeEvent<HTMLInputElement>)
                                            }
                                            error={Boolean(rowErrors.quantity)}
                                            helperText={rowErrors.quantity || ' '}
                                            disabled={create.isPending}
                                            slotProps={{ htmlInput: { min: 1, step: 1 } }}
                                        />

                                        <TextField
                                            label="Unit price"
                                            name="unitPrice"
                                            type="number"
                                            value={lineItem.unitPrice}
                                            onChange={(event) =>
                                                handleLineItemChange(index, event as ChangeEvent<HTMLInputElement>)
                                            }
                                            error={Boolean(rowErrors.unitPrice)}
                                            helperText={rowErrors.unitPrice || ' '}
                                            disabled={create.isPending}
                                            slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
                                        />

                                        <Typography
                                            variant="body2"
                                            sx={{ textAlign: { sm: 'right' }, pt: { sm: 2 } }}
                                            aria-label={`Line ${index + 1} total`}
                                        >
                                            {formatMoney(Number.isFinite(lineTotal) ? lineTotal : null)}
                                        </Typography>

                                        <IconButton
                                            color="default"
                                            onClick={() => removeLineItem(index)}
                                            disabled={form.lineItems.length === 1 || create.isPending}
                                            sx={{ justifySelf: { sm: 'end' }, mt: { sm: 1 } }}
                                            aria-label={`Remove line ${index + 1}`}
                                        >
                                            <DeleteOutlinedIcon />
                                        </IconButton>
                                    </Box>
                                );
                            })}
                        </Stack>

                        <Button
                            onClick={addLineItem}
                            disabled={create.isPending}
                            startIcon={<AddIcon />}
                            sx={{ mt: 1 }}
                        >
                            Add line item
                        </Button>

                        <Divider sx={{ my: 2 }} />

                        <Stack spacing={1} sx={{ alignItems: 'flex-end' }}>
                            <Typography variant="body2" color="text.secondary">
                                Subtotal {formatMoney(Number.isFinite(subTotal) ? subTotal : null)}
                            </Typography>
                            <Typography variant="h2" component="p" sx={{ fontSize: '1.25rem', fontWeight: 600 }}>
                                Total {formatMoney(Number.isFinite(total) ? total : null)}
                            </Typography>
                        </Stack>
                    </CardContent>
                </Card>

                <Stack direction="row" spacing={2} sx={{ justifyContent: 'flex-end' }}>
                    {order ? (
                        <Button
                            onClick={() => navigate({ to: '/orders/$orderId', params: { orderId: order._id } })}
                            color="inherit"
                            disabled={create.isPending}
                        >
                            Cancel
                        </Button>
                    ) : (
                        <Button component={RouterLink} to="/dashboard" color="inherit" disabled={create.isPending}>
                            Cancel
                        </Button>
                    )}
                    <Button
                        type="submit"
                        variant="contained"
                        size="large"
                        disabled={create.isPending}
                        startIcon={create.isPending ? <CircularProgress size={16} color="inherit" /> : order ? <SaveIcon /> : <AddIcon />}
                    >
                        {submitLabel({ isEditing: Boolean(order), isSubmitting: create.isPending })}
                    </Button>
                </Stack>
            </Box>
        </Container>
    );
};

export default OrderForm;
