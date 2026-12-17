// src/layout/Sidebar.jsx
import {
    Box,
    Drawer,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Toolbar,
    Tooltip,
    useMediaQuery,
    useTheme,
} from '@mui/material';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import AssignmentIcon from '@mui/icons-material/Assignment';
import BusinessIcon from '@mui/icons-material/Business';
import ShareIcon from '@mui/icons-material/Share';
import TuneIcon from '@mui/icons-material/Tune';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';

const DRAWER_WIDTH = 240;
const RAIL_WIDTH = 72;

const NAV_ITEMS = [
    { label: 'Articles', path: '/articles', icon: <Inventory2Icon fontSize="small" /> },
    { label: 'Social Media Tracker', path: '/social-media-tracker', icon: <ShareIcon fontSize="small" /> },
    { label: 'Work Orders', path: '/work-orders', icon: <AssignmentIcon fontSize="small" /> },
    { label: 'Agencies', path: '/agencies', icon: <BusinessIcon fontSize="small" /> },
    { label: 'Content Types', path: '/content-types', icon: <TuneIcon fontSize="small" />, adminOnly: true },
];

export default function Sidebar({ open, onClose }) {
    const theme = useTheme();
    const { isAdmin } = useAuth();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const width = open ? DRAWER_WIDTH : RAIL_WIDTH;
    const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

    const content = (
        <Box sx={{ height: '100%', bgcolor: tokens.paper }}>
            <Toolbar />
            <List sx={{ px: 1.25, pt: 2 }}>
                {visibleItems.map((item) => (
                    <Tooltip key={item.path} title={!open && !isMobile ? item.label : ''} placement="right">
                        <ListItemButton
                            component={NavLink}
                            to={item.path}
                            onClick={isMobile ? onClose : undefined}
                            sx={{
                                borderRadius: 2,
                                mb: 0.75,
                                minHeight: 44,
                                justifyContent: open || isMobile ? 'initial' : 'center',
                                px: 1.75,
                                color: tokens.inkSoft,
                                transition: 'background-color 150ms ease, color 150ms ease',
                                '& .MuiListItemIcon-root': {
                                    color: tokens.inkSoft,
                                    transition: 'color 150ms ease',
                                },
                                '&:hover': {
                                    bgcolor: tokens.surfaceMuted,
                                    color: tokens.ink,
                                    '& .MuiListItemIcon-root': { color: tokens.ink },
                                },
                                '&.active': {
                                    bgcolor: tokens.accent,
                                    color: '#FAFAFA',
                                    '& .MuiListItemIcon-root': { color: '#FAFAFA' },
                                    '& .MuiListItemText-primary': { color: '#FAFAFA', fontWeight: 600 },
                                    '&:hover': {
                                        bgcolor: tokens.accentHover,
                                        color: '#FAFAFA',
                                        '& .MuiListItemIcon-root': { color: '#FAFAFA' },
                                    },
                                },
                            }}
                        >
                            <ListItemIcon
                                sx={{
                                    minWidth: 0,
                                    mr: open || isMobile ? 1.75 : 'auto',
                                    justifyContent: 'center',
                                }}
                            >
                                {item.icon}
                            </ListItemIcon>
                            {(open || isMobile) && (
                                <ListItemText
                                    primary={item.label}
                                    slotProps={{
                                        primary: {
                                            sx: {
                                                fontWeight: 500,
                                                fontSize: 13.5,
                                                lineHeight: 1.3,
                                            },
                                        },
                                    }}
                                />
                            )}
                        </ListItemButton>
                    </Tooltip>
                ))}
            </List>
        </Box>
    );

    if (isMobile) {
        return (
            <Drawer
                variant="temporary"
                open={open}
                onClose={onClose}
                ModalProps={{ keepMounted: true }}
                sx={{
                    '& .MuiDrawer-paper': {
                        width: DRAWER_WIDTH,
                        boxSizing: 'border-box',
                        bgcolor: tokens.paper,
                        borderRight: `1px solid ${tokens.line}`,
                    },
                }}
            >
                {content}
            </Drawer>
        );
    }

    return (
        <Drawer
            variant="permanent"
            sx={{
                width,
                flexShrink: 0,
                whiteSpace: 'nowrap',
                transition: theme.transitions.create('width', {
                    easing: theme.transitions.easing.sharp,
                    duration: theme.transitions.duration.enteringScreen,
                }),
                '& .MuiDrawer-paper': {
                    width,
                    overflowX: 'hidden',
                    bgcolor: tokens.paper,
                    borderRight: `1px solid ${tokens.line}`,
                    boxShadow: 'none',
                    transition: theme.transitions.create('width', {
                        easing: theme.transitions.easing.sharp,
                        duration: theme.transitions.duration.enteringScreen,
                    }),
                },
            }}
        >
            {content}
        </Drawer>
    );
}
