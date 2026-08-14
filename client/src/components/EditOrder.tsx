import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useNavigate, useParams } from '@tanstack/react-router';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

import OrderForm from './OrderForm';
import { OrderStatus, type ApiErrorBody, type ApiResponse, type Order } from '../types';
import { isUnauthenticated } from '../utils/isUnauthenticated';

const EditOrder = () => {
    const navigate = useNavigate();
    const { orderId } = useParams({ strict: false }) as { orderId?: string };

    const order = useQuery({
        // Shares the detail page's cache entry, so arriving from there is instant.
        queryKey: ['order', orderId ?? ''],
        enabled: Boolean(orderId),
        retry: false,
        queryFn: async (): Promise<Order> => {
            try {
                const { data } = await axios.get<ApiResponse<Order>>(`/api/v1/orders/${orderId}`, {
                    withCredentials: true
                });

                return data.data as Order;
            } catch (error) {
                if (axios.isAxiosError(error) && error.response) {
                    const { msg } = ((error.response.data as ApiResponse<Order> | undefined)?.errors ??
                        {}) as ApiErrorBody;

                    throw new Error(msg ?? 'Could not load the order. Please try again.', { cause: error });
                }

                throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
            }
        }
    });

    const unauthenticated = isUnauthenticated(order.error);

    useEffect(() => {
        if (unauthenticated) {
            navigate({ to: '/login' });
        }
    }, [unauthenticated, navigate]);

    if (order.isPending) {
        return (
            <Container maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
                <Stack sx={{ alignItems: 'center', py: 6 }}>
                    <CircularProgress aria-label="Loading order" />
                </Stack>
            </Container>
        );
    }

    if (order.isError) {
        return (
            <Container maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
                <Button
                    component={RouterLink}
                    to="/dashboard"
                    color="inherit"
                    startIcon={<ArrowBackIcon />}
                    sx={{ mb: 2, px: 0 }}
                >
                    Back to orders
                </Button>
                {!unauthenticated && <Alert severity="error">{order.error.message}</Alert>}
            </Container>
        );
    }

    if (order.data.status === OrderStatus.Paid) {
        return (
            <Container maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
                <Button
                    onClick={() => navigate({ to: '/orders/$orderId', params: { orderId: order.data._id } })}
                    color="inherit"
                    startIcon={<ArrowBackIcon />}
                    sx={{ mb: 2, px: 0 }}
                >
                    Back to the order
                </Button>
                <Alert severity="info">
                    This order has been paid in full, so it can no longer be edited.
                </Alert>
            </Container>
        );
    }

    return <OrderForm order={order.data} />;
};

export default EditOrder;
