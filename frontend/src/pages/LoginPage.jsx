// src/pages/LoginPage.jsx
import { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Paper,
    TextField,
    Typography,
} from '@mui/material';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth.api';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';

function extractSession(res) {
    const token = res?.token || res?.accessToken || res?.data?.token;
    const actor = res?.user || res?.actor || res?.data?.user;

    if (!token || !actor) {
        throw new Error('Invalid login response structure.');
    }

    return { token, actor };
}

function getLoginErrorMessage(err) {
    if (err?.statusCode) {
        return err.message || 'Login failed.';
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return "You're offline. Check your internet connection and try again.";
    }
    return "Couldn't reach the server. Check your connection and try again.";
}

export default function LoginPage() {
    const navigate = useNavigate();
    const { setSession } = useAuth();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;

        setErrorMsg('');
        setLoading(true);
        try {
            const res = await authApi.login({
                username: username.trim().toLowerCase(),
                password,
            });
            const session = extractSession(res);
            setSession(session);
            navigate('/articles', { replace: true });
        } catch (err) {
            setErrorMsg(getLoginErrorMessage(err));
            setLoading(false);
        }
    };

    return (
        <Box
            sx={{
                minHeight: '100vh',
                bgcolor: tokens.bg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                p: 2,
            }}
        >
            <Paper
                elevation={0}
                sx={{
                    width: '100%',
                    maxWidth: 400,
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '12px',
                    px: 4,
                    py: 4,
                }}
            >
                <Typography
                    sx={{
                        fontSize: 11.5,
                        fontWeight: 600,
                        letterSpacing: '.14em',
                        textTransform: 'uppercase',
                        color: tokens.inkSoft,
                        mb: 1,
                    }}
                >
                    SKU Tracker
                </Typography>

                <Typography
                    sx={{
                        fontFamily: '"Cormorant Garamond", "Georgia", serif',
                        fontSize: 32,
                        fontWeight: 700,
                        lineHeight: 1.15,
                        color: tokens.ink,
                    }}
                >
                    Welcome back
                </Typography>

                <Typography sx={{ fontSize: 13, color: tokens.inkSoft, mt: 0.5, mb: 3 }}>
                    Sign in to continue to your workspace.
                </Typography>

                {errorMsg && (
                    <Alert severity="error" sx={{ mb: 2, borderRadius: '8px' }}>
                        {errorMsg}
                    </Alert>
                )}

                <Box
                    component="form"
                    onSubmit={handleSubmit}
                    sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                >
                    <TextField
                        label="Username"
                        type="text"
                        size="small"
                        required
                        autoFocus
                        autoComplete="username"
                        disabled={loading}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        sx={{
                            '& .MuiOutlinedInput-root': {
                                bgcolor: tokens.bg,
                                borderRadius: '8px',
                                '& fieldset': { borderColor: tokens.line },
                                '&:hover fieldset': { borderColor: tokens.inkSoft },
                                '&.Mui-focused fieldset': { borderColor: tokens.accent },
                            },
                        }}
                    />

                    <TextField
                        label="Password"
                        type="password"
                        size="small"
                        required
                        autoComplete="current-password"
                        disabled={loading}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        sx={{
                            '& .MuiOutlinedInput-root': {
                                bgcolor: tokens.bg,
                                borderRadius: '8px',
                                '& fieldset': { borderColor: tokens.line },
                                '&:hover fieldset': { borderColor: tokens.inkSoft },
                                '&.Mui-focused fieldset': { borderColor: tokens.accent },
                            },
                        }}
                    />

                    <Button
                        type="submit"
                        variant="contained"
                        startIcon={<LockOpenIcon fontSize="small" />}
                        disabled={loading}
                        sx={{
                            mt: 0.5,
                            height: 44,
                            borderRadius: '8px',
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            fontSize: 13.5,
                            fontWeight: 600,
                            boxShadow: 'none',
                            '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                        }}
                    >
                        {loading ? 'Signing in...' : 'Sign In'}
                    </Button>
                </Box>
            </Paper>
        </Box>
    );
}
