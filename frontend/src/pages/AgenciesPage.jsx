import { useEffect, useMemo, useState } from 'react';
import StatusToggle from '../components/StatusToggle';
import { useQuery } from '@tanstack/react-query';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControl,
    FormControlLabel,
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
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { tokens } from '../theme/theme';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import { useAgencies, useCreateAgency, useUpdateAgency } from '../hooks/useAgencies';

const INITIAL_FILTERS = {
    status: 'all',
};

const SHOOT_OPTIONS = [
    { shootType: 'web_shoot', label: 'Web Shoot' },
    { shootType: 'ai_shoot', label: 'AI Shoot' },
];

function formatAmount(val) {
    if (val === null || val === undefined || val === '') return '—';
    const num = Number(val);
    if (!Number.isFinite(num)) return String(val);
    return `Rs. ${num.toLocaleString()}`;
}

function getAgencyActiveState(row) {
    if (!row || typeof row !== 'object') return false;
    if (typeof row.active === 'boolean') return row.active;
    if (typeof row.isActive === 'boolean') return row.isActive;
    if (typeof row.status === 'string') {
        return row.status.trim().toLowerCase() !== 'inactive';
    }
    return true;
}

function extractContentTypes(data) {
    const raw = Array.isArray(data)
        ? data
        : Array.isArray(data?.contentTypes)
            ? data.contentTypes
            : Array.isArray(data?.data)
                ? data.data
                : [];
    return raw.filter((item) => item && item.active !== false);
}

function buildInitialForm(agency = null, contentTypes = []) {
    const shootMap = new Map(
        (agency?.shootRates || []).map((item) => [item.shootType, item]),
    );
    const contentMap = new Map(
        (agency?.contentRates || []).map((item) => [item.contentTypeId, item]),
    );

    const shootRates = SHOOT_OPTIONS.map((opt) => {
        const existing = shootMap.get(opt.shootType);
        const enabled = Boolean(existing?.enabled);
        return {
            shootType: opt.shootType,
            label: opt.label,
            enabled,
            price:
                enabled && existing?.price !== null && existing?.price !== undefined
                    ? String(existing.price)
                    : '',
        };
    });

    const contentRates = contentTypes.map((ct) => {
        const existing = contentMap.get(ct.id);
        const enabled = Boolean(existing?.enabled);
        return {
            contentTypeId: ct.id,
            key: ct.key,
            label: ct.label,
            enabled,
            price:
                enabled && existing?.price !== null && existing?.price !== undefined
                    ? String(existing.price)
                    : '',
        };
    });

    return {
        name: agency?.name || '',
        pocName: agency?.pocName || '',
        pocPhone: agency?.pocPhone || '',
        active: agency ? getAgencyActiveState(agency) : true,
        shootRates,
        contentRates,
    };
}

function DetailCard({ label, value, monospace = false, children }) {
    return (
        <Box
            sx={{
                p: 1.5,
                borderRadius: '8px',
                bgcolor: tokens.paper,
                border: `1px solid ${tokens.line}`,
                minWidth: 0,
            }}
        >
            <Typography sx={{ fontSize: 11, color: tokens.inkSoft, mb: children ? 0.5 : 0.25 }}>
                {label}
            </Typography>
            {children ?? (
                <Typography
                    noWrap
                    sx={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: tokens.ink,
                        ...(monospace ? { fontVariantNumeric: 'tabular-nums' } : {}),
                    }}
                >
                    {value || '—'}
                </Typography>
            )}
        </Box>
    );
}

export default function AgenciesPage() {
    const { isAdmin } = useAuth();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [viewingAgency, setViewingAgency] = useState(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingAgency, setEditingAgency] = useState(null);
    const [formError, setFormError] = useState('');
    const [form, setForm] = useState(() => buildInitialForm(null, []));
    const [togglingId, setTogglingId] = useState(null);

    const { agencies = [], isLoading, isError, error } = useAgencies();
    const { data: contentTypesData } = useQuery({
        queryKey: ['content-types', { active: true }],
        queryFn: () => apiClient.get('/content-types', { active: true }),
        retry: false,
    });

    const activeContentTypes = useMemo(
        () => extractContentTypes(contentTypesData),
        [contentTypesData],
    );

    const contentTypeLabelMap = useMemo(() => {
        const map = new Map();
        for (const ct of activeContentTypes) {
            map.set(ct.id, ct.label || ct.key || 'Content Type');
        }
        return map;
    }, [activeContentTypes]);

    const createMutation = useCreateAgency();
    const updateMutation = useUpdateAgency();

    useEffect(() => {
        if (dialogOpen) {
            setForm(buildInitialForm(editingAgency, activeContentTypes));
            setFormError('');
        }
    }, [dialogOpen, editingAgency, activeContentTypes]);

    const activeViewingAgency = useMemo(() => {
        if (!viewingAgency?.id) return null;
        return agencies.find((ag) => ag.id === viewingAgency.id) || viewingAgency;
    }, [agencies, viewingAgency]);

    const filteredAgencies = useMemo(() => {
        const term = search.trim().toLowerCase();

        return agencies.filter((row) => {
            const isActive = getAgencyActiveState(row);

            if (filters.status === 'active' && !isActive) return false;
            if (filters.status === 'inactive' && isActive) return false;

            if (term) {
                const nameMatch = (row.name || '').toLowerCase().includes(term);
                const pocMatch = (row.pocName || '').toLowerCase().includes(term);
                const phoneMatch = (row.pocPhone || '').toLowerCase().includes(term);
                if (!nameMatch && !pocMatch && !phoneMatch) return false;
            }

            return true;
        });
    }, [agencies, search, filters.status]);

    const paginatedAgencies = useMemo(
        () => filteredAgencies.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredAgencies, page, rowsPerPage],
    );

    const handleOpenCreate = () => {
        setEditingAgency(null);
        setDialogOpen(true);
    };

    const handleOpenEdit = (row) => {
        setViewingAgency(null);
        setEditingAgency(row);
        setDialogOpen(true);
    };

    const handleCloseDialog = () => {
        if (createMutation.isPending || updateMutation.isPending) return;
        setDialogOpen(false);
        setEditingAgency(null);
        setFormError('');
    };

    const handleToggleActive = async (row) => {
        if (!row?.id || !isAdmin || togglingId) return;
        const currentActive = getAgencyActiveState(row);
        const nextActive = !currentActive;
        setTogglingId(row.id);

        try {
            await updateMutation.mutateAsync({
                id: row.id,
                payload: { active: nextActive },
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

    const handleShootRateToggle = (shootType, checked) => {
        setForm((prev) => ({
            ...prev,
            shootRates: prev.shootRates.map((item) =>
                item.shootType === shootType
                    ? { ...item, enabled: checked, price: checked ? item.price : '' }
                    : item,
            ),
        }));
    };

    const handleShootRatePriceChange = (shootType, value) => {
        setForm((prev) => ({
            ...prev,
            shootRates: prev.shootRates.map((item) =>
                item.shootType === shootType ? { ...item, price: value } : item,
            ),
        }));
    };

    const handleContentRateToggle = (contentTypeId, checked) => {
        setForm((prev) => ({
            ...prev,
            contentRates: prev.contentRates.map((item) =>
                item.contentTypeId === contentTypeId
                    ? { ...item, enabled: checked, price: checked ? item.price : '' }
                    : item,
            ),
        }));
    };

    const handleContentRatePriceChange = (contentTypeId, value) => {
        setForm((prev) => ({
            ...prev,
            contentRates: prev.contentRates.map((item) =>
                item.contentTypeId === contentTypeId ? { ...item, price: value } : item,
            ),
        }));
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        setFormError('');

        const trimmedName = form.name.trim();
        if (!trimmedName) {
            setFormError('Agency name is required.');
            return;
        }

        const shootRatesPayload = [];
        for (const item of form.shootRates) {
            if (!item.enabled) {
                shootRatesPayload.push({ shootType: item.shootType, enabled: false, price: null });
                continue;
            }
            const parsed = Number(item.price);
            if (item.price === '' || !Number.isFinite(parsed) || parsed < 0) {
                setFormError(`Please enter a valid non-negative price for ${item.label}.`);
                return;
            }
            shootRatesPayload.push({ shootType: item.shootType, enabled: true, price: parsed });
        }

        const contentRatesPayload = [];
        for (const item of form.contentRates) {
            if (!item.enabled) {
                contentRatesPayload.push({
                    contentTypeId: item.contentTypeId,
                    enabled: false,
                    price: null,
                });
                continue;
            }
            const parsed = Number(item.price);
            if (item.price === '' || !Number.isFinite(parsed) || parsed < 0) {
                setFormError(`Please enter a valid non-negative price for ${item.label}.`);
                return;
            }
            contentRatesPayload.push({
                contentTypeId: item.contentTypeId,
                enabled: true,
                price: parsed,
            });
        }

        const payload = {
            name: trimmedName,
            pocName: form.pocName.trim() || null,
            pocPhone: form.pocPhone.trim() || null,
            active: form.active,
            priceList: {
                shootRates: shootRatesPayload,
                contentRates: contentRatesPayload,
            },
        };

        try {
            if (editingAgency?.id) {
                await updateMutation.mutateAsync({ id: editingAgency.id, payload });
            } else {
                await createMutation.mutateAsync(payload);
            }
            setDialogOpen(false);
            setEditingAgency(null);
        } catch (err) {
            setFormError(err?.message || 'Failed to save agency.');
        }
    };

    const isSaving = createMutation.isPending || updateMutation.isPending;
    const hasActiveFilter = Boolean(search.trim()) || filters.status !== 'all';

    const headerCellSx = {
        px: 1.75,
        py: 1.5,
        fontSize: 12,
        fontWeight: 600,
        color: tokens.ink,
        borderBottom: `1px solid ${tokens.line}`,
        borderRight: `1px solid ${tokens.line}`,
        whiteSpace: 'nowrap',
    };

    const viewingShootMap = useMemo(
        () => new Map((activeViewingAgency?.shootRates || []).map((r) => [r.shootType, r])),
        [activeViewingAgency],
    );
    const viewingContentRates = useMemo(
        () => (activeViewingAgency?.contentRates || []).filter((r) => r.enabled),
        [activeViewingAgency],
    );

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Agencies"
                subtitle="Manage shoot agencies, point of contact details, and rate cards."
                action={
                    isAdmin && (
                        <Button
                            variant="contained"
                            startIcon={<AddIcon fontSize="small" />}
                            onClick={handleOpenCreate}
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
                        sx={{ bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13 }}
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
                        placeholder="Search agency, POC, or phone..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            minWidth: { xs: '100%', sm: 260 },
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
                                <TableCell align="left" sx={{ ...headerCellSx, width: '48%' }}>
                                    Agency Name
                                </TableCell>
                                <TableCell align="center" sx={{ ...headerCellSx, width: '18%' }}>
                                    Orders
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{ ...headerCellSx, width: '34%', borderRight: 'none' }}
                                >
                                    Actions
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
                                                    py: 1.4,
                                                },
                                            }}
                                        >
                                            <TableCell align="left" sx={{ px: 1.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                                    {row.name}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: 'inline-block',
                                                        minWidth: 44,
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

                                            <TableCell align="center" sx={{ px: 1.5 }}>
                                                <Box
                                                    sx={{
                                                        display: 'grid',
                                                        gridTemplateColumns: isAdmin
                                                            ? '30px 30px 92px'
                                                            : '30px 92px',
                                                        gap: 0.75,
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        mx: 'auto',
                                                    }}
                                                >
                                                    <Tooltip title="View POC & rate card">
                                                        <IconButton
                                                            size="small"
                                                            type="button"
                                                            onClick={() => setViewingAgency(row)}
                                                            aria-label="View agency details"
                                                            sx={{
                                                                width: 30,
                                                                height: 30,
                                                                borderRadius: '8px',
                                                                border: `1px solid ${tokens.line}`,
                                                                bgcolor: tokens.paper,
                                                                color: tokens.ink,
                                                                '&:hover': {
                                                                    bgcolor: tokens.accent,
                                                                    borderColor: tokens.accent,
                                                                    color: '#FAFAFA',
                                                                },
                                                            }}
                                                        >
                                                            <VisibilityOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </IconButton>
                                                    </Tooltip>

                                                    {isAdmin && (
                                                        <Tooltip title="Edit POC & Price List">
                                                            <IconButton
                                                                size="small"
                                                                type="button"
                                                                onClick={() => handleOpenEdit(row)}
                                                                aria-label="Edit agency"
                                                                sx={{
                                                                    width: 30,
                                                                    height: 30,
                                                                    borderRadius: '8px',
                                                                    border: `1px solid ${tokens.line}`,
                                                                    bgcolor: tokens.paper,
                                                                    color: tokens.inkSoft,
                                                                    '&:hover': {
                                                                        bgcolor: tokens.surfaceMuted,
                                                                        color: tokens.ink,
                                                                    },
                                                                }}
                                                            >
                                                                <EditOutlinedIcon sx={{ fontSize: 15 }} />
                                                            </IconButton>
                                                        </Tooltip>
                                                    )}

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
                                                            disabled={!isAdmin}
                                                            pending={togglingId === row.id}
                                                            onChange={() => handleToggleActive(row)}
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

            {/* View POC & Rate Card Modal */}
            <Dialog
                open={Boolean(activeViewingAgency)}
                onClose={() => setViewingAgency(null)}
                fullWidth
                maxWidth="sm"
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
                <DialogTitle
                    sx={{
                        px: 3,
                        py: 2,
                        borderBottom: `1px solid ${tokens.line}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                    }}
                >
                    <Box sx={{ minWidth: 0 }}>
                        <Typography
                            noWrap
                            sx={{
                                fontFamily: '"Cormorant Garamond", "Georgia", serif',
                                fontSize: 28,
                                fontWeight: 700,
                                lineHeight: 1.15,
                                color: tokens.ink,
                            }}
                        >
                            {activeViewingAgency?.name || 'Agency'}
                        </Typography>
                        <Typography noWrap sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.25 }}>
                            POC & Rate Card Details
                        </Typography>
                    </Box>

                    <Chip
                        size="small"
                        label={getAgencyActiveState(activeViewingAgency) ? 'Active' : 'Inactive'}
                        sx={{
                            border: `1px solid ${tokens.line}`,
                            fontWeight: 600,
                            fontSize: 11.5,
                            bgcolor: getAgencyActiveState(activeViewingAgency)
                                ? tokens.surfaceMuted
                                : tokens.coralTint,
                            color: getAgencyActiveState(activeViewingAgency)
                                ? tokens.ink
                                : tokens.coralText,
                        }}
                    />
                </DialogTitle>

                <DialogContent sx={{ px: 3, py: 2.5, bgcolor: tokens.bg }}>
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                            gap: 1.25,
                            mb: 2,
                        }}
                    >
                        <DetailCard label="POC Name" value={activeViewingAgency?.pocName} />
                        <DetailCard label="POC Phone" value={activeViewingAgency?.pocPhone} monospace />
                    </Box>

                    <Stack spacing={1.75}>
                        <Box>
                            <Typography sx={{ fontSize: 12, fontWeight: 700, color: tokens.ink, mb: 0.75 }}>
                                Shoot Rates (Web & AI)
                            </Typography>
                            <TableContainer
                                component={Paper}
                                elevation={0}
                                sx={{ border: `1px solid ${tokens.line}`, borderRadius: '8px', bgcolor: tokens.paper }}
                            >
                                <Table size="small">
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                            <TableCell sx={{ fontSize: 11.5, fontWeight: 600, borderRight: `1px solid ${tokens.line}` }}>
                                                Type
                                            </TableCell>
                                            <TableCell align="right" sx={{ fontSize: 11.5, fontWeight: 600 }}>
                                                Rate
                                            </TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {SHOOT_OPTIONS.map((opt) => {
                                            const sr = viewingShootMap.get(opt.shootType);
                                            return (
                                                <TableRow key={opt.shootType}>
                                                    <TableCell sx={{ fontSize: 12.5, borderRight: `1px solid ${tokens.line}` }}>
                                                        {opt.label}
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                                                        {sr?.enabled ? formatAmount(sr.price) : 'Disabled'}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>

                        <Box>
                            <Typography sx={{ fontSize: 12, fontWeight: 700, color: tokens.ink, mb: 0.75 }}>
                                Social Media Content Type Rates ({viewingContentRates.length} active)
                            </Typography>
                            {viewingContentRates.length === 0 ? (
                                <Paper
                                    elevation={0}
                                    sx={{ p: 1.5, borderRadius: '8px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}
                                >
                                    <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                        No active content type rates configured.
                                    </Typography>
                                </Paper>
                            ) : (
                                <TableContainer
                                    component={Paper}
                                    elevation={0}
                                    sx={{ border: `1px solid ${tokens.line}`, borderRadius: '8px', bgcolor: tokens.paper }}
                                >
                                    <Table size="small">
                                        <TableHead>
                                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                                <TableCell sx={{ fontSize: 11.5, fontWeight: 600, borderRight: `1px solid ${tokens.line}` }}>
                                                    Content Type
                                                </TableCell>
                                                <TableCell align="right" sx={{ fontSize: 11.5, fontWeight: 600 }}>
                                                    Rate
                                                </TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {viewingContentRates.map((cr) => {
                                                const label =
                                                    cr.contentType?.label ||
                                                    cr.contentType?.key ||
                                                    contentTypeLabelMap.get(cr.contentTypeId) ||
                                                    cr.contentTypeId;
                                                return (
                                                    <TableRow key={cr.contentTypeId}>
                                                        <TableCell sx={{ fontSize: 12.5, borderRight: `1px solid ${tokens.line}` }}>
                                                            {label}
                                                        </TableCell>
                                                        <TableCell align="right" sx={{ fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                                                            {formatAmount(cr.price)}
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            )}
                        </Box>
                    </Stack>
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                    {isAdmin && activeViewingAgency && (
                        <Button
                            onClick={() => handleOpenEdit(activeViewingAgency)}
                            sx={{ color: tokens.ink }}
                        >
                            Edit
                        </Button>
                    )}
                    <Button
                        onClick={() => setViewingAgency(null)}
                        sx={{
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            borderRadius: '8px',
                            px: 2.25,
                            py: 0.7,
                            fontSize: 12.5,
                            fontWeight: 500,
                            '&:hover': { bgcolor: tokens.accentHover },
                        }}
                    >
                        Close
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Expanded Create / Edit Agency Modal */}
            <Dialog
                open={dialogOpen}
                onClose={handleCloseDialog}
                fullWidth
                maxWidth="md"
                PaperProps={{
                    elevation: 0,
                    sx: {
                        bgcolor: tokens.paper,
                        border: `1px solid ${tokens.line}`,
                        borderRadius: '12px',
                        overflow: 'hidden',
                        minHeight: { xs: 'auto', md: '68vh' },
                        maxHeight: '88vh',
                        display: 'flex',
                        flexDirection: 'column',
                    },
                }}
            >
                <Box
                    component="form"
                    onSubmit={handleFormSubmit}
                    sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
                >
                    <DialogTitle
                        sx={{
                            px: 3,
                            py: 2,
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 28,
                            fontWeight: 700,
                            color: tokens.ink,
                            borderBottom: `1px solid ${tokens.line}`,
                        }}
                    >
                        {editingAgency ? `Edit ${editingAgency.name}` : 'New Agency'}
                    </DialogTitle>

                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.25, px: 3, py: 2.5, bgcolor: tokens.bg, flex: 1 }}>
                        {formError && <Alert severity="error">{formError}</Alert>}

                        <Paper
                            elevation={0}
                            sx={{
                                p: 2,
                                borderRadius: '10px',
                                border: `1px solid ${tokens.line}`,
                                bgcolor: tokens.paper,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 1.75,
                            }}
                        >
                            <TextField
                                label="Agency Name"
                                size="small"
                                required
                                fullWidth
                                value={form.name}
                                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                            />

                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                                    gap: 1.75,
                                }}
                            >
                                <TextField
                                    label="POC Name"
                                    size="small"
                                    fullWidth
                                    value={form.pocName}
                                    onChange={(e) => setForm((f) => ({ ...f, pocName: e.target.value }))}
                                />
                                <TextField
                                    label="POC Phone"
                                    size="small"
                                    fullWidth
                                    value={form.pocPhone}
                                    onChange={(e) => setForm((f) => ({ ...f, pocPhone: e.target.value }))}
                                />
                            </Box>
                        </Paper>

                        <Paper
                            elevation={0}
                            sx={{
                                p: 2,
                                borderRadius: '10px',
                                border: `1px solid ${tokens.line}`,
                                bgcolor: tokens.paper,
                            }}
                        >
                            <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.ink, mb: 1.5 }}>
                                Shoot Rates (Web & AI)
                            </Typography>

                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                                    gap: 1.5,
                                }}
                            >
                                {form.shootRates.map((rate) => (
                                    <Box
                                        key={rate.shootType}
                                        sx={{
                                            p: 1.25,
                                            borderRadius: '8px',
                                            border: `1px solid ${tokens.line}`,
                                            bgcolor: tokens.bg,
                                            display: 'grid',
                                            gridTemplateColumns: '1fr 135px',
                                            alignItems: 'center',
                                            gap: 1.5,
                                        }}
                                    >
                                        <FormControlLabel
                                            control={
                                                <Checkbox
                                                    size="small"
                                                    checked={rate.enabled}
                                                    onChange={(e) =>
                                                        handleShootRateToggle(rate.shootType, e.target.checked)
                                                    }
                                                />
                                            }
                                            label={rate.label}
                                            sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: 13 } }}
                                        />
                                        <TextField
                                            size="small"
                                            type="number"
                                            label="Amount"
                                            disabled={!rate.enabled}
                                            value={rate.price}
                                            onChange={(e) =>
                                                handleShootRatePriceChange(rate.shootType, e.target.value)
                                            }
                                            inputProps={{ min: 0, step: 'any' }}
                                            fullWidth
                                        />
                                    </Box>
                                ))}
                            </Box>
                        </Paper>

                        <Paper
                            elevation={0}
                            sx={{
                                p: 2,
                                borderRadius: '10px',
                                border: `1px solid ${tokens.line}`,
                                bgcolor: tokens.paper,
                            }}
                        >
                            <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.ink, mb: 1.5 }}>
                                Social Content Type Rates
                            </Typography>

                            {form.contentRates.length === 0 ? (
                                <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                    No active content types available.
                                </Typography>
                            ) : (
                                <Box
                                    sx={{
                                        display: 'grid',
                                        gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                                        gap: 1.5,
                                    }}
                                >
                                    {form.contentRates.map((rate) => (
                                        <Box
                                            key={rate.contentTypeId}
                                            sx={{
                                                p: 1.25,
                                                borderRadius: '8px',
                                                border: `1px solid ${tokens.line}`,
                                                bgcolor: tokens.bg,
                                                display: 'grid',
                                                gridTemplateColumns: '1fr 135px',
                                                alignItems: 'center',
                                                gap: 1.5,
                                            }}
                                        >
                                            <FormControlLabel
                                                control={
                                                    <Checkbox
                                                        size="small"
                                                        checked={rate.enabled}
                                                        onChange={(e) =>
                                                            handleContentRateToggle(
                                                                rate.contentTypeId,
                                                                e.target.checked,
                                                            )
                                                        }
                                                    />
                                                }
                                                label={rate.label}
                                                sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: 13 } }}
                                            />
                                            <TextField
                                                size="small"
                                                type="number"
                                                label="Amount"
                                                disabled={!rate.enabled}
                                                value={rate.price}
                                                onChange={(e) =>
                                                    handleContentRatePriceChange(
                                                        rate.contentTypeId,
                                                        e.target.value,
                                                    )
                                                }
                                                inputProps={{ min: 0, step: 'any' }}
                                                fullWidth
                                            />
                                        </Box>
                                    ))}
                                </Box>
                            )}
                        </Paper>
                    </DialogContent>

                    <DialogActions sx={{ px: 3, py: 1.75, borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                        <Button
                            onClick={handleCloseDialog}
                            disabled={isSaving}
                            sx={{ color: tokens.inkSoft }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isSaving}
                            sx={{
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                px: 2.5,
                                '&:hover': { bgcolor: tokens.accentHover },
                            }}
                        >
                            {isSaving
                                ? 'Saving...'
                                : editingAgency
                                    ? 'Save Changes'
                                    : 'Create'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>
        </Box>
    );
}
