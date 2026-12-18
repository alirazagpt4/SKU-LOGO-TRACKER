import { useEffect, useMemo, useState } from 'react';
import StatusToggle from '../components/StatusToggle';
import { useQuery } from '@tanstack/react-query';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Collapse,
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
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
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

function getShootLabel(shootType) {
    if (shootType === 'web_shoot') return 'Web Shoot';
    if (shootType === 'ai_shoot') return 'AI Shoot';
    return shootType;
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

function StatusTickToggle({ isActive, disabled, isRowPending, onClick }) {
    return (
        <Tooltip disableInteractive title={isActive ? 'Active' : 'Inactive'} placement="top">
            <span>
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
            </span>
        </Tooltip>
    );
}

export default function AgenciesPage() {
    const { isAdmin } = useAuth();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [expandedIds, setExpandedIds] = useState(() => ({}));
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

    const handleToggleExpand = (id) => {
        setExpandedIds((prev) => ({
            ...prev,
            [id]: !prev[id],
        }));
    };

    const handleOpenCreate = () => {
        setEditingAgency(null);
        setDialogOpen(true);
    };

    const handleOpenEdit = (row) => {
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
                payload: {
                    active: nextActive,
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

    const handleShootRateToggle = (shootType, checked) => {
        setForm((prev) => ({
            ...prev,
            shootRates: prev.shootRates.map((item) =>
                item.shootType === shootType
                    ? {
                        ...item,
                        enabled: checked,
                        price: checked ? item.price : '',
                    }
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
                    ? {
                        ...item,
                        enabled: checked,
                        price: checked ? item.price : '',
                    }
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
                shootRatesPayload.push({
                    shootType: item.shootType,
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
            shootRatesPayload.push({
                shootType: item.shootType,
                enabled: true,
                price: parsed,
            });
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
                await updateMutation.mutateAsync({
                    id: editingAgency.id,
                    payload,
                });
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
                    <Table sx={{ minWidth: 940, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell
                                    align="left"
                                    sx={{
                                        width: '5%',
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                    }}
                                />
                                <TableCell
                                    align="left"
                                    sx={{
                                        width: '18%',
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
                                    align="left"
                                    sx={{
                                        width: '21%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Point of Contact
                                </TableCell>
                                <TableCell
                                    align="left"
                                    sx={{
                                        width: '20%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Shoot Rates
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '12%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Content Rates
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '10%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Orders
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '14%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={7} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading agencies...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedAgencies.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No agencies match the current filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedAgencies.map((row) => {
                                    const isActive = getAgencyActiveState(row);
                                    const isExpanded = Boolean(expandedIds[row.id]);
                                    const shootMap = new Map(
                                        (row.shootRates || []).map((r) => [r.shootType, r]),
                                    );
                                    const webShoot = shootMap.get('web_shoot');
                                    const aiShoot = shootMap.get('ai_shoot');
                                    const enabledContents = (row.contentRates || []).filter(
                                        (r) => r.enabled,
                                    );

                                    return (
                                        <>
                                            <TableRow
                                                key={row.id}
                                                hover
                                                sx={{
                                                    '&:hover': { bgcolor: tokens.bg },
                                                    '& td': {
                                                        borderBottom: isExpanded
                                                            ? 'none'
                                                            : `1px solid ${tokens.line}`,
                                                        verticalAlign: 'middle',
                                                        py: 1.5,
                                                    },
                                                }}
                                            >
                                                <TableCell align="left">
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => handleToggleExpand(row.id)}
                                                        aria-label={isExpanded ? 'Collapse rate card' : 'Expand rate card'}
                                                        sx={{ color: tokens.inkSoft }}
                                                    >
                                                        {isExpanded ? (
                                                            <KeyboardArrowUpIcon fontSize="small" />
                                                        ) : (
                                                            <KeyboardArrowDownIcon fontSize="small" />
                                                        )}
                                                    </IconButton>
                                                </TableCell>

                                                <TableCell align="left">
                                                    <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                                        {row.name}
                                                    </Typography>
                                                </TableCell>

                                                <TableCell align="left">
                                                    <Typography noWrap sx={{ fontSize: 13, fontWeight: 500, color: tokens.ink }}>
                                                        {row.pocName || '—'}
                                                    </Typography>
                                                    <Typography noWrap sx={{ fontSize: 12, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                                        {row.pocPhone || 'No phone'}
                                                    </Typography>
                                                </TableCell>

                                                <TableCell align="left">
                                                    <Typography noWrap sx={{ fontSize: 12.5, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                                        Web: {webShoot?.enabled ? formatAmount(webShoot.price) : 'Off'}
                                                    </Typography>
                                                    <Typography noWrap sx={{ fontSize: 12.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                                        AI: {aiShoot?.enabled ? formatAmount(aiShoot.price) : 'Off'}
                                                    </Typography>
                                                </TableCell>

                                                <TableCell align="center">
                                                    <Button
                                                        size="small"
                                                        variant="text"
                                                        onClick={() => handleToggleExpand(row.id)}
                                                        sx={{
                                                            fontSize: 12,
                                                            fontWeight: 600,
                                                            color: tokens.ink,
                                                            bgcolor: tokens.surfaceMuted,
                                                            border: `1px solid ${tokens.line}`,
                                                            borderRadius: '6px',
                                                            px: 1.1,
                                                            py: 0.3,
                                                            minWidth: 0,
                                                            textTransform: 'none',
                                                            fontVariantNumeric: 'tabular-nums',
                                                        }}
                                                    >
                                                        {enabledContents.length} active
                                                    </Button>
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
                                                    <Stack direction="row" spacing={0.75} justifyContent="flex-end" alignItems="center">
                                                        {isAdmin && (
                                                            <Tooltip title="Edit POC & Price List">
                                                                <IconButton
                                                                    size="small"
                                                                    type="button"
                                                                    onClick={() => handleOpenEdit(row)}
                                                                    sx={{
                                                                        width: 24,
                                                                        height: 24,
                                                                        border: `1px solid ${tokens.line}`,
                                                                        borderRadius: '7px',
                                                                        color: tokens.inkSoft,
                                                                        '&:hover': { bgcolor: tokens.surfaceMuted, color: tokens.ink },
                                                                    }}
                                                                >
                                                                    <EditOutlinedIcon sx={{ fontSize: 14 }} />
                                                                </IconButton>
                                                            </Tooltip>
                                                        )}
                                                        <StatusToggle
                                                            checked={isActive}
                                                            disabled={!isAdmin}
                                                            pending={togglingId === row.id}
                                                            onChange={() => handleToggleActive(row)}
                                                        />
                                                    </Stack>
                                                </TableCell>
                                            </TableRow>

                                            <TableRow key={`${row.id}-details`}>
                                                <TableCell
                                                    colSpan={7}
                                                    sx={{
                                                        p: 0,
                                                        bgcolor: tokens.bg,
                                                        borderBottom: `1px solid ${tokens.line}`,
                                                    }}
                                                >
                                                    <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                                                        <Box sx={{ px: 4, py: 2 }}>
                                                            <Stack
                                                                direction={{ xs: 'column', md: 'row' }}
                                                                spacing={3}
                                                                alignItems="flex-start"
                                                            >
                                                                <Box sx={{ flex: 1, width: '100%' }}>
                                                                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: tokens.ink, mb: 1 }}>
                                                                        Shoot Rates (Web & AI)
                                                                    </Typography>
                                                                    <Table size="small" sx={{ bgcolor: tokens.paper, border: `1px solid ${tokens.line}`, borderRadius: '8px' }}>
                                                                        <TableHead>
                                                                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                                                                <TableCell sx={{ fontSize: 11.5, fontWeight: 600 }}>Type</TableCell>
                                                                                <TableCell align="right" sx={{ fontSize: 11.5, fontWeight: 600 }}>Amount</TableCell>
                                                                            </TableRow>
                                                                        </TableHead>
                                                                        <TableBody>
                                                                            {SHOOT_OPTIONS.map((opt) => {
                                                                                const sr = shootMap.get(opt.shootType);
                                                                                return (
                                                                                    <TableRow key={opt.shootType}>
                                                                                        <TableCell sx={{ fontSize: 12.5 }}>{opt.label}</TableCell>
                                                                                        <TableCell align="right" sx={{ fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                                                                                            {sr?.enabled ? formatAmount(sr.price) : 'Disabled'}
                                                                                        </TableCell>
                                                                                    </TableRow>
                                                                                );
                                                                            })}
                                                                        </TableBody>
                                                                    </Table>
                                                                </Box>

                                                                <Box sx={{ flex: 1.4, width: '100%' }}>
                                                                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: tokens.ink, mb: 1 }}>
                                                                        Social Content Type Rates ({enabledContents.length} active)
                                                                    </Typography>
                                                                    {enabledContents.length === 0 ? (
                                                                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                                                            No active content rates configured.
                                                                        </Typography>
                                                                    ) : (
                                                                        <Table size="small" sx={{ bgcolor: tokens.paper, border: `1px solid ${tokens.line}`, borderRadius: '8px' }}>
                                                                            <TableHead>
                                                                                <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                                                                    <TableCell sx={{ fontSize: 11.5, fontWeight: 600 }}>Content Type</TableCell>
                                                                                    <TableCell align="right" sx={{ fontSize: 11.5, fontWeight: 600 }}>Amount</TableCell>
                                                                                </TableRow>
                                                                            </TableHead>
                                                                            <TableBody>
                                                                                {enabledContents.map((cr) => {
                                                                                    const label =
                                                                                        cr.contentType?.label ||
                                                                                        cr.contentType?.key ||
                                                                                        contentTypeLabelMap.get(cr.contentTypeId) ||
                                                                                        getShootLabel(cr.contentTypeId);
                                                                                    return (
                                                                                        <TableRow key={cr.contentTypeId}>
                                                                                            <TableCell sx={{ fontSize: 12.5 }}>{label}</TableCell>
                                                                                            <TableCell align="right" sx={{ fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                                                                                                {formatAmount(cr.price)}
                                                                                            </TableCell>
                                                                                        </TableRow>
                                                                                    );
                                                                                })}
                                                                            </TableBody>
                                                                        </Table>
                                                                    )}
                                                                </Box>
                                                            </Stack>
                                                        </Box>
                                                    </Collapse>
                                                </TableCell>
                                            </TableRow>
                                        </>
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
                open={dialogOpen}
                onClose={handleCloseDialog}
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
                <Box component="form" onSubmit={handleFormSubmit}>
                    <DialogTitle
                        sx={{
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 26,
                            fontWeight: 700,
                            color: tokens.ink,
                            borderBottom: `1px solid ${tokens.line}`,
                        }}
                    >
                        {editingAgency ? `Edit ${editingAgency.name}` : 'New Agency'}
                    </DialogTitle>

                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2.5 }}>
                        {formError && <Alert severity="error">{formError}</Alert>}

                        <TextField
                            label="Agency Name"
                            size="small"
                            required
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        />

                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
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
                        </Stack>

                        <Divider />

                        <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.ink }}>
                            Shoot Rates (Web & AI)
                        </Typography>

                        <Stack spacing={1}>
                            {form.shootRates.map((rate) => (
                                <Stack
                                    key={rate.shootType}
                                    direction="row"
                                    alignItems="center"
                                    justifyContent="space-between"
                                    spacing={1.5}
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
                                        sx={{ width: 150 }}
                                    />
                                </Stack>
                            ))}
                        </Stack>

                        <Divider />

                        <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.ink }}>
                            Social Content Type Rates
                        </Typography>

                        {form.contentRates.length === 0 ? (
                            <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                No active content types available.
                            </Typography>
                        ) : (
                            <Stack spacing={1}>
                                {form.contentRates.map((rate) => (
                                    <Stack
                                        key={rate.contentTypeId}
                                        direction="row"
                                        alignItems="center"
                                        justifyContent="space-between"
                                        spacing={1.5}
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
                                            sx={{ width: 150 }}
                                        />
                                    </Stack>
                                ))}
                            </Stack>
                        )}
                    </DialogContent>

                    <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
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
