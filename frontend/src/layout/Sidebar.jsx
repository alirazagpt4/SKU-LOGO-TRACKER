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
import AssignmentIcon from '@mui/icons-material/Assignment';
import BusinessIcon from '@mui/icons-material/Business';
import ShareIcon from '@mui/icons-material/Share';
import StorageIcon from '@mui/icons-material/Storage';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';

const DRAWER_WIDTH = 216;
const RAIL_WIDTH = 68;

const NAV_ITEMS = [
    { label: 'Social Media Tracker', path: '/articles', icon: <ShareIcon fontSize="small" /> },
    { label: 'Work Orders', path: '/work-orders', icon: <AssignmentIcon fontSize="small" /> },
    { label: 'Agencies', path: '/agencies', icon: <BusinessIcon fontSize="small" /> },
    { label: 'Master Data', path: '/master-data', icon: <StorageIcon fontSize="small" /> },
];

export default function Sidebar({ open, onClose }) {
    const theme = useTheme();
    const { isAdmin } = useAuth();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const isExpanded = open || isMobile;
    const width = open ? DRAWER_WIDTH : RAIL_WIDTH;
    const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

    const content = (
        <Box sx={{ height: '100%', bgcolor: tokens.paper }}>
            <Toolbar />
            <List
                disablePadding
                sx={{
                    px: 1,
                    pt: 1.75,
                    width: '100%',
                    boxSizing: 'border-box',
                }}
            >
                {visibleItems.map((item) => (
                    <Tooltip key={item.path} title={!isExpanded ? item.label : ''} placement="right">
                        <ListItemButton
                            component={NavLink}
                            to={item.path}
                            onClick={isMobile ? onClose : undefined}
                            sx={{
                                width: '100%',
                                boxSizing: 'border-box',
                                borderRadius: '8px',
                                mb: 0.5,
                                minHeight: 42,
                                justifyContent: isExpanded ? 'flex-start' : 'center',
                                px: isExpanded ? 1.35 : 0,
                                color: tokens.inkSoft,
                                boxShadow: 'none',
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
                                '&&.active': {
                                    borderRadius: '8px',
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
                                    width: isExpanded ? 'auto' : '100%',
                                    mr: isExpanded ? 1.35 : 0,
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                }}
                            >
                                {item.icon}
                            </ListItemIcon>
                            {isExpanded && (
                                <ListItemText
                                    primary={item.label}
                                    slotProps={{
                                        primary: {
                                            noWrap: true,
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
