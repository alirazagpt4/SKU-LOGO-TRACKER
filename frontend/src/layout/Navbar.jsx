// src/layout/Navbar.jsx
import { AppBar, Avatar, Box, Chip, IconButton, Toolbar, Tooltip, Typography } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import { useAuth } from '../context/AuthContext';

const letterWave = keyframes`
  0%, 100% { transform: rotate(0deg) scale(1); }
  50% { transform: rotate(12deg) scale(1.2); }
`;

function WavyTitle({ text }) {
    return (
        <Box component="span" sx={{ display: 'inline-block' }}>
            {text.split('').map((ch, i) => (
                <Box
                    key={i}
                    component="span"
                    sx={{
                        display: 'inline-block',
                        animation: `${letterWave} 2.2s ease-in-out ${i * 0.1}s infinite`,
                    }}
                >
                    {ch === ' ' ? ' ' : ch}
                </Box>
            ))}
        </Box>
    );
}

export default function Navbar({ onToggleSidebar, pageTitle = 'SKU Lifecycle Portal' }) {
    const { actor, logout } = useAuth();

    return (
        <AppBar
            position="fixed"
            elevation={0}
            sx={{
                zIndex: (t) => t.zIndex.drawer + 1,
                borderBottom: '1px solid',
                borderColor: 'divider',
            }}
        >
            <Toolbar sx={{ justifyContent: 'space-between' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <IconButton edge="start" color="inherit" onClick={onToggleSidebar} aria-label="toggle sidebar">
                        <MenuIcon />
                    </IconButton>
                    <Typography variant="h6" noWrap sx={{ fontWeight: 400 }}>
                        <WavyTitle text={pageTitle} />
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    {actor && (
                        <>
                            <Chip
                                size="small"
                                color="primary"
                                variant="outlined"
                                label={actor.role?.toUpperCase() || 'USER'}
                            />
                            <Avatar sx={{ width: 32, height: 32, bgcolor: 'secondary.main', fontSize: 14 }}>
                                {actor.name?.[0]?.toUpperCase() || 'U'}
                            </Avatar>
                            <Typography variant="body2" sx={{ fontWeight: 500, display: { xs: 'none', sm: 'block' } }}>
                                {actor.name}
                            </Typography>
                        </>
                    )}
                    <Tooltip title="Logout">
                        <IconButton color="inherit" onClick={logout} size="small">
                            <LogoutIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </Box>
            </Toolbar>
        </AppBar>
    );
}