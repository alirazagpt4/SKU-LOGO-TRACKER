import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
    Alert,
    Box,
    Button,
    Card,
    CardActionArea,
    CardContent,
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
    Link,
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
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import ShareIcon from '@mui/icons-material/Share';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useArticles } from '../hooks/useArticles';
import {
    buildAgencyRateMaps,
    useAddShootItem,
    useAddSocialItem,
    useAgenciesList,
    useContentTypes,
    useCreateWorkOrder,
    useEligibleShootArticles,
    useEligibleSocialArticles,
    useUpdateShootItem,
    useUpdateSocialItem,
    useWorkOrders,
} from '../hooks/useWorkOrders';

const INITIAL_FILTERS = {
    category: 'all',
    qaStatus: 'all',
};

const INITIAL_FORM = {
    agencyId: '',
    category: 'social_media',
    strictRates: true,
    preserveManualPrices: false,
};

const QA_STYLE = {
    pending: { bg: tokens.surfaceMuted, color: tokens.inkSoft, label: 'Pending' },
    needs_qa: { bg: tokens.neutralTint, color: tokens.ink, label: 'Needs QA' },
    approved: { bg: tokens.surfaceMuted, color: tokens.ink, label: 'Approved' },
    rejected: { bg: tokens.coralTint, color: tokens.coralText, label: 'Rejected' },
};

const CATEGORY_META = {
    web_shoot: { label: 'Web Shoot' },
    social_media: { label: 'Social Media' },
};

const EMPTY_TYPE_ROW = { checked: false, size: '', color: '', price: '', priceSource: 'rate_card' };
const EMPTY_ARTICLE_ROW = { checked: false, types: {} };

const EDIT_AUDIT_STORAGE_KEY = 'wo_item_edit_audit_v1';
const MAX_LOGS_PER_ITEM = 20;

function loadEditAuditFromStorage() {
    if (typeof window === 'undefined') return {};
    try {
        const raw = window.localStorage.getItem(EDIT_AUDIT_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function saveEditAuditToStorage(data) {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(EDIT_AUDIT_STORAGE_KEY, JSON.stringify(data));
    } catch {
        // Ignore quota or private-mode storage errors
    }
}

function getNextWorkOrderCode(workOrders, category) {
    const year = new Date().getFullYear();
    const catPrefix = category === 'web_shoot' ? 'WS' : 'SM';
    let maxSeq = 0;
    let detectedPrefix = `WO-${catPrefix}-${year}-`;
    let padLength = 4;

    for (const wo of workOrders || []) {
        const code = String(wo?.workOrderCode || '').trim();
        const match = code.match(/^(.*?)(\d+)$/);
        if (match) {
            const [, prefix, numStr] = match;
            const num = parseInt(numStr, 10);
            if (!Number.isNaN(num) && num >= maxSeq) {
                maxSeq = num;
                detectedPrefix = prefix;
                padLength = Math.max(padLength, numStr.length);
            }
        }
    }

    const nextNum = String(maxSeq + 1).padStart(padLength, '0');
    return `${detectedPrefix}${nextNum}`;
}

function getSocialItems(row) {
    return Array.isArray(row?.socialItems) ? row.socialItems : [];
}

function getShootItems(row) {
    return Array.isArray(row?.shootItems) ? row.shootItems : [];
}

function getRowItems(row) {
    if (row?.category === 'web_shoot') {
        const items = getShootItems(row);
        return items.length ? items : Array.isArray(row?.items) ? row.items : [];
    }
    const items = getSocialItems(row);
    return items.length ? items : Array.isArray(row?.items) ? row.items : [];
}

function getArticleCount(row) {
    const items = getRowItems(row);
    const keys = new Set();

    for (const item of items) {
        const key = item?.articleId || item?.article?.id || item?.article?.skuCode;
        if (key) keys.add(String(key));
    }

    if (keys.size > 0) return keys.size;
    if (typeof row?._count?.articles === 'number') return row._count.articles;
    if (typeof row?.articleCount === 'number') return row.articleCount;
    if (row?.articleId) return 1;
    return 0;
}

function formatShortDate(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function formatDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function getContentTypeLabel(item, contentTypesById) {
    if (item?.contentType?.label || item?.contentType?.name || item?.contentType?.key) {
        return item.contentType.label || item.contentType.name || item.contentType.key;
    }
    const matched = contentTypesById.get(item?.contentTypeId);
    return matched?.label || matched?.name || matched?.key || item?.contentTypeId || 'Social Item';
}

function getItemTypeLabel(item, category, contentTypesById) {
    if (category === 'web_shoot') {
        return item.shootType === 'web_shoot' ? 'Web Shoot' : 'AI Shoot';
    }
    return getContentTypeLabel(item, contentTypesById);
}

function getTypeOptions(category, contentTypes) {
    if (category === 'web_shoot') {
        return [
            { key: 'web_shoot', label: 'Web Shoot' },
            { key: 'ai_shoot', label: 'AI Shoot' },
        ];
    }
    return contentTypes.map((ct) => ({ key: ct.id, label: ct.label || ct.name || ct.key }));
}

function lookupRateEntry(category, typeKey, rateMaps) {
    if (!typeKey) return null;
    return category === 'web_shoot'
        ? rateMaps.shootRateMap.get(typeKey) ?? null
        : rateMaps.contentRateMap.get(typeKey) ?? null;
}

function getRateWarning(rateEntry, label) {
    if (!rateEntry) {
        return `No rate card entry for ${label} on this agency.`;
    }
    if (rateEntry.enabled === false) {
        return `${label} rate is disabled on this agency's rate card.`;
    }
    if (rateEntry.price == null) {
        return `${label} rate has no price set on this agency's rate card.`;
    }
    return '';
}

function isItemCompletedOrApproved(item) {
    return item?.qaStatus === 'approved' || Boolean(item?.liveAt) || Boolean(item?.postLink);
}

function WorkOrderCreateView({
    step,
    onSelectCategory,
    onChangeType,
    onCancel,
    form,
    setForm,
    isAgencyScoped,
    agencyId,
    agencies,
    agenciesById,
    isLoadingAgencies,
    createRateMaps,
    previewWorkOrderCode,
    createOpenedAt,
    eligibleArticles,
    isLoadingEligible,
    isLoadingContentTypes,
    articleOrderHistory,
    typeOptions,
    itemSelections,
    checkedArticleIds,
    toggleArticleSelection,
    toggleItemType,
    updateItemTypeField,
    createFormError,
    setCreateFormError,
    createMutation,
    addItemMutation,
    onSubmit,
}) {
    const isSocial = form.category === 'social_media';
    const isSaving = createMutation.isPending || addItemMutation.isPending;

    if (step === 'choose_type') {
        return (
            <Box sx={{ width: '100%' }}>
                <PageHeaderBanner
                    title="New Work Order"
                    subtitle="Choose the type of work order before configuring articles and rates."
                    action={
                        <Button
                            variant="outlined"
                            startIcon={<ArrowBackIcon fontSize="small" />}
                            onClick={onCancel}
                            sx={{
                                borderColor: tokens.line,
                                color: tokens.ink,
                                borderRadius: '8px',
                                px: 2,
                                py: 0.9,
                                fontSize: 13,
                            }}
                        >
                            Back to List
                        </Button>
                    }
                />

                <Paper
                    elevation={0}
                    sx={{
                        p: 3,
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                    }}
                >
                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink, mb: 2 }}>
                        Select Work Order Category
                    </Typography>

                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                            gap: 2,
                        }}
                    >
                        <Card variant="outlined" sx={{ borderRadius: '10px', bgcolor: tokens.bg }}>
                            <CardActionArea onClick={() => onSelectCategory('social_media')} sx={{ p: 3 }}>
                                <CardContent sx={{ p: 0, textAlign: 'center' }}>
                                    <ShareIcon sx={{ mb: 1, fontSize: 30, color: tokens.ink }} />
                                    <Typography sx={{ fontSize: 15, fontWeight: 700, color: tokens.ink }}>
                                        Social Media
                                    </Typography>
                                    <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.5 }}>
                                        Reel / Story / Post requests with agency content rates
                                    </Typography>
                                </CardContent>
                            </CardActionArea>
                        </Card>

                        <Card variant="outlined" sx={{ borderRadius: '10px', bgcolor: tokens.bg }}>
                            <CardActionArea onClick={() => onSelectCategory('web_shoot')} sx={{ p: 3 }}>
                                <CardContent sx={{ p: 0, textAlign: 'center' }}>
                                    <CameraAltIcon sx={{ mb: 1, fontSize: 30, color: tokens.ink }} />
                                    <Typography sx={{ fontSize: 15, fontWeight: 700, color: tokens.ink }}>
                                        Web Shoot
                                    </Typography>
                                    <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.5 }}>
                                        Web Shoot / AI Shoot requests with agency shoot rates
                                    </Typography>
                                </CardContent>
                            </CardActionArea>
                        </Card>
                    </Box>
                </Paper>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title={`New ${isSocial ? 'Social Media' : 'Web Shoot'} Work Order`}
                subtitle={`WO#: ${previewWorkOrderCode} · Opened ${formatDateTime(createOpenedAt)}`}
                action={
                    <Stack direction="row" spacing={1}>
                        <Button
                            variant="outlined"
                            onClick={onChangeType}
                            disabled={isSaving}
                            sx={{
                                borderColor: tokens.line,
                                color: tokens.ink,
                                borderRadius: '8px',
                                px: 1.75,
                                py: 0.9,
                                fontSize: 13,
                            }}
                        >
                            Change Type
                        </Button>
                        <Button
                            variant="outlined"
                            startIcon={<ArrowBackIcon fontSize="small" />}
                            onClick={onCancel}
                            disabled={isSaving}
                            sx={{
                                borderColor: tokens.line,
                                color: tokens.ink,
                                borderRadius: '8px',
                                px: 2,
                                py: 0.9,
                                fontSize: 13,
                            }}
                        >
                            Back to List
                        </Button>
                    </Stack>
                }
            />

            <Box component="form" onSubmit={onSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {(createFormError || createMutation.isError || addItemMutation.isError) && (
                    <Alert severity="error" sx={{ borderRadius: '8px' }}>
                        {createFormError ||
                            createMutation.error?.message ||
                            addItemMutation.error?.message ||
                            'Could not create work order.'}
                    </Alert>
                )}

                <Paper
                    elevation={0}
                    sx={{
                        p: 2,
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: isAgencyScoped ? '1fr' : '1fr 1fr' },
                        gap: 2,
                        alignItems: 'center',
                    }}
                >
                    {!isAgencyScoped && (
                        <FormControl size="small" fullWidth required>
                            <InputLabel shrink>Agency</InputLabel>
                            <Select
                                label="Agency"
                                displayEmpty
                                value={form.agencyId}
                                onChange={(e) => {
                                    setCreateFormError('');
                                    setForm((f) => ({ ...f, agencyId: e.target.value }));
                                }}
                                MenuProps={{ PaperProps: { sx: { maxHeight: 280 } } }}
                                renderValue={(selected) => {
                                    if (!selected) {
                                        return (
                                            <Box component="span" sx={{ color: tokens.inkSoft }}>
                                                {isLoadingAgencies ? 'Loading agencies...' : 'Select an agency'}
                                            </Box>
                                        );
                                    }
                                    const ag = agenciesById.get(selected);
                                    return ag?.name || ag?.title || selected;
                                }}
                                sx={{ bgcolor: tokens.bg, borderRadius: '8px' }}
                            >
                                {agencies.length === 0 ? (
                                    <MenuItem disabled value="">
                                        No agencies available
                                    </MenuItem>
                                ) : (
                                    agencies.map((ag) => (
                                        <MenuItem key={ag.id} value={ag.id}>
                                            {ag.name || ag.title || ag.id}
                                        </MenuItem>
                                    ))
                                )}
                            </Select>
                        </FormControl>
                    )}

                    <FormControlLabel
                        sx={{ m: 0 }}
                        control={
                            <Checkbox
                                size="small"
                                checked={form.strictRates}
                                onChange={(e) => setForm((f) => ({ ...f, strictRates: e.target.checked }))}
                            />
                        }
                        label={
                            <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                Enforce agency rate card strictly
                            </Typography>
                        }
                    />
                </Paper>

                <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: tokens.ink }}>
                        Eligible Articles (Rejected / New only — Approved & Live excluded)
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: tokens.inkSoft }}>
                        {checkedArticleIds.length} / {eligibleArticles.length} selected
                    </Typography>
                </Stack>

                {isLoadingEligible || isLoadingContentTypes ? (
                    <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>Loading eligible articles...</Typography>
                ) : eligibleArticles.length === 0 ? (
                    <Paper
                        elevation={0}
                        sx={{ p: 2.5, borderRadius: '10px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}
                    >
                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                            No eligible articles available (approved/live articles cannot be re-ordered).
                        </Typography>
                    </Paper>
                ) : (
                    <Stack spacing={1.25}>
                        {eligibleArticles.map((art) => {
                            const rowState = itemSelections[art.id] ?? EMPTY_ARTICLE_ROW;
                            const history = articleOrderHistory.get(String(art.id));
                            return (
                                <Paper
                                    key={art.id}
                                    elevation={0}
                                    sx={{
                                        p: 1.5,
                                        borderRadius: '10px',
                                        border: `1px solid ${rowState.checked ? tokens.accent : tokens.line}`,
                                        bgcolor: tokens.paper,
                                    }}
                                >
                                    <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
                                        <FormControlLabel
                                            sx={{ m: 0 }}
                                            control={
                                                <Checkbox
                                                    size="small"
                                                    checked={rowState.checked}
                                                    onChange={() => toggleArticleSelection(art.id)}
                                                />
                                            }
                                            label={
                                                <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.ink }}>
                                                    {art.skuCode} {art.name ? `— ${art.name}` : ''}
                                                </Typography>
                                            }
                                        />
                                        {history?.hasRejected && (
                                            <Chip
                                                size="small"
                                                label="Rejected — Eligible for Re-order"
                                                sx={{ bgcolor: tokens.coralTint, color: tokens.coralText, fontSize: 11, height: 22 }}
                                            />
                                        )}
                                    </Stack>

                                    {rowState.checked && (
                                        <Stack spacing={1.25} sx={{ pl: 3.5, pt: 1.25 }}>
                                            {typeOptions.map((opt) => {
                                                const tRow = rowState.types[opt.key] ?? EMPTY_TYPE_ROW;
                                                const rateEntry = lookupRateEntry(form.category, opt.key, createRateMaps);
                                                const rateWarning = tRow.checked ? getRateWarning(rateEntry, opt.label) : '';

                                                return (
                                                    <Box key={opt.key}>
                                                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                            <FormControlLabel
                                                                sx={{ m: 0 }}
                                                                control={
                                                                    <Checkbox
                                                                        size="small"
                                                                        checked={tRow.checked}
                                                                        onChange={() => toggleItemType(art.id, opt.key)}
                                                                    />
                                                                }
                                                                label={
                                                                    <Typography sx={{ fontSize: 12.5, fontWeight: 500, color: tokens.ink }}>
                                                                        {opt.label}
                                                                    </Typography>
                                                                }
                                                            />
                                                            {tRow.checked && (
                                                                <Chip
                                                                    size="small"
                                                                    label="Rate card (locked)"
                                                                    variant="outlined"
                                                                    sx={{ height: 20, fontSize: 10.5 }}
                                                                />
                                                            )}
                                                        </Stack>

                                                        {tRow.checked && (
                                                            <Stack spacing={0.75} sx={{ pl: 3.5, pt: 0.75 }}>
                                                                <Box
                                                                    sx={{
                                                                        display: 'grid',
                                                                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' },
                                                                        gap: 1.25,
                                                                    }}
                                                                >
                                                                    <TextField
                                                                        size="small"
                                                                        fullWidth
                                                                        label="Size"
                                                                        required
                                                                        value={tRow.size}
                                                                        onChange={(e) => updateItemTypeField(art.id, opt.key, 'size', e.target.value)}
                                                                    />
                                                                    <TextField
                                                                        size="small"
                                                                        fullWidth
                                                                        label="Color"
                                                                        value={tRow.color}
                                                                        onChange={(e) => updateItemTypeField(art.id, opt.key, 'color', e.target.value)}
                                                                    />
                                                                    <TextField
                                                                        size="small"
                                                                        fullWidth
                                                                        label="Price (locked)"
                                                                        type="number"
                                                                        disabled
                                                                        value={tRow.price}
                                                                        InputProps={{ readOnly: true }}
                                                                    />
                                                                </Box>
                                                                {rateWarning && (
                                                                    <Alert severity={form.strictRates ? 'error' : 'warning'} sx={{ py: 0.25, fontSize: 12 }}>
                                                                        {rateWarning}
                                                                    </Alert>
                                                                )}
                                                            </Stack>
                                                        )}
                                                    </Box>
                                                );
                                            })}
                                        </Stack>
                                    )}
                                </Paper>
                            );
                        })}
                    </Stack>
                )}

                <Paper
                    elevation={0}
                    sx={{
                        px: 2.5,
                        py: 1.75,
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: 1.25,
                    }}
                >
                    <Button onClick={onCancel} disabled={isSaving} sx={{ color: tokens.inkSoft }}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="contained"
                        disabled={isSaving}
                        sx={{
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            px: 3,
                            borderRadius: '8px',
                            boxShadow: 'none',
                            '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                        }}
                    >
                        {isSaving ? 'Saving...' : 'Create Work Order'}
                    </Button>
                </Paper>
            </Box>
        </Box>
    );
}

export default function WorkOrdersPage() {
    const { isAgencyScoped, agencyId, user } = useAuth();
    const queryClient = useQueryClient();

    const [viewMode, setViewMode] = useState('list'); // 'list' | 'create'
    const [createStep, setCreateStep] = useState('choose_type'); // 'choose_type' | 'form'

    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const [createOpenedAt, setCreateOpenedAt] = useState(() => new Date());
    const [form, setForm] = useState({
        ...INITIAL_FORM,
        agencyId: isAgencyScoped ? agencyId : '',
    });
    const [itemSelections, setItemSelections] = useState({});
    const [createFormError, setCreateFormError] = useState('');

    const [addTargetWo, setAddTargetWo] = useState(null);
    const [addItemForm, setAddItemForm] = useState({
        articleId: '',
        typeKey: '',
        size: '',
        color: '',
        price: '',
        priceSource: 'rate_card',
        strictRates: true,
    });

    const [viewItemsWoId, setViewItemsWoId] = useState(null);
    const [viewItemsWoSnapshot, setViewItemsWoSnapshot] = useState(null);
    const [editingItemId, setEditingItemId] = useState(null);
    const [editForm, setEditForm] = useState(null);
    const [editAuditByItemId, setEditAuditByItemId] = useState(() => loadEditAuditFromStorage());
    const [expandedHistoryByItemId, setExpandedHistoryByItemId] = useState({});
    const [rejectingItemId, setRejectingItemId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [liveLinkDrafts, setLiveLinkDrafts] = useState({});

    useEffect(() => {
        saveEditAuditToStorage(editAuditByItemId);
    }, [editAuditByItemId]);

    useEffect(() => {
        if (viewMode !== 'create' || createStep !== 'form') return undefined;
        setCreateOpenedAt(new Date());
        const timer = window.setInterval(() => {
            setCreateOpenedAt(new Date());
        }, 30000);
        return () => window.clearInterval(timer);
    }, [viewMode, createStep]);

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        if (filters.category !== 'all') p.category = filters.category;
        if (filters.qaStatus !== 'all') p.qaStatus = filters.qaStatus;
        return p;
    }, [search, filters]);

    const isSocial = form.category === 'social_media';

    const { workOrders = [], isLoading, isError, error } = useWorkOrders(queryParams);
    const { contentTypes = [], isLoading: isLoadingContentTypes } = useContentTypes();
    const { eligibleArticles: eligibleSocialArticles = [], isLoading: isLoadingEligibleSocial } =
        useEligibleSocialArticles();
    const { eligibleShootArticles = [], isLoading: isLoadingEligibleShoot } = useEligibleShootArticles();
    const { articles = [] } = useArticles();
    const { agencies = [], isLoading: isLoadingAgencies } = useAgenciesList();
    const createMutation = useCreateWorkOrder();
    const addSocialItemMutation = useAddSocialItem();
    const addShootItemMutation = useAddShootItem();
    const updateSocialItemMutation = useUpdateSocialItem();
    const updateShootItemMutation = useUpdateShootItem();

    const previewWorkOrderCode = useMemo(
        () => getNextWorkOrderCode(workOrders, form.category),
        [workOrders, form.category],
    );

    const activeViewWo = useMemo(() => {
        if (!viewItemsWoId) return null;
        return workOrders.find((w) => w.id === viewItemsWoId) || viewItemsWoSnapshot;
    }, [workOrders, viewItemsWoId, viewItemsWoSnapshot]);

    const articlesById = useMemo(() => {
        const map = new Map();
        for (const a of articles) {
            if (a?.id) map.set(a.id, a);
        }
        return map;
    }, [articles]);

    const agenciesById = useMemo(() => {
        const map = new Map();
        for (const ag of agencies) {
            if (ag?.id) map.set(ag.id, ag);
        }
        return map;
    }, [agencies]);

    const activeCreateAgencyId = isAgencyScoped ? agencyId : form.agencyId;
    const createRateMaps = useMemo(
        () => buildAgencyRateMaps(agenciesById.get(activeCreateAgencyId)),
        [agenciesById, activeCreateAgencyId],
    );

    const addTargetAgencyId = addTargetWo?.agencyId || addTargetWo?.agency?.id || '';
    const addTargetRateMaps = useMemo(
        () => buildAgencyRateMaps(agenciesById.get(addTargetAgencyId)),
        [agenciesById, addTargetAgencyId],
    );

    const contentTypesById = useMemo(() => {
        const map = new Map();
        for (const ct of contentTypes) {
            if (ct?.id != null) map.set(ct.id, ct);
            if (ct?.key != null) map.set(ct.key, ct);
        }
        return map;
    }, [contentTypes]);

    const eligibleArticlesBase = isSocial ? eligibleSocialArticles : eligibleShootArticles;
    const isLoadingEligible = isSocial ? isLoadingEligibleSocial : isLoadingEligibleShoot;
    const typeOptions = getTypeOptions(form.category, contentTypes);

    const articleOrderHistory = useMemo(() => {
        const map = new Map();
        for (const wo of workOrders) {
            if (wo.category !== form.category) continue;
            const items = getRowItems(wo);
            for (const item of items) {
                const artId = item?.articleId || item?.article?.id;
                if (!artId) continue;
                const key = String(artId);
                const entry = map.get(key) || {
                    hasApprovedOrLive: false,
                    hasRejected: false,
                    hasPending: false,
                };

                if (isItemCompletedOrApproved(item)) {
                    entry.hasApprovedOrLive = true;
                } else if (item?.qaStatus === 'rejected') {
                    entry.hasRejected = true;
                } else {
                    entry.hasPending = true;
                }
                map.set(key, entry);
            }
        }
        return map;
    }, [workOrders, form.category]);

    const eligibleArticles = useMemo(() => {
        return eligibleArticlesBase.filter((art) => {
            const history = articleOrderHistory.get(String(art.id));
            if (!history) return true;
            if (history.hasApprovedOrLive || history.hasPending) return false;
            return history.hasRejected;
        });
    }, [eligibleArticlesBase, articleOrderHistory]);

    const addItemMutation = isSocial ? addSocialItemMutation : addShootItemMutation;
    const activeUpdateMutation =
        activeViewWo?.category === 'web_shoot' ? updateShootItemMutation : updateSocialItemMutation;

    useEffect(() => {
        if (viewMode !== 'create' || createStep !== 'form' || !activeCreateAgencyId) return;
        setItemSelections((prev) => {
            let changed = false;
            const next = {};
            for (const [articleId, row] of Object.entries(prev)) {
                if (!row?.checked) {
                    next[articleId] = row;
                    continue;
                }
                const nextTypes = {};
                for (const [typeKey, tRow] of Object.entries(row.types || {})) {
                    if (!tRow?.checked) {
                        nextTypes[typeKey] = tRow;
                        continue;
                    }
                    const rateEntry = lookupRateEntry(form.category, typeKey, createRateMaps);
                    const nextPrice =
                        rateEntry?.enabled && rateEntry?.price != null
                            ? String(rateEntry.price)
                            : '';
                    if (nextPrice !== tRow.price || tRow.priceSource !== 'rate_card') changed = true;
                    nextTypes[typeKey] = { ...tRow, price: nextPrice, priceSource: 'rate_card' };
                }
                next[articleId] = { ...row, types: nextTypes };
            }
            return changed ? next : prev;
        });
    }, [viewMode, createStep, activeCreateAgencyId, form.category, createRateMaps]);

    const toggleArticleSelection = (articleId) => {
        setCreateFormError('');
        setItemSelections((prev) => {
            const current = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const nextChecked = !current.checked;
            return {
                ...prev,
                [articleId]: nextChecked ? { ...current, checked: true } : EMPTY_ARTICLE_ROW,
            };
        });
    };

    const toggleItemType = (articleId, typeKey) => {
        setCreateFormError('');
        setItemSelections((prev) => {
            const article = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const currentType = article.types[typeKey] ?? EMPTY_TYPE_ROW;
            const nextChecked = !currentType.checked;
            if (!nextChecked) {
                return {
                    ...prev,
                    [articleId]: {
                        ...article,
                        types: { ...article.types, [typeKey]: EMPTY_TYPE_ROW },
                    },
                };
            }
            const rateEntry = lookupRateEntry(form.category, typeKey, createRateMaps);
            const autoPrice =
                rateEntry?.enabled && rateEntry?.price != null ? String(rateEntry.price) : '';
            return {
                ...prev,
                [articleId]: {
                    ...article,
                    types: {
                        ...article.types,
                        [typeKey]: {
                            ...currentType,
                            checked: true,
                            price: autoPrice,
                            priceSource: 'rate_card',
                        },
                    },
                },
            };
        });
    };

    const updateItemTypeField = (articleId, typeKey, field, value) => {
        if (field === 'price') return;
        setItemSelections((prev) => {
            const article = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const currentType = article.types[typeKey] ?? EMPTY_TYPE_ROW;
            return {
                ...prev,
                [articleId]: {
                    ...article,
                    types: {
                        ...article.types,
                        [typeKey]: { ...currentType, [field]: value },
                    },
                },
            };
        });
    };

    const checkedArticleIds = Object.entries(itemSelections)
        .filter(([, row]) => row.checked)
        .map(([articleId]) => articleId);

    const filterConfig = [
        {
            key: 'category',
            label: 'Category',
            value: filters.category,
            options: [
                { label: 'All Categories', value: 'all' },
                { label: 'Web Shoot', value: 'web_shoot' },
                { label: 'Social Media', value: 'social_media' },
            ],
        },
        {
            key: 'qaStatus',
            label: 'QA Status',
            value: filters.qaStatus,
            options: [
                { label: 'All QA Statuses', value: 'all' },
                { label: 'Pending', value: 'pending' },
                { label: 'Approved', value: 'approved' },
                { label: 'Rejected', value: 'rejected' },
            ],
        },
    ];

    const handleCloseAddItemModal = () => {
        if (addSocialItemMutation.isPending || addShootItemMutation.isPending) return;
        setAddTargetWo(null);
    };

    const handleAddItemTypeChange = (nextTypeKey) => {
        const rateEntry = lookupRateEntry(addTargetWo?.category, nextTypeKey, addTargetRateMaps);
        setAddItemForm((f) => ({
            ...f,
            typeKey: nextTypeKey,
            price:
                rateEntry?.enabled && rateEntry?.price != null
                    ? String(rateEntry.price)
                    : '',
            priceSource: 'rate_card',
        }));
    };

    const handleAddItemSubmit = async (e) => {
        e.preventDefault();
        if (!addTargetWo?.id) return;

        const rateEntry = lookupRateEntry(addTargetWo?.category, addItemForm.typeKey, addTargetRateMaps);
        const lockedPrice =
            rateEntry?.enabled && rateEntry?.price != null ? Number(rateEntry.price) : null;

        const payload = {
            articleId: addItemForm.articleId,
            size: addItemForm.size.trim(),
            color: addItemForm.color.trim() || null,
            price: lockedPrice,
            strictRates: addItemForm.strictRates,
        };

        if (addTargetWo.category === 'web_shoot') {
            payload.shootType = addItemForm.typeKey;
            await addShootItemMutation.mutateAsync({ workOrderId: addTargetWo.id, payload });
        } else {
            payload.contentTypeId = addItemForm.typeKey;
            await addSocialItemMutation.mutateAsync({ workOrderId: addTargetWo.id, payload });
        }

        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
            queryClient.invalidateQueries({ queryKey: ['agencies'] }),
        ]);
        setAddTargetWo(null);
    };

    const startEditItem = (item) => {
        setRejectingItemId(null);
        setEditingItemId(item.id);
        setEditForm({
            articleId: item.articleId || item.article?.id || '',
            agencyId: item.agencyId || item.agency?.id || '',
            typeKey:
                activeViewWo?.category === 'web_shoot'
                    ? item.shootType
                    : item.contentTypeId || item.contentType?.id || '',
            originalSize: item.size || '',
            originalColor: item.color || '',
            size: item.size || '',
            color: item.color || '',
            price: item.price != null ? String(item.price) : '',
            remark: '',
            strictRates: true,
        });
    };

    const cancelEditItem = () => {
        setEditingItemId(null);
        setEditForm(null);
    };

    const saveEditItem = async () => {
        if (!editForm?.size?.trim()) return;
        const nextSize = editForm.size.trim();
        const nextColor = editForm.color.trim() || null;

        const payload = {
            articleId: editForm.articleId,
            agencyId: editForm.agencyId,
            size: nextSize,
            color: nextColor,
            strictRates: editForm.strictRates,
        };
        if (activeViewWo?.category === 'web_shoot') {
            payload.shootType = editForm.typeKey;
        } else {
            payload.contentTypeId = editForm.typeKey;
        }
        await activeUpdateMutation.mutateAsync({ itemId: editingItemId, payload });

        const oldSize = (editForm.originalSize || '').trim();
        const oldColor = (editForm.originalColor || '').trim();
        const changes = {};
        const changeParts = [];

        if (nextSize !== oldSize) {
            changes.size = { from: oldSize || '—', to: nextSize };
            changeParts.push(`size: ${oldSize || '—'} → ${nextSize}`);
        }
        if ((nextColor || '') !== oldColor) {
            changes.color = { from: oldColor || '—', to: nextColor || '—' };
            changeParts.push(`color: ${oldColor || '—'} → ${nextColor || '—'}`);
        }

        const summary = changeParts.length ? changeParts.join(', ') : 'metadata updated (price unchanged)';
        const customRemark = (editForm.remark || '').trim();
        const remarkText = customRemark
            ? `${summary} — ${customRemark}`
            : `${summary} (price locked)`;

        const newEntry = {
            id: `${editingItemId}-${Date.now()}`,
            editedAt: new Date().toISOString(),
            editedBy: user?.name || user?.email || 'User',
            changes,
            remark: remarkText,
        };

        setEditAuditByItemId((prev) => {
            const existing = prev[editingItemId] || [];
            return {
                ...prev,
                [editingItemId]: [newEntry, ...existing].slice(0, MAX_LOGS_PER_ITEM),
            };
        });

        cancelEditItem();
    };

    const toggleHistoryExpand = (itemId) => {
        setExpandedHistoryByItemId((prev) => ({
            ...prev,
            [itemId]: !prev[itemId],
        }));
    };

    const handleItemApprove = async (itemId) => {
        await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'approved' } });
    };

    const handleItemRejectStart = (itemId) => {
        setRejectingItemId(itemId);
        setRejectReason('');
    };

    const handleItemRejectCancel = () => {
        setRejectingItemId(null);
        setRejectReason('');
    };

    const handleItemRejectConfirm = async (itemId) => {
        if (!rejectReason.trim()) return;
        await activeUpdateMutation.mutateAsync({
            itemId,
            payload: { qaStatus: 'rejected', qaNote: rejectReason.trim() },
        });
        setRejectingItemId(null);
        setRejectReason('');
    };

    const handleItemSendBack = async (itemId) => {
        await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'pending' } });
    };

    const openViewItemsDialog = (row) => {
        setViewItemsWoId(row.id);
        setViewItemsWoSnapshot(row);
    };

    const closeViewItemsDialog = () => {
        setViewItemsWoId(null);
        setViewItemsWoSnapshot(null);
        setEditingItemId(null);
        setEditForm(null);
        setRejectingItemId(null);
        setRejectReason('');
        setLiveLinkDrafts({});
    };

    const handleMarkLive = async (itemId) => {
        const link = (liveLinkDrafts[itemId] || '').trim();
        if (!link) return;
        await updateSocialItemMutation.mutateAsync({
            itemId,
            payload: { postLink: link, liveAt: new Date().toISOString() },
        });
        setLiveLinkDrafts((prev) => ({ ...prev, [itemId]: '' }));
    };

    const getRowAgencyLabel = (row) => {
        const items = getRowItems(row);
        const names = Array.from(new Set(items.map((it) => it.agency?.name).filter(Boolean)));
        if (names.length === 1) return names[0];
        if (names.length > 1) return 'Multiple';
        return row.agency?.name || '—';
    };

    const openNewWorkOrderView = () => {
        createMutation.reset();
        addSocialItemMutation.reset();
        addShootItemMutation.reset();
        setCreateFormError('');
        setItemSelections({});
        setForm({
            ...INITIAL_FORM,
            agencyId: isAgencyScoped ? agencyId : '',
        });
        setCreateStep('choose_type');
        setViewMode('create');
    };

    const handleSelectCreateCategory = (category) => {
        setForm({
            ...INITIAL_FORM,
            category,
            agencyId: isAgencyScoped ? agencyId : '',
        });
        setItemSelections({});
        setCreateFormError('');
        setCreateOpenedAt(new Date());
        setCreateStep('form');
    };

    const handleCancelCreateView = () => {
        if (createMutation.isPending || addItemMutation.isPending) return;
        setCreateFormError('');
        setItemSelections({});
        setCreateStep('choose_type');
        setViewMode('list');
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        setCreateFormError('');

        const resolvedAgencyId = isAgencyScoped ? agencyId : form.agencyId;
        if (!resolvedAgencyId) {
            setCreateFormError('Please select an agency.');
            return;
        }

        if (checkedArticleIds.length === 0) {
            setCreateFormError('Check at least one article.');
            return;
        }

        const entries = [];
        for (const articleId of checkedArticleIds) {
            const history = articleOrderHistory.get(String(articleId));
            if (history?.hasApprovedOrLive || history?.hasPending) {
                setCreateFormError('Approved/live or pending articles cannot be used to create a new work order.');
                return;
            }
            const articleRow = itemSelections[articleId];
            const checkedTypes = Object.entries(articleRow.types || {}).filter(([, t]) => t.checked);
            if (checkedTypes.length === 0) {
                setCreateFormError('Select at least one content type for every checked article.');
                return;
            }
            for (const [typeKey, typeRow] of checkedTypes) {
                if (!typeRow.size.trim()) {
                    setCreateFormError('Enter a shoe size for every ticked content type.');
                    return;
                }
                const rateEntry = lookupRateEntry(form.category, typeKey, createRateMaps);
                const lockedPrice =
                    rateEntry?.enabled && rateEntry?.price != null ? Number(rateEntry.price) : null;
                entries.push({ articleId, typeKey, ...typeRow, lockedPrice });
            }
        }

        const createResult = await createMutation.mutateAsync({
            articleId: checkedArticleIds[0],
            agencyId: resolvedAgencyId,
            category: form.category,
            strictRates: form.strictRates,
        });
        const workOrderId = createResult?.workOrder?.id ?? createResult?.id;

        for (const entry of entries) {
            const payload = {
                articleId: entry.articleId,
                size: entry.size.trim(),
                color: entry.color.trim() || null,
                price: entry.lockedPrice,
                strictRates: form.strictRates,
            };
            if (isSocial) {
                payload.contentTypeId = entry.typeKey;
                await addSocialItemMutation.mutateAsync({ workOrderId, payload });
            } else {
                payload.shootType = entry.typeKey;
                await addShootItemMutation.mutateAsync({ workOrderId, payload });
            }
        }

        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
            queryClient.invalidateQueries({ queryKey: ['agencies'] }),
        ]);

        setForm({ ...INITIAL_FORM, agencyId: isAgencyScoped ? agencyId : '' });
        setItemSelections({});
        setCreateStep('choose_type');
        setViewMode('list');
    };

    const handleResetFilters = () => {
        setSearch('');
        setFilters(INITIAL_FILTERS);
        setPage(0);
    };

    const viewedItems = activeViewWo ? getRowItems(activeViewWo) : [];
    const isViewingSocial = activeViewWo?.category === 'social_media';

    const groupedViewedItems = useMemo(() => {
        const map = new Map();
        for (const item of viewedItems) {
            const linkedArt = item?.article || articlesById.get(item?.articleId) || null;
            const sku = linkedArt?.skuCode || item?.skuCode || item?.articleId || 'Unknown SKU';
            const name = linkedArt?.name || item?.articleName || '';
            const key = `${sku}::${name}`;

            if (!map.has(key)) {
                map.set(key, {
                    key,
                    sku,
                    name,
                    requestedAt:
                        item?.createdAt ||
                        item?.requestedAt ||
                        activeViewWo?.createdAt ||
                        null,
                    items: [],
                });
            }
            const group = map.get(key);
            const itemDate = item?.createdAt || item?.requestedAt || activeViewWo?.createdAt;
            if (itemDate && (!group.requestedAt || new Date(itemDate) < new Date(group.requestedAt))) {
                group.requestedAt = itemDate;
            }
            group.items.push({
                ...item,
                _resolvedSku: sku,
                _resolvedName: name,
            });
        }
        return Array.from(map.values());
    }, [viewedItems, activeViewWo, articlesById]);

    const filteredRows = workOrders.filter((row) => {
        if (filters.category !== 'all' && row.category !== filters.category) return false;
        if (filters.qaStatus !== 'all') {
            const items = getRowItems(row);
            if (!items.some((it) => (it.qaStatus || 'pending') === filters.qaStatus)) return false;
        }
        return true;
    });
    const paginatedRows = filteredRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

    if (viewMode === 'create') {
        return (
            <WorkOrderCreateView
                step={createStep}
                onSelectCategory={handleSelectCreateCategory}
                onChangeType={() => {
                    setItemSelections({});
                    setCreateFormError('');
                    setCreateStep('choose_type');
                }}
                onCancel={handleCancelCreateView}
                form={form}
                setForm={setForm}
                isAgencyScoped={isAgencyScoped}
                agencyId={agencyId}
                agencies={agencies}
                agenciesById={agenciesById}
                isLoadingAgencies={isLoadingAgencies}
                createRateMaps={createRateMaps}
                previewWorkOrderCode={previewWorkOrderCode}
                createOpenedAt={createOpenedAt}
                eligibleArticles={eligibleArticles}
                isLoadingEligible={isLoadingEligible}
                isLoadingContentTypes={isLoadingContentTypes}
                articleOrderHistory={articleOrderHistory}
                typeOptions={typeOptions}
                itemSelections={itemSelections}
                checkedArticleIds={checkedArticleIds}
                toggleArticleSelection={toggleArticleSelection}
                toggleItemType={toggleItemType}
                updateItemTypeField={updateItemTypeField}
                createFormError={createFormError}
                setCreateFormError={setCreateFormError}
                createMutation={createMutation}
                addItemMutation={addItemMutation}
                onSubmit={handleCreateSubmit}
            />
        );
    }

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Work Orders"
                subtitle="Manage Web Shoot and Social Media work orders and deliverables."
                action={
                    <Button
                        variant="contained"
                        startIcon={<AddIcon fontSize="small" />}
                        onClick={openNewWorkOrderView}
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
                        New Work Order
                    </Button>
                }
            />

            {isError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {error?.message || 'Work order request failed.'}
                </Alert>
            )}

            {/* Filter & Search Card */}
            <Paper
                elevation={0}
                sx={{
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '10px',
                    p: 1.5,
                    mb: 2,
                    display: 'flex',
                    flexDirection: { xs: 'column', lg: 'row' },
                    justifyContent: 'space-between',
                    alignItems: { xs: 'stretch', lg: 'center' },
                    gap: 1.5,
                }}
            >
                <Stack direction="row" spacing={1.25} flexWrap="wrap" useFlexGap alignItems="center">
                    {filterConfig.map((f) => (
                        <FormControl key={f.key} size="small" sx={{ minWidth: 165 }}>
                            <InputLabel>{f.label}</InputLabel>
                            <Select
                                label={f.label}
                                value={f.value}
                                onChange={(e) => {
                                    setFilters((prev) => ({ ...prev, [f.key]: e.target.value }));
                                    setPage(0);
                                }}
                                sx={{ bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13 }}
                            >
                                {f.options.map((opt) => (
                                    <MenuItem key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    ))}
                </Stack>

                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(0);
                        }}
                        placeholder="Search WO#, agency or article..."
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
                    {(search || filters.category !== 'all' || filters.qaStatus !== 'all') && (
                        <Tooltip title="Reset filters">
                            <IconButton
                                size="small"
                                onClick={handleResetFilters}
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

            {/* Table */}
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
                                <TableCell align="left" sx={{ width: '19%', px: 1.75, py: 1.5, fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}`, whiteSpace: 'nowrap' }}>
                                    WO#
                                </TableCell>
                                <TableCell align="center" sx={{ width: '17%', px: 1.5, py: 1.5, fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}`, whiteSpace: 'nowrap' }}>
                                    Type
                                </TableCell>
                                <TableCell align="left" sx={{ width: '24%', px: 1.75, py: 1.5, fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}`, whiteSpace: 'nowrap' }}>
                                    Agency
                                </TableCell>
                                <TableCell align="center" sx={{ width: '15%', px: 1.5, py: 1.5, fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}`, whiteSpace: 'nowrap' }}>
                                    # Articles
                                </TableCell>
                                <TableCell align="center" sx={{ width: '25%', px: 1.5, py: 1.5, fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, whiteSpace: 'nowrap' }}>
                                    Action
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading work orders...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedRows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No work orders match the current filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedRows.map((row) => {
                                    const articleCount = getArticleCount(row);
                                    const typeLabel = CATEGORY_META[row.category]?.label || row.category;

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
                                                <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                                    {row.workOrderCode || '—'}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Box component="span" sx={{ display: 'inline-block', minWidth: 96, px: 1.2, py: 0.35, borderRadius: '6px', bgcolor: tokens.surfaceMuted, border: `1px solid ${tokens.line}`, color: tokens.ink, fontSize: 12, fontWeight: 600 }}>
                                                    {typeLabel}
                                                </Box>
                                            </TableCell>
                                            <TableCell align="left" sx={{ px: 1.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ fontSize: 13, color: tokens.ink }}>
                                                    {getRowAgencyLabel(row)}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Box component="span" sx={{ display: 'inline-block', minWidth: 44, px: 1.2, py: 0.35, borderRadius: '6px', bgcolor: tokens.surfaceMuted, border: `1px solid ${tokens.line}`, fontSize: 12, fontWeight: 600, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                                    {articleCount}
                                                </Box>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 1.5 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                    <Tooltip title="View work order details">
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => openViewItemsDialog(row)}
                                                            aria-label="View work order details"
                                                            sx={{
                                                                width: 30,
                                                                height: 30,
                                                                borderRadius: '8px',
                                                                border: `1px solid ${tokens.line}`,
                                                                bgcolor: tokens.paper,
                                                                color: tokens.ink,
                                                                '&:hover': { bgcolor: tokens.accent, borderColor: tokens.accent, color: '#FAFAFA' },
                                                            }}
                                                        >
                                                            <VisibilityOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </IconButton>
                                                    </Tooltip>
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
                    count={filteredRows.length}
                    page={page}
                    onPageChange={(_, nextPage) => setPage(nextPage)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    rowsPerPageOptions={[5, 10, 25]}
                    sx={{ borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper, color: tokens.inkSoft, fontSize: 12.5 }}
                />
            </Paper>

            {/* Add Item to Existing Work Order Modal */}
            <Dialog open={Boolean(addTargetWo)} onClose={handleCloseAddItemModal} fullWidth maxWidth="xs">
                <Box component="form" onSubmit={handleAddItemSubmit}>
                    <DialogTitle sx={{ fontFamily: '"Cormorant Garamond", "Georgia", serif', fontSize: 24, fontWeight: 700, color: tokens.ink, borderBottom: `1px solid ${tokens.line}` }}>
                        Add Item — {addTargetWo?.workOrderCode}
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: 2.5 }}>
                        <FormControl size="small" fullWidth required>
                            <InputLabel>Article</InputLabel>
                            <Select
                                label="Article"
                                value={addItemForm.articleId}
                                onChange={(e) => setAddItemForm((f) => ({ ...f, articleId: e.target.value }))}
                            >
                                {articles.map((a) => (
                                    <MenuItem key={a.id} value={a.id}>
                                        {a.skuCode} {a.name ? `— ${a.name}` : ''}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <FormControl size="small" fullWidth required>
                            <InputLabel>Type</InputLabel>
                            <Select
                                label="Type"
                                value={addItemForm.typeKey}
                                onChange={(e) => handleAddItemTypeChange(e.target.value)}
                            >
                                {getTypeOptions(addTargetWo?.category || 'social_media', contentTypes).map((opt) => (
                                    <MenuItem key={opt.key} value={opt.key}>
                                        {opt.label}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <TextField size="small" label="Size" required value={addItemForm.size} onChange={(e) => setAddItemForm((f) => ({ ...f, size: e.target.value }))} />
                        <TextField size="small" label="Color" value={addItemForm.color} onChange={(e) => setAddItemForm((f) => ({ ...f, color: e.target.value }))} />
                        <TextField
                            size="small"
                            label="Price (locked)"
                            type="number"
                            disabled
                            value={addItemForm.price}
                            InputProps={{ readOnly: true }}
                            helperText="Auto-filled from rate card (read-only)"
                        />

                        {(() => {
                            const rateEntry = lookupRateEntry(addTargetWo?.category, addItemForm.typeKey, addTargetRateMaps);
                            const warn = getRateWarning(rateEntry, addItemForm.typeKey || 'Type');
                            return warn ? (
                                <Alert severity={addItemForm.strictRates ? 'error' : 'warning'} sx={{ py: 0.25, fontSize: 12 }}>
                                    {warn}
                                </Alert>
                            ) : null;
                        })()}

                        <FormControlLabel
                            control={
                                <Checkbox
                                    size="small"
                                    checked={addItemForm.strictRates}
                                    onChange={(e) => setAddItemForm((f) => ({ ...f, strictRates: e.target.checked }))}
                                />
                            }
                            label={<Typography sx={{ fontSize: 12 }}>Enforce agency rate card strictly</Typography>}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                        <Button onClick={handleCloseAddItemModal} sx={{ color: tokens.inkSoft }}>Cancel</Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={addSocialItemMutation.isPending || addShootItemMutation.isPending}
                            sx={{ bgcolor: tokens.accent, color: '#FAFAFA', '&:hover': { bgcolor: tokens.accentHover } }}
                        >
                            Add Item
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            {/* View Work Order Details Modal */}
            <Dialog open={Boolean(activeViewWo)} onClose={closeViewItemsDialog} fullWidth maxWidth="md">
                <Box
                    sx={{
                        px: 3,
                        py: 1.75,
                        bgcolor: tokens.surfaceMuted,
                        borderBottom: `1px solid ${tokens.line}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                    }}
                >
                    <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.ink }}>
                        Work order details
                    </Typography>
                    <IconButton size="small" onClick={closeViewItemsDialog} aria-label="Close" sx={{ color: tokens.inkSoft }}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </Box>

                <Box
                    sx={{
                        px: 3,
                        py: 2,
                        bgcolor: tokens.paper,
                        borderBottom: `1px solid ${tokens.line}`,
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        alignItems: { xs: 'flex-start', sm: 'baseline' },
                        justifyContent: 'space-between',
                        gap: 1.5,
                    }}
                >
                    <Typography sx={{ fontFamily: '"Cormorant Garamond", "Georgia", serif', fontSize: 30, fontWeight: 700, lineHeight: 1.1, color: tokens.ink }}>
                        {activeViewWo?.workOrderCode || 'Work Order'}
                    </Typography>

                    <Stack direction="row" spacing={2.5} flexWrap="wrap" alignItems="center">
                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                            Agency:{' '}
                            <Box component="span" sx={{ fontWeight: 600, color: tokens.ink }}>
                                {activeViewWo ? getRowAgencyLabel(activeViewWo) : '—'}
                            </Box>
                        </Typography>
                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                            Articles:{' '}
                            <Box component="span" sx={{ fontWeight: 600, color: tokens.ink }}>
                                {groupedViewedItems.length}
                            </Box>
                        </Typography>
                    </Stack>
                </Box>

                <DialogContent sx={{ px: 3, py: 2.5, bgcolor: tokens.bg }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase', color: tokens.inkSoft, mb: 1.5 }}>
                        Articles in this work order
                    </Typography>

                    {groupedViewedItems.length === 0 ? (
                        <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>
                            No items added to this work order yet.
                        </Typography>
                    ) : (
                        <Stack spacing={1.75}>
                            {groupedViewedItems.map((group, idx) => {
                                const completedDates = group.items
                                    .map((it) => it?.liveAt || it?.qaApprovedAt || it?.completedAt)
                                    .filter(Boolean)
                                    .map((v) => new Date(v).getTime())
                                    .filter((t) => !Number.isNaN(t));
                                const latestCompleted =
                                    completedDates.length > 0 ? new Date(Math.max(...completedDates)) : null;

                                const activeEditItem = group.items.find((it) => it.id === editingItemId);

                                return (
                                    <Paper key={group.key} elevation={0} sx={{ p: 2, borderRadius: '10px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                                        <Typography sx={{ fontSize: 14, fontWeight: 700, color: tokens.ink, mb: 1.25 }}>
                                            <Box component="span" sx={{ color: tokens.inkSoft, mr: 0.75, fontWeight: 500 }}>
                                                {idx + 1}.
                                            </Box>
                                            {group.sku}
                                            {group.name ? ` — ${group.name}` : ''}
                                        </Typography>

                                        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                                            {group.items.map((item) => {
                                                const typeLabel = getItemTypeLabel(item, activeViewWo?.category, contentTypesById);
                                                const statusKey = item.qaStatus || 'pending';
                                                const statusLabel = item.liveAt || item.postLink ? 'Live' : QA_STYLE[statusKey]?.label || 'Pending';
                                                const isRejected = statusKey === 'rejected';

                                                const parts = [item._resolvedSku, typeLabel];
                                                if (item.size) parts.push(`Size ${item.size}`);
                                                if (item.color) parts.push(item.color);
                                                if (item.price != null) parts.push(`Rs ${Number(item.price).toFixed(2)}`);
                                                parts.push(statusLabel);

                                                return (
                                                    <Chip
                                                        key={item.id}
                                                        size="small"
                                                        label={`• ${parts.join(' · ')}`}
                                                        sx={{
                                                            bgcolor: isRejected ? tokens.coralTint : tokens.surfaceMuted,
                                                            color: isRejected ? tokens.coralText : tokens.ink,
                                                            border: `1px solid ${tokens.line}`,
                                                            fontWeight: 500,
                                                            fontSize: 12,
                                                            borderRadius: '999px',
                                                            px: 0.5,
                                                        }}
                                                    />
                                                );
                                            })}
                                        </Stack>

                                        <Stack direction="row" spacing={3} flexWrap="wrap" sx={{ mb: 1.25 }}>
                                            <Typography sx={{ fontSize: 12, color: tokens.inkSoft }}>
                                                Request date:{' '}
                                                <Box component="span" sx={{ fontWeight: 600, color: tokens.ink }}>
                                                    {formatShortDate(group.requestedAt)}
                                                </Box>
                                            </Typography>
                                            <Typography sx={{ fontSize: 12, color: tokens.inkSoft }}>
                                                Completed date:{' '}
                                                <Box component="span" sx={{ fontWeight: 600, color: tokens.ink }}>
                                                    {latestCompleted ? formatShortDate(latestCompleted) : 'Pending'}
                                                </Box>
                                            </Typography>
                                        </Stack>

                                        <Divider sx={{ borderColor: tokens.line, mb: 1.25 }} />

                                        <Stack spacing={1.25}>
                                            {group.items.map((item) => {
                                                const isRejecting = rejectingItemId === item.id;
                                                const typeLabel = getItemTypeLabel(item, activeViewWo?.category, contentTypesById);
                                                const audits = Array.isArray(item.editLogs) && item.editLogs.length > 0
                                                    ? item.editLogs
                                                    : (editAuditByItemId[item.id] || []);
                                                const latestAudit = audits[0] || null;
                                                const olderAudits = audits.slice(1);
                                                const isExpanded = Boolean(expandedHistoryByItemId[item.id]);

                                                return (
                                                    <Box key={item.id} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                                        <Box
                                                            sx={{
                                                                display: 'flex',
                                                                flexDirection: { xs: 'column', sm: 'row' },
                                                                alignItems: { xs: 'stretch', sm: 'center' },
                                                                justifyContent: 'space-between',
                                                                gap: 1,
                                                            }}
                                                        >
                                                            <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: tokens.ink }}>
                                                                {item._resolvedSku} — {typeLabel}
                                                                {item.qaNote && item.qaStatus === 'rejected' && (
                                                                    <Box component="span" sx={{ fontWeight: 400, color: tokens.inkSoft, ml: 1 }}>
                                                                        “{item.qaNote}”
                                                                    </Box>
                                                                )}
                                                            </Typography>

                                                            {isRejecting ? (
                                                                <Stack direction="row" spacing={1} alignItems="center" sx={{ flex: 1, maxWidth: 460 }}>
                                                                    <TextField size="small" label="Reason for rejection" fullWidth value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
                                                                    <Button size="small" variant="contained" color="error" onClick={() => handleItemRejectConfirm(item.id)}>
                                                                        Confirm
                                                                    </Button>
                                                                    <Button size="small" onClick={handleItemRejectCancel}>
                                                                        Cancel
                                                                    </Button>
                                                                </Stack>
                                                            ) : item.qaStatus === 'approved' ? (
                                                                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                                    <Button size="small" onClick={() => handleItemSendBack(item.id)}>
                                                                        Send back
                                                                    </Button>
                                                                    {isViewingSocial &&
                                                                        (item.postLink ? (
                                                                            <Link href={item.postLink} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 12, fontWeight: 600, color: tokens.ink }}>
                                                                                View live post <OpenInNewIcon fontSize="inherit" />
                                                                            </Link>
                                                                        ) : (
                                                                            <>
                                                                                <TextField
                                                                                    size="small"
                                                                                    placeholder="Paste post link"
                                                                                    type="url"
                                                                                    value={liveLinkDrafts[item.id] || ''}
                                                                                    onChange={(e) => setLiveLinkDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                                                                                    sx={{ width: 200 }}
                                                                                />
                                                                                <Button
                                                                                    size="small"
                                                                                    variant="contained"
                                                                                    onClick={() => handleMarkLive(item.id)}
                                                                                    sx={{ bgcolor: tokens.accent, color: '#FAFAFA', '&:hover': { bgcolor: tokens.accentHover } }}
                                                                                >
                                                                                    Mark live
                                                                                </Button>
                                                                            </>
                                                                        ))}
                                                                    <Button size="small" onClick={() => startEditItem(item)}>
                                                                        Edit
                                                                    </Button>
                                                                </Stack>
                                                            ) : (
                                                                <Stack direction="row" spacing={1} alignItems="center">
                                                                    {item.qaStatus === 'rejected' ? (
                                                                        <Button size="small" onClick={() => handleItemSendBack(item.id)}>
                                                                            Send back
                                                                        </Button>
                                                                    ) : (
                                                                        <>
                                                                            <Button
                                                                                size="small"
                                                                                onClick={() => handleItemApprove(item.id)}
                                                                                sx={{ bgcolor: tokens.accent, color: '#FAFAFA', borderRadius: '8px', px: 1.5, fontSize: 12, '&:hover': { bgcolor: tokens.accentHover } }}
                                                                            >
                                                                                Approve
                                                                            </Button>
                                                                            <Button size="small" color="error" onClick={() => handleItemRejectStart(item.id)}>
                                                                                Reject
                                                                            </Button>
                                                                        </>
                                                                    )}
                                                                    <Button size="small" onClick={() => startEditItem(item)}>
                                                                        Edit
                                                                    </Button>
                                                                </Stack>
                                                            )}
                                                        </Box>

                                                        {latestAudit && (
                                                            <Stack spacing={0.25} sx={{ pl: 1.5, borderLeft: `2px solid ${tokens.line}` }}>
                                                                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                                    <Typography sx={{ fontSize: 11.5, color: tokens.inkSoft }}>
                                                                        Last edit:{' '}
                                                                        <Box component="span" sx={{ fontWeight: 600, color: tokens.ink }}>
                                                                            {formatDateTime(latestAudit.editedAt)}
                                                                        </Box>{' '}
                                                                        — {latestAudit.remark}
                                                                    </Typography>
                                                                    {olderAudits.length > 0 && (
                                                                        <Button
                                                                            size="small"
                                                                            onClick={() => toggleHistoryExpand(item.id)}
                                                                            sx={{ minWidth: 'auto', p: 0, fontSize: 11, textTransform: 'none' }}
                                                                        >
                                                                            {isExpanded ? 'Hide history' : `History (${olderAudits.length})`}
                                                                        </Button>
                                                                    )}
                                                                </Stack>

                                                                {isExpanded &&
                                                                    olderAudits.map((log) => (
                                                                        <Typography key={log.id} sx={{ fontSize: 11, color: tokens.inkSoft }}>
                                                                            {formatDateTime(log.editedAt)} — {log.remark}
                                                                        </Typography>
                                                                    ))}
                                                            </Stack>
                                                        )}
                                                    </Box>
                                                );
                                            })}
                                        </Stack>

                                        {activeEditItem && editForm && (
                                            <Stack spacing={1.25} sx={{ mt: 1.5, pt: 1.25, borderTop: `1px solid ${tokens.line}` }}>
                                                <Stack direction="row" spacing={1} flexWrap="wrap">
                                                    <TextField size="small" label="Size" value={editForm.size} onChange={(e) => setEditForm((f) => ({ ...f, size: e.target.value }))} />
                                                    <TextField size="small" label="Color" value={editForm.color} onChange={(e) => setEditForm((f) => ({ ...f, color: e.target.value }))} />
                                                    <TextField
                                                        size="small"
                                                        label="Price (locked)"
                                                        type="number"
                                                        disabled
                                                        value={editForm.price}
                                                        InputProps={{ readOnly: true }}
                                                    />
                                                </Stack>
                                                <TextField
                                                    size="small"
                                                    label="Edit remark (local audit log, price excluded)"
                                                    value={editForm.remark}
                                                    onChange={(e) => setEditForm((f) => ({ ...f, remark: e.target.value }))}
                                                />
                                                <Stack direction="row" spacing={1} justifyContent="flex-end">
                                                    <Button size="small" onClick={cancelEditItem}>Cancel</Button>
                                                    <Button size="small" variant="contained" onClick={saveEditItem} sx={{ bgcolor: tokens.accent, color: '#FAFAFA', '&:hover': { bgcolor: tokens.accentHover } }}>
                                                        Save
                                                    </Button>
                                                </Stack>
                                            </Stack>
                                        )}
                                    </Paper>
                                );
                            })}
                        </Stack>
                    )}
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                    <Button
                        onClick={closeViewItemsDialog}
                        sx={{ bgcolor: tokens.accent, color: '#FAFAFA', borderRadius: '8px', px: 2.25, py: 0.7, fontSize: 12.5, fontWeight: 500, '&:hover': { bgcolor: tokens.accentHover } }}
                    >
                        Close
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
