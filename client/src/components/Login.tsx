import { useState, type ChangeEvent, type SubmitEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink, useNavigate } from '@tanstack/react-router';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import LoginIcon from '@mui/icons-material/Login';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';

import type { ApiErrorBody, ApiResponse, AuthUser, LoginPayload } from '../types';
import { sessionQueryKey } from '../utils/session';
import { toFieldErrors } from '../utils/toFieldErrors';
import { validateUserLogin } from '../utils/validation/auth';

const EMPTY_FORM: LoginPayload = { email: '', password: '' };

const Login = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<LoginPayload>(EMPTY_FORM);
    const [errors, setErrors] = useState<LoginPayload>({} as LoginPayload);
    const [showPassword, setShowPassword] = useState(false);

    const login = useMutation({
        mutationFn: async (payload: LoginPayload): Promise<ApiResponse<AuthUser>> => {
            let body: ApiResponse<AuthUser> | undefined;

            try {
                ({ data: body } = await axios.post<ApiResponse<AuthUser>>('/api/v1/auth/login', payload, {
                    // The access token comes back as an httpOnly cookie.
                    withCredentials: true,
                    // Resolve on any status: a 4xx body carries the field errors
                    // this form needs, so only a transport fault should reject.
                    validateStatus: () => true
                }));
            } catch (error) {
                throw new Error('Unable to reach the server. Check your connection and try again.', { cause: error });
            }

            if (!body?.success) {
                const { msg, ...fieldErrors } = (body?.errors ?? {}) as ApiErrorBody;
                throw new Error(msg ?? 'Something went wrong. Please try again.', { cause: fieldErrors });
            }

            return body;
        },
        onSuccess: () => {
            // A session exists now; the cached 401 from before sign-in does not
            // reflect that, and the header reads this key.
            void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
            navigate({ to: '/dashboard' });
        },
        onError: (error: Error) => {
            setErrors((current) => ({ ...current, ...toFieldErrors<LoginPayload>(error.cause) }));
        }
    });

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        const { name, value } = event.target;

        setForm((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: '' }));

        if (!login.isIdle) {
            login.reset();
        }
    };

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();

        const { errors: validationErrors, isValid } = validateUserLogin(form);
        setErrors(validationErrors);

        if (!isValid) {
            return;
        }

        login.mutate(form);
    };

    return (
        <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2 }}>
            <Card sx={{ width: '100%', maxWidth: 440 }} variant="outlined">
                <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                    <Stack spacing={1} sx={{ mb: 3 }}>
                        <Typography variant="h1" component="h1">
                            Welcome back
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Sign in to pick up where you left off.
                        </Typography>
                    </Stack>

                    {login.isError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {login.error.message}
                        </Alert>
                    )}

                    <Box component="form" onSubmit={handleSubmit} noValidate>
                        <Stack spacing={2.5}>
                            <TextField
                                placeholder="Email address"
                                name="email"
                                type="email"
                                autoComplete="email"
                                value={form.email}
                                onChange={handleChange}
                                error={Boolean(errors.email)}
                                helperText={errors.email || ' '}
                                disabled={login.isPending}
                            />

                            <TextField
                                placeholder="Password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                value={form.password}
                                onChange={handleChange}
                                error={Boolean(errors.password)}
                                helperText={errors.password || ' '}
                                disabled={login.isPending}
                                slotProps={{
                                    input: {
                                        endAdornment: (
                                            <InputAdornment position="end">
                                                <IconButton
                                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                                    onClick={() => setShowPassword((shown) => !shown)}
                                                    edge="end"
                                                    disabled={login.isPending}
                                                >
                                                    {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                                </IconButton>
                                            </InputAdornment>
                                        )
                                    }
                                }}
                            />

                            <Button
                                type="submit"
                                variant="contained"
                                size="large"
                                disabled={login.isPending}
                                startIcon={login.isPending ? <CircularProgress size={16} color="inherit" /> : <LoginIcon />}
                            >
                                {login.isPending ? 'Signing in…' : 'Sign in'}
                            </Button>
                        </Stack>
                    </Box>

                    <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>
                        Don&apos;t have an account?{' '}
                        <Link component={RouterLink} to="/">
                            Create one
                        </Link>
                    </Typography>
                </CardContent>
            </Card>
        </Box>
    );
};

export default Login;
