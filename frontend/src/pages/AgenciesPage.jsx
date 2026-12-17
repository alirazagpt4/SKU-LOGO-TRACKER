import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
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
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { tokens } from '../theme/theme';
import { useAuth } from '../context/AuthContext';
import { useAgencies, useCreateAgency, useUpdateAgency } from '../hooks/useAgencies';

const INITIAL_FILTERS = {
    status: 'all',
};

const INITIAL_FORM = {
    name: '',
};

function getAgencyActiveState(row) {
    if (!row || typeof row !== 'object') return false;
    if (typeof row.active === 'boolean') return row.active;
    if (typeof row.isActive === 'boolean') return row.isActive;
    if (typeof row.status === 'string') {
        return row.status.trim().toLowerCase() !== 'inactive';
    }
    return true;
}

function StatusTickToggle({ isActive, disabled, isRowPending, onClick }) {
    return (
        <Tooltip
            disableInteractive
            title={isActive ? 'Active' : 'Inactive'}
            placement="top"
        >
            <IconButton
                size="small"
                type="button"
                disabled={disabled || isRowPending}
                onClick={(e) => {
                    e.stopPropagation();
                    onClick();
                }}
                aria-label={isActive ? 'Active, click to set inactive' : 'Inactive, click to set active'}
                sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    bgcolor: isActive ? tokens.accent : tokens.surfaceMuted,
                    color: isActive ? '#FAFAFA' : tokens.inkSoft,
                    border: `1px solid ${isActive ? tokens.accent : tokens.lineStrong}`,
                    transition:
                        'background-color 180ms ease, color 180ms ease, border-color 180ms ease, transform 160ms ease',
                    '&:hover': {
                        bgcolor: isActive ? tokens.accentHover : tokens.neutralTint,
                        color: isActive ? '#FAFAFA' : tokens.ink,
                        transform: 'scale(1.06)',
                    },
                    '&:active': {
                        transform: 'scale(0.94)',
                    },
                    '&.Mui-disabled': {
                        opacity: isRowPending ? 0.5 : isActive ? 0.85 : 0.65,
                        bgcolor: isActive ? tokens.accent : tokens.surfaceMuted,
                        color: isActive ? '#FAFAFA' : tokens.inkSoft,
                    },
                }}
            >
                {isActive ? (
                    <CheckIcon sx={{ fontSize: 15, strokeWidth: 2.5 }} />
                ) : (
                    <CloseIcon sx={{ fontSize: 15, strokeWidth: 2.5 }} />
                )}
            </IconButton>
        </Tooltip>
    );
}

export default function AgenciesPage() {
    const { isAdmin } = useAuth();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);
    const [togglingId, setTogglingId] = useState(null);

    const { agencies = [], isLoading, isError, error } = useAgencies();
    const createMutation = useCreateAgency();
    const updateMutation = useUpdateAgency();

    const filteredAgencies = useMemo(() => {
        const term = search.trim().toLowerCase();

        return agencies.filter((row) => {
            const isActive = getAgencyActiveState(row);

            if (filters.status === 'active' && !isActive) return false;
            if (filters.status === 'inactive' && isActive) return false;

            if (term) {
                const nameMatch = (row.name || '').toLowerCase().includes(term);
                if (!nameMatch) return false;
            }

            return true;
        });
    }, [agencies, search, filters.status]);

    const paginatedAgencies = useMemo(
        () => filteredAgencies.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredAgencies, page, rowsPerPage],
    );

    const handleToggleActive = async (row) => {
        if (!row?.id || !isAdmin || togglingId) return;
        const currentActive = getAgencyActiveState(row);
        const nextActive = !currentActive;
        setTogglingId(row.id);

        try {
            await updateMutation.mutateAsync({
                id: row.id,
                payload: {
                    active: nextActive,
                    isActive: nextActive,
                    status: nextActive ? 'active' : 'inactive',
                },
            });
        } finally {
            setTogglingId(null);
        }
    };

    const handleReset = () => {
        setSearch('');
        setFilters(INITIAL_FILTERS);
        setPage(0);
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        await createMutation.mutateAsync({
            name: form.name.trim(),
        });
        setForm(INITIAL_FORM);
        setOpenCreate(false);
    };

    const hasActiveFilter = Boolean(search.trim()) || filters.status !== 'all';

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Agencies"
                subtitle="Manage shoot agencies and active status availability."
                action={
                    isAdmin && (
                        <Button
                            variant="contained"
                            startIcon={<AddIcon fontSize="small" />}
                            onClick={() => setOpenCreate(true)}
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
                            New Agency
                        </Button>
                    )
                }
            />

            {(isError || updateMutation.isError) && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {error?.message || updateMutation.error?.message || 'Agency request failed.'}
                </Alert>
            )}

            <Paper
                elevation={0}
                sx={{
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '10px',
                    p: 1.5,
                    mb: 2,
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    justifyContent: 'space-between',
                    alignItems: { xs: 'stretch', sm: 'center' },
                    gap: 1.5,
                }}
            >
                <FormControl size="small" sx={{ minWidth: 165 }}>
                    <InputLabel>Status</InputLabel>
                    <Select
                        label="Status"
                        value={filters.status}
                        onChange={(e) => {
                            setFilters((prev) => ({ ...prev, status: e.target.value }));
                            setPage(0);
                        }}
                        sx={{
                            bgcolor: tokens.bg,
                            borderRadius: '8px',
                            fontSize: 13,
                        }}
                    >
                        <MenuItem value="all">All Agencies</MenuItem>
                        <MenuItem value="active">Active</MenuItem>
                        <MenuItem value="inactive">Inactive</MenuItem>
                    </Select>
                </FormControl>

                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(0);
                        }}
                        placeholder="Search agency name..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            minWidth: { xs: '100%', sm: 250 },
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
                        <Tooltip title="Reset filters">
                            <IconButton
                                size="small"
                                onClick={handleReset}
                                sx={{
                                    border: `1px solid ${tokens.line}`,
                                    borderRadius: '8px',
                                    color: tokens.inkSoft,
                                    '&:hover': { bgcolor: tokens.surfaceMuted, color: tokens.ink },
                                }}
                            >
                                <RestartAltIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    )}
                </Stack>
            </Paper>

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
                                <TableCell
                                    sx={{
                                        width: '44%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Agency Name
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '22%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Work Orders
                                </TableCell>
                                <TableCell
                                    align="right"
                                    sx={{
                                        width: '34%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Status
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={3} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading agencies...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedAgencies.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={3} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No agencies match the current filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedAgencies.map((row) => {
                                    const isActive = getAgencyActiveState(row);

                                    return (
                                        <TableRow
                                            key={row.id}
                                            hover
                                            sx={{
                                                '&:hover': { bgcolor: tokens.bg },
                                                '& td': {
                                                    borderBottom: `1px solid ${tokens.line}`,
                                                    verticalAlign: 'middle',
                                                    py: 1.5,
                                                },
                                            }}
                                        >
                                            <TableCell>
                                                <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                                    {row.name}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center">
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: 'inline-block',
                                                        px: 1.2,
                                                        py: 0.35,
                                                        borderRadius: '6px',
                                                        bgcolor: tokens.surfaceMuted,
                                                        border: `1px solid ${tokens.line}`,
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {row._count?.workOrders ?? 0}
                                                </Box>
                                            </TableCell>

                                            <TableCell align="right">
                                                <StatusTickToggle
                                                    isActive={isActive}
                                                    disabled={!isAdmin}
                                                    isRowPending={togglingId === row.id}
                                                    onClick={() => handleToggleActive(row)}
                                                />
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
                    count={filteredAgencies.length}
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
                open={openCreate}
                onClose={() => setOpenCreate(false)}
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
                <Box component="form" onSubmit={handleCreateSubmit}>
                    <DialogTitle
                        sx={{
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 26,
                            fontWeight: 700,
                            color: tokens.ink,
                            borderBottom: `1px solid ${tokens.line}`,
                        }}
                    >
                        New Agency
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2.5 }}>
                        {createMutation.isError && (
                            <Alert severity="error">
                                {createMutation.error?.message || 'Could not create agency.'}
                            </Alert>
                        )}
                        <TextField
                            label="Agency Name"
                            size="small"
                            required
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                        <Button
                            onClick={() => setOpenCreate(false)}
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
                            {createMutation.isPending ? 'Saving...' : 'Create'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>
        </Box>
    );
}
