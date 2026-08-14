import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useNavigate, useParams } from '@tanstack/react-router';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import PaymentsIcon from '@mui/icons-material/Payments';
import RefreshIcon from '@mui/icons-material/Refresh';

import DeleteOrderDialog from './DeleteOrderDialog';
import RecordPaymentDialog from './RecordPaymentDialog';
import { OrderStatus, type ApiErrorBody, type ApiResponse, type Order } from '../types';
import { fetchPayments, paymentsQueryKey, totalPaid } from '../utils/fetchPayments';
import { formatDate, formatMoney } from '../utils/format';
import { isUnauthenticated } from '../utils/isUnauthenticated';
import { STATUS_COLOURS, STATUS_LABELS } from '../utils/orderStatus';
import { summariseOrder } from '../utils/orderSummary';

const orderQueryKey = (orderId: string) => ['order', orderId] as const;

const OrderDetail = () => {
    const navigate = useNavigate();
    const { orderId } = useParams({ strict: false }) as { orderId?: string };
    const [paying, setPaying] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const order = useQuery({
        queryKey: orderQueryKey(orderId ?? ''),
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

    const payments = useQuery({
        queryKey: paymentsQueryKey(orderId ?? ''),
        enabled: Boolean(orderId),
        retry: false,
        queryFn: () => fetchPayments(orderId!)
    });

    const unauthenticated = isUnauthenticated(order.error) || isUnauthenticated(payments.error);

    useEffect(() => {
        if (unauthenticated) {
            navigate({ to: '/login' });
        }
    }, [unauthenticated, navigate]);

    const backToOrders = (
        <Button
            component={RouterLink}
            to="/dashboard"
            color="inherit"
            startIcon={<ArrowBackIcon />}
            sx={{ mb: 2, px: 0 }}
        >
            Back to orders
        </Button>
    );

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
                {backToOrders}
                {!unauthenticated && (
                    <Alert
                        severity="error"
                        action={
                            <Button
                                color="inherit"
                                size="small"
                                startIcon={<RefreshIcon />}
                                onClick={() => void order.refetch()}
                            >
                                Retry
                            </Button>
                        }
                    >
                        {order.error.message}
                    </Alert>
                )}
            </Container>
        );
    }

    const summary = payments.data ? summariseOrder({ ...order.data, amountPaid: totalPaid(payments.data) }) : summariseOrder(order.data);

    return (
        <Container maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
            {backToOrders}

            <Box
                sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 2,
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    mb: 3
                }}
            >
                <Stack spacing={1}>
                    <Typography variant="h1" component="h1">
                        {order.data.customer}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Chip
                            size="small"
                            label={STATUS_LABELS[summary.status]}
                            color={STATUS_COLOURS[summary.status]}
                        />
                        <Typography variant="body2" color="text.secondary">
                            Due {formatDate(order.data.dueDate)}
                        </Typography>
                    </Stack>
                </Stack>

                <Stack direction="row" spacing={1}>
                    <Button
                        startIcon={<EditIcon />}
                        onClick={() =>
                            navigate({ to: '/orders/$orderId/edit', params: { orderId: order.data._id } })
                        }
                        disabled={order.data.status === OrderStatus.Paid}
                    >
                        Edit
                    </Button>
                    <Button color="error" startIcon={<DeleteOutlinedIcon />} onClick={() => setDeleting(true)}>
                        Delete
                    </Button>
                    <Button
                        variant="contained"
                        startIcon={<PaymentsIcon />}
                        onClick={() => setPaying(true)}
                        disabled={order.data.status === OrderStatus.Paid}
                    >
                        Record payment
                    </Button>
                </Stack>
            </Box>

            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: 3 }}>
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                        gap: 2
                    }}
                >
                    <Stack spacing={0.5}>
                        <Typography variant="body2" color="text.secondary">
                            Order total
                        </Typography>
                        <Typography variant="h2" sx={{ fontSize: '1.25rem', fontWeight: 600 }}>
                            {formatMoney(order.data.total)}
                        </Typography>
                    </Stack>
                    <Stack spacing={0.5}>
                        <Typography variant="body2" color="text.secondary">
                            Amount paid
                        </Typography>
                        <Typography variant="h2" sx={{ fontSize: '1.25rem', fontWeight: 600 }}>
                            {formatMoney(summary.amountPaid)}
                        </Typography>
                    </Stack>
                    <Stack spacing={0.5}>
                        <Typography variant="body2" color="text.secondary">
                            Amount due
                        </Typography>
                        <Typography variant="h2" sx={{ fontSize: '1.25rem', fontWeight: 600 }}>
                            {formatMoney(summary.amountDue)}
                        </Typography>
                    </Stack>
                </Box>
            </Paper>

            <Typography variant="h2" component="h2" sx={{ fontSize: '1.1rem', fontWeight: 600, mb: 1 }}>
                Line items
            </Typography>
            <TableContainer component={Paper} variant="outlined" sx={{ mb: 3 }}>
                <Table aria-label="Line items">
                    <TableHead>
                        <TableRow>
                            <TableCell>Description</TableCell>
                            <TableCell align="right">Qty</TableCell>
                            <TableCell align="right">Unit price</TableCell>
                            <TableCell align="right">Total</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {order.data.lineItems.map((lineItem) => (
                            <TableRow key={lineItem._id}>
                                <TableCell>{lineItem.description}</TableCell>
                                <TableCell align="right">{lineItem.quantity}</TableCell>
                                <TableCell align="right">{formatMoney(lineItem.unitPrice)}</TableCell>
                                <TableCell align="right">
                                    {formatMoney(lineItem.quantity * lineItem.unitPrice)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                <Divider />
                <Stack spacing={0.5} sx={{ alignItems: 'flex-end', p: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                        Subtotal {formatMoney(order.data.subTotal)}
                    </Typography>
                    <Typography sx={{ fontWeight: 600 }}>Total {formatMoney(order.data.total)}</Typography>
                </Stack>
            </TableContainer>

            <Typography variant="h2" component="h2" sx={{ fontSize: '1.1rem', fontWeight: 600, mb: 1 }}>
                Payment history
            </Typography>

            {payments.isPending && (
                <Stack sx={{ alignItems: 'center', py: 4 }}>
                    <CircularProgress aria-label="Loading payments" size={24} />
                </Stack>
            )}

            {payments.isError && !unauthenticated && (
                <Alert
                    severity="error"
                    action={
                        <Button
                            color="inherit"
                            size="small"
                            startIcon={<RefreshIcon />}
                            onClick={() => void payments.refetch()}
                        >
                            Retry
                        </Button>
                    }
                >
                    {payments.error.message}
                </Alert>
            )}

            {payments.isSuccess && payments.data.length === 0 && (
                <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
                    <Typography color="text.secondary">Nothing has been paid against this order yet.</Typography>
                </Paper>
            )}

            {payments.isSuccess && payments.data.length > 0 && (
                <TableContainer component={Paper} variant="outlined">
                    <Table aria-label="Payment history">
                        <TableHead>
                            <TableRow>
                                <TableCell>Date</TableCell>
                                <TableCell>Note</TableCell>
                                <TableCell align="right">Amount</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {payments.data.map((payment) => (
                                <TableRow key={payment._id}>
                                    <TableCell>{formatDate(payment.date)}</TableCell>
                                    <TableCell>{payment.note || '—'}</TableCell>
                                    <TableCell align="right">{formatMoney(payment.amount)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <Divider />
                    <Stack sx={{ alignItems: 'flex-end', p: 2 }}>
                        <Typography sx={{ fontWeight: 600 }}>
                            Total paid {formatMoney(totalPaid(payments.data))}
                        </Typography>
                    </Stack>
                </TableContainer>
            )}

            <RecordPaymentDialog order={paying ? order.data : null} onClose={() => setPaying(false)} />
            <DeleteOrderDialog order={deleting ? order.data : null} onClose={() => setDeleting(false)} />
        </Container>
    );
};

export default OrderDetail;
