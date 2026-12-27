import { useMemo, useState } from 'react';
import StatusToggle from '../components/StatusToggle';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    IconButton,
    InputAdornment,
    Paper,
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
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useContentTypes, useCreateContentType, useUpdateContentType } from '../hooks/useWorkOrders';

const EMPTY_FORM = { label: '', description: '' };

function slugify(label) {
    return label
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

function formatDate(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ContentTypesPage() {
    const { isAdmin } = useAuth();
    const { contentTypes = [], isLoading, isError, error } = useContentTypes({ includeInactive: true });
    const createMutation = useCreateContentType();
    const updateMutation = useUpdateContentType();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [togglingId, setTogglingId] = useState(null);
    const [pendingStatusChange, setPendingStatusChange] = useState(null);

    const filteredTypes = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return contentTypes;
        return contentTypes.filter((ct) =>
            [ct.label, ct.key, ct.description]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q)),
        );
    }, [contentTypes, search]);

    const paginatedTypes = useMemo(
        () => filteredTypes.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredTypes, page, rowsPerPage],
    );

    if (!isAdmin) {
        return (
            <Box sx={{ width: '100%' }}>
                <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                    Content Type Management is only available to admins.
                </Alert>
            </Box>
        );
    }

    const openAddDialog = () => {
        createMutation.reset();
        setEditingId(null);
        setForm(EMPTY_FORM);
        setDialogOpen(true);
    };

    const openEditDialog = (ct) => {
        updateMutation.reset();
        setEditingId(ct.id);
        setForm({ label: ct.label, description: ct.description || '' });
        setDialogOpen(true);
    };

    const closeDialog = () => {
        if (createMutation.isPending || updateMutation.isPending) return;
        setDialogOpen(false);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const label = form.label.trim();
        if (!label) return;

        if (editingId) {
            await updateMutation.mutateAsync({
                id: editingId,
                payload: { label, description: form.description.trim() || null },
            });
        } else {
            await createMutation.mutateAsync({
                key: slugify(label),
                label,
                description: form.description.trim() || null,
            });
        }
        setDialogOpen(false);
    };

    const requestToggleActive = (ct) => {
        if (!ct?.id || togglingId) return;
        const nextActive = !Boolean(ct.active);
        setPendingStatusChange({ ct, nextActive });
    };

    const confirmToggleActive = async () => {
        if (!pendingStatusChange?.ct?.id || togglingId) return;
        const { ct, nextActive } = pendingStatusChange;
        setTogglingId(ct.id);
        try {
            await updateMutation.mutateAsync({
                id: ct.id,
                payload: { active: nextActive },
            });
            setPendingStatusChange(null);
        } finally {
            setTogglingId(null);
        }
    };

    const activeError = createMutation.error || updateMutation.error;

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
            <PageHeaderBanner
                title="Content Type Management"
                subtitle="Manage deliverable content types and active availability."
                action={
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                        <TextField
                            size="small"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(0);
                            }}
                            placeholder="Search content type..."
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                    </InputAdornment>
                                ),
                            }}
                            sx={{
                                minWidth: { xs: '100%', sm: 230 },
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
                        {search && (
                            <Tooltip disableInteractive title="Clear search">
                                <IconButton
                                    size="small"
                                    onClick={() => {
                                        setSearch('');
                                        setPage(0);
                                    }}
                                    sx={{
                                        border: `1px solid ${tokens.line}`,
                                        borderRadius: '8px',
                                        color: tokens.inkSoft,
                                        bgcolor: tokens.paper,
                                        '&:hover': { bgcolor: tokens.surfaceMuted, color: tokens.ink },
                                    }}
                                >
                                    <RestartAltIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        )}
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
                                boxShadow: 'none',
                                '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                            }}
                        >
                            Add Content Type
                        </Button>
                    </Stack>
                }
            />

            {isError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {error?.message || 'Could not load content types.'}
                </Alert>
            )}

            {/* Fixed-Column Table Symmetry */}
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
                    <Table sx={{ minWidth: 680, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell align="left" sx={{ ...headerCellSx, width: '48%' }}>
                                    Content Type
                                </TableCell>
                                <TableCell align="center" sx={{ ...headerCellSx, width: '22%' }}>
                                    Created Date
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{ ...headerCellSx, width: '30%', borderRight: 'none' }}
                                >
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={3} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading content types...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedTypes.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={3} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No content types yet.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedTypes.map((ct) => {
                                    const isActive = Boolean(ct.active);

                                    return (
                                        <TableRow
                                            key={ct.id}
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
                                                <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                                    {ct.label}
                                                </Typography>
                                                {ct.description && (
                                                    <Typography noWrap sx={{ fontSize: 12, color: tokens.inkSoft, mt: 0.2 }}>
                                                        {ct.description}
                                                    </Typography>
                                                )}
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
                                                    {formatDate(ct.createdAt)}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center" sx={{ px: 1.5 }}>
                                                <Box
                                                    sx={{
                                                        display: 'grid',
                                                        gridTemplateColumns: '30px 92px',
                                                        gap: 0.75,
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        mx: 'auto',
                                                    }}
                                                >
                                                    <Tooltip disableInteractive title="Edit content type" placement="top">
                                                        <IconButton
                                                            size="small"
                                                            type="button"
                                                            onClick={() => openEditDialog(ct)}
                                                            aria-label="Edit content type"
                                                            sx={{
                                                                width: 30,
                                                                height: 30,
                                                                borderRadius: '8px',
                                                                border: `1px solid ${tokens.line}`,
                                                                bgcolor: tokens.paper,
                                                                color: tokens.inkSoft,
                                                                '&:hover': {
                                                                    bgcolor: tokens.surfaceMuted,
                                                                    borderColor: tokens.inkSoft,
                                                                    color: tokens.ink,
                                                                },
                                                            }}
                                                        >
                                                            <EditOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </IconButton>
                                                    </Tooltip>

                                                    <Box
                                                        sx={{
                                                            display: 'flex',
                                                            justifyContent: 'center',
                                                            alignItems: 'center',
                                                            width: 92,
                                                        }}
                                                    >
                                                        <StatusToggle
                                                            checked={isActive}
                                                            pending={togglingId === ct.id}
                                                            onChange={() => requestToggleActive(ct)}
                                                        />
                                                    </Box>
                                                </Box>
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
                    count={filteredTypes.length}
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
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 26,
                            fontWeight: 700,
                            color: tokens.ink,
                            borderBottom: `1px solid ${tokens.line}`,
                        }}
                    >
                        {editingId ? 'Edit Content Type' : 'Add Content Type'}
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2.5 }}>
                        {activeError && (
                            <Alert severity="error">{activeError.message || 'Could not save content type.'}</Alert>
                        )}
                        <TextField
                            size="small"
                            label="Content Type Name"
                            required
                            fullWidth
                            value={form.label}
                            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                        />
                        <TextField
                            size="small"
                            label="Description (optional)"
                            multiline
                            minRows={2}
                            fullWidth
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                        <Button
                            onClick={closeDialog}
                            disabled={createMutation.isPending || updateMutation.isPending}
                            sx={{ color: tokens.inkSoft }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={createMutation.isPending || updateMutation.isPending}
                            sx={{
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                '&:hover': { bgcolor: tokens.accentHover },
                            }}
                        >
                            {createMutation.isPending || updateMutation.isPending ? 'Saving...' : 'Save'}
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
                    {pendingStatusChange?.nextActive ? 'Activate Content Type' : 'Deactivate Content Type'}
                </DialogTitle>
                <DialogContent>
                    <DialogContentText sx={{ fontSize: 13.5 }}>
                        Are you sure you want to mark{' '}
                        <strong>{pendingStatusChange?.ct?.label}</strong> as{' '}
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
