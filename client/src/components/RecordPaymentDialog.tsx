import { useEffect, useState, type ChangeEvent, type SubmitEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import type {
    ApiErrorBody,
    ApiResponse,
    CreatePaymentErrors,
    CreatePaymentPayload,
    CreatePaymentResult,
    Order
} from '../types';
import { formatMoney } from '../utils/format';
import { today } from '../utils/isFutureDate';
import { isUnauthenticated } from '../utils/isUnauthenticated';
import { summariseOrder } from '../utils/orderSummary';
import { toFieldErrors } from '../utils/toFieldErrors';
import { validateCreatePayment } from '../utils/validation/payment';

interface RecordPaymentDialogProps {
    order: Order | null;
    onClose: () => void;
}

const RecordPaymentDialog = ({ order, onClose }: RecordPaymentDialogProps) => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [amount, setAmount] = useState('');
    const [date, setDate] = useState('');
    const [note, setNote] = useState('');
    const [errors, setErrors] = useState<CreatePaymentErrors>({});

    const record = useMutation({
        mutationFn: async (payload: CreatePaymentPayload): Promise<CreatePaymentResult> => {
            try {
                const { data } = await axios.post<ApiResponse<CreatePaymentResult>>('/api/v1/payments', payload, {
                    withCredentials: true
                });

                return data.data as CreatePaymentResult;
            } catch (error) {
                if (axios.isAxiosError(error) && error.response) {
                    const body = error.response.data as ApiResponse<CreatePaymentResult> | undefined;
                    const { msg, ...fieldErrors } = (body?.errors ?? {}) as ApiErrorBody;

                    // An over-payment comes back as a 409 whose `amount` names
                    // the most that would be accepted — worth putting on the
                    // field rather than burying in the banner.
                    setErrors((current) => ({ ...current, ...toFieldErrors<CreatePaymentErrors>(fieldErrors) }));

                    throw new Error(msg ?? 'Could not record the payment. Please try again.', { cause: error });
                }

                throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
            }
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['orders'] });
            onClose();
        }
    });

    const unauthenticated = isUnauthenticated(record.error);

    useEffect(() => {
        if (unauthenticated) {
            navigate({ to: '/login' });
        }
    }, [unauthenticated, navigate]);

    if (!order) {
        return null;
    }

    const summary = summariseOrder(order);

    const handleAmountChange = (event: ChangeEvent<HTMLInputElement>) => {
        setAmount(event.target.value);
        setErrors((current) => ({ ...current, amount: undefined }));

        if (!record.isIdle) {
            record.reset();
        }
    };

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();

        const payload: CreatePaymentPayload = {
            orderId: order._id,
            amount: Number(amount),
            // Left out entirely when blank, so the API applies its own default
            // rather than being handed an empty value to interpret.
            date: date || undefined,
            note: note.trim() || undefined
        };

        const { errors: validationErrors, isValid } = validateCreatePayment(payload);
        setErrors(validationErrors);

        if (!isValid) {
            return;
        }

        record.mutate(payload);
    };

    return (
        <Dialog open onClose={record.isPending ? undefined : onClose} fullWidth maxWidth="xs">
            <DialogTitle>Record a payment</DialogTitle>

            <Box component="form" onSubmit={handleSubmit} noValidate>
                <DialogContent>
                    <Stack spacing={0.5} sx={{ mb: 2 }}>
                        <Typography variant="body2" color="text.secondary">
                            {order.customer}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Order total {formatMoney(order.total)} · Amount due {formatMoney(summary.amountDue)}
                        </Typography>
                    </Stack>

                    {record.isError && !unauthenticated && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {record.error.message}
                        </Alert>
                    )}

                    <Stack spacing={2.5}>
                        <TextField
                            label="Amount"
                            name="amount"
                            type="number"
                            autoFocus
                            value={amount}
                            onChange={handleAmountChange}
                            error={Boolean(errors.amount)}
                            helperText={errors.amount || ' '}
                            disabled={record.isPending}
                            slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
                        />

                        <TextField
                            label="Date (optional)"
                            name="date"
                            type="date"
                            value={date}
                            onChange={(event) => {
                                setDate(event.target.value);
                                setErrors((current) => ({ ...current, date: undefined }));
                            }}
                            error={Boolean(errors.date)}
                            helperText={errors.date || 'Leave blank to record it as today'}
                            disabled={record.isPending}
                            slotProps={{
                                inputLabel: { shrink: true },
                                // A payment cannot have happened yet; the
                                // validators enforce it, this just stops the
                                // picker offering the option.
                                htmlInput: { max: today() }
                            }}
                        />

                        <TextField
                            label="Note (optional)"
                            name="note"
                            multiline
                            minRows={2}
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            disabled={record.isPending}
                        />
                    </Stack>
                </DialogContent>

                <DialogActions sx={{ px: 3, pb: 3 }}>
                    <Button onClick={onClose} color="inherit" disabled={record.isPending}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="contained"
                        disabled={record.isPending}
                        startIcon={record.isPending ? <CircularProgress size={16} color="inherit" /> : null}
                    >
                        {record.isPending ? 'Recording…' : 'Record payment'}
                    </Button>
                </DialogActions>
            </Box>
        </Dialog>
    );
};

export default RecordPaymentDialog;
