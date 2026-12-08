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

export default function LoginPage() {
    const navigate = useNavigate();
    const { setSession } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setLoading(true);
        try {
            const res = await authApi.login({ email: email.trim(), password });
            const token = res?.token || res?.accessToken || res?.data?.token;
            const actor = res?.user || res?.actor || res?.data?.user;

            if (!token || !actor) {
                throw new Error('Invalid login response structure.');
            }

            setSession({ token, actor });
            navigate('/articles', { replace: true });
        } catch (err) {
            setErrorMsg(err?.message || 'Login failed.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Box
            sx={{
                minHeight: '100vh',
                bgcolor: 'background.default',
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
                    p: 4,
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '12px',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                    bgcolor: 'background.paper',
                }}
            >
                <Typography
                    sx={{
                        fontFamily: 'Georgia, "Times New Roman", serif',
                        textTransform: 'uppercase',
                        color: 'text.primary',
                        fontSize: 32,
                        fontWeight: 500,
                        letterSpacing: 1,
                    }}
                >
                    Sign In
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                    SKU Lifecycle Portal
                </Typography>

                {errorMsg && (
                    <Alert severity="error" sx={{ mb: 2 }}>
                        {errorMsg}
                    </Alert>
                )}

                <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <TextField
                        label="Email"
                        type="email"
                        size="small"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                    />
                    <TextField
                        label="Password"
                        type="password"
                        size="small"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                    />
                    <Button
                        type="submit"
                        variant="contained"
                        startIcon={<LockOpenIcon />}
                        disabled={loading}
                        sx={{
                            mt: 0.5,
                            borderRadius: '12px',
                            height: 50,
                            fontWeight: 500,
                            boxShadow: '0 2px 6px rgba(82,124,153,0.35)',
                        }}
                    >
                        {loading ? 'Signing in...' : 'Sign In'}
                    </Button>
                </Box>
            </Paper>
        </Box>
    );
}