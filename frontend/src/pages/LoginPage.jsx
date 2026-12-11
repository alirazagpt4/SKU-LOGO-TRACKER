// src/pages/LoginPage.jsx
import { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    TextField,
    Typography,
} from '@mui/material';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import { keyframes } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/auth.api';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';

const STEP_COUNT = 6;

// Deliberate exception to the app's "subtle, functional motion" rule: Login is a
// one-time, low-frequency screen where a bigger first impression is wanted.
// Every animation here still collapses under prefers-reduced-motion.

const letterIn = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

const wordIn = keyframes`
  from { opacity: 0; transform: translateY(14px) scale(.9); }
  to { opacity: 1; transform: translateY(0) scale(1); }
`;

const cardIn = keyframes`
  from { opacity: 0; transform: translateY(18px) scale(.85) rotate(-2deg); }
  to { opacity: 1; transform: translateY(0) scale(1) rotate(0deg); }
`;

const dotPulse = keyframes`
  0%, 100% { opacity: .35; transform: scale(.85); box-shadow: 0 0 0 rgba(255,255,255,0); }
  50% { opacity: 1; transform: scale(1.4); box-shadow: 0 0 12px rgba(255,255,255,.9); }
`;

const gradientShift = keyframes`
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
`;

const orbFloat = keyframes`
  0% { transform: translate(0, 0) scale(1); }
  33% { transform: translate(40px, -50px) scale(1.15); }
  66% { transform: translate(-30px, 30px) scale(.9); }
  100% { transform: translate(0, 0) scale(1); }
`;

const reducedMotion = {
    '@media (prefers-reduced-motion: reduce)': { animation: 'none !important' },
};

function Orb({ color, size, top, left, duration, delay }) {
    return (
        <Box
            sx={{
                position: 'absolute',
                top,
                left,
                width: size,
                height: size,
                borderRadius: '50%',
                background: color,
                filter: 'blur(80px)',
                opacity: 0.5,
                animation: `${orbFloat} ${duration}s ease-in-out ${delay}s infinite`,
                pointerEvents: 'none',
                ...reducedMotion,
            }}
        />
    );
}

// Base style intentionally has no `opacity` of its own — the keyframe's `from`
// state supplies it (via `both` fill-mode) only while the animation runs. With
// prefers-reduced-motion forcing `animation: none`, these fall back to the
// browser default (opacity: 1), so text stays fully visible, just un-animated.
function AnimatedChars({ text, baseDelay = 0, stagger = 0.03 }) {
    return (
        <Box component="span" sx={{ display: 'inline-block' }}>
            {text.split('').map((ch, i) => (
                <Box
                    key={i}
                    component="span"
                    sx={{
                        display: 'inline-block',
                        animation: `${letterIn} 400ms cubic-bezier(.2,.7,.2,1) ${(baseDelay + i * stagger).toFixed(3)}s both`,
                        ...reducedMotion,
                    }}
                >
                    {ch === ' ' ? ' ' : ch}
                </Box>
            ))}
        </Box>
    );
}

function AnimatedWords({ text, baseDelay = 0, stagger = 0.07 }) {
    const words = text.split(' ');
    return (
        <Box component="span" sx={{ display: 'inline' }}>
            {words.map((w, i) => (
                <Box
                    key={i}
                    component="span"
                    sx={{
                        display: 'inline-block',
                        mr: '0.28em',
                        animation: `${wordIn} 450ms cubic-bezier(.2,.7,.2,1) ${(baseDelay + i * stagger).toFixed(3)}s both`,
                        ...reducedMotion,
                    }}
                >
                    {w}
                </Box>
            ))}
        </Box>
    );
}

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
            // apiRequest only sets statusCode when the server actually responded
            // (e.g. 401 for bad credentials). No statusCode means fetch itself
            // failed — no connection, DNS failure, server unreachable, etc. —
            // so show a connectivity message instead of the raw browser error.
            if (err?.statusCode) {
                setErrorMsg(err.message || 'Login failed.');
            } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                setErrorMsg("You're offline. Check your internet connection and try again.");
            } else {
                setErrorMsg("Couldn't reach the server. Check your connection and try again.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <Box
            sx={{
                minHeight: '100vh',
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                p: 2,
                backgroundImage: tokens.gradient,
                backgroundSize: '300% 300%',
                animation: `${gradientShift} 10s ease infinite`,
                ...reducedMotion,
            }}
        >
            {/* Dot-grid texture overlay */}
            <Box
                sx={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: 'radial-gradient(rgba(255,255,255,.35) 1px, transparent 1px)',
                    backgroundSize: '26px 26px',
                    opacity: 0.5,
                    pointerEvents: 'none',
                }}
            />

            <Orb color="#ffffff" size={460} top="-14%" left="-10%" duration={15} delay={0} />
            <Orb color={tokens.coral} size={320} top="60%" left="80%" duration={18} delay={1.2} />
            <Orb color={tokens.mint} size={280} top="72%" left="2%" duration={13} delay={2.4} />
            <Orb color="#ffffff" size={240} top="4%" left="78%" duration={16} delay={0.8} />

            {/* Brand heading — lives on the page, not inside the form */}
            <Box
                sx={{
                    position: 'relative',
                    zIndex: 2,
                    textAlign: 'center',
                    color: '#fff',
                    mb: 4,
                    px: 2,
                }}
            >
                <Typography
                    sx={{
                        fontSize: 12,
                        fontWeight: 700,
                        letterSpacing: '.18em',
                        textTransform: 'uppercase',
                        opacity: 0.9,
                        mb: 1.5,
                    }}
                >
                    <AnimatedChars text="SKU TRACKER" baseDelay={0} stagger={0.03} />
                </Typography>
                <Typography
                    sx={{
                        fontSize: { xs: '1.6rem', sm: '2rem' },
                        fontWeight: 800,
                        lineHeight: 1.2,
                        letterSpacing: '-.4px',
                        maxWidth: 480,
                        mx: 'auto',
                        mb: 2.5,
                        textShadow: '0 2px 24px rgba(32,35,56,.25)',
                    }}
                >
                    <AnimatedWords text="From sample to Shopify, tracked at every step." baseDelay={0.4} stagger={0.06} />
                </Typography>
                <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'center' }}>
                    {Array.from({ length: STEP_COUNT }).map((_, i) => (
                        <Box
                            key={i}
                            sx={{
                                width: 9,
                                height: 9,
                                borderRadius: '50%',
                                bgcolor: 'rgba(255,255,255,.9)',
                                animation: `${dotPulse} 2.4s ease-in-out ${i * 0.25}s infinite`,
                                ...reducedMotion,
                            }}
                        />
                    ))}
                </Box>
            </Box>

            {/* Form card */}
            <Box
                sx={{
                    position: 'relative',
                    zIndex: 2,
                    width: '100%',
                    maxWidth: 400,
                    borderRadius: '18px',
                    overflow: 'hidden',
                    boxShadow: '0 30px 80px rgba(16,18,30,.35)',
                    bgcolor: 'background.paper',
                    px: 4,
                    py: 4,
                    animation: `${cardIn} 650ms cubic-bezier(.34,1.56,.64,1) 120ms both`,
                    ...reducedMotion,
                }}
            >
                <Typography
                    sx={{
                        fontWeight: 700,
                        fontSize: '1.4rem',
                        letterSpacing: '-.2px',
                        color: 'text.primary',
                    }}
                >
                    <AnimatedWords text="Welcome back" baseDelay={0.78} stagger={0.08} />
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3, mt: 0.5 }}>
                    Sign in to your SKU Tracker workspace.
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
                        autoFocus
                    />
                    <TextField
                        label="Password"
                        type="password"
                        size="small"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                    <Button
                        type="submit"
                        variant="contained"
                        startIcon={<LockOpenIcon />}
                        disabled={loading}
                        sx={{ mt: 0.5, height: 50, fontWeight: 600 }}
                    >
                        {loading ? 'Signing in...' : 'Sign In'}
                    </Button>
                </Box>
            </Box>
        </Box>
    );
}
