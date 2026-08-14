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
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';

import type { ApiErrorBody, ApiResponse, AuthUser, RegisterUserPayload } from '../types';
import { MINIMUM_PASSWORD_LENGTH } from '../utils/constants';
import { sessionQueryKey } from '../utils/session';
import { toFieldErrors } from '../utils/toFieldErrors';
import { validateRegisterUser } from '../utils/validation/auth';

const EMPTY_FORM: RegisterUserPayload = { email: '', password: '', confirmPassword: '' };

const Register = () => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<RegisterUserPayload>(EMPTY_FORM);
    const [errors, setErrors] = useState<RegisterUserPayload>({} as RegisterUserPayload);
    const [showPasswords, setShowPasswords] = useState(false);

    const register = useMutation({
        mutationFn: async (payload: RegisterUserPayload): Promise<ApiResponse<AuthUser>> => {
            let body: ApiResponse<AuthUser> | undefined;

            try {
                ({ data: body } = await axios.post<ApiResponse<AuthUser>>('/api/v1/auth/register', payload, {
                    withCredentials: true,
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
            setErrors((current) => ({ ...current, ...toFieldErrors<RegisterUserPayload>(error.cause) }));
        }
    });

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
        const { name, value } = event.target;

        setForm((current) => ({ ...current, [name]: value }));
        setErrors((current) => ({ ...current, [name]: '' }));

        if (!register.isIdle) {
            register.reset();
        }
    };

    const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();

        const { errors: validationErrors, isValid } = validateRegisterUser(form);
        setErrors(validationErrors);

        if (!isValid) {
            return;
        }

        register.mutate(form);
    };

    return (
        <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2 }}>
            <Card sx={{ width: '100%', maxWidth: 440 }} variant="outlined">
                <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                    <Stack spacing={1} sx={{ mb: 3 }}>
                        <Typography variant="h1" component="h1">
                            Create your account
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Track orders, record payments and see what is still due.
                        </Typography>
                    </Stack>

                    {register.isError && (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {register.error.message}
                        </Alert>
                    )}

                    <Box component="form" onSubmit={handleSubmit} noValidate>
                        <Stack spacing={2.5}>
                            <TextField
                                variant="outlined"
                                placeholder="Email address"
                                name="email"
                                type="email"
                                autoComplete="email"
                                value={form.email}
                                onChange={handleChange}
                                error={Boolean(errors.email)}
                                helperText={errors.email || ' '}
                                disabled={register.isPending}
                            />

                            <TextField
                                placeholder="Password"
                                name="password"
                                type={showPasswords ? 'text' : 'password'}
                                autoComplete="new-password"
                                value={form.password}
                                onChange={handleChange}
                                error={Boolean(errors.password)}
                                helperText={errors.password || `At least ${MINIMUM_PASSWORD_LENGTH} characters`}
                                disabled={register.isPending}
                                slotProps={{
                                    input: {
                                        endAdornment: (
                                            <InputAdornment position="end">
                                                <IconButton
                                                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                                                    onClick={() => setShowPasswords((shown) => !shown)}
                                                    edge="end"
                                                    disabled={register.isPending}
                                                >
                                                    {showPasswords ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                                </IconButton>
                                            </InputAdornment>
                                        )
                                    }
                                }}
                            />

                            <TextField
                                placeholder="Confirm password"
                                name="confirmPassword"
                                type={showPasswords ? 'text' : 'password'}
                                autoComplete="new-password"
                                value={form.confirmPassword}
                                onChange={handleChange}
                                error={Boolean(errors.confirmPassword)}
                                helperText={errors.confirmPassword || ' '}
                                disabled={register.isPending}
                                slotProps={{
                                    input: {
                                        endAdornment: (
                                            <InputAdornment position="end">
                                                <IconButton
                                                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                                                    onClick={() => setShowPasswords((shown) => !shown)}
                                                    edge="end"
                                                    disabled={register.isPending}
                                                >
                                                    {showPasswords ? <VisibilityOffIcon /> : <VisibilityIcon />}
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
                                disabled={register.isPending}
                                startIcon={register.isPending ? <CircularProgress size={16} color="inherit" /> : <PersonAddIcon />}
                            >
                                {register.isPending ? 'Creating account…' : 'Create account'}
                            </Button>
                        </Stack>
                    </Box>

                    <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>
                        Already have an account?{' '}
                        <Link component={RouterLink} to="/login">
                            Sign in
                        </Link>
                    </Typography>
                </CardContent>
            </Card>
        </Box>
    );
};

export default Register;
