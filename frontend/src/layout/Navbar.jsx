// src/layout/Navbar.jsx
import { AppBar, Avatar, Box, Chip, IconButton, Toolbar, Tooltip, Typography } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import { useAuth } from '../context/AuthContext';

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
                    <Typography variant="h6" fontWeight={600} noWrap>
                        {pageTitle}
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
                            <Typography variant="body2" fontWeight={500} sx={{ display: { xs: 'none', sm: 'block' } }}>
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