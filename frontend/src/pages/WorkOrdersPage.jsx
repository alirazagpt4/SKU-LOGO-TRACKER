import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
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

const INITIAL_FILTERS = { category: 'all', qaStatus: 'all', statusChip: 'all' };
const INITIAL_FORM = { agencyId: '', category: 'social_media', strictRates: true };

const QA_STYLE = {
    pending: { bg: tokens.surfaceMuted, color: tokens.inkSoft, label: 'Pending' },
    approved: { bg: tokens.surfaceMuted, color: tokens.ink, label: 'Approved' },
    rejected: { bg: tokens.coralTint, color: tokens.coralText, label: 'Rejected' },
    cancelled: { bg: tokens.surfaceMuted, color: tokens.inkSoft, label: 'Cancelled' },
};

const WO_STATUS_META = {
    pending: { label: 'Pending', color: 'warning' },
    delayed: { label: 'Delayed', color: 'error' },
    done: { label: 'Done', color: 'success' },
    cancelled: { label: 'Cancelled', color: 'default' },
};

const CATEGORY_META = {
    web_shoot: { label: 'Web & AI Shoot' },
    social_media: { label: 'Social Media' },
};

const SHOOT_TYPE_KEY = 'web_and_ai_shoot';

const EMPTY_TYPE_ROW = { checked: false, size: '', color: '', qty: '1', price: '', priceSource: 'rate_card' };
const EMPTY_ARTICLE_ROW = { checked: false, types: {} };
const EDIT_AUDIT_STORAGE_KEY = 'wo_item_edit_audit_v1';
const ACTION_AUDIT_STORAGE_KEY = 'wo_item_action_audit_v1';
const MAX_LOGS_PER_ITEM = 20;

const SANS_FONT = '"Inter", "Roboto", "Helvetica", "Arial", sans-serif';
const CELL_TEXT_SX = { fontFamily: SANS_FONT, fontSize: 13, color: tokens.ink, fontWeight: 400 };

function extractErrorMessage(err, fallback) {
    return (
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        err?.data?.error?.message ||
        err?.data?.message ||
        err?.message ||
        fallback
    );
}

function normalizeQty(value) {
    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function makeAuditId(itemId) {
    const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    return `${itemId}-${uuid}`;
}

function loadStorageMap(key) {
    if (typeof window === 'undefined') return {};
    try {
        const parsed = JSON.parse(window.localStorage.getItem(key) || '{}');
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function mergeItemLogs(existingMap, incomingMap, maxPerItem = MAX_LOGS_PER_ITEM) {
    const merged = {};
    const allIds = new Set([
        ...Object.keys(existingMap || {}),
        ...Object.keys(incomingMap || {}),
    ]);

    for (const itemId of allIds) {
        const existingArr = Array.isArray(existingMap?.[itemId]) ? existingMap[itemId] : [];
        const incomingArr = Array.isArray(incomingMap?.[itemId]) ? incomingMap[itemId] : [];
        const byId = new Map();

        for (const entry of [...incomingArr, ...existingArr]) {
            if (!entry || typeof entry !== 'object') continue;
            const key = entry.id || `${entry.editedAt || ''}-${entry.remark || ''}`;
            if (!byId.has(key)) {
                byId.set(key, entry);
            }
        }

        merged[itemId] = Array.from(byId.values())
            .sort((a, b) => new Date(b.editedAt || 0).getTime() - new Date(a.editedAt || 0).getTime())
            .slice(0, maxPerItem);
    }

    return merged;
}

function saveStorageMapMerged(key, incomingMap) {
    if (typeof window === 'undefined') return {};
    try {
        const onDisk = loadStorageMap(key);
        const merged = mergeItemLogs(onDisk, incomingMap, MAX_LOGS_PER_ITEM);
        window.localStorage.setItem(key, JSON.stringify(merged));
        return merged;
    } catch {
        return incomingMap || {};
    }
}

function getNextWorkOrderCode(workOrders, category) {
    const year = new Date().getFullYear();
    const prefixDefault = `WO-${category === 'web_shoot' ? 'WS' : 'SM'}-${year}-`;
    let maxSeq = 0;
    let prefix = prefixDefault;
    let pad = 4;

    for (const wo of workOrders || []) {
        const match = String(wo?.workOrderCode || '').trim().match(/^(.*?)(\d+)$/);
        if (match) {
            const num = parseInt(match[2], 10);
            if (!Number.isNaN(num) && num >= maxSeq) {
                maxSeq = num;
                prefix = match[1];
                pad = Math.max(pad, match[2].length);
            }
        }
    }
    return `${prefix}${String(maxSeq + 1).padStart(pad, '0')}`;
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

function getDerivedWorkOrderStatus(wo) {
    if (wo?.status && WO_STATUS_META[wo.status]) {
        return wo.status;
    }

    const items = getRowItems(wo);
    if (!items.length) return 'pending';

    const activeItems = items.filter((it) => it.qaStatus !== 'cancelled');
    if (!activeItems.length) return 'cancelled';

    if (activeItems.some((it) => it.qaStatus === 'rejected')) return 'delayed';

    const allDone = activeItems.every(
        (it) => it.qaStatus === 'approved' || Boolean(it.liveAt || it.postLink),
    );
    return allDone ? 'done' : 'pending';
}

function getItemLineTotal(item, isSocial) {
    const unitPrice = Number.isFinite(Number(item?.price)) ? Number(item.price) : 0;
    if (!isSocial) return unitPrice;
    return normalizeQty(item?.qty) * unitPrice;
}

function getWorkOrderTotalAmount(wo) {
    if (wo?.totalAmount !== null && wo?.totalAmount !== undefined) {
        const parsed = Number(wo.totalAmount);
        if (Number.isFinite(parsed)) return parsed;
    }

    const isSocial = wo?.category !== 'web_shoot';
    return getRowItems(wo)
        .filter((it) => it.qaStatus !== 'cancelled')
        .reduce((sum, it) => sum + getItemLineTotal(it, isSocial), 0);
}

function getWorkOrderTotalQty(wo) {
    if (wo?.totalQuantity !== null && wo?.totalQuantity !== undefined) {
        const parsed = Number(wo.totalQuantity);
        if (Number.isFinite(parsed)) return parsed;
    }

    if (wo?.category === 'web_shoot') return 0;
    return getRowItems(wo)
        .filter((it) => it.qaStatus !== 'cancelled')
        .reduce((sum, it) => sum + normalizeQty(it?.qty), 0);
}

function formatMoney(amount) {
    const val = Number(amount);
    return `Rs ${Number.isFinite(val) ? val.toFixed(2) : '0.00'}`;
}

function getArticleCount(row) {
    const keys = new Set(
        getRowItems(row)
            .map((it) => it?.articleId || it?.article?.id || it?.article?.skuCode)
            .filter(Boolean)
            .map(String),
    );
    if (keys.size > 0) return keys.size;
    return row?._count?.articles ?? row?.articleCount ?? (row?.articleId ? 1 : 0);
}

function formatDateOnly(value) {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime())
        ? String(value)
        : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime())
        ? String(value)
        : d.toLocaleString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
}

function isPastDateLimit(dateLimit) {
    if (!dateLimit) return false;
    const limitDate = new Date(dateLimit);
    if (Number.isNaN(limitDate.getTime())) return false;
    const endOfLimitDay = new Date(limitDate);
    endOfLimitDay.setHours(23, 59, 59, 999);
    return Date.now() > endOfLimitDay.getTime();
}

function getTypeOptions(category, contentTypes) {
    if (category === 'web_shoot') {
        return [{ key: SHOOT_TYPE_KEY, label: 'Web & AI Shoot' }];
    }
    return contentTypes.map((ct) => ({ key: ct.id, label: ct.label || ct.name || ct.key }));
}

function getItemTypeLabel(item, category, contentTypesById) {
    if (category === 'web_shoot') return 'Web & AI Shoot';
    const ct = item?.contentType || contentTypesById.get(item?.contentTypeId);
    return ct?.label || ct?.name || ct?.key || item?.contentTypeId || 'Social Item';
}

function lookupRateEntry(category, typeKey, rateMaps) {
    if (!typeKey) return null;
    return category === 'web_shoot' ? rateMaps.shootRateMap.get(typeKey) : rateMaps.contentRateMap.get(typeKey);
}

function WorkOrderCreateFullPage({
    onChangeType,
    onCancel,
    form,
    setForm,
    isAgencyScoped,
    activeCreateAgencyId,
    enabledTypeKeySet,
    activeAgencies,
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
    isSaving,
    onSubmit,
}) {
    const isSocial = form.category === 'social_media';
    const [activeTab, setActiveTab] = useState('lines');
    const [articleFilter, setArticleFilter] = useState('');
    const [expandedArticleIds, setExpandedArticleIds] = useState(() => new Set());
    const [notes, setNotes] = useState('');

    const selectedAgency = agenciesById.get(activeCreateAgencyId);
    const selectedAgencyName = selectedAgency?.name || selectedAgency?.title || '';
    const agencyDateLimit = selectedAgency?.dateLimit || null;
    const dateLimitExpired = isPastDateLimit(agencyDateLimit);

    const visibleArticles = useMemo(() => {
        const q = articleFilter.trim().toLowerCase();
        if (!q) return eligibleArticles;
        return eligibleArticles.filter((art) =>
            `${art.skuCode || ''} ${art.name || ''}`.toLowerCase().includes(q),
        );
    }, [eligibleArticles, articleFilter]);

    const toggleExpand = (articleId) => {
        const key = String(articleId);
        setExpandedArticleIds((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const draftSummary = useMemo(() => {
        let itemCount = 0;
        let totalQty = 0;
        let total = 0;
        for (const articleId of checkedArticleIds) {
            const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys || new Set();
            const row = itemSelections[articleId];
            if (!row?.checked) continue;
            for (const [typeKey, tRow] of Object.entries(row.types || {})) {
                if (!tRow.checked || lockedTypeKeys.has(String(typeKey))) continue;
                itemCount += 1;
                const rateEntry = lookupRateEntry(form.category, typeKey, createRateMaps);
                const unitPrice =
                    rateEntry?.enabled !== false && rateEntry?.price != null
                        ? Number(rateEntry.price)
                        : Number(tRow.price);
                const qty = isSocial ? normalizeQty(tRow.qty) : 1;
                if (isSocial) totalQty += qty;
                if (Number.isFinite(unitPrice)) total += unitPrice * qty;
            }
        }
        return { itemCount, totalQty, total };
    }, [checkedArticleIds, itemSelections, articleOrderHistory, form.category, createRateMaps, isSocial]);

    return (
        <Box sx={{ width: '100%', fontFamily: SANS_FONT }}>
            <Box component="form" onSubmit={onSubmit}>
                <Paper
                    elevation={0}
                    sx={{
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        overflow: 'hidden',
                    }}
                >
                    <Box
                        sx={{
                            px: 3,
                            py: 1.5,
                            borderBottom: `1px solid ${tokens.line}`,
                            bgcolor: tokens.bg,
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1.5,
                        }}
                    >
                        <Stack direction="row" spacing={1} alignItems="center">
                            <Button
                                type="submit"
                                variant="contained"
                                disabled={isSaving || !activeCreateAgencyId}
                                sx={{
                                    fontFamily: SANS_FONT,
                                    bgcolor: tokens.accent,
                                    color: '#FAFAFA',
                                    px: 2.25,
                                    py: 0.75,
                                    borderRadius: '7px',
                                    boxShadow: 'none',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    textTransform: 'none',
                                }}
                            >
                                {isSaving ? 'Saving...' : 'Create Work Order'}
                            </Button>
                            <Button
                                variant="outlined"
                                onClick={onChangeType}
                                disabled={isSaving}
                                sx={{ fontFamily: SANS_FONT, borderColor: tokens.line, color: tokens.ink, borderRadius: '7px', py: 0.75, fontSize: 13, textTransform: 'none' }}
                            >
                                Change Type
                            </Button>
                            <Button
                                variant="text"
                                startIcon={<ArrowBackIcon fontSize="small" />}
                                onClick={onCancel}
                                disabled={isSaving}
                                sx={{ fontFamily: SANS_FONT, color: tokens.inkSoft, borderRadius: '7px', py: 0.75, fontSize: 13, textTransform: 'none' }}
                            >
                                Discard
                            </Button>
                        </Stack>

                        <Chip
                            size="small"
                            label={isSocial ? 'Social Media' : 'Web & AI Shoot'}
                            variant="outlined"
                            sx={{ fontWeight: 500 }}
                        />
                    </Box>

                    <Box sx={{ px: 3, pt: 3, pb: 2.5 }}>
                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 32, fontWeight: 600, color: tokens.ink, lineHeight: 1.15, mb: 2.5 }}>
                            New
                        </Typography>

                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                                columnGap: 6,
                                rowGap: 2,
                            }}
                        >
                            <Stack spacing={1.75}>
                                <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Agency</Typography>
                                    {isAgencyScoped ? (
                                        <Typography sx={{ fontSize: 13.5, color: tokens.ink }}>
                                            {selectedAgencyName || activeCreateAgencyId || '—'}
                                        </Typography>
                                    ) : (
                                        <FormControl size="small" fullWidth required>
                                            <Select
                                                displayEmpty
                                                value={form.agencyId ?? ''}
                                                onChange={(e) => {
                                                    setCreateFormError('');
                                                    setForm((f) => ({ ...f, agencyId: e.target.value }));
                                                }}
                                                MenuProps={{ PaperProps: { sx: { maxHeight: 280 } } }}
                                                renderValue={(selected) => {
                                                    if (!selected) {
                                                        return (
                                                            <Box component="span" sx={{ color: tokens.inkSoft }}>
                                                                {isLoadingAgencies ? 'Loading agencies...' : 'Select an agency...'}
                                                            </Box>
                                                        );
                                                    }
                                                    const ag = agenciesById.get(selected);
                                                    return ag?.name || ag?.title || selected;
                                                }}
                                                sx={{ bgcolor: tokens.bg, borderRadius: '7px', fontSize: 13 }}
                                            >
                                                {activeAgencies.map((ag) => (
                                                    <MenuItem key={ag.id} value={ag.id} sx={{ fontSize: 13 }}>
                                                        {ag.name || ag.title || ag.id}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                        </FormControl>
                                    )}
                                </Box>

                                <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Category</Typography>
                                    <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft }}>
                                        {isSocial ? 'Social Media Deliverables' : 'Web & AI Shoot Deliverables'}
                                    </Typography>
                                </Box>

                                <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Date Limit</Typography>
                                    <Stack direction="row" spacing={1} alignItems="center">
                                        <Typography sx={{ fontSize: 13.5, color: dateLimitExpired ? tokens.coralText : tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                            {formatDateOnly(agencyDateLimit)}
                                        </Typography>
                                        {agencyDateLimit && dateLimitExpired && (
                                            <Chip size="small" label="Past limit" color="error" variant="outlined" sx={{ height: 22, fontSize: 11 }} />
                                        )}
                                    </Stack>
                                </Box>
                            </Stack>

                            <Stack spacing={1.25}>
                                <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Order Date</Typography>
                                    <Typography sx={{ fontSize: 13.5, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                        {formatDateTime(createOpenedAt)}
                                    </Typography>
                                </Box>
                                <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Reference</Typography>
                                    <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                        {previewWorkOrderCode}
                                    </Typography>
                                </Box>
                                <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Articles</Typography>
                                    <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                        {checkedArticleIds.length} / {eligibleArticles.length} selected
                                    </Typography>
                                </Box>
                            </Stack>
                        </Box>

                        {agencyDateLimit && dateLimitExpired && (
                            <Alert severity="warning" sx={{ mt: 2, borderRadius: '8px' }}>
                                This agency&apos;s date limit ({formatDateOnly(agencyDateLimit)}) has passed. Confirm with billing before submitting.
                            </Alert>
                        )}

                        {createFormError && (
                            <Alert severity="error" sx={{ mt: 2, borderRadius: '8px' }}>
                                {createFormError}
                            </Alert>
                        )}
                    </Box>

                    <Box sx={{ px: 3, borderBottom: `1px solid ${tokens.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                        <Stack direction="row" spacing={3}>
                            {[
                                { id: 'lines', label: 'Order Lines' },
                                { id: 'info', label: 'Other Info' },
                            ].map((tab) => {
                                const active = activeTab === tab.id;
                                return (
                                    <Box
                                        key={tab.id}
                                        onClick={() => setActiveTab(tab.id)}
                                        sx={{
                                            py: 1.2,
                                            cursor: 'pointer',
                                            fontSize: 13.5,
                                            fontWeight: active ? 600 : 500,
                                            color: active ? tokens.accent : tokens.inkSoft,
                                            borderBottom: active ? `2px solid ${tokens.accent}` : '2px solid transparent',
                                        }}
                                    >
                                        {tab.label}
                                    </Box>
                                );
                            })}
                        </Stack>

                        {activeTab === 'lines' && activeCreateAgencyId && (
                            <TextField
                                size="small"
                                value={articleFilter}
                                onChange={(e) => setArticleFilter(e.target.value)}
                                placeholder="Search SKU or article..."
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                        </InputAdornment>
                                    ),
                                }}
                                sx={{ my: 0.75, width: 230, '& .MuiOutlinedInput-root': { bgcolor: tokens.bg, borderRadius: '7px', fontSize: 12.5 } }}
                            />
                        )}
                    </Box>

                    {activeTab === 'info' ? (
                        <Box sx={{ px: 3, py: 3 }}>
                            <Stack spacing={0.75}>
                                <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>
                                    Pricing Policy: Agency rate card is locked ({form.strictRates ? 'Strict' : 'Flexible'}).
                                </Typography>
                                <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>
                                    Agency Date Limit: {formatDateOnly(agencyDateLimit)}
                                </Typography>
                            </Stack>
                        </Box>
                    ) : !activeCreateAgencyId ? (
                        <Box sx={{ px: 3, py: 4 }}>
                            <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft }}>
                                Select an agency above to load eligible articles.
                            </Typography>
                        </Box>
                    ) : isLoadingEligible || isLoadingContentTypes ? (
                        <Box sx={{ px: 3, py: 4 }}>
                            <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft }}>Loading eligible articles...</Typography>
                        </Box>
                    ) : visibleArticles.length === 0 ? (
                        <Box sx={{ px: 3, py: 4 }}>
                            <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft }}>No eligible articles available.</Typography>
                        </Box>
                    ) : (
                        <TableContainer sx={{ width: '100%', overflowX: 'auto' }}>
                            <Table size="small" sx={{ minWidth: 820 }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                        <TableCell sx={{ width: 48 }} />
                                        <TableCell sx={{ fontWeight: 600, fontSize: 12.5 }}>Article</TableCell>
                                        <TableCell sx={{ fontWeight: 600, fontSize: 12.5 }}>Remaining / Status</TableCell>
                                        <TableCell align="right" sx={{ width: 140, fontWeight: 600, fontSize: 12.5 }}>Amount</TableCell>
                                        <TableCell align="right" sx={{ width: 110, fontWeight: 600, fontSize: 12.5 }}>Lines</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {visibleArticles.map((art) => {
                                        const rowState = itemSelections[art.id] ?? EMPTY_ARTICLE_ROW;
                                        const history = articleOrderHistory.get(String(art.id));
                                        const lockedTypeKeys = history?.lockedTypeKeys || new Set();
                                        const isExpanded = expandedArticleIds.has(String(art.id));

                                        const lockedCount = typeOptions.filter((o) => lockedTypeKeys.has(String(o.key))).length;
                                        const remainingTypes = typeOptions.filter((o) => !lockedTypeKeys.has(String(o.key)));

                                        let articleAmount = 0;
                                        let selectedCount = 0;
                                        for (const opt of typeOptions) {
                                            const kStr = String(opt.key);
                                            if (lockedTypeKeys.has(kStr)) continue;
                                            const tRow = rowState.types?.[opt.key] ?? EMPTY_TYPE_ROW;
                                            if (rowState.checked && tRow.checked) {
                                                selectedCount += 1;
                                                const rateEntry = lookupRateEntry(form.category, opt.key, createRateMaps);
                                                const unitPrice =
                                                    rateEntry?.enabled !== false && rateEntry?.price != null
                                                        ? Number(rateEntry.price)
                                                        : Number(tRow.price) || 0;
                                                const qty = isSocial ? normalizeQty(tRow.qty) : 1;
                                                articleAmount += unitPrice * qty;
                                            }
                                        }

                                        return (
                                            <Fragment key={art.id}>
                                                <TableRow
                                                    hover
                                                    onClick={() => toggleExpand(art.id)}
                                                    sx={{ cursor: 'pointer', bgcolor: isExpanded ? tokens.bg : 'transparent' }}
                                                >
                                                    <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                                                        <Checkbox
                                                            size="small"
                                                            checked={Boolean(rowState.checked)}
                                                            disabled={remainingTypes.length === 0}
                                                            onChange={() => {
                                                                toggleArticleSelection(art.id);
                                                                if (!rowState.checked) {
                                                                    setExpandedArticleIds((prev) => new Set(prev).add(String(art.id)));
                                                                }
                                                            }}
                                                        />
                                                    </TableCell>
                                                    <TableCell sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                                        {art.skuCode}
                                                        {art.name ? ` — ${art.name}` : ''}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                                                            {remainingTypes.map((opt) => (
                                                                <Chip
                                                                    key={opt.key}
                                                                    size="small"
                                                                    variant="outlined"
                                                                    label={opt.label}
                                                                    sx={{ height: 22, fontSize: 11 }}
                                                                />
                                                            ))}
                                                            {lockedCount > 0 && (
                                                                <Chip
                                                                    size="small"
                                                                    label={`${lockedCount}/${typeOptions.length} done/locked`}
                                                                    sx={{ height: 22, fontSize: 11, bgcolor: tokens.surfaceMuted, color: tokens.inkSoft }}
                                                                />
                                                            )}
                                                        </Stack>
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                                                        {formatMoney(articleAmount)}
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        <Button
                                                            size="small"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                toggleExpand(art.id);
                                                            }}
                                                            sx={{ textTransform: 'none', fontSize: 12, color: tokens.accent }}
                                                        >
                                                            {isExpanded ? 'Hide' : `Configure (${selectedCount})`}
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>

                                                {isExpanded && (
                                                    <TableRow>
                                                        <TableCell colSpan={5} sx={{ bgcolor: tokens.bg, px: 3, py: 2, borderBottom: `1px solid ${tokens.line}` }}>
                                                            <Stack spacing={1.25}>
                                                                {typeOptions.map((opt) => {
                                                                    const kStr = String(opt.key);
                                                                    const isAssignedLocked = lockedTypeKeys.has(kStr);
                                                                    const isRateEnabled = enabledTypeKeySet.size === 0 || enabledTypeKeySet.has(kStr);
                                                                    const isLocked = isAssignedLocked || !isRateEnabled;
                                                                    const latestItem = history?.latestByType?.get(kStr);
                                                                    const isLive = Boolean(latestItem?.liveAt || latestItem?.postLink);
                                                                    const tRow = rowState.types?.[opt.key] ?? EMPTY_TYPE_ROW;
                                                                    const checked = isAssignedLocked ? true : Boolean(tRow.checked);
                                                                    const rateEntry = lookupRateEntry(form.category, opt.key, createRateMaps);
                                                                    const unitPrice =
                                                                        rateEntry?.enabled !== false && rateEntry?.price != null
                                                                            ? Number(rateEntry.price)
                                                                            : Number(tRow.price) || 0;
                                                                    const qty = isSocial ? normalizeQty(tRow.qty) : 1;
                                                                    const lineTotal = unitPrice * qty;

                                                                    return (
                                                                        <Box
                                                                            key={opt.key}
                                                                            sx={{
                                                                                display: 'grid',
                                                                                gridTemplateColumns: isSocial
                                                                                    ? { xs: '1fr', md: '180px 110px 120px 85px 120px 1fr' }
                                                                                    : { xs: '1fr', md: '180px 120px 130px 120px 1fr' },
                                                                                gap: 1.5,
                                                                                alignItems: 'center',
                                                                                opacity: isLocked ? 0.65 : 1,
                                                                            }}
                                                                        >
                                                                            <FormControlLabel
                                                                                sx={{ m: 0 }}
                                                                                control={
                                                                                    <Checkbox
                                                                                        size="small"
                                                                                        disabled={isLocked}
                                                                                        checked={checked}
                                                                                        onChange={() => {
                                                                                            if (!rowState.checked) toggleArticleSelection(art.id);
                                                                                            toggleItemType(art.id, opt.key);
                                                                                        }}
                                                                                    />
                                                                                }
                                                                                label={<Typography sx={{ fontSize: 13, fontWeight: 500 }}>{opt.label}</Typography>}
                                                                            />
                                                                            <TextField
                                                                                size="small"
                                                                                placeholder="Size *"
                                                                                disabled={isLocked || !checked}
                                                                                value={tRow.size}
                                                                                onChange={(e) => updateItemTypeField(art.id, opt.key, 'size', e.target.value)}
                                                                                sx={{ bgcolor: tokens.paper }}
                                                                            />
                                                                            <TextField
                                                                                size="small"
                                                                                placeholder="Color"
                                                                                disabled={isLocked || !checked}
                                                                                value={tRow.color}
                                                                                onChange={(e) => updateItemTypeField(art.id, opt.key, 'color', e.target.value)}
                                                                                sx={{ bgcolor: tokens.paper }}
                                                                            />
                                                                            {isSocial && (
                                                                                <TextField
                                                                                    size="small"
                                                                                    type="number"
                                                                                    label="Qty"
                                                                                    inputProps={{ min: 1, step: 1 }}
                                                                                    disabled={isLocked || !checked}
                                                                                    value={tRow.qty ?? '1'}
                                                                                    onChange={(e) => updateItemTypeField(art.id, opt.key, 'qty', e.target.value)}
                                                                                    sx={{ bgcolor: tokens.paper }}
                                                                                />
                                                                            )}
                                                                            <Typography sx={{ fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
                                                                                {isSocial ? `${formatMoney(lineTotal)} (${qty}×)` : formatMoney(unitPrice)}
                                                                            </Typography>
                                                                            <Typography sx={{ fontSize: 12, color: tokens.inkSoft }}>
                                                                                {isAssignedLocked
                                                                                    ? `${isLive ? 'Live' : QA_STYLE[latestItem?.qaStatus]?.label || latestItem?.qaStatus || 'Assigned'} · Locked`
                                                                                    : !isRateEnabled
                                                                                        ? 'Not in agency rate card'
                                                                                        : 'Ready'}
                                                                            </Typography>
                                                                        </Box>
                                                                    );
                                                                })}
                                                            </Stack>
                                                        </TableCell>
                                                    </TableRow>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}

                    <Box
                        sx={{
                            px: 3,
                            py: 2.5,
                            borderTop: `1px solid ${tokens.line}`,
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: '1fr 300px' },
                            gap: 4,
                            alignItems: 'start',
                        }}
                    >
                        <TextField
                            multiline
                            minRows={3}
                            placeholder="Terms and internal notes..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            variant="standard"
                            InputProps={{ disableUnderline: true, sx: { fontSize: 13, color: tokens.inkSoft } }}
                        />

                        <Stack spacing={1}>
                            <Stack direction="row" justifyContent="space-between">
                                <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>Selected Lines</Typography>
                                <Typography sx={{ fontSize: 13, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                                    {draftSummary.itemCount}
                                </Typography>
                            </Stack>
                            {isSocial && (
                                <Stack direction="row" justifyContent="space-between">
                                    <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>Total Qty</Typography>
                                    <Typography sx={{ fontSize: 13, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                                        {draftSummary.totalQty}
                                    </Typography>
                                </Stack>
                            )}
                            <Divider sx={{ borderColor: tokens.line }} />
                            <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                                <Typography sx={{ fontSize: 15, fontWeight: 700, color: tokens.ink }}>Total:</Typography>
                                <Typography sx={{ fontSize: 17, fontWeight: 700, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                    {formatMoney(draftSummary.total)}
                                </Typography>
                            </Stack>
                        </Stack>
                    </Box>
                </Paper>
            </Box>
        </Box>
    );
}

function WorkOrderDetailFullPage({
    wo,
    groupedItems,
    agencyLabel,
    isViewingSocial,
    contentTypesById,
    onBack,
    editingItemId,
    editForm,
    setEditForm,
    startEditItem,
    cancelEditItem,
    saveEditItem,
    rejectingItemId,
    rejectReason,
    setRejectReason,
    startRejectItem,
    cancelRejectItem,
    confirmRejectItem,
    onApprove,
    onSendBack,
    onCancelItem,
    busyItemId,
    liveLinkDrafts,
    setLiveLinkDrafts,
    onMarkLive,
    editAuditByItemId,
    actionAuditByItemId,
    expandedHistoryByItemId,
    toggleHistoryExpand,
}) {
    const [activeTab, setActiveTab] = useState('lines');
    const [detailNotes, setDetailNotes] = useState('');

    const categoryLabel = CATEGORY_META[wo?.category]?.label || wo?.category || 'Work Order';
    const derivedStatus = getDerivedWorkOrderStatus(wo);
    const statusMeta = WO_STATUS_META[derivedStatus] || WO_STATUS_META.pending;
    const allItems = getRowItems(wo);
    const totalAmount = getWorkOrderTotalAmount(wo);
    const totalQty = getWorkOrderTotalQty(wo);
    const activeItemCount = allItems.filter((it) => it.qaStatus !== 'cancelled').length;
    const liveItemCount = allItems.filter((it) => Boolean(it.liveAt || it.postLink)).length;
    const approvedItemCount = allItems.filter((it) => it.qaStatus === 'approved').length;

    return (
        <Box sx={{ width: '100%', fontFamily: SANS_FONT }}>
            <Paper
                elevation={0}
                sx={{
                    borderRadius: '10px',
                    border: `1px solid ${tokens.line}`,
                    bgcolor: tokens.paper,
                    overflow: 'hidden',
                }}
            >
                <Box
                    sx={{
                        px: 3,
                        py: 1.5,
                        borderBottom: `1px solid ${tokens.line}`,
                        bgcolor: tokens.bg,
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                    }}
                >
                    <Stack direction="row" spacing={1} alignItems="center">
                        <Button
                            variant="outlined"
                            startIcon={<ArrowBackIcon fontSize="small" />}
                            onClick={onBack}
                            sx={{
                                fontFamily: SANS_FONT,
                                borderColor: tokens.line,
                                color: tokens.ink,
                                bgcolor: tokens.paper,
                                borderRadius: '7px',
                                px: 1.75,
                                py: 0.7,
                                fontSize: 13,
                                textTransform: 'none',
                            }}
                        >
                            Back to List
                        </Button>
                        <Chip size="small" label={statusMeta.label} color={statusMeta.color} variant="outlined" />
                    </Stack>

                    <Chip size="small" label={categoryLabel} variant="outlined" sx={{ fontWeight: 500 }} />
                </Box>

                <Box sx={{ px: 3, pt: 3, pb: 2.5 }}>
                    <Typography
                        sx={{
                            fontFamily: SANS_FONT,
                            fontSize: 30,
                            fontWeight: 600,
                            color: tokens.ink,
                            lineHeight: 1.15,
                            mb: 2.25,
                            fontVariantNumeric: 'tabular-nums',
                        }}
                    >
                        {wo?.workOrderCode || 'Work Order'}
                    </Typography>

                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                            columnGap: 6,
                            rowGap: 1.5,
                        }}
                    >
                        <Stack spacing={1.25}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Agency</Typography>
                                <Typography sx={{ fontSize: 13.5, color: tokens.ink }}>{agencyLabel}</Typography>
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Category</Typography>
                                <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft }}>{categoryLabel}</Typography>
                            </Box>
                        </Stack>

                        <Stack spacing={1.25}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Order Date</Typography>
                                <Typography sx={{ fontSize: 13.5, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                    {formatDateOnly(wo?.createdAt)}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Articles</Typography>
                                <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                    {groupedItems.length}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Progress</Typography>
                                <Typography sx={{ fontSize: 13.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                    {approvedItemCount} approved · {liveItemCount} live · {activeItemCount} active
                                </Typography>
                            </Box>
                        </Stack>
                    </Box>
                </Box>

                <Box
                    sx={{
                        px: 3,
                        borderTop: `1px solid ${tokens.line}`,
                        borderBottom: `1px solid ${tokens.line}`,
                        bgcolor: tokens.bg,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 3,
                    }}
                >
                    {[
                        { id: 'lines', label: 'Deliverables & QA' },
                        { id: 'summary', label: 'Order Breakdown' },
                    ].map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                            <Box
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                sx={{
                                    py: 1.2,
                                    cursor: 'pointer',
                                    fontSize: 13.5,
                                    fontWeight: active ? 600 : 500,
                                    color: active ? tokens.accent : tokens.inkSoft,
                                    borderBottom: active ? `2px solid ${tokens.accent}` : '2px solid transparent',
                                }}
                            >
                                {tab.label}
                            </Box>
                        );
                    })}
                </Box>

                {activeTab === 'summary' ? (
                    <Box sx={{ px: 3, py: 3 }}>
                        <Stack spacing={1.25} sx={{ maxWidth: 480 }}>
                            <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                Work Order Metrics
                            </Typography>
                            <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>
                                Total lines: {allItems.length} · Active lines: {activeItemCount}
                                {isViewingSocial ? ` · Total qty: ${totalQty}` : ''} · Approved: {approvedItemCount} · Live: {liveItemCount}
                            </Typography>
                            <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>
                                Summary totals stay synced via backend work-order summary logic after every item mutation.
                            </Typography>
                        </Stack>
                    </Box>
                ) : (
                    <Box sx={{ p: 3 }}>
                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: groupedItems.length === 1 ? '1fr' : { xs: '1fr', lg: '1fr 1fr' },
                                gap: 2.25,
                                alignItems: 'stretch',
                            }}
                        >
                            {groupedItems.map((group, idx) => {
                                const activeEditItem = group.items.find(
                                    (it) => it.id === editingItemId && it.qaStatus !== 'approved' && it.qaStatus !== 'cancelled' && !it.liveAt && !it.postLink,
                                );
                                const completedDates = group.items
                                    .map((it) => it?.liveAt || it?.qaApprovedAt)
                                    .filter(Boolean)
                                    .map((v) => new Date(v).getTime())
                                    .filter((t) => !Number.isNaN(t));
                                const latestCompleted = completedDates.length ? new Date(Math.max(...completedDates)) : null;

                                return (
                                    <Paper
                                        key={group.key}
                                        elevation={0}
                                        sx={{
                                            p: 2.25,
                                            borderRadius: '8px',
                                            border: `1px solid ${tokens.line}`,
                                            bgcolor: tokens.bg,
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: 1.4,
                                        }}
                                    >
                                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 14, fontWeight: 600, color: tokens.ink, lineHeight: 1.35 }}>
                                            {idx + 1}. {group.sku}
                                            {group.name ? ` — ${group.name}` : ''}
                                        </Typography>

                                        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                                            {group.items.map((item) => {
                                                const isLive = Boolean(item.liveAt || item.postLink);
                                                const statusKey = item.qaStatus || 'pending';
                                                const statusLabel = isLive ? 'Live' : QA_STYLE[statusKey]?.label || 'Pending';
                                                const qty = normalizeQty(item?.qty);
                                                const lineTotal = getItemLineTotal(item, isViewingSocial);
                                                const parts = [getItemTypeLabel(item, wo?.category, contentTypesById)];
                                                if (item.size) parts.push(`Size ${item.size}`);
                                                if (item.color) parts.push(item.color);
                                                if (isViewingSocial) parts.push(`Qty ${qty}`);
                                                if (item.price != null) parts.push(formatMoney(lineTotal));
                                                parts.push(statusLabel);

                                                return (
                                                    <Chip
                                                        key={item.id}
                                                        size="small"
                                                        label={parts.join(' · ')}
                                                        sx={{
                                                            fontFamily: SANS_FONT,
                                                            bgcolor: statusKey === 'rejected' ? tokens.coralTint : tokens.paper,
                                                            color: statusKey === 'rejected' ? tokens.coralText : tokens.ink,
                                                            border: `1px solid ${tokens.line}`,
                                                            fontSize: 12,
                                                            height: 26,
                                                        }}
                                                    />
                                                );
                                            })}
                                        </Stack>

                                        <Stack direction="row" spacing={3.5} flexWrap="wrap">
                                            <Typography sx={{ fontFamily: SANS_FONT, fontSize: 12.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                                Request date: <Box component="span" sx={{ color: tokens.ink, fontWeight: 500 }}>{formatDateTime(group.requestedAt)}</Box>
                                            </Typography>
                                            <Typography sx={{ fontFamily: SANS_FONT, fontSize: 12.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                                Completed date: <Box component="span" sx={{ color: tokens.ink, fontWeight: 500 }}>{latestCompleted ? formatDateTime(latestCompleted) : 'Pending'}</Box>
                                            </Typography>
                                        </Stack>

                                        <Divider sx={{ borderColor: tokens.line }} />

                                        <Stack spacing={1.5}>
                                            {group.items.map((item) => {
                                                const isApproved = item.qaStatus === 'approved';
                                                const isCancelled = item.qaStatus === 'cancelled';
                                                const isLive = Boolean(item.liveAt || item.postLink);
                                                const isRejecting = rejectingItemId === item.id;
                                                const isBusy = busyItemId === item.id;
                                                const combinedAudits = mergeItemLogs(
                                                    {
                                                        [item.id]: [
                                                            ...(item.editLogs || []),
                                                            ...(editAuditByItemId[item.id] || []),
                                                            ...(actionAuditByItemId[item.id] || []),
                                                        ],
                                                    },
                                                    {},
                                                    MAX_LOGS_PER_ITEM,
                                                )[item.id] || [];

                                                const fallbackTimestamp =
                                                    item.liveAt ||
                                                    item.qaApprovedAt ||
                                                    item.qaRejectedAt ||
                                                    (item.qaStatus && item.qaStatus !== 'pending' ? item.updatedAt : null);

                                                const latestAudit =
                                                    combinedAudits[0] ||
                                                    (fallbackTimestamp
                                                        ? {
                                                            id: `fallback-${item.id}`,
                                                            editedAt: fallbackTimestamp,
                                                            remark: `Status: ${isLive ? 'Live' : QA_STYLE[item.qaStatus]?.label || item.qaStatus || 'Pending'}`,
                                                        }
                                                        : null);

                                                const olderAudits = combinedAudits.slice(
                                                    latestAudit && combinedAudits[0] === latestAudit ? 1 : 0,
                                                );
                                                const isExpanded = Boolean(expandedHistoryByItemId[item.id]);

                                                return (
                                                    <Box key={item.id} sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                                                        <Box
                                                            sx={{
                                                                display: 'grid',
                                                                gridTemplateColumns: { xs: '1fr', md: 'minmax(130px, 1fr) auto' },
                                                                alignItems: 'center',
                                                                columnGap: 2.5,
                                                                rowGap: 1,
                                                                py: 0.25,
                                                            }}
                                                        >
                                                            <Typography noWrap sx={{ fontFamily: SANS_FONT, fontSize: 13, fontWeight: 500, color: tokens.ink, minWidth: 0 }}>
                                                                {getItemTypeLabel(item, wo?.category, contentTypesById)}
                                                                {item.qaStatus === 'rejected' && item.qaNote && (
                                                                    <Box component="span" sx={{ fontWeight: 400, color: tokens.coralText, ml: 1 }}>
                                                                        “{item.qaNote}”
                                                                    </Box>
                                                                )}
                                                            </Typography>

                                                            {isRejecting ? (
                                                                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                                    <TextField size="small" label="Reason for rejection" required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} sx={{ width: 210, bgcolor: tokens.paper }} />
                                                                    <Button size="small" variant="contained" color="error" disabled={!rejectReason.trim() || isBusy} onClick={() => confirmRejectItem(item.id)} sx={{ textTransform: 'none' }}>
                                                                        Confirm
                                                                    </Button>
                                                                    <Button size="small" onClick={cancelRejectItem} sx={{ textTransform: 'none' }}>Cancel</Button>
                                                                </Stack>
                                                            ) : (
                                                                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" justifyContent={{ xs: 'flex-start', md: 'flex-end' }}>
                                                                    {item.qaStatus === 'pending' && (
                                                                        <>
                                                                            <Button size="small" variant="outlined" disabled={isBusy} onClick={() => onApprove(item.id)} sx={{ fontFamily: SANS_FONT, fontSize: 12, borderColor: tokens.line, color: tokens.ink, bgcolor: tokens.paper, textTransform: 'none', px: 1.5 }}>
                                                                                Approve
                                                                            </Button>
                                                                            <Button size="small" disabled={isBusy} onClick={() => startRejectItem(item.id)} sx={{ fontFamily: SANS_FONT, fontSize: 12, color: tokens.coralText, textTransform: 'none', px: 1 }}>
                                                                                Reject
                                                                            </Button>
                                                                        </>
                                                                    )}
                                                                    {item.qaStatus !== 'pending' && !isCancelled && !isLive && (
                                                                        <Button size="small" disabled={isBusy} onClick={() => onSendBack(item.id)} sx={{ fontFamily: SANS_FONT, fontSize: 12, textTransform: 'none', px: 1 }}>
                                                                            Send back
                                                                        </Button>
                                                                    )}
                                                                    {!isApproved && !isCancelled && !isLive && (
                                                                        <Button
                                                                            size="small"
                                                                            disabled={isBusy}
                                                                            onClick={() => onCancelItem(item.id)}
                                                                            sx={{ fontFamily: SANS_FONT, fontSize: 12, color: tokens.inkSoft, textTransform: 'none', px: 1 }}
                                                                        >
                                                                            {isBusy ? 'Cancelling...' : 'Cancel item'}
                                                                        </Button>
                                                                    )}

                                                                    {isViewingSocial && isApproved && !isCancelled && (
                                                                        item.postLink ? (
                                                                            <Link href={item.postLink} target="_blank" rel="noopener noreferrer" sx={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                                                                                View live post <OpenInNewIcon fontSize="inherit" />
                                                                            </Link>
                                                                        ) : (
                                                                            <>
                                                                                <TextField
                                                                                    size="small"
                                                                                    placeholder="Paste post link"
                                                                                    value={liveLinkDrafts[item.id] || ''}
                                                                                    onChange={(e) => setLiveLinkDrafts((p) => ({ ...p, [item.id]: e.target.value }))}
                                                                                    sx={{ width: 170, bgcolor: tokens.paper }}
                                                                                />
                                                                                <Button size="small" variant="outlined" disabled={isBusy} onClick={() => onMarkLive(item.id)} sx={{ fontFamily: SANS_FONT, fontSize: 12, borderColor: tokens.line, color: tokens.ink, bgcolor: tokens.paper, textTransform: 'none', px: 1.5 }}>
                                                                                    Mark live
                                                                                </Button>
                                                                            </>
                                                                        )
                                                                    )}
                                                                    {!isApproved && !isCancelled && !isLive && (
                                                                        <Button size="small" disabled={isBusy} onClick={() => startEditItem(item)} sx={{ fontFamily: SANS_FONT, fontSize: 12, color: tokens.ink, textTransform: 'none', px: 1 }}>
                                                                            Edit
                                                                        </Button>
                                                                    )}
                                                                </Stack>
                                                            )}
                                                        </Box>

                                                        {latestAudit && (
                                                            <Box sx={{ pl: 1.5, borderLeft: `2px solid ${tokens.line}` }}>
                                                                <Typography sx={{ fontFamily: SANS_FONT, fontSize: 12, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                                                    Last activity: {formatDateTime(latestAudit.editedAt)} — {latestAudit.remark}
                                                                    {olderAudits.length > 0 && (
                                                                        <Button size="small" onClick={() => toggleHistoryExpand(item.id)} sx={{ minWidth: 'auto', p: 0, ml: 1, fontSize: 11.5, textTransform: 'none' }}>
                                                                            {isExpanded ? 'Hide history' : `History (${olderAudits.length})`}
                                                                        </Button>
                                                                    )}
                                                                </Typography>
                                                                {isExpanded && olderAudits.map((log) => (
                                                                    <Typography key={log.id} sx={{ fontFamily: SANS_FONT, fontSize: 11.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                                                                        {formatDateTime(log.editedAt)} — {log.remark}
                                                                    </Typography>
                                                                ))}
                                                            </Box>
                                                        )}
                                                    </Box>
                                                );
                                            })}
                                        </Stack>

                                        {activeEditItem && editForm && (
                                            <Stack spacing={1.25} sx={{ mt: 0.5, pt: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                                                <Box sx={{ display: 'grid', gridTemplateColumns: isViewingSocial ? { xs: '1fr', sm: '1fr 1fr 90px 1fr' } : { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.25 }}>
                                                    <TextField size="small" label="Size" value={editForm.size} onChange={(e) => setEditForm((f) => ({ ...f, size: e.target.value }))} sx={{ bgcolor: tokens.paper }} />
                                                    <TextField size="small" label="Color" value={editForm.color} onChange={(e) => setEditForm((f) => ({ ...f, color: e.target.value }))} sx={{ bgcolor: tokens.paper }} />
                                                    {isViewingSocial && (
                                                        <TextField
                                                            size="small"
                                                            type="number"
                                                            label="Qty"
                                                            inputProps={{ min: 1, step: 1 }}
                                                            value={editForm.qty ?? '1'}
                                                            onChange={(e) => setEditForm((f) => ({ ...f, qty: e.target.value }))}
                                                            sx={{ bgcolor: tokens.paper }}
                                                        />
                                                    )}
                                                    <TextField size="small" label="Price (locked)" disabled value={editForm.price} InputProps={{ readOnly: true }} sx={{ bgcolor: tokens.paper }} />
                                                </Box>
                                                <TextField size="small" label="Edit remark" value={editForm.remark} onChange={(e) => setEditForm((f) => ({ ...f, remark: e.target.value }))} sx={{ bgcolor: tokens.paper }} />
                                                <Stack direction="row" spacing={1} justifyContent="flex-end">
                                                    <Button size="small" onClick={cancelEditItem} sx={{ textTransform: 'none' }}>Cancel</Button>
                                                    <Button size="small" variant="contained" onClick={saveEditItem} sx={{ bgcolor: tokens.accent, color: '#FAFAFA', textTransform: 'none' }}>Save</Button>
                                                </Stack>
                                            </Stack>
                                        )}
                                    </Paper>
                                );
                            })}
                        </Box>
                    </Box>
                )}

                <Box
                    sx={{
                        px: 3,
                        py: 2.25,
                        borderTop: `1px solid ${tokens.line}`,
                        bgcolor: tokens.bg,
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', md: '1fr 300px' },
                        gap: 4,
                        alignItems: 'start',
                    }}
                >
                    <TextField
                        multiline
                        minRows={2}
                        placeholder="Internal QA notes for this work order..."
                        value={detailNotes}
                        onChange={(e) => setDetailNotes(e.target.value)}
                        variant="standard"
                        InputProps={{ disableUnderline: true, sx: { fontSize: 13, color: tokens.inkSoft } }}
                    />

                    <Stack spacing={1}>
                        <Stack direction="row" justifyContent="space-between">
                            <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>Active Items</Typography>
                            <Typography sx={{ fontSize: 13, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                                {activeItemCount}
                            </Typography>
                        </Stack>
                        {isViewingSocial && (
                            <Stack direction="row" justifyContent="space-between">
                                <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>Total Qty</Typography>
                                <Typography sx={{ fontSize: 13, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                                    {totalQty}
                                </Typography>
                            </Stack>
                        )}
                        <Divider sx={{ borderColor: tokens.line }} />
                        <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                            <Typography sx={{ fontSize: 15, fontWeight: 700, color: tokens.ink }}>Total:</Typography>
                            <Typography sx={{ fontSize: 17, fontWeight: 700, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}>
                                {formatMoney(totalAmount)}
                            </Typography>
                        </Stack>
                    </Stack>
                </Box>
            </Paper>
        </Box>
    );
}

export default function WorkOrdersPage() {
    const { isAgencyScoped, agencyId, user } = useAuth();
    const queryClient = useQueryClient();

    const [viewMode, setViewMode] = useState('list');
    const [typeModalOpen, setTypeModalOpen] = useState(false);

    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const [createOpenedAt, setCreateOpenedAt] = useState(() => new Date());
    const [form, setForm] = useState({ ...INITIAL_FORM, agencyId: isAgencyScoped ? agencyId : '' });
    const [itemSelections, setItemSelections] = useState({});
    const [createFormError, setCreateFormError] = useState('');
    const [draftWorkOrderCode, setDraftWorkOrderCode] = useState('');

    const [viewItemsWoId, setViewItemsWoId] = useState(null);
    const [viewItemsWoSnapshot, setViewItemsWoSnapshot] = useState(null);
    const [editingItemId, setEditingItemId] = useState(null);
    const [editForm, setEditForm] = useState(null);

    const [editAuditByItemId, setEditAuditByItemId] = useState(() => loadStorageMap(EDIT_AUDIT_STORAGE_KEY));
    const [actionAuditByItemId, setActionAuditByItemId] = useState(() => loadStorageMap(ACTION_AUDIT_STORAGE_KEY));

    const didMountEditAudit = useRef(false);
    const didMountActionAudit = useRef(false);

    const [expandedHistoryByItemId, setExpandedHistoryByItemId] = useState({});
    const [rejectingItemId, setRejectingItemId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [busyItemId, setBusyItemId] = useState(null);
    const [liveLinkDrafts, setLiveLinkDrafts] = useState({});

    useEffect(() => {
        if (!didMountEditAudit.current) {
            didMountEditAudit.current = true;
            return;
        }
        saveStorageMapMerged(EDIT_AUDIT_STORAGE_KEY, editAuditByItemId);
    }, [editAuditByItemId]);

    useEffect(() => {
        if (!didMountActionAudit.current) {
            didMountActionAudit.current = true;
            return;
        }
        saveStorageMapMerged(ACTION_AUDIT_STORAGE_KEY, actionAuditByItemId);
    }, [actionAuditByItemId]);

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        if (filters.category !== 'all') p.category = filters.category;
        if (filters.qaStatus !== 'all') p.qaStatus = filters.qaStatus;
        return p;
    }, [search, filters]);

    const isSocial = form.category === 'social_media';
    const activeCreateAgencyId = isAgencyScoped ? agencyId : form.agencyId;

    const { workOrders = [], isLoading, isError, error } = useWorkOrders(queryParams);
    const { workOrders: allWorkOrdersForLocks = [] } = useWorkOrders({});
    const { contentTypes = [], isLoading: isLoadingContentTypes } = useContentTypes();
    const { eligibleArticles: eligibleSocialArticles = [], isLoading: isLoadingEligibleSocial } =
        useEligibleSocialArticles(activeCreateAgencyId);
    const { eligibleShootArticles = [], isLoading: isLoadingEligibleShoot } =
        useEligibleShootArticles(activeCreateAgencyId);
    const { articles = [] } = useArticles();
    const { agencies = [], isLoading: isLoadingAgencies } = useAgenciesList();

    const createMutation = useCreateWorkOrder();
    const addSocialItemMutation = useAddSocialItem();
    const addShootItemMutation = useAddShootItem();
    const updateSocialItemMutation = useUpdateSocialItem();
    const updateShootItemMutation = useUpdateShootItem();

    const articlesById = useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
    const agenciesById = useMemo(() => new Map(agencies.map((a) => [a.id, a])), [agencies]);
    const activeAgencies = useMemo(
        () => (agencies || []).filter((ag) => ag?.active !== false && ag?.isActive !== false),
        [agencies],
    );
    const contentTypesById = useMemo(() => {
        const map = new Map();
        for (const ct of contentTypes) {
            if (ct?.id) map.set(ct.id, ct);
            if (ct?.key) map.set(ct.key, ct);
        }
        return map;
    }, [contentTypes]);

    const selectedAgency = agenciesById.get(activeCreateAgencyId);
    const createRateMaps = useMemo(() => buildAgencyRateMaps(selectedAgency), [selectedAgency]);
    const codeSourceOrders = allWorkOrdersForLocks.length ? allWorkOrdersForLocks : workOrders;
    const previewWorkOrderCode = useMemo(
        () => getNextWorkOrderCode(codeSourceOrders, form.category),
        [codeSourceOrders, form.category],
    );

    const enabledTypeKeysForAgency = useMemo(() => {
        if (!selectedAgency) return [];
        if (form.category === 'web_shoot') {
            return (selectedAgency.shootRates || [])
                .filter((r) => r?.enabled !== false && r?.price != null && r?.shootType)
                .map((r) => String(r.shootType));
        }
        return (selectedAgency.contentRates || [])
            .filter((r) => r?.enabled !== false && r?.price != null && r?.contentType?.active !== false && r?.contentTypeId)
            .map((r) => String(r.contentTypeId));
    }, [selectedAgency, form.category]);

    const enabledTypeKeySet = useMemo(
        () => new Set(enabledTypeKeysForAgency.map(String)),
        [enabledTypeKeysForAgency],
    );

    const eligibleArticlesBase = isSocial ? eligibleSocialArticles : eligibleShootArticles;
    const isLoadingEligible = isSocial ? isLoadingEligibleSocial : isLoadingEligibleShoot;

    const typeOptions = useMemo(() => {
        return getTypeOptions(form.category, contentTypes);
    }, [form.category, contentTypes]);

    const addItemMutation = isSocial ? addSocialItemMutation : addShootItemMutation;

    const articleOrderHistory = useMemo(() => {
        const map = new Map();
        if (!activeCreateAgencyId) return map;

        const sourceOrders = allWorkOrdersForLocks.length ? allWorkOrdersForLocks : workOrders;

        for (const wo of sourceOrders) {
            if (wo.category !== form.category) continue;
            for (const item of getRowItems(wo)) {
                const artId = item?.articleId || item?.article?.id;
                if (!artId) continue;
                const key = String(artId);
                const cur = map.get(key) || {
                    hasRejected: false,
                    latestByType: new Map(),
                    lockedTypeKeys: new Set(),
                    approvedTypeKeys: new Set(),
                };
                if (item?.qaStatus === 'rejected') cur.hasRejected = true;

                const typeKey = String(
                    form.category === 'web_shoot'
                        ? item?.shootType
                        : item?.contentTypeId || item?.contentType?.id || '',
                );
                if (typeKey) {
                    const prev = cur.latestByType.get(typeKey);
                    const curTime = new Date(item?.updatedAt || item?.createdAt || 0).getTime();
                    const prevTime = new Date(prev?.updatedAt || prev?.createdAt || 0).getTime();
                    if (!prev || curTime >= prevTime) cur.latestByType.set(typeKey, item);
                }
                map.set(key, cur);
            }
        }

        for (const cur of map.values()) {
            const lockedTypeKeys = new Set();
            const approvedTypeKeys = new Set();
            for (const [typeKey, latestItem] of cur.latestByType.entries()) {
                const status = latestItem?.qaStatus;
                if (status && status !== 'cancelled') {
                    lockedTypeKeys.add(String(typeKey));
                }
                if (status === 'approved') {
                    approvedTypeKeys.add(String(typeKey));
                }
            }
            cur.lockedTypeKeys = lockedTypeKeys;
            cur.approvedTypeKeys = approvedTypeKeys;
        }
        return map;
    }, [allWorkOrdersForLocks, workOrders, form.category, activeCreateAgencyId]);

    const eligibleArticles = useMemo(() => {
        if (!activeCreateAgencyId) return [];

        const byId = new Map((eligibleArticlesBase || []).map((a) => [String(a.id), a]));
        const sourceOrders = allWorkOrdersForLocks.length ? allWorkOrdersForLocks : workOrders;

        for (const wo of sourceOrders) {
            if (wo.category !== form.category) continue;
            for (const item of getRowItems(wo)) {
                const art = item?.article || articlesById.get(item?.articleId);
                const artId = art?.id || item?.articleId;
                if (!artId) continue;
                const key = String(artId);
                if (!byId.has(key) && art) byId.set(key, art);
            }
        }

        return Array.from(byId.values()).filter((art) => {
            if (!typeOptions.length) return true;
            const hist = articleOrderHistory.get(String(art.id));
            if (!hist) return true;

            const allTypesApproved = typeOptions.every((opt) => {
                const latest = hist.latestByType.get(String(opt.key));
                return latest?.qaStatus === 'approved';
            });

            return !allTypesApproved;
        });
    }, [eligibleArticlesBase, activeCreateAgencyId, allWorkOrdersForLocks, workOrders, form.category, articlesById, articleOrderHistory, typeOptions]);

    const activeViewWo = useMemo(
        () => (viewItemsWoId ? workOrders.find((w) => w.id === viewItemsWoId) || viewItemsWoSnapshot : null),
        [workOrders, viewItemsWoId, viewItemsWoSnapshot],
    );
    const activeUpdateMutation = activeViewWo?.category === 'web_shoot' ? updateShootItemMutation : updateSocialItemMutation;

    const invalidateWorkOrderQueries = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
            queryClient.invalidateQueries({ queryKey: ['agencies'] }),
            queryClient.invalidateQueries({ queryKey: ['eligible-social-articles'] }),
            queryClient.invalidateQueries({ queryKey: ['eligible-shoot-articles'] }),
        ]);
    };

    const appendActionAudit = (itemId, remark) => {
        const newEntry = {
            id: makeAuditId(itemId),
            editedAt: new Date().toISOString(),
            editedBy: user?.name || 'User',
            remark,
        };
        setActionAuditByItemId((prev) => mergeItemLogs(prev, { [itemId]: [newEntry] }, MAX_LOGS_PER_ITEM));
    };

    const checkedArticleIds = Object.entries(itemSelections)
        .filter(([, r]) => r.checked)
        .map(([id]) => id);

    const toggleArticleSelection = (articleId) => {
        setCreateFormError('');
        setItemSelections((prev) => ({
            ...prev,
            [articleId]: prev[articleId]?.checked ? EMPTY_ARTICLE_ROW : { ...(prev[articleId] ?? EMPTY_ARTICLE_ROW), checked: true },
        }));
    };

    const toggleItemType = (articleId, typeKey) => {
        if (selectedAgency && enabledTypeKeySet.size > 0 && !enabledTypeKeySet.has(String(typeKey))) return;
        const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys;
        if (lockedTypeKeys?.has(String(typeKey))) return;

        setCreateFormError('');
        setItemSelections((prev) => {
            const art = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const cur = art.types[typeKey] ?? EMPTY_TYPE_ROW;
            if (cur.checked) {
                return { ...prev, [articleId]: { ...art, types: { ...art.types, [typeKey]: EMPTY_TYPE_ROW } } };
            }
            const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
            return {
                ...prev,
                [articleId]: {
                    ...art,
                    types: {
                        ...art.types,
                        [typeKey]: {
                            ...cur,
                            checked: true,
                            qty: cur.qty || '1',
                            price: rate?.enabled !== false && rate?.price != null ? String(rate.price) : '',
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
            const art = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const cur = art.types[typeKey] ?? EMPTY_TYPE_ROW;
            return { ...prev, [articleId]: { ...art, types: { ...art.types, [typeKey]: { ...cur, [field]: value } } } };
        });
    };

    const handleSelectCategory = (category) => {
        const nextCode = getNextWorkOrderCode(codeSourceOrders, category);
        setForm({ ...INITIAL_FORM, category, agencyId: isAgencyScoped ? agencyId : '' });
        setDraftWorkOrderCode(nextCode);
        setItemSelections({});
        setCreateFormError('');
        setCreateOpenedAt(new Date());
        setTypeModalOpen(false);
        setViewMode('create');
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        setCreateFormError('');
        const resolvedAgencyId = isAgencyScoped ? agencyId : form.agencyId;
        if (!resolvedAgencyId) return setCreateFormError('Please select an agency.');
        if (checkedArticleIds.length === 0) return setCreateFormError('Check at least one article.');

        const entries = [];
        for (const articleId of checkedArticleIds) {
            const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys || new Set();
            const checkedTypes = Object.entries(itemSelections[articleId]?.types || {}).filter(
                ([typeKey, t]) => t.checked && !lockedTypeKeys.has(String(typeKey)),
            );
            if (!checkedTypes.length) return setCreateFormError('Select at least one unlocked content type for every checked article.');
            for (const [typeKey, typeRow] of checkedTypes) {
                if (enabledTypeKeySet.size > 0 && !enabledTypeKeySet.has(String(typeKey))) {
                    return setCreateFormError('Yeh content type is agency ke liye active nahi hai.');
                }
                if (!typeRow.size.trim()) return setCreateFormError('Enter a shoe size for every ticked content type.');
                const parsedQty = Number(typeRow.qty ?? 1);
                if (isSocial && (!Number.isInteger(parsedQty) || parsedQty < 1)) {
                    return setCreateFormError('Quantity must be a positive integer (1 or more).');
                }
                const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
                if (rate?.enabled === false || rate?.price == null) {
                    return setCreateFormError('Rate card par yeh content type active/priced nahi hai.');
                }
                entries.push({
                    articleId,
                    typeKey,
                    ...typeRow,
                    qty: isSocial ? parsedQty : 1,
                    lockedPrice: Number(rate.price),
                });
            }
        }

        if (!entries.length) {
            return setCreateFormError('No unlocked content types selected to create a work order.');
        }

        try {
            const codeToSend = (draftWorkOrderCode || previewWorkOrderCode || '').trim();
            const created = await createMutation.mutateAsync({
                ...(codeToSend ? { workOrderCode: codeToSend } : {}),
                articleId: checkedArticleIds[0],
                agencyId: resolvedAgencyId,
                category: form.category,
                strictRates: true,
            });
            const createdWo = created?.workOrder ?? created;
            const workOrderId = createdWo?.id;
            const finalCode = createdWo?.workOrderCode || codeToSend;

            for (const entry of entries) {
                const payload = {
                    articleId: entry.articleId,
                    size: entry.size.trim(),
                    color: entry.color.trim() || null,
                    price: entry.lockedPrice,
                    strictRates: true,
                };
                if (isSocial) {
                    await addSocialItemMutation.mutateAsync({
                        workOrderId,
                        payload: { ...payload, contentTypeId: entry.typeKey, qty: entry.qty },
                    });
                } else {
                    await addShootItemMutation.mutateAsync({
                        workOrderId,
                        payload: { ...payload, shootType: SHOOT_TYPE_KEY },
                    });
                }
            }

            await invalidateWorkOrderQueries();

            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (old) => {
                if (!Array.isArray(old) || !workOrderId) return old;
                const exists = old.some((w) => w.id === workOrderId);
                if (exists) {
                    return old.map((w) =>
                        w.id === workOrderId ? { ...w, ...createdWo, workOrderCode: finalCode } : w,
                    );
                }
                return [{ ...createdWo, workOrderCode: finalCode }, ...old];
            });
            setDraftWorkOrderCode('');

            setItemSelections({});
            setViewMode('list');
        } catch (err) {
            setCreateFormError(extractErrorMessage(err, 'Could not create work order.'));
            await invalidateWorkOrderQueries();
        }
    };

    const openViewPage = (row) => {
        setViewItemsWoId(row.id);
        setViewItemsWoSnapshot(row);
        setEditingItemId(null);
        setEditForm(null);
        setRejectingItemId(null);
        setViewMode('view');
    };

    const startEditItem = (item) => {
        if (item?.qaStatus === 'approved' || item?.qaStatus === 'cancelled' || item?.liveAt || item?.postLink) return;
        setRejectingItemId(null);
        setEditingItemId(item.id);
        setEditForm({
            articleId: item.articleId || item.article?.id || '',
            agencyId: item.agencyId || item.agency?.id || '',
            typeKey: activeViewWo?.category === 'web_shoot' ? SHOOT_TYPE_KEY : item.contentTypeId || item.contentType?.id || '',
            originalSize: item.size || '',
            originalColor: item.color || '',
            originalQty: normalizeQty(item.qty),
            size: item.size || '',
            color: item.color || '',
            qty: String(normalizeQty(item.qty)),
            price: item.price != null ? String(item.price) : '',
            remark: '',
        });
    };

    const saveEditItem = async () => {
        if (!editForm?.size?.trim()) return;
        const isSocialEdit = activeViewWo?.category !== 'web_shoot';
        const nextQty = normalizeQty(editForm.qty);
        if (isSocialEdit && (!Number.isInteger(Number(editForm.qty)) || Number(editForm.qty) < 1)) return;

        const targetItemId = editingItemId;
        const nextSize = editForm.size.trim();
        const nextColor = editForm.color.trim() || null;
        const payload = {
            articleId: editForm.articleId,
            agencyId: editForm.agencyId,
            size: nextSize,
            color: nextColor,
            strictRates: true,
        };
        if (activeViewWo?.category === 'web_shoot') {
            payload.shootType = SHOOT_TYPE_KEY;
        } else {
            payload.contentTypeId = editForm.typeKey;
            payload.qty = nextQty;
        }

        setBusyItemId(targetItemId);
        try {
            await activeUpdateMutation.mutateAsync({ itemId: targetItemId, payload });
            await invalidateWorkOrderQueries();

            const parts = [];
            if (nextSize !== (editForm.originalSize || '').trim()) parts.push(`size: ${editForm.originalSize || '—'} → ${nextSize}`);
            if ((nextColor || '') !== (editForm.originalColor || '').trim()) parts.push(`color: ${editForm.originalColor || '—'} → ${nextColor || '—'}`);
            if (isSocialEdit && nextQty !== (editForm.originalQty || 1)) parts.push(`qty: ${editForm.originalQty || 1} → ${nextQty}`);
            const remark = editForm.remark.trim()
                ? `${parts.join(', ') || 'updated'} — ${editForm.remark.trim()}`
                : `${parts.join(', ') || 'updated'} (price locked)`;

            const editEntry = {
                id: makeAuditId(targetItemId),
                editedAt: new Date().toISOString(),
                editedBy: user?.name || 'User',
                remark,
            };
            setEditAuditByItemId((prev) => mergeItemLogs(prev, { [targetItemId]: [editEntry] }, MAX_LOGS_PER_ITEM));
            setEditingItemId(null);
            setEditForm(null);
        } finally {
            setBusyItemId(null);
        }
    };

    const confirmRejectItem = async (itemId) => {
        const reason = rejectReason.trim();
        if (!reason) return;
        setBusyItemId(itemId);
        try {
            await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'rejected', qaNote: reason } });
            await invalidateWorkOrderQueries();
            appendActionAudit(itemId, `Rejected — "${reason}"`);
            setRejectingItemId(null);
            setRejectReason('');
        } finally {
            setBusyItemId(null);
        }
    };

    const handleApproveItem = async (itemId) => {
        setBusyItemId(itemId);
        try {
            await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'approved' } });
            await invalidateWorkOrderQueries();
            appendActionAudit(itemId, 'Approved');
            if (editingItemId === itemId) {
                setEditingItemId(null);
                setEditForm(null);
            }
        } finally {
            setBusyItemId(null);
        }
    };

    const handleSendBackItem = async (itemId) => {
        setBusyItemId(itemId);
        try {
            await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'pending' } });
            await invalidateWorkOrderQueries();
            appendActionAudit(itemId, 'Sent back to pending');
        } finally {
            setBusyItemId(null);
        }
    };

    const handleCancelItem = async (itemId) => {
        setBusyItemId(itemId);
        const listKey = activeViewWo?.category === 'web_shoot' ? 'shootItems' : 'socialItems';
        const previousQueries = queryClient.getQueriesData({ queryKey: ['work-orders'] });

        queryClient.setQueriesData({ queryKey: ['work-orders'] }, (old) => {
            if (!Array.isArray(old)) return old;
            return old.map((wo) => ({
                ...wo,
                [listKey]: Array.isArray(wo[listKey])
                    ? wo[listKey].map((it) => (it.id === itemId ? { ...it, qaStatus: 'cancelled' } : it))
                    : wo[listKey],
            }));
        });

        try {
            await activeUpdateMutation.mutateAsync({ itemId, payload: { qaStatus: 'cancelled' } });
            appendActionAudit(itemId, 'Cancelled');
            await invalidateWorkOrderQueries();
        } catch {
            for (const [key, data] of previousQueries) {
                queryClient.setQueryData(key, data);
            }
        } finally {
            setBusyItemId(null);
        }
    };

    const handleMarkLive = async (itemId) => {
        const link = (liveLinkDrafts[itemId] || '').trim();
        if (!link) return;
        setBusyItemId(itemId);
        try {
            await updateSocialItemMutation.mutateAsync({ itemId, payload: { postLink: link, liveAt: new Date().toISOString() } });
            await invalidateWorkOrderQueries();
            appendActionAudit(itemId, 'Marked live');
            setLiveLinkDrafts((p) => ({ ...p, [itemId]: '' }));
        } finally {
            setBusyItemId(null);
        }
    };

    const groupedViewedItems = useMemo(() => {
        if (!activeViewWo) return [];
        const map = new Map();
        for (const item of getRowItems(activeViewWo)) {
            const art = item?.article || articlesById.get(item?.articleId);
            const sku = art?.skuCode || item?.articleId || 'Unknown SKU';
            const name = art?.name || '';
            const key = String(item?.articleId || art?.id || `${sku}::${name}`);
            if (!map.has(key)) map.set(key, { key, sku, name, requestedAt: item?.createdAt || activeViewWo.createdAt, items: [] });
            map.get(key).items.push(item);
        }
        return Array.from(map.values());
    }, [activeViewWo, articlesById]);

    const statusCounts = useMemo(() => {
        const counts = { all: workOrders.length, pending: 0, delayed: 0, done: 0, cancelled: 0 };
        for (const row of workOrders) {
            const st = getDerivedWorkOrderStatus(row);
            if (counts[st] !== undefined) counts[st] += 1;
        }
        return counts;
    }, [workOrders]);

    const filteredRows = workOrders.filter((row) => {
        if (filters.category !== 'all' && row.category !== filters.category) return false;
        if (filters.qaStatus !== 'all' && !getRowItems(row).some((it) => (it.qaStatus || 'pending') === filters.qaStatus)) return false;
        if (filters.statusChip !== 'all' && getDerivedWorkOrderStatus(row) !== filters.statusChip) return false;
        return true;
    });
    const paginatedRows = filteredRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

    const getAgencyLabel = (row) => {
        const names = Array.from(new Set(getRowItems(row).map((it) => it.agency?.name).filter(Boolean)));
        return names.length === 1 ? names[0] : names.length > 1 ? 'Multiple' : row?.agency?.name || '—';
    };

    const typePickerModal = (
        <Dialog open={typeModalOpen} onClose={() => setTypeModalOpen(false)} maxWidth="xs" fullWidth>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: SANS_FONT, fontSize: 16, fontWeight: 600 }}>
                New Work Order
                <IconButton size="small" onClick={() => setTypeModalOpen(false)}><CloseIcon fontSize="small" /></IconButton>
            </DialogTitle>
            <DialogContent sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, pt: 1 }}>
                <Card variant="outlined" sx={{ borderRadius: '10px', bgcolor: tokens.bg }}>
                    <CardActionArea onClick={() => handleSelectCategory('social_media')} sx={{ p: 2.5, textAlign: 'center' }}>
                        <CardContent sx={{ p: 0 }}>
                            <ShareIcon sx={{ mb: 0.75, color: tokens.ink }} />
                            <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Social Media</Typography>
                        </CardContent>
                    </CardActionArea>
                </Card>
                <Card variant="outlined" sx={{ borderRadius: '10px', bgcolor: tokens.bg }}>
                    <CardActionArea onClick={() => handleSelectCategory('web_shoot')} sx={{ p: 2.5, textAlign: 'center' }}>
                        <CardContent sx={{ p: 0 }}>
                            <CameraAltIcon sx={{ mb: 0.75, color: tokens.ink }} />
                            <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Web & AI Shoot</Typography>
                        </CardContent>
                    </CardActionArea>
                </Card>
            </DialogContent>
        </Dialog>
    );

    if (viewMode === 'create') {
        return (
            <>
                {typePickerModal}
                <WorkOrderCreateFullPage
                    onChangeType={() => setTypeModalOpen(true)}
                    onCancel={() => setViewMode('list')}
                    form={form}
                    setForm={setForm}
                    isAgencyScoped={isAgencyScoped}
                    activeCreateAgencyId={activeCreateAgencyId}
                    enabledTypeKeySet={enabledTypeKeySet}
                    activeAgencies={activeAgencies}
                    agenciesById={agenciesById}
                    isLoadingAgencies={isLoadingAgencies}
                    createRateMaps={createRateMaps}
                    previewWorkOrderCode={draftWorkOrderCode || previewWorkOrderCode}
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
                    isSaving={createMutation.isPending || addItemMutation.isPending}
                    onSubmit={handleCreateSubmit}
                />
            </>
        );
    }

    if (viewMode === 'view' && activeViewWo) {
        return (
            <WorkOrderDetailFullPage
                wo={activeViewWo}
                groupedItems={groupedViewedItems}
                agencyLabel={getAgencyLabel(activeViewWo)}
                isViewingSocial={activeViewWo.category !== 'web_shoot'}
                contentTypesById={contentTypesById}
                onBack={() => setViewMode('list')}
                editingItemId={editingItemId}
                editForm={editForm}
                setEditForm={setEditForm}
                startEditItem={startEditItem}
                cancelEditItem={() => { setEditingItemId(null); setEditForm(null); }}
                saveEditItem={saveEditItem}
                rejectingItemId={rejectingItemId}
                rejectReason={rejectReason}
                setRejectReason={setRejectReason}
                startRejectItem={(id) => { setEditingItemId(null); setRejectingItemId(id); setRejectReason(''); }}
                cancelRejectItem={() => { setRejectingItemId(null); setRejectReason(''); }}
                confirmRejectItem={confirmRejectItem}
                onApprove={handleApproveItem}
                onSendBack={handleSendBackItem}
                onCancelItem={handleCancelItem}
                busyItemId={busyItemId}
                liveLinkDrafts={liveLinkDrafts}
                setLiveLinkDrafts={setLiveLinkDrafts}
                onMarkLive={handleMarkLive}
                editAuditByItemId={editAuditByItemId}
                actionAuditByItemId={actionAuditByItemId}
                expandedHistoryByItemId={expandedHistoryByItemId}
                toggleHistoryExpand={(id) => setExpandedHistoryByItemId((p) => ({ ...p, [id]: !p[id] }))}
            />
        );
    }

    return (
        <Box sx={{ width: '100%' }}>
            {typePickerModal}
            <PageHeaderBanner
                title="Work Orders"
                subtitle="Manage Web & AI Shoot and Social Media work orders and deliverables."
                action={
                    <Button
                        variant="contained"
                        startIcon={<AddIcon fontSize="small" />}
                        onClick={() => setTypeModalOpen(true)}
                        sx={{ bgcolor: tokens.accent, color: '#FAFAFA', borderRadius: '8px', px: 2.2, py: 0.95, fontSize: 13, fontWeight: 500, boxShadow: 'none' }}
                    >
                        New Work Order
                    </Button>
                }
            />

            {isError && <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>{error?.message || 'Work order request failed.'}</Alert>}

            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                {[
                    { key: 'all', label: `All (${statusCounts.all})` },
                    { key: 'pending', label: `Pending (${statusCounts.pending})` },
                    { key: 'delayed', label: `Delayed (${statusCounts.delayed})` },
                    { key: 'done', label: `Done (${statusCounts.done})` },
                    { key: 'cancelled', label: `Cancelled (${statusCounts.cancelled})` },
                ].map((chip) => (
                    <Chip
                        key={chip.key}
                        size="small"
                        label={chip.label}
                        clickable
                        variant={filters.statusChip === chip.key ? 'filled' : 'outlined'}
                        color={chip.key === 'all' ? 'default' : WO_STATUS_META[chip.key]?.color || 'default'}
                        onClick={() => {
                            setFilters((p) => ({ ...p, statusChip: chip.key }));
                            setPage(0);
                        }}
                    />
                ))}
            </Stack>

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
                    <FormControl size="small" sx={{ minWidth: 165 }}>
                        <InputLabel>Category</InputLabel>
                        <Select label="Category" value={filters.category} onChange={(e) => { setFilters((p) => ({ ...p, category: e.target.value })); setPage(0); }} sx={{ bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13 }}>
                            <MenuItem value="all">All Categories</MenuItem>
                            <MenuItem value="web_shoot">Web & AI Shoot</MenuItem>
                            <MenuItem value="social_media">Social Media</MenuItem>
                        </Select>
                    </FormControl>
                    <FormControl size="small" sx={{ minWidth: 165 }}>
                        <InputLabel>QA Status</InputLabel>
                        <Select label="QA Status" value={filters.qaStatus} onChange={(e) => { setFilters((p) => ({ ...p, qaStatus: e.target.value })); setPage(0); }} sx={{ bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13 }}>
                            <MenuItem value="all">All QA Statuses</MenuItem>
                            <MenuItem value="pending">Pending</MenuItem>
                            <MenuItem value="approved">Approved</MenuItem>
                            <MenuItem value="rejected">Rejected</MenuItem>
                            <MenuItem value="cancelled">Cancelled</MenuItem>
                        </Select>
                    </FormControl>
                </Stack>

                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                        placeholder="Search WO#, agency or article..."
                        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} /></InputAdornment> }}
                        sx={{ minWidth: { xs: '100%', sm: 250 }, '& .MuiOutlinedInput-root': { bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13 } }}
                    />
                    {(search || filters.category !== 'all' || filters.qaStatus !== 'all' || filters.statusChip !== 'all') && (
                        <Tooltip title="Reset filters">
                            <IconButton size="small" onClick={() => { setSearch(''); setFilters(INITIAL_FILTERS); setPage(0); }} sx={{ border: `1px solid ${tokens.line}`, borderRadius: '8px' }}>
                                <RestartAltIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    )}
                </Stack>
            </Paper>

            <Paper elevation={0} sx={{ bgcolor: tokens.paper, border: `1px solid ${tokens.line}`, borderRadius: '10px', overflow: 'hidden' }}>
                <TableContainer sx={{ width: '100%', overflowX: 'auto' }}>
                    <Table sx={{ minWidth: 960, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell align="left" sx={{ width: '12%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Date</TableCell>
                                <TableCell align="left" sx={{ width: '15%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>WO #</TableCell>
                                <TableCell align="center" sx={{ width: '13%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Type</TableCell>
                                <TableCell align="left" sx={{ width: '18%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Agency</TableCell>
                                <TableCell align="center" sx={{ width: '10%', px: 1.25, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Articles #</TableCell>
                                <TableCell align="right" sx={{ width: '13%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Total Amount</TableCell>
                                <TableCell align="center" sx={{ width: '11%', px: 1.25, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Status</TableCell>
                                <TableCell align="center" sx={{ width: '8%', px: 1.25, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}` }}>Action</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {isLoading ? (
                                <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, ...CELL_TEXT_SX }}>Loading work orders...</TableCell></TableRow>
                            ) : paginatedRows.length === 0 ? (
                                <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, ...CELL_TEXT_SX }}>No work orders match the current filters.</TableCell></TableRow>
                            ) : (
                                paginatedRows.map((row) => {
                                    const derivedStatus = getDerivedWorkOrderStatus(row);
                                    const statusMeta = WO_STATUS_META[derivedStatus] || WO_STATUS_META.pending;
                                    const totalAmount = getWorkOrderTotalAmount(row);

                                    return (
                                        <TableRow key={row.id} hover sx={{ '& td': { borderBottom: `1px solid ${tokens.line}`, verticalAlign: 'middle', py: 1.4 } }}>
                                            <TableCell align="left" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ ...CELL_TEXT_SX, fontVariantNumeric: 'tabular-nums' }}>{formatDateOnly(row.createdAt)}</Typography>
                                            </TableCell>
                                            <TableCell align="left" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ ...CELL_TEXT_SX, fontVariantNumeric: 'tabular-nums' }}>{row.workOrderCode || '—'}</Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={CELL_TEXT_SX}>{CATEGORY_META[row.category]?.label || row.category}</Typography>
                                            </TableCell>
                                            <TableCell align="left" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={CELL_TEXT_SX}>{getAgencyLabel(row)}</Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 1.25, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography sx={{ ...CELL_TEXT_SX, fontVariantNumeric: 'tabular-nums' }}>{getArticleCount(row)}</Typography>
                                            </TableCell>
                                            <TableCell align="right" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ ...CELL_TEXT_SX, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
                                                    {formatMoney(totalAmount)}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 1.25, borderRight: `1px solid ${tokens.line}` }}>
                                                <Chip size="small" label={statusMeta.label} color={statusMeta.color} variant="outlined" />
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 1.25 }}>
                                                <IconButton
                                                    size="small"
                                                    onClick={() => openViewPage(row)}
                                                    aria-label="View work order details"
                                                    sx={{ width: 30, height: 30, borderRadius: '8px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper, color: tokens.ink }}
                                                >
                                                    <VisibilityOutlinedIcon sx={{ fontSize: 15 }} />
                                                </IconButton>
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
                    onPageChange={(_, p) => setPage(p)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                    rowsPerPageOptions={[5, 10, 25]}
                    sx={{ borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper, color: tokens.inkSoft, fontSize: 13 }}
                />
            </Paper>
        </Box>
    );
}
