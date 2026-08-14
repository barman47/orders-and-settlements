import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import axios from 'axios';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import LogoutIcon from '@mui/icons-material/Logout';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';

import { fetchSession, sessionQueryKey } from '../utils/session';

const AppHeader = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const session = useQuery({
        queryKey: sessionQueryKey,
        queryFn: fetchSession,
        retry: false
    });

    const logout = useMutation({
        mutationFn: () => axios.post('/api/v1/auth/logout', undefined, { withCredentials: true }),
        onSuccess: () => {
            // Everything cached belongs to the user who just left — orders,
            // payments and the session itself.
            queryClient.clear();
            navigate({ to: '/login' });
        }
    });

    if (!session.data) {
        return null;
    }

    return (
        <AppBar position="static" color="transparent" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
            <Toolbar sx={{ gap: 2 }}>
                <ReceiptLongIcon color="primary" />
                <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    Orders &amp; Settlements
                </Typography>

                <Box sx={{ flexGrow: 1 }} />

                <Typography variant="body2" color="text.secondary">
                    {session.data.email}
                </Typography>
                <Button
                    size="small"
                    color="inherit"
                    startIcon={<LogoutIcon />}
                    onClick={() => logout.mutate()}
                    disabled={logout.isPending}
                >
                    {logout.isPending ? 'Signing out…' : 'Sign out'}
                </Button>
            </Toolbar>
        </AppBar>
    );
};

export default AppHeader;
