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
    { label: 'Articles', path: '/articles', icon: <Inventory2Icon /> },
    { label: 'Social Media Tracker', path: '/social-media-tracker', icon: <ShareIcon /> },
    { label: 'Work Orders', path: '/work-orders', icon: <AssignmentIcon /> },
    { label: 'Agencies', path: '/agencies', icon: <BusinessIcon /> },
    { label: 'Content Types', path: '/content-types', icon: <TuneIcon />, adminOnly: true },
];

export default function Sidebar({ open, onClose }) {
    const theme = useTheme();
    const { isAdmin } = useAuth();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const width = open ? DRAWER_WIDTH : RAIL_WIDTH;
    const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

    const content = (
        <Box sx={{ height: '100%' }}>
            <Toolbar />
            <List sx={{ px: 1, pt: 1.5 }}>
                {visibleItems.map((item) => (
                    <Tooltip key={item.path} title={!open && !isMobile ? item.label : ''} placement="right">
                        <ListItemButton
                            component={NavLink}
                            to={item.path}
                            onClick={isMobile ? onClose : undefined}
                            sx={{
                                borderRadius: 2,
                                mb: 0.5,
                                minHeight: 46,
                                justifyContent: open || isMobile ? 'initial' : 'center',
                                px: 2,
                                color: 'rgba(255,255,255,.8)',
                                transition: 'background-color 150ms ease-out, color 150ms ease-out',
                                '& .MuiListItemIcon-root': { color: 'rgba(255,255,255,.8)' },
                                '&:hover': { bgcolor: 'rgba(255,255,255,.14)', color: '#fff' },
                                '&:hover .MuiListItemIcon-root': { color: '#fff' },
                                '&.active': {
                                    bgcolor: '#fff',
                                    color: tokens.violet,
                                    boxShadow: '0 8px 20px rgba(16,18,30,.2)',
                                    '& .MuiListItemIcon-root': { color: tokens.violet },
                                    '&:hover': { bgcolor: '#fff' },
                                },
                            }}
                        >
                            <ListItemIcon
                                sx={{
                                    minWidth: 0,
                                    mr: open || isMobile ? 2 : 'auto',
                                    justifyContent: 'center',
                                }}
                            >
                                {item.icon}
                            </ListItemIcon>
                            {(open || isMobile) && (
                                <ListItemText primary={item.label} slotProps={{ primary: { sx: { fontWeight: 600, fontSize: 14 } } }} />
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
                sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box', backgroundImage: tokens.gradient } }}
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
                    border: 'none',
                    backgroundImage: tokens.gradient,
                    boxShadow: '4px 0 24px rgba(32,35,56,.1)',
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