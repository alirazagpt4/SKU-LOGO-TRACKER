// src/layout/Navbar.jsx
import { useState } from 'react';
import {
    AppBar,
    Avatar,
    Box,
    Divider,
    IconButton,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
    Toolbar,
    Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';

export default function Navbar({ onToggleSidebar, pageTitle = 'SKU Media Tracker' }) {
    const { actor, logout } = useAuth();
    const [anchorEl, setAnchorEl] = useState(null);

    const menuOpen = Boolean(anchorEl);

    const handleOpenMenu = (event) => {
        setAnchorEl(event.currentTarget);
    };

    const handleCloseMenu = () => {
        setAnchorEl(null);
    };

    const handleLogout = async () => {
        handleCloseMenu();
        await logout?.();
    };

    const displayName = actor?.name || actor?.username || 'Account';
    const roleLabel = actor?.role ? actor.role.toUpperCase() : 'USER';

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

                {actor && (
                    <>
                        <Box
                            component="button"
                            type="button"
                            onClick={handleOpenMenu}
                            aria-haspopup="menu"
                            aria-expanded={menuOpen ? 'true' : undefined}
                            aria-label="Account menu"
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                px: 1,
                                py: 0.5,
                                borderRadius: '999px',
                                border: `1px solid ${menuOpen ? tokens.inkSoft : 'transparent'}`,
                                bgcolor: menuOpen ? tokens.surfaceMuted : 'transparent',
                                color: tokens.ink,
                                cursor: 'pointer',
                                transition: 'background-color 140ms ease, border-color 140ms ease',
                                '&:hover': {
                                    bgcolor: tokens.surfaceMuted,
                                    borderColor: tokens.line,
                                },
                            }}
                        >
                            <Avatar
                                sx={{
                                    width: 28,
                                    height: 28,
                                    bgcolor: tokens.accent,
                                    color: '#FAFAFA',
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                }}
                            >
                                {displayName[0]?.toUpperCase() || 'U'}
                            </Avatar>
                            <Typography
                                variant="body2"
                                noWrap
                                sx={{
                                    fontWeight: 500,
                                    color: tokens.ink,
                                    maxWidth: 150,
                                    display: { xs: 'none', sm: 'block' },
                                }}
                            >
                                {displayName}
                            </Typography>
                            <KeyboardArrowDownIcon
                                sx={{
                                    fontSize: 18,
                                    color: tokens.inkSoft,
                                    transform: menuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                    transition: 'transform 140ms ease',
                                }}
                            />
                        </Box>

                        <Menu
                            anchorEl={anchorEl}
                            open={menuOpen}
                            onClose={handleCloseMenu}
                            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                            slotProps={{
                                paper: {
                                    elevation: 0,
                                    sx: {
                                        mt: 1,
                                        minWidth: 210,
                                        bgcolor: tokens.paper,
                                        border: `1px solid ${tokens.line}`,
                                        borderRadius: '10px',
                                        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                                        overflow: 'hidden',
                                    },
                                },
                            }}
                        >
                            <Box sx={{ px: 2, py: 1.25 }}>
                                <Typography
                                    variant="body2"
                                    noWrap
                                    sx={{ fontWeight: 600, color: tokens.ink }}
                                >
                                    {displayName}
                                </Typography>
                                <Typography
                                    variant="caption"
                                    sx={{ color: tokens.inkSoft, fontWeight: 500 }}
                                >
                                    {roleLabel}
                                </Typography>
                            </Box>
                            <Divider sx={{ borderColor: tokens.line }} />
                            <MenuItem
                                onClick={handleLogout}
                                sx={{
                                    py: 1.1,
                                    px: 2,
                                    fontSize: 13.5,
                                    color: tokens.ink,
                                    '&:hover': { bgcolor: tokens.surfaceMuted },
                                }}
                            >
                                <ListItemIcon sx={{ minWidth: 32, color: tokens.inkSoft }}>
                                    <LogoutIcon fontSize="small" />
                                </ListItemIcon>
                                <ListItemText primary="Logout" />
                            </MenuItem>
                        </Menu>
                    </>
                )}
            </Toolbar>
        </AppBar>
    );
}
