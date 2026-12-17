// src/layout/Navbar.jsx
import { AppBar, Avatar, Box, Chip, IconButton, Toolbar, Tooltip, Typography } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';

export default function Navbar({ onToggleSidebar, pageTitle = 'SKU Lifecycle Portal' }) {
    const { actor, logout } = useAuth();

    return (
        <AppBar
            position="fixed"
            elevation={0}
            sx={{
                zIndex: (t) => t.zIndex.drawer + 1,
                bgcolor: tokens.paper,
                color: tokens.ink,
                borderBottom: `1px solid ${tokens.line}`,
            }}
        >
            <Toolbar sx={{ justifyContent: 'space-between', minHeight: { xs: 56, sm: 60 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <IconButton
                        edge="start"
                        onClick={onToggleSidebar}
                        aria-label="toggle sidebar"
                        sx={{
                            color: tokens.ink,
                            '&:hover': { bgcolor: tokens.surfaceMuted },
                        }}
                    >
                        <MenuIcon fontSize="small" />
                    </IconButton>
                    <Typography
                        component="span"
                        sx={{
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: { xs: 21, sm: 23 },
                            fontWeight: 700,
                            letterSpacing: '-0.01em',
                            color: tokens.ink,
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {pageTitle}
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    {actor && (
                        <>
                            <Chip
                                size="small"
                                label={actor.role?.toUpperCase() || 'USER'}
                                sx={{
                                    bgcolor: tokens.surfaceMuted,
                                    color: tokens.ink,
                                    border: `1px solid ${tokens.line}`,
                                    fontWeight: 600,
                                    fontSize: 11,
                                    height: 24,
                                }}
                            />
                            <Avatar
                                sx={{
                                    width: 30,
                                    height: 30,
                                    bgcolor: tokens.accent,
                                    color: '#FAFAFA',
                                    fontSize: 13,
                                    fontWeight: 600,
                                }}
                            >
                                {actor.name?.[0]?.toUpperCase() || 'U'}
                            </Avatar>
                            <Typography
                                variant="body2"
                                sx={{
                                    fontWeight: 500,
                                    color: tokens.ink,
                                    display: { xs: 'none', sm: 'block' },
                                }}
                            >
                                {actor.name}
                            </Typography>
                        </>
                    )}
                    <Tooltip title="Logout">
                        <IconButton
                            onClick={logout}
                            size="small"
                            sx={{
                                color: tokens.inkSoft,
                                '&:hover': { bgcolor: tokens.surfaceMuted, color: tokens.ink },
                            }}
                        >
                            <LogoutIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </Box>
            </Toolbar>
        </AppBar>
    );
}
