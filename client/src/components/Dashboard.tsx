import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useNavigate, useSearch } from '@tanstack/react-router';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import PaymentsIcon from '@mui/icons-material/Payments';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import RefreshIcon from '@mui/icons-material/Refresh';

import ExportOrdersDialog from './ExportOrdersDialog';
import RecordPaymentDialog from './RecordPaymentDialog';
import { OrderStatus, type ApiErrorBody, type ApiResponse, type Order } from '../types';
import { fetchPayments, paymentsQueryKey, totalPaid } from '../utils/fetchPayments';
import { formatDate, formatMoney } from '../utils/format';
import { isUnauthenticated } from '../utils/isUnauthenticated';
import { STATUS_COLOURS, STATUS_LABELS } from '../utils/orderStatus';
import { summariseOrder } from '../utils/orderSummary';

type StatusFilter = OrderStatus | 'all';

const FILTERS: StatusFilter[] = ['all', OrderStatus.Pending, OrderStatus.PartiallyPaid, OrderStatus.Paid, OrderStatus.Overdue];


const Dashboard = () => {
    const navigate = useNavigate();
    const { status: filterFromUrl } = useSearch({ strict: false }) as { status?: OrderStatus };
    const filter: StatusFilter = filterFromUrl ?? 'all';
    const [payingOrder, setPayingOrder] = useState<Order | null>(null);
    const [exporting, setExporting] = useState(false);

    const orders = useQuery({
        queryKey: ['orders', filter],
        retry: false,
        queryFn: async (): Promise<Order[]> => {
            try {
                // The access token is an httpOnly cookie, so the request has to carry it.
                const { data } = await axios.get<ApiResponse<Order[]>>('/api/v1/orders', {
                    withCredentials: true,
                    params: filter === 'all' ? undefined : { status: filter }
                });

                return data.data ?? [];
            } catch (error) {
                if (axios.isAxiosError(error) && error.response) {
                    const { msg } = ((error.response.data as ApiResponse<Order[]> | undefined)?.errors ??
                        {}) as ApiErrorBody;

                    throw new Error(msg ?? 'Could not load your orders. Please try again.', { cause: error });
                }

                throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
            }
        }
    });

    const unauthenticated = isUnauthenticated(orders.error);

    useEffect(() => {
        if (unauthenticated) {
            navigate({ to: '/login' });
        }
    }, [unauthenticated, navigate]);

    // One request per order: the API exposes payments only per order, with no
    // aggregate on the list endpoint. Fine at this size; an `amountPaid` on
    // GET /orders would collapse it back to a single round trip.
    const paymentQueries = useQueries({
        queries: (orders.data ?? []).map((order) => ({
            queryKey: paymentsQueryKey(order._id),
            queryFn: () => fetchPayments(order._id),
            retry: false
        }))
    });

    const rows = useMemo(() => {
        const summarised = (orders.data ?? []).map((order, index) => {
            const payments = paymentQueries[index]?.data;
            // Until the payments land, fall back to what the status alone
            // implies rather than flashing a wrong number.
            const amountPaid = payments ? totalPaid(payments) : undefined;

            return {
                order,
                summary: summariseOrder(amountPaid === undefined ? order : { ...order, amountPaid })
            };
        });

        // No client-side filtering: the server already applied it, and filtering
        // again would only be able to hide rows if the two ever disagreed.
        return summarised.sort(
            (a, b) => new Date(a.order.dueDate).getTime() - new Date(b.order.dueDate).getTime()
        );
    }, [orders.data, paymentQueries]);

    return (
        <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 5 } }}>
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
                        Orders
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        What each customer owes, and what is already settled.
                    </Typography>
                </Stack>

                <Stack direction="row" spacing={1}>
                    <Button startIcon={<FileDownloadIcon />} onClick={() => setExporting(true)}>
                        Export
                    </Button>
                    <Button component={RouterLink} to="/orders/new" variant="contained" startIcon={<AddIcon />}>
                        New order
                    </Button>
                </Stack>
            </Box>

            <ToggleButtonGroup
                exclusive
                size="small"
                value={filter}
                onChange={(_event, next: StatusFilter | null) =>
                    next &&
                    navigate({
                        to: '/dashboard',
                        search: next === 'all' ? {} : { status: next }
                    })
                }
                aria-label="Filter orders by status"
                sx={{ mb: 3, flexWrap: 'wrap' }}
            >
                {FILTERS.map((option) => (
                    <ToggleButton key={option} value={option}>
                        {option === 'all' ? 'All' : STATUS_LABELS[option]}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>

            {orders.isPending && (
                <Stack sx={{ alignItems: 'center', py: 6 }}>
                    <CircularProgress aria-label="Loading orders" />
                </Stack>
            )}

            {orders.isError && !unauthenticated && (
                <Alert
                    severity="error"
                    action={
                        <Button
                            color="inherit"
                            size="small"
                            startIcon={<RefreshIcon />}
                            onClick={() => void orders.refetch()}
                        >
                            Retry
                        </Button>
                    }
                >
                    {orders.error.message}
                </Alert>
            )}

            {orders.isSuccess && rows.length === 0 && (
                <Paper variant="outlined" sx={{ p: 6, textAlign: 'center' }}>
                    <ReceiptLongIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
                    <Typography color="text.secondary" sx={{ mb: filter === 'all' ? 2 : 0 }}>
                        {filter === 'all'
                            ? 'No orders yet. Create one to start tracking payments.'
                            : 'No orders match this filter.'}
                    </Typography>
                    {filter === 'all' && (
                        <Button component={RouterLink} to="/orders/new" variant="contained" startIcon={<AddIcon />}>
                            Create an order
                        </Button>
                    )}
                </Paper>
            )}

            {orders.isSuccess && rows.length > 0 && (
                <TableContainer component={Paper} variant="outlined">
                    <Table aria-label="Orders">
                        <TableHead>
                            <TableRow>
                                <TableCell>Customer</TableCell>
                                <TableCell>Status</TableCell>
                                <TableCell>Due date</TableCell>
                                <TableCell align="right">Total</TableCell>
                                <TableCell align="right">Paid</TableCell>
                                <TableCell align="right">Due</TableCell>
                                <TableCell align="right">Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {rows.map(({ order, summary }) => (
                                <TableRow key={order._id} hover>
                                    <TableCell>
                                        <RouterLink
                                            to="/orders/$orderId"
                                            params={{ orderId: order._id }}
                                            style={{ textDecoration: 'none' }}
                                        >
                                            <Typography
                                                component="span"
                                                color="primary"
                                                sx={{ textDecoration: 'underline', textUnderlineOffset: 2 }}
                                            >
                                                {order.customer}
                                            </Typography>
                                        </RouterLink>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            size="small"
                                            label={STATUS_LABELS[summary.status]}
                                            color={STATUS_COLOURS[summary.status]}
                                        />
                                    </TableCell>
                                    <TableCell>{formatDate(order.dueDate)}</TableCell>
                                    <TableCell align="right">{formatMoney(order.total)}</TableCell>
                                    <TableCell align="right">{formatMoney(summary.amountPaid)}</TableCell>
                                    <TableCell align="right">{formatMoney(summary.amountDue)}</TableCell>
                                    <TableCell align="right">
                                        <Button
                                            size="small"
                                            startIcon={<PaymentsIcon />}
                                            onClick={() => setPayingOrder(order)}
                                            disabled={order.status === OrderStatus.Paid}
                                            aria-label={`Record payment for ${order.customer}`}
                                        >
                                            Record payment
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
            
            {/* Keyed by order so each one opens a fresh form: a stale amount
                carried over from the last order would be easy to submit by
                accident. */}
            <ExportOrdersDialog open={exporting} onClose={() => setExporting(false)} />

            <RecordPaymentDialog
                key={payingOrder?._id ?? 'none'}
                order={payingOrder}
                onClose={() => setPayingOrder(null)}
            />
        </Container>
    );
};

export default Dashboard;
