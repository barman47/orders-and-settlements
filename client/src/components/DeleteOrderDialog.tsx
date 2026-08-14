import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

import type { ApiErrorBody, ApiResponse, Order } from '../types';
import { paymentsQueryKey } from '../utils/fetchPayments';
import { isUnauthenticated } from '../utils/isUnauthenticated';

interface DeleteOrderDialogProps {
    order: Order | null;
    onClose: () => void;
}

const DeleteOrderDialog = ({ order, onClose }: DeleteOrderDialogProps) => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const remove = useMutation({
        mutationFn: async (orderId: string): Promise<void> => {
            try {
                await axios.delete<ApiResponse<never>>(`/api/v1/orders/${orderId}`, { withCredentials: true });
            } catch (error) {
                if (axios.isAxiosError(error) && error.response) {
                    const { msg } = ((error.response.data as ApiResponse<never> | undefined)?.errors ??
                        {}) as ApiErrorBody;

                    throw new Error(msg ?? 'Could not delete the order. Please try again.', { cause: error });
                }

                throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
            }
        },
        onSuccess: (_result, orderId) => {
            void queryClient.invalidateQueries({ queryKey: ['orders'] });
            queryClient.removeQueries({ queryKey: ['order', orderId] });
            queryClient.removeQueries({ queryKey: paymentsQueryKey(orderId) });
            navigate({ to: '/dashboard' });
        }
    });

    const unauthenticated = isUnauthenticated(remove.error);

    useEffect(() => {
        if (unauthenticated) {
            navigate({ to: '/login' });
        }
    }, [unauthenticated, navigate]);

    if (!order) {
        return null;
    }

    return (
        <Dialog open onClose={remove.isPending ? undefined : onClose} fullWidth maxWidth="xs">
            <DialogTitle>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <WarningAmberIcon color="error" />
                    <span>Delete this order?</span>
                </Stack>
            </DialogTitle>

            <DialogContent>
                {remove.isError && !unauthenticated && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                        {remove.error.message}
                    </Alert>
                )}

                <DialogContentText>
                    {order.customer} and everything recorded against it will be removed, including its payment
                    history. This cannot be undone.
                </DialogContentText>
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 3 }}>
                <Button onClick={onClose} color="inherit" disabled={remove.isPending}>
                    Cancel
                </Button>
                <Button
                    color="error"
                    variant="contained"
                    onClick={() => remove.mutate(order._id)}
                    disabled={remove.isPending}
                    startIcon={remove.isPending ? <CircularProgress size={16} color="inherit" /> : <DeleteOutlinedIcon />}
                >
                    {remove.isPending ? 'Deleting…' : 'Delete order'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default DeleteOrderDialog;
