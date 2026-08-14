import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import FileDownloadIcon from '@mui/icons-material/FileDownload';

import { downloadCsv } from '../utils/csv';
import { buildOrdersCsv, exportFilename, fetchOrdersForExport } from '../utils/exportOrders';
import { isUnauthenticated } from '../utils/isUnauthenticated';
import { today } from '../utils/isFutureDate';

interface ExportOrdersDialogProps {
    open: boolean;
    onClose: () => void;
}

const monthsAgo = (months: number): string => {
    const date = new Date();
    date.setUTCMonth(date.getUTCMonth() - months);

    return date.toISOString().slice(0, 10);
};

const ExportOrdersDialog = ({ open, onClose }: ExportOrdersDialogProps) => {
    const navigate = useNavigate();
    // A range that usually wants no adjusting, rather than two empty boxes.
    const [from, setFrom] = useState(() => monthsAgo(1));
    const [to, setTo] = useState(() => today());
    const [emptyRange, setEmptyRange] = useState(false);

    const exportOrders = useMutation({
        mutationFn: async () => {
            const orders = await fetchOrdersForExport(from, to);

            if (orders.length === 0) {
                // Downloading a file with nothing but headers looks like a bug.
                setEmptyRange(true);

                return;
            }

            downloadCsv(exportFilename(from, to), buildOrdersCsv(orders));
            onClose();
        }
    });

    const unauthenticated = isUnauthenticated(exportOrders.error);

    useEffect(() => {
        if (unauthenticated) {
            navigate({ to: '/login' });
        }
    }, [unauthenticated, navigate]);

    if (!open) {
        return null;
    }

    const rangeIsBackwards = Boolean(from) && Boolean(to) && from > to;

    return (
        <Dialog open onClose={exportOrders.isPending ? undefined : onClose} fullWidth maxWidth="xs">
            <DialogTitle>Export orders</DialogTitle>

            <DialogContent>
                <DialogContentText sx={{ mb: 2 }}>
                    Downloads every order created between these dates, with its payments, as a CSV.
                </DialogContentText>

                {exportOrders.isError && !unauthenticated && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                        {exportOrders.error.message}
                    </Alert>
                )}

                {emptyRange && !exportOrders.isError && (
                    <Alert severity="info" sx={{ mb: 2 }}>
                        No orders were created between those dates.
                    </Alert>
                )}

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                        label="From"
                        type="date"
                        value={from}
                        onChange={(event) => {
                            setFrom(event.target.value);
                            setEmptyRange(false);
                        }}
                        disabled={exportOrders.isPending}
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                        label="To"
                        type="date"
                        value={to}
                        onChange={(event) => {
                            setTo(event.target.value);
                            setEmptyRange(false);
                        }}
                        error={rangeIsBackwards}
                        helperText={rangeIsBackwards ? 'The end date cannot be before the start date' : ' '}
                        disabled={exportOrders.isPending}
                        slotProps={{ inputLabel: { shrink: true } }}
                    />
                </Stack>
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 3 }}>
                <Button onClick={onClose} color="inherit" disabled={exportOrders.isPending}>
                    Cancel
                </Button>
                <Box>
                    <Button
                        variant="contained"
                        onClick={() => exportOrders.mutate()}
                        disabled={exportOrders.isPending || rangeIsBackwards || !from || !to}
                        startIcon={
                            exportOrders.isPending ? (
                                <CircularProgress size={16} color="inherit" />
                            ) : (
                                <FileDownloadIcon />
                            )
                        }
                    >
                        {exportOrders.isPending ? 'Preparing…' : 'Download CSV'}
                    </Button>
                </Box>
            </DialogActions>
        </Dialog>
    );
};

export default ExportOrdersDialog;
