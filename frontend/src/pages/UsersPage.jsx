import { useMemo, useState } from 'react';
import StatusToggle from '../components/StatusToggle';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    FormControl,
    IconButton,
    InputAdornment,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TablePagination,
    TableRow,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';
import { useAgencies } from '../hooks/useAgencies';
import { useCreateUser, useUpdateUserStatus, useUsers } from '../hooks/useUsers';

const INITIAL_FILTERS = { role: 'all', status: 'all' };

const EMPTY_FORM = {
    name: '',
    username: '',
    email: '',
    password: '',
    role: 'viewer',
    agencyId: '',
};

const ROLE_META = {
    admin: { label: 'Admin', bg: tokens.neutralTint, color: tokens.ink },
    editor: { label: 'Editor', bg: tokens.surfaceMuted, color: tokens.ink },
    viewer: { label: 'Viewer', bg: tokens.surfaceMuted, color: tokens.inkSoft },
};

function formatDate(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function UsersPage({ showHeader = true }) {
    const { isAdmin, actor } = useAuth();
    const { users = [], isLoading, isError, error } = useUsers();
    const { agencies = [] } = useAgencies();
    const createMutation = useCreateUser();
    const updateStatusMutation = useUpdateUserStatus();

    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formError, setFormError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [togglingId, setTogglingId] = useState(null);
    const [pendingStatusChange, setPendingStatusChange] = useState(null);

    const agenciesById = useMemo(() => {
        const map = new Map();
        for (const ag of agencies) {
            if (ag?.id) map.set(ag.id, ag.name);
        }
        return map;
    }, [agencies]);

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        return users.filter((u) => {
            const isActive = Boolean(u.active);
            if (filters.role !== 'all' && u.role !== filters.role) return false;
            if (filters.status === 'active' && !isActive) return false;
            if (filters.status === 'inactive' && isActive) return false;

            if (q) {
                const agencyName = u.agencyId ? agenciesById.get(u.agencyId) || '' : '';
                const matched = [u.name, u.username, u.email, u.role, agencyName]
                    .filter(Boolean)
                    .some((v) => String(v).toLowerCase().includes(q));
                if (!matched) return false;
            }
            return true;
        });
    }, [users, search, filters, agenciesById]);

    const paginatedUsers = useMemo(
        () => filteredUsers.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredUsers, page, rowsPerPage],
    );

    if (!isAdmin) {
        return (
            <Box sx={{ width: '100%' }}>
                <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                    Users management is only available to admins.
                </Alert>
            </Box>
        );
    }

    const openAddDialog = () => {
        createMutation.reset();
        setForm(EMPTY_FORM);
        setFormError('');
        setShowPassword(false);
        setDialogOpen(true);
    };

    const closeDialog = () => {
        if (createMutation.isPending) return;
        setDialogOpen(false);
        setFormError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');

        const name = form.name.trim();
        const username = form.username.trim().toLowerCase();
        const email = form.email.trim().toLowerCase();
        const password = form.password;

        if (name.length < 2) {
            setFormError('Name must be at least 2 characters.');
            return;
        }
        if (username.length < 2) {
            setFormError('Username must be at least 2 characters.');
            return;
        }
        if (!/^[a-z0-9._-]+$/.test(username)) {
            setFormError('Username can only contain letters, numbers, ., _, -.');
            return;
        }
        if (!email) {
            setFormError('Email is required.');
            return;
        }
        if (password.length < 8) {
            setFormError('Password must be at least 8 characters.');
            return;
        }

        try {
            await createMutation.mutateAsync({
                name,
                username,
                email,
                password,
                role: form.role,
                agencyId: form.role === 'admin' ? null : form.agencyId || null,
            });
            setDialogOpen(false);
            setForm(EMPTY_FORM);
        } catch (err) {
            setFormError(err?.message || 'Failed to create user.');
        }
    };

    const requestToggleActive = (userRow) => {
        if (!userRow?.id || togglingId) return;
        const isActive = Boolean(userRow.active);
        if (actor?.id === userRow.id && isActive) return;
        setPendingStatusChange({ userRow, nextActive: !isActive });
    };

    const confirmToggleActive = async () => {
        if (!pendingStatusChange?.userRow?.id || togglingId) return;
        const { userRow, nextActive } = pendingStatusChange;
        if (actor?.id === userRow.id && !nextActive) return;

        setTogglingId(userRow.id);
        try {
            await updateStatusMutation.mutateAsync({
                id: userRow.id,
                active: nextActive,
            });
            setPendingStatusChange(null);
        } finally {
            setTogglingId(null);
        }
    };

    const hasActiveFilter =
        Boolean(search.trim()) || filters.role !== 'all' || filters.status !== 'all';

    const resetFilters = () => {
        setSearch('');
        setFilters(INITIAL_FILTERS);
        setPage(0);
    };

    const newUserButton = (
        <Button
            variant="contained"
            startIcon={<AddIcon fontSize="small" />}
            onClick={openAddDialog}
            sx={{
                bgcolor: tokens.accent,
                color: '#FAFAFA',
                borderRadius: '8px',
                px: 2.2,
                py: 0.95,
                fontSize: 13,
                fontWeight: 500,
                whiteSpace: 'nowrap',
                flexShrink: 0,
                boxShadow: 'none',
                '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
            }}
        >
            New User
        </Button>
    );

    const toolbarControls = (
        <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            flexWrap={{ xs: 'wrap', lg: 'nowrap' }}
            useFlexGap
        >
            <FormControl size="small" sx={{ minWidth: 125, flexShrink: 0 }}>
                <InputLabel>Role</InputLabel>
                <Select
                    label="Role"
                    value={filters.role}
                    onChange={(e) => {
                        setFilters((prev) => ({ ...prev, role: e.target.value }));
                        setPage(0);
                    }}
                    sx={{ bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13 }}
                >
                    <MenuItem value="all">All Roles</MenuItem>
                    <MenuItem value="admin">Admin</MenuItem>
                    <MenuItem value="editor">Editor</MenuItem>
                    <MenuItem value="viewer">Viewer</MenuItem>
                </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 132, flexShrink: 0 }}>
                <InputLabel>Status</InputLabel>
                <Select
                    label="Status"
                    value={filters.status}
                    onChange={(e) => {
                        setFilters((prev) => ({ ...prev, status: e.target.value }));
                        setPage(0);
                    }}
                    sx={{ bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13 }}
                >
                    <MenuItem value="all">All Statuses</MenuItem>
                    <MenuItem value="active">Active</MenuItem>
                    <MenuItem value="inactive">Inactive</MenuItem>
                </Select>
            </FormControl>

            <TextField
                size="small"
                value={search}
                onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                }}
                placeholder="Search user..."
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                        </InputAdornment>
                    ),
                }}
                sx={{
                    width: { xs: '100%', sm: 205 },
                    flexShrink: 0,
                    '& .MuiOutlinedInput-root': {
                        bgcolor: tokens.bg,
                        borderRadius: '8px',
                        fontSize: 13,
                        '& fieldset': { borderColor: tokens.line },
                        '&:hover fieldset': { borderColor: tokens.inkSoft },
                        '&.Mui-focused fieldset': { borderColor: tokens.accent },
                    },
                }}
            />

            {hasActiveFilter && (
                <Tooltip disableInteractive title="Reset filters">
                    <IconButton
                        size="small"
                        onClick={resetFilters}
                        sx={{
                            border: `1px solid ${tokens.line}`,
                            borderRadius: '8px',
                            color: tokens.inkSoft,
                            bgcolor: tokens.paper,
                            flexShrink: 0,
                            '&:hover': { bgcolor: tokens.surfaceMuted, color: tokens.ink },
                        }}
                    >
                        <RestartAltIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            )}

            {newUserButton}
        </Stack>
    );

    const headerCellSx = {
        px: 2,
        py: 1.5,
        fontSize: 12,
        fontWeight: 600,
        color: tokens.ink,
        borderBottom: `1px solid ${tokens.line}`,
        borderRight: `1px solid ${tokens.line}`,
        whiteSpace: 'nowrap',
    };

    return (
        <Box sx={{ width: '100%' }}>
            {showHeader ? (
                <PageHeaderBanner
                    title="Users"
                    subtitle="Manage portal user accounts, roles, and agency assignments."
                    action={toolbarControls}
                />
            ) : (
                <Box
                    sx={{
                        display: 'flex',
                        flexWrap: { xs: 'wrap', md: 'nowrap' },
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 1.5,
                        mb: 2,
                    }}
                >
                    <Typography
                        sx={{
                            fontFamily: 'inherit',
                            fontSize: 21,
                            fontWeight: 500,
                            lineHeight: 1.2,
                            color: tokens.ink,
                            whiteSpace: 'nowrap',
                        }}
                    >
                        Users
                    </Typography>
                    {toolbarControls}
                </Box>
            )}

            {(isError || updateStatusMutation.isError) && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {error?.message ||
                        updateStatusMutation.error?.message ||
                        'Could not process user request.'}
                </Alert>
            )}

            <Paper
                elevation={0}
                sx={{
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '10px',
                    overflow: 'hidden',
                }}
            >
                <TableContainer sx={{ width: '100%', overflowX: 'auto' }}>
                    <Table sx={{ minWidth: 740, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell align="left" sx={{ ...headerCellSx, width: '32%' }}>
                                    User
                                </TableCell>
                                <TableCell align="center" sx={{ ...headerCellSx, width: '15%' }}>
                                    Role
                                </TableCell>
                                <TableCell align="left" sx={{ ...headerCellSx, width: '21%' }}>
                                    Agency Scope
                                </TableCell>
                                <TableCell align="center" sx={{ ...headerCellSx, width: '16%' }}>
                                    Created Date
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{ ...headerCellSx, width: '16%', borderRight: 'none' }}
                                >
                                    Status
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading users...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedUsers.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No users yet.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedUsers.map((row) => {
                                    const isActive = Boolean(row.active);
                                    const isSelf = actor?.id === row.id;
                                    const roleMeta = ROLE_META[row.role] || ROLE_META.viewer;
                                    const agencyName = row.agencyId
                                        ? agenciesById.get(row.agencyId) || 'Assigned Agency'
                                        : 'All (Internal)';

                                    return (
                                        <TableRow
                                            key={row.id}
                                            hover
                                            sx={{
                                                '&:hover': { bgcolor: tokens.bg },
                                                '& td': {
                                                    borderBottom: `1px solid ${tokens.line}`,
                                                    verticalAlign: 'middle',
                                                    py: 1.4,
                                                },
                                            }}
                                        >
                                            <TableCell align="left" sx={{ px: 2, borderRight: `1px solid ${tokens.line}` }}>
                                                <Stack direction="row" spacing={0.75} alignItems="center">
                                                    <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                                        {row.name}
                                                    </Typography>
                                                    {isSelf && (
                                                        <Chip
                                                            size="small"
                                                            label="You"
                                                            sx={{
                                                                height: 19,
                                                                fontSize: 10.5,
                                                                fontWeight: 600,
                                                                bgcolor: tokens.surfaceMuted,
                                                                border: `1px solid ${tokens.line}`,
                                                            }}
                                                        />
                                                    )}
                                                </Stack>
                                                <Typography noWrap sx={{ fontSize: 12, color: tokens.inkSoft, mt: 0.2 }}>
                                                    {row.email}
                                                    {row.username ? ` · @${row.username}` : ''}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Chip
                                                    size="small"
                                                    label={roleMeta.label}
                                                    sx={{
                                                        minWidth: 74,
                                                        bgcolor: roleMeta.bg,
                                                        color: roleMeta.color,
                                                        border: `1px solid ${tokens.line}`,
                                                        fontWeight: 600,
                                                        fontSize: 11.5,
                                                    }}
                                                />
                                            </TableCell>

                                            <TableCell align="left" sx={{ px: 2, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ fontSize: 13, color: tokens.ink }}>
                                                    {agencyName}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center" sx={{ px: 2, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 12.5,
                                                        color: tokens.inkSoft,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {formatDate(row.createdAt)}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center" sx={{ px: 1.5 }}>
                                                <Tooltip
                                                    disableInteractive
                                                    title={isSelf ? 'You cannot deactivate your own account' : ''}
                                                    placement="top"
                                                >
                                                    <Box
                                                        sx={{
                                                            display: 'flex',
                                                            justifyContent: 'center',
                                                            alignItems: 'center',
                                                            width: 92,
                                                            mx: 'auto',
                                                        }}
                                                    >
                                                        <StatusToggle
                                                            checked={isActive}
                                                            disabled={isSelf}
                                                            pending={togglingId === row.id}
                                                            onChange={() => requestToggleActive(row)}
                                                        />
                                                    </Box>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>

                <TablePagination
                    component="div"
                    count={filteredUsers.length}
                    page={page}
                    onPageChange={(_, nextPage) => setPage(nextPage)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    rowsPerPageOptions={[5, 10, 25]}
                    sx={{
                        borderTop: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        color: tokens.inkSoft,
                        fontSize: 12.5,
                    }}
                />
            </Paper>

            <Dialog
                open={dialogOpen}
                onClose={closeDialog}
                fullWidth
                maxWidth="xs"
                PaperProps={{
                    elevation: 0,
                    sx: {
                        bgcolor: tokens.paper,
                        border: `1px solid ${tokens.line}`,
                        borderRadius: '12px',
                        overflow: 'hidden',
                    },
                }}
            >
                <Box component="form" onSubmit={handleSubmit}>
                    <DialogTitle
                        sx={{
                            fontFamily: 'inherit',
                            fontSize: 20,
                            fontWeight: 600,
                            letterSpacing: '-0.01em',
                            color: tokens.ink,
                            borderBottom: `1px solid ${tokens.line}`,
                        }}
                    >
                        New User
                    </DialogTitle>

                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2.5 }}>
                        {formError && <Alert severity="error">{formError}</Alert>}

                        <TextField
                            size="small"
                            label="Full Name"
                            required
                            fullWidth
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        />

                        <TextField
                            size="small"
                            label="Username"
                            required
                            fullWidth
                            helperText="Letters, numbers, ., _, -"
                            value={form.username}
                            onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                        />

                        <TextField
                            size="small"
                            label="Email Address"
                            type="email"
                            required
                            fullWidth
                            value={form.email}
                            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        />

                        <TextField
                            size="small"
                            label="Password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            fullWidth
                            helperText="Minimum 8 characters"
                            value={form.password}
                            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                            InputProps={{
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconButton
                                            size="small"
                                            type="button"
                                            onClick={() => setShowPassword((s) => !s)}
                                            edge="end"
                                        >
                                            {showPassword ? (
                                                <VisibilityOff fontSize="small" />
                                            ) : (
                                                <Visibility fontSize="small" />
                                            )}
                                        </IconButton>
                                    </InputAdornment>
                                ),
                            }}
                        />

                        <FormControl size="small" fullWidth required>
                            <InputLabel>Role</InputLabel>
                            <Select
                                label="Role"
                                value={form.role}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        role: e.target.value,
                                        agencyId: e.target.value === 'admin' ? '' : f.agencyId,
                                    }))
                                }
                            >
                                <MenuItem value="viewer">Viewer</MenuItem>
                                <MenuItem value="editor">Editor</MenuItem>
                                <MenuItem value="admin">Admin</MenuItem>
                            </Select>
                        </FormControl>

                        {form.role !== 'admin' && (
                            <FormControl size="small" fullWidth>
                                <InputLabel>Agency (Optional)</InputLabel>
                                <Select
                                    label="Agency (Optional)"
                                    value={form.agencyId}
                                    onChange={(e) =>
                                        setForm((f) => ({ ...f, agencyId: e.target.value }))
                                    }
                                >
                                    <MenuItem value="">None (Internal User)</MenuItem>
                                    {agencies.map((ag) => (
                                        <MenuItem key={ag.id} value={ag.id}>
                                            {ag.name}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        )}
                    </DialogContent>

                    <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                        <Button
                            onClick={closeDialog}
                            disabled={createMutation.isPending}
                            sx={{ color: tokens.inkSoft }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={createMutation.isPending}
                            sx={{
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                '&:hover': { bgcolor: tokens.accentHover },
                            }}
                        >
                            {createMutation.isPending ? 'Creating...' : 'Create User'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            <Dialog
                open={Boolean(pendingStatusChange)}
                onClose={() => !togglingId && setPendingStatusChange(null)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
                    {pendingStatusChange?.nextActive ? 'Activate User' : 'Deactivate User'}
                </DialogTitle>
                <DialogContent>
                    <DialogContentText sx={{ fontSize: 13.5 }}>
                        Are you sure you want to mark{' '}
                        <strong>{pendingStatusChange?.userRow?.name}</strong> as{' '}
                        <strong>{pendingStatusChange?.nextActive ? 'Active' : 'Inactive'}</strong>?
                    </DialogContentText>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        onClick={() => setPendingStatusChange(null)}
                        disabled={Boolean(togglingId)}
                        sx={{ color: tokens.inkSoft, textTransform: 'none' }}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        color={pendingStatusChange?.nextActive ? 'primary' : 'error'}
                        disabled={Boolean(togglingId)}
                        onClick={confirmToggleActive}
                        sx={{ textTransform: 'none', boxShadow: 'none' }}
                    >
                        {togglingId ? 'Updating...' : 'Confirm'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
