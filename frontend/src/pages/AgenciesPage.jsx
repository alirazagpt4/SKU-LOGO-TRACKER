import { Fragment, useEffect, useMemo, useState } from 'react';
import StatusToggle from '../components/StatusToggle';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    Collapse,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { tokens } from '../theme/theme';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import { useAgencies, useCreateAgency, useUpdateAgency } from '../hooks/useAgencies';
import { useWorkOrders } from '../hooks/useWorkOrders';

const INITIAL_FILTERS = {
    status: 'all',
};

const SHOOT_OPTIONS = [
    { shootType: 'web_and_ai_shoot', label: 'Web & AI Shoot' },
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

function extractWorkOrders(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.workOrders)) return data.workOrders;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

function normalizeWorkOrder(wo) {
    const category = wo?.category || 'social_media';
    const shootItems = Array.isArray(wo?.shootItems) ? wo.shootItems : [];
    const socialItems = Array.isArray(wo?.socialItems) ? wo.socialItems : [];
    const items =
        category === 'web_and_ai_shoot' || category === 'web_shoot'
            ? shootItems
            : socialItems;

    const articleIds = new Set(
        [wo?.articleId, wo?.article?.id, ...items.map((it) => it?.articleId)].filter(Boolean),
    );

    const counts = items.reduce(
        (acc, it) => {
            const status = it?.qaStatus || 'pending';
            acc[status] = (acc[status] || 0) + 1;
            if (it?.postLink || it?.liveAt) acc.live += 1;
            acc.totalPrice += Number(it?.price) || 0;
            return acc;
        },
        { pending: 0, approved: 0, rejected: 0, live: 0, totalPrice: 0 },
    );

    const derivedStatus =
        items.length === 0
            ? wo?.qaStatus || 'pending'
            : counts.rejected > 0
                ? 'rejected'
                : counts.approved === items.length
                    ? 'approved'
                    : 'pending';

    return {
        id: wo.id,
        code: wo.workOrderCode || '—',
        category,
        agencyId: wo.agencyId || wo.agency?.id || '',
        createdAt: wo.createdAt,
        createdByName: wo.createdBy?.name || '—',
        primarySku: wo.article?.skuCode || '—',
        articleCount: articleIds.size,
        shootItems,
        socialItems,
        items,
        counts,
        derivedStatus,
    };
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

function AgencyFormView({
    editingAgency,
    activeContentTypes,
    onCancel,
    onSaved,
    createMutation,
    updateMutation,
}) {
    const [form, setForm] = useState(() => buildInitialForm(editingAgency, activeContentTypes));
    const [formError, setFormError] = useState('');

    useEffect(() => {
        setForm(buildInitialForm(editingAgency, activeContentTypes));
        setFormError('');
    }, [editingAgency, activeContentTypes]);

    const isSaving = createMutation.isPending || updateMutation.isPending;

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
            await onSaved();
        } catch (err) {
            setFormError(err?.message || 'Failed to save agency.');
        }
    };

    const rateBoxSx = {
        px: 1,
        py: 0.5,
        borderRadius: '7px',
        border: `1px solid ${tokens.line}`,
        bgcolor: tokens.bg,
        display: 'grid',
        gridTemplateColumns: '1fr 115px',
        alignItems: 'center',
        gap: 0.75,
    };

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title={editingAgency ? `Edit ${editingAgency.name}` : 'New Agency'}
                subtitle="Configure agency contact details, shoot rates, and content type rate cards."
                action={
                    <Button
                        variant="outlined"
                        startIcon={<ArrowBackIcon fontSize="small" />}
                        onClick={onCancel}
                        disabled={isSaving}
                        sx={{
                            borderColor: tokens.line,
                            color: tokens.ink,
                            borderRadius: '8px',
                            px: 1.75,
                            py: 0.75,
                            fontSize: 13,
                        }}
                    >
                        Back to List
                    </Button>
                }
            />

            <Box component="form" onSubmit={handleFormSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {formError && <Alert severity="error" sx={{ py: 0.5 }}>{formError}</Alert>}

                <Paper
                    elevation={0}
                    sx={{
                        p: 1.25,
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.75,
                    }}
                >
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
                            gap: 1,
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
                        <TextField
                            label="Contact person"
                            size="small"
                            fullWidth
                            value={form.pocName}
                            onChange={(e) => setForm((f) => ({ ...f, pocName: e.target.value }))}
                        />
                        <TextField
                            label="Mobile Number"
                            size="small"
                            fullWidth
                            value={form.pocPhone}
                            onChange={(e) => setForm((f) => ({ ...f, pocPhone: e.target.value }))}
                        />
                    </Box>

                    <FormControlLabel
                        control={
                            <Checkbox
                                size="small"
                                checked={form.active}
                                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                                sx={{ p: 0.5 }}
                            />
                        }
                        label="Active Agency"
                        sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: 12.5 } }}
                    />
                </Paper>

                <Paper
                    elevation={0}
                    sx={{
                        p: 1.25,
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                    }}
                >
                    <Typography sx={{ fontSize: 13, fontWeight: 700, color: tokens.ink, mb: 0.75 }}>
                        Shoot Rates (Web & AI)
                    </Typography>

                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                            gap: 0.75,
                        }}
                    >
                        {form.shootRates.map((rate) => (
                            <Box key={rate.shootType} sx={rateBoxSx}>
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            size="small"
                                            checked={rate.enabled}
                                            onChange={(e) =>
                                                handleShootRateToggle(rate.shootType, e.target.checked)
                                            }
                                            sx={{ p: 0.5 }}
                                        />
                                    }
                                    label={rate.label}
                                    sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: 12.5 } }}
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
                        p: 1.25,
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                    }}
                >
                    <Typography sx={{ fontSize: 13, fontWeight: 700, color: tokens.ink, mb: 0.75 }}>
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
                                gap: 0.75,
                            }}
                        >
                            {form.contentRates.map((rate) => (
                                <Box key={rate.contentTypeId} sx={rateBoxSx}>
                                    <FormControlLabel
                                        control={
                                            <Checkbox
                                                size="small"
                                                checked={rate.enabled}
                                                onChange={(e) =>
                                                    handleContentRateToggle(rate.contentTypeId, e.target.checked)
                                                }
                                                sx={{ p: 0.5 }}
                                            />
                                        }
                                        label={rate.label}
                                        sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: 12.5 } }}
                                    />
                                    <TextField
                                        size="small"
                                        type="number"
                                        label="Amount"
                                        disabled={!rate.enabled}
                                        value={rate.price}
                                        onChange={(e) =>
                                            handleContentRatePriceChange(rate.contentTypeId, e.target.value)
                                        }
                                        inputProps={{ min: 0, step: 'any' }}
                                        fullWidth
                                    />
                                </Box>
                            ))}
                        </Box>
                    )}
                </Paper>

                <Paper
                    elevation={0}
                    sx={{
                        px: 1.75,
                        py: 1,
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: 1,
                    }}
                >
                    <Button size="small" onClick={onCancel} disabled={isSaving} sx={{ color: tokens.inkSoft }}>
                        Cancel
                    </Button>
                    <Button
                        size="small"
                        type="submit"
                        variant="contained"
                        disabled={isSaving}
                        sx={{
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            px: 2.5,
                            borderRadius: '8px',
                            boxShadow: 'none',
                            '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                        }}
                    >
                        {isSaving
                            ? 'Saving...'
                            : editingAgency
                                ? 'Save Changes'
                                : 'Create & Return'}
                    </Button>
                </Paper>
            </Box>
        </Box>
    );
}


function AgencyDetailDialog({
    agency,
    workOrders = [],
    canViewPricing,
    isAdmin,
    onClose,
    onEdit,
}) {
    if (!agency) return null;

    const isActive = getAgencyActiveState(agency);

    return (
        <Dialog open={Boolean(agency)} onClose={onClose} maxWidth="md" fullWidth>
            <DialogTitle sx={{ fontSize: 16, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <span>{agency.name}</span>
                <Chip
                    size="small"
                    label={isActive ? 'Active' : 'Inactive'}
                    color={isActive ? 'success' : 'default'}
                />
            </DialogTitle>
            <DialogContent dividers sx={{ p: 0 }}>
                <AgencyExpandedDetails
                    agency={agency}
                    workOrders={workOrders}
                    canViewPricing={canViewPricing}
                />
            </DialogContent>
            <DialogActions sx={{ px: 2.5, py: 1.5 }}>
                {isAdmin && (
                    <Button
                        startIcon={<EditOutlinedIcon fontSize="small" />}
                        onClick={() => {
                            onClose();
                            onEdit(agency);
                        }}
                        sx={{ mr: 'auto', textTransform: 'none' }}
                    >
                        Edit
                    </Button>
                )}
                <Button onClick={onClose} sx={{ color: tokens.inkSoft, textTransform: 'none' }}>
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
}

function AgencyExpandedDetails({ agency, workOrders = [], canViewPricing }) {
    const [expandedWoId, setExpandedWoId] = useState(null);

    const enabledContentRates = useMemo(
        () => (agency?.contentRates || []).filter((r) => r?.enabled),
        [agency],
    );

    const normalizedOrders = useMemo(
        () => workOrders.map(normalizeWorkOrder),
        [workOrders],
    );

    return (
        <Box sx={{ p: 2, bgcolor: tokens.bg, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                    gap: 1.5,
                }}
            >
                <Paper elevation={0} sx={{ p: 1.5, borderRadius: '8px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                    <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: tokens.ink, mb: 0.75 }}>
                        Contact person & Rates
                    </Typography>
                    <Stack direction="row" spacing={3} flexWrap="wrap" sx={{ mb: 1, fontSize: 12.5 }}>
                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                            Contact person: <strong style={{ color: tokens.ink }}>{agency?.pocName || '—'}</strong>
                        </Typography>
                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                            Mobile Number: <strong style={{ color: tokens.ink }}>{agency?.pocPhone || '—'}</strong>
                        </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                        {(agency?.shootRates || [])
                            .filter((r) => r?.enabled)
                            .map((r) => (
                                <Chip
                                    key={r.id || r.shootType}
                                    size="small"
                                    label={`${r.shootType === 'web_and_ai_shoot' ? 'Web & AI Shoot' : r.shootType}${canViewPricing ? `: ${formatAmount(r.price)}` : ''}`}
                                    sx={{ fontSize: 11.5, bgcolor: tokens.surfaceMuted }}
                                />
                            ))}
                        {enabledContentRates.map((r) => (
                            <Chip
                                key={r.id || r.contentTypeId}
                                size="small"
                                label={`${r.contentType?.label || r.contentType?.key || 'Content'}${canViewPricing ? `: ${formatAmount(r.price)}` : ''}`}
                                sx={{ fontSize: 11.5, bgcolor: tokens.surfaceMuted }}
                            />
                        ))}
                        {(agency?.shootRates || []).filter((r) => r?.enabled).length === 0 &&
                            enabledContentRates.length === 0 && (
                                <Typography sx={{ fontSize: 12, color: tokens.inkSoft }}>
                                    No active rates configured.
                                </Typography>
                            )}
                    </Stack>
                </Paper>

                <Paper elevation={0} sx={{ p: 1.5, borderRadius: '8px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                    <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: tokens.ink, mb: 0.75 }}>
                        Assignment Summary
                    </Typography>
                    <Stack direction="row" spacing={2} flexWrap="wrap">
                        <Chip size="small" label={`Total WOs: ${agency?._count?.workOrders ?? normalizedOrders.length}`} />
                        <Chip size="small" label={`Loaded WOs: ${normalizedOrders.length}`} />
                        <Chip size="small" label={`Users: ${agency?._count?.users ?? 0}`} />
                    </Stack>
                </Paper>
            </Box>

            <Paper elevation={0} sx={{ borderRadius: '8px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper, overflow: 'hidden' }}>
                <Box sx={{ px: 1.75, py: 1, borderBottom: `1px solid ${tokens.line}`, bgcolor: tokens.surfaceMuted }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: tokens.ink }}>
                        Assigned Work Orders ({normalizedOrders.length})
                    </Typography>
                </Box>

                {normalizedOrders.length === 0 ? (
                    <Typography sx={{ p: 2, fontSize: 12.5, color: tokens.inkSoft }}>
                        No work orders found for this agency in the loaded work orders list.
                    </Typography>
                ) : (
                    <TableContainer>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell width={40} />
                                    <TableCell sx={{ fontSize: 11.5, fontWeight: 600 }}>WO Code</TableCell>
                                    <TableCell sx={{ fontSize: 11.5, fontWeight: 600 }}>Category</TableCell>
                                    <TableCell sx={{ fontSize: 11.5, fontWeight: 600 }}>Articles</TableCell>
                                    <TableCell sx={{ fontSize: 11.5, fontWeight: 600 }}>Created By</TableCell>
                                    <TableCell sx={{ fontSize: 11.5, fontWeight: 600 }}>QA Breakdown</TableCell>
                                    {canViewPricing && (
                                        <TableCell align="right" sx={{ fontSize: 11.5, fontWeight: 600 }}>
                                            Total
                                        </TableCell>
                                    )}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {normalizedOrders.map((wo) => {
                                    const isWoOpen = expandedWoId === wo.id;
                                    const combinedItems = [
                                        ...wo.shootItems.map((it) => ({
                                            ...it,
                                            kindLabel: it.shootType === 'web_and_ai_shoot' ? 'Web & AI Shoot' : it.shootType || 'Shoot',
                                        })),
                                        ...wo.socialItems.map((it) => ({
                                            ...it,
                                            kindLabel: it.contentType?.label || it.contentType?.key || 'Social',
                                        })),
                                    ];

                                    return (
                                        <Fragment key={wo.id}>
                                            <TableRow hover>
                                                <TableCell>
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => setExpandedWoId(isWoOpen ? null : wo.id)}
                                                        aria-label="Toggle work order items"
                                                    >
                                                        {isWoOpen ? <KeyboardArrowUpIcon fontSize="small" /> : <KeyboardArrowDownIcon fontSize="small" />}
                                                    </IconButton>
                                                </TableCell>
                                                <TableCell sx={{ fontSize: 12.5, fontWeight: 600 }}>{wo.code}</TableCell>
                                                <TableCell sx={{ fontSize: 12 }}>{wo.category}</TableCell>
                                                <TableCell sx={{ fontSize: 12 }}>
                                                    {wo.primarySku} ({wo.articleCount})
                                                </TableCell>
                                                <TableCell sx={{ fontSize: 12 }}>{wo.createdByName}</TableCell>
                                                <TableCell sx={{ fontSize: 11.5 }}>
                                                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                                        <Chip size="small" label={`Approved: ${wo.counts.approved}`} />
                                                        <Chip size="small" label={`Pending: ${wo.counts.pending}`} />
                                                        <Chip size="small" label={`Rejected: ${wo.counts.rejected}`} />
                                                        {wo.counts.live > 0 && <Chip size="small" label={`Live: ${wo.counts.live}`} />}
                                                    </Stack>
                                                </TableCell>
                                                {canViewPricing && (
                                                    <TableCell align="right" sx={{ fontSize: 12.5, fontWeight: 600 }}>
                                                        {formatAmount(wo.counts.totalPrice)}
                                                    </TableCell>
                                                )}
                                            </TableRow>
                                            <TableRow>
                                                <TableCell colSpan={canViewPricing ? 7 : 6} sx={{ p: 0, borderBottom: isWoOpen ? undefined : 'none' }}>
                                                    <Collapse in={isWoOpen} timeout="auto" unmountOnExit>
                                                        <Box sx={{ p: 1.5, bgcolor: tokens.surfaceMuted }}>
                                                            <Table size="small">
                                                                <TableHead>
                                                                    <TableRow>
                                                                        <TableCell sx={{ fontSize: 11, fontWeight: 600 }}>Type</TableCell>
                                                                        <TableCell sx={{ fontSize: 11, fontWeight: 600 }}>Size</TableCell>
                                                                        <TableCell sx={{ fontSize: 11, fontWeight: 600 }}>Color</TableCell>
                                                                        <TableCell sx={{ fontSize: 11, fontWeight: 600 }}>QA Status</TableCell>
                                                                        <TableCell sx={{ fontSize: 11, fontWeight: 600 }}>Note / Link</TableCell>
                                                                        {canViewPricing && (
                                                                            <TableCell align="right" sx={{ fontSize: 11, fontWeight: 600 }}>
                                                                                Rate
                                                                            </TableCell>
                                                                        )}
                                                                    </TableRow>
                                                                </TableHead>
                                                                <TableBody>
                                                                    {combinedItems.length === 0 ? (
                                                                        <TableRow>
                                                                            <TableCell colSpan={canViewPricing ? 6 : 5} sx={{ fontSize: 12, color: tokens.inkSoft }}>
                                                                                No items on this work order.
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    ) : (
                                                                        combinedItems.map((item) => (
                                                                            <TableRow key={item.id}>
                                                                                <TableCell sx={{ fontSize: 12 }}>{item.kindLabel}</TableCell>
                                                                                <TableCell sx={{ fontSize: 12 }}>{item.size || '—'}</TableCell>
                                                                                <TableCell sx={{ fontSize: 12 }}>{item.color || '—'}</TableCell>
                                                                                <TableCell sx={{ fontSize: 12 }}>{item.qaStatus || 'pending'}</TableCell>
                                                                                <TableCell sx={{ fontSize: 12 }}>
                                                                                    {item.postLink || item.qaNote || '—'}
                                                                                </TableCell>
                                                                                {canViewPricing && (
                                                                                    <TableCell align="right" sx={{ fontSize: 12 }}>
                                                                                        {formatAmount(item.price)}
                                                                                    </TableCell>
                                                                                )}
                                                                            </TableRow>
                                                                        ))
                                                                    )}
                                                                </TableBody>
                                                            </Table>
                                                        </Box>
                                                    </Collapse>
                                                </TableCell>
                                            </TableRow>
                                        </Fragment>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Paper>
        </Box>
    );
}

export default function AgenciesPage() {
    const { isAdmin, user } = useAuth();
    const queryClient = useQueryClient();

    const [viewMode, setViewMode] = useState('list'); // 'list' | 'form'
    const [editingAgency, setEditingAgency] = useState(null);
    const [viewingAgencyId, setViewingAgencyId] = useState(null);
    const [expandedAgencyIds, setExpandedAgencyIds] = useState(() => new Set());

    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [togglingId, setTogglingId] = useState(null);
    const [pendingStatusChange, setPendingStatusChange] = useState(null); // { row, nextActive }

    const canViewPricing = Boolean(isAdmin || user?.role === 'admin' || user?.role === 'manager');

    const { agencies = [], isLoading, isError, error } = useAgencies();
    const { data: workOrdersData } = useWorkOrders();
    const { data: contentTypesData } = useQuery({
        queryKey: ['content-types', { active: true }],
        queryFn: () => apiClient.get('/content-types', { active: true }),
        retry: false,
    });

    const activeContentTypes = useMemo(
        () => extractContentTypes(contentTypesData),
        [contentTypesData],
    );

    const workOrdersByAgencyId = useMemo(() => {
        const map = new Map();
        for (const wo of extractWorkOrders(workOrdersData)) {
            const agencyId = wo?.agencyId || wo?.agency?.id;
            if (!agencyId) continue;
            const list = map.get(agencyId) || [];
            list.push(wo);
            map.set(agencyId, list);
        }
        return map;
    }, [workOrdersData]);

    const createMutation = useCreateAgency();
    const updateMutation = useUpdateAgency();

    const viewingAgency = useMemo(
        () => agencies.find((ag) => ag.id === viewingAgencyId) || null,
        [agencies, viewingAgencyId],
    );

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

    const toggleExpand = (agencyId) => {
        setExpandedAgencyIds((prev) => {
            const next = new Set(prev);
            if (next.has(agencyId)) next.delete(agencyId);
            else next.add(agencyId);
            return next;
        });
    };

    const handleOpenCreate = () => {
        setEditingAgency(null);
        setViewMode('form');
    };

    const handleOpenEdit = (row) => {
        setEditingAgency(row);
        setViewMode('form');
    };

    const handleOpenView = (row) => {
        setViewingAgencyId(row.id);
    };

    const handleSaved = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['agencies'] }),
            queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
        ]);
        setEditingAgency(null);
        setViewMode('list');
    };

    const requestToggleActive = (row) => {
        if (!row?.id || !isAdmin || togglingId) return;
        const nextActive = !getAgencyActiveState(row);
        setPendingStatusChange({ row, nextActive });
    };

    const confirmToggleActive = async () => {
        if (!pendingStatusChange?.row?.id || togglingId) return;
        const { row, nextActive } = pendingStatusChange;
        setTogglingId(row.id);

        try {
            await updateMutation.mutateAsync({
                id: row.id,
                payload: { active: nextActive },
            });
            await queryClient.invalidateQueries({ queryKey: ['agencies'] });
            setPendingStatusChange(null);
        } finally {
            setTogglingId(null);
        }
    };

    const handleReset = () => {
        setSearch('');
        setFilters(INITIAL_FILTERS);
        setPage(0);
    };

    if (viewMode === 'form') {
        return (
            <AgencyFormView
                editingAgency={editingAgency}
                activeContentTypes={activeContentTypes}
                onCancel={() => {
                    setEditingAgency(null);
                    setViewMode('list');
                }}
                onSaved={handleSaved}
                createMutation={createMutation}
                updateMutation={updateMutation}
            />
        );
    }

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

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Agencies"
                subtitle="Manage shoot agencies, point of contact details, rate cards, and assigned work orders."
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
                    flexWrap: { xs: 'wrap', sm: 'nowrap' },
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1.5,
                }}
            >
                <FormControl size="small" sx={{ minWidth: 165, flexShrink: 0 }}>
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

                <Stack direction="row" spacing={1} alignItems="center" sx={{ flex: 1, justifyContent: 'flex-end', minWidth: 0 }}>
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(0);
                        }}
                        placeholder="Search agency, Contact person, or Mobile Number..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            width: { xs: '100%', sm: 280 },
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
                                    flexShrink: 0,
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
                    <Table sx={{ minWidth: 720, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell align="center" sx={{ ...headerCellSx, width: 52, px: 1 }}>
                                    Expand
                                </TableCell>
                                <TableCell align="left" sx={{ ...headerCellSx, width: '42%' }}>
                                    Agency Name
                                </TableCell>
                                <TableCell align="center" sx={{ ...headerCellSx, width: '16%' }}>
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
                                    <TableCell colSpan={4} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading agencies...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedAgencies.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No agencies match the current filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedAgencies.map((row) => {
                                    const isActive = getAgencyActiveState(row);
                                    const isExpanded = expandedAgencyIds.has(row.id);
                                    const agencyOrders = workOrdersByAgencyId.get(row.id) || [];

                                    return (
                                        <Fragment key={row.id}>
                                            <TableRow
                                                hover
                                                sx={{
                                                    '&:hover': { bgcolor: tokens.bg },
                                                    '& td': {
                                                        borderBottom: isExpanded ? 'none' : `1px solid ${tokens.line}`,
                                                        verticalAlign: 'middle',
                                                        py: 1.4,
                                                    },
                                                }}
                                            >
                                                <TableCell align="center" sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}>
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => toggleExpand(row.id)}
                                                        aria-label={isExpanded ? 'Collapse agency' : 'Expand agency'}
                                                    >
                                                        {isExpanded ? <KeyboardArrowUpIcon fontSize="small" /> : <KeyboardArrowDownIcon fontSize="small" />}
                                                    </IconButton>
                                                </TableCell>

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
                                                        {row._count?.workOrders ?? agencyOrders.length}
                                                    </Box>
                                                </TableCell>

                                                <TableCell align="center" sx={{ px: 1.5 }}>
                                                    <Box
                                                        sx={{
                                                            display: 'inline-flex',
                                                            gap: 0.75,
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                        }}
                                                    >
                                                        <Tooltip title="View Details">
                                                            <IconButton
                                                                size="small"
                                                                type="button"
                                                                onClick={() => handleOpenView(row)}
                                                                aria-label="View agency details"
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
                                                                <VisibilityOutlinedIcon sx={{ fontSize: 15 }} />
                                                            </IconButton>
                                                        </Tooltip>

                                                        {isAdmin && (
                                                            <Tooltip title="Edit Contact person & Price List">
                                                                <IconButton
                                                                    size="small"
                                                                    type="button"
                                                                    disabled={isSaving}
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
                                                                onChange={() => requestToggleActive(row)}
                                                            />
                                                        </Box>
                                                    </Box>
                                                </TableCell>
                                            </TableRow>

                                            <TableRow>
                                                <TableCell colSpan={4} sx={{ p: 0, borderBottom: `1px solid ${tokens.line}` }}>
                                                    <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                                                        <AgencyExpandedDetails
                                                            agency={row}
                                                            workOrders={agencyOrders}
                                                            canViewPricing={canViewPricing}
                                                        />
                                                    </Collapse>
                                                </TableCell>
                                            </TableRow>
                                        </Fragment>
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

            <AgencyDetailDialog
                agency={viewingAgency}
                workOrders={viewingAgency ? workOrdersByAgencyId.get(viewingAgency.id) || [] : []}
                canViewPricing={canViewPricing}
                isAdmin={isAdmin}
                onClose={() => setViewingAgencyId(null)}
                onEdit={handleOpenEdit}
            />

            <Dialog
                open={Boolean(pendingStatusChange)}
                onClose={() => !togglingId && setPendingStatusChange(null)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
                    {pendingStatusChange?.nextActive ? 'Activate Agency' : 'Deactivate Agency'}
                </DialogTitle>
                <DialogContent>
                    <DialogContentText sx={{ fontSize: 13.5 }}>
                        Are you sure you want to mark{' '}
                        <strong>{pendingStatusChange?.row?.name}</strong> as{' '}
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
