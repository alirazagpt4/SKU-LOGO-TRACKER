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
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import CloseIcon from '@mui/icons-material/Close';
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

const RED_MIX_STYLE = {
    bg: '#FDECEC',
    color: '#991B1B',
    border: '#D32F2F',
};

const QA_STYLE = {
    pending: { bg: tokens.surfaceMuted, color: tokens.inkSoft, label: 'In Progress' },
    approved: { bg: tokens.surfaceMuted, color: tokens.ink, label: 'Approved' },
    rejected: { bg: RED_MIX_STYLE.bg, color: RED_MIX_STYLE.color, border: RED_MIX_STYLE.border, label: 'Rejected' },
    cancelled: { bg: RED_MIX_STYLE.bg, color: RED_MIX_STYLE.color, border: RED_MIX_STYLE.border, label: 'Cancelled' },
};

const WO_STATUS_META = {
    pending: { label: 'In Progress', color: 'warning' },
    delayed: { label: 'Delayed', color: 'error' },
    done: { label: 'Done', color: 'success' },
    cancelled: { label: 'Cancelled', color: 'error' },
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

const APP_FONT = '"Calibri", "Carlito", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
const CELL_TEXT_SX = { fontFamily: 'inherit', fontSize: 12.5, lineHeight: 1.35, color: tokens.ink, fontWeight: 400 };
const VALUE_TEXT_SX = { ...CELL_TEXT_SX, fontSize: 13 };
const NUM_TEXT_SX = { ...CELL_TEXT_SX, fontVariantNumeric: 'tabular-nums' };
const FORM_FIELD_SX = {
    '& .MuiInputLabel-root': { fontFamily: 'inherit', fontSize: 13 },
    '& .MuiInputBase-root, & .MuiOutlinedInput-root, & .MuiSelect-select': {
        fontFamily: 'inherit',
        fontSize: 13,
        bgcolor: tokens.bg,
        borderRadius: '7px',
    },
};

function formatArticleLabel(article, fallbackColor = '') {
    const sku = String(article?.skuCode || article || '').trim();
    const color = String(article?.articleColor ?? article?.color ?? fallbackColor ?? '').trim();
    if (!sku) return color || '—';
    return color ? `${sku} - ${color}` : sku;
}

function normalizeShootTypeKey(shootType) {
    if (!shootType) return '';
    return shootType === 'web_shoot' ? SHOOT_TYPE_KEY : String(shootType);
}

function isAgencyEligibleForCategory(agency, category) {
    if (!agency || agency.active === false || agency.isActive === false) return false;
    if (category === 'web_shoot') {
        return (agency.shootRates || []).some(
            (r) =>
                normalizeShootTypeKey(r?.shootType) === SHOOT_TYPE_KEY &&
                r?.enabled !== false &&
                r?.price != null &&
                Number.isFinite(Number(r.price)),
        );
    }
    return (agency.contentRates || []).some(
        (r) =>
            r?.enabled !== false &&
            r?.price != null &&
            Number.isFinite(Number(r.price)) &&
            r?.contentType?.active !== false &&
            Boolean(r?.contentTypeId),
    );
}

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

function getNextWorkOrderCode(workOrders) {
    let maxSeq = 0;

    for (const wo of workOrders || []) {
        const raw = String(wo?.workOrderCode || '').trim().toUpperCase();
        const match = raw.match(/^WO-(\d+)$/);
        if (match) {
            const num = Number.parseInt(match[1], 10);
            if (Number.isFinite(num) && num > maxSeq) {
                maxSeq = num;
            }
        }
    }

    return `WO-${String(maxSeq + 1).padStart(5, '0')}`;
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
    const items = getRowItems(wo);
    const activeItems = items.filter((it) => it.qaStatus !== 'cancelled');

    if (items.length > 0 && activeItems.length === 0) {
        return 'cancelled';
    }

    if (!items.length) {
        return wo?.status && WO_STATUS_META[wo.status] ? wo.status : 'pending';
    }

    if (activeItems.some((it) => it.qaStatus === 'rejected')) {
        return 'delayed';
    }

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
    return getRowItems(wo).reduce((sum, it) => sum + getItemLineTotal(it, isSocial), 0);
}

function getWorkOrderRejectedAmount(wo) {
    const items = getRowItems(wo);
    if (items.length > 0) {
        const isSocial = wo?.category !== 'web_shoot';
        return items
            .filter((it) => it.qaStatus === 'rejected' || it.qaStatus === 'cancelled')
            .reduce((sum, it) => sum + getItemLineTotal(it, isSocial), 0);
    }

    if (wo?.rejectedAmount !== null && wo?.rejectedAmount !== undefined) {
        const parsed = Number(wo.rejectedAmount);
        if (Number.isFinite(parsed)) return parsed;
    }

    return 0;
}

function getWorkOrderApprovedAmount(wo) {
    const items = getRowItems(wo);
    if (items.length > 0) {
        const isSocial = wo?.category !== 'web_shoot';
        return items
            .filter(
                (it) =>
                    it.qaStatus === 'approved' ||
                    it.qaStatus === 'live' ||
                    Boolean(it.liveAt || it.postLink),
            )
            .reduce((sum, it) => sum + getItemLineTotal(it, isSocial), 0);
    }

    if (wo?.approvedAmount !== null && wo?.approvedAmount !== undefined) {
        const parsed = Number(wo.approvedAmount);
        if (Number.isFinite(parsed)) return parsed;
    }

    return 0;
}

function getWorkOrderTotalQty(wo) {
    const items = getRowItems(wo);
    if (items.length > 0) {
        if (wo?.category === 'web_shoot') return items.length;
        return items.reduce((sum, it) => sum + normalizeQty(it?.qty), 0);
    }

    if (wo?.totalQuantity !== null && wo?.totalQuantity !== undefined) {
        const parsed = Number(wo.totalQuantity);
        if (Number.isFinite(parsed)) return parsed;
    }

    return wo?.category === 'web_shoot' ? 1 : 0;
}

function formatMoney(amount) {
    const val = Number(amount);
    const safe = Number.isFinite(val) ? val : 0;
    return `Rs ${Math.round(safe).toLocaleString('en-US')}`;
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
    if (category === 'web_shoot') {
        const normalizedKey = normalizeShootTypeKey(typeKey);
        return rateMaps.shootRateMap.get(normalizedKey) || rateMaps.shootRateMap.get(typeKey) || null;
    }
    return rateMaps.contentRateMap.get(typeKey) || null;
}

function WorkOrderCreateFullPage({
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
    toggleItemType,
    updateItemTypeField,
    selectArticleForCategory,
    clearArticleSelection,
    createFormError,
    setCreateFormError,
    isSaving,
    onSubmit,
}) {
    const isSocial = form.category === 'social_media';
    const [articleFilter, setArticleFilter] = useState('');
    const [pickerSearch, setPickerSearch] = useState('');
    const [addedArticleIds, setAddedArticleIds] = useState([]);
    const [draftArticleIds, setDraftArticleIds] = useState([]);
    const [pickerOpen, setPickerOpen] = useState(false);

    const selectedAgency = agenciesById.get(activeCreateAgencyId);
    const selectedAgencyName = selectedAgency?.name || selectedAgency?.title || '';
    const hasAgencyRatesForCategory = Boolean(selectedAgency) && enabledTypeKeySet.size > 0;

    const visibleArticles = useMemo(() => {
        const addedSet = new Set(addedArticleIds.map(String));
        const base = eligibleArticles.filter((art) => addedSet.has(String(art.id)));
        const q = articleFilter.trim().toLowerCase();
        if (!q) return base;
        return base.filter((art) =>
            `${art.skuCode || ''} ${art.articleColor || ''} ${art.name || ''}`.toLowerCase().includes(q),
        );
    }, [eligibleArticles, addedArticleIds, articleFilter]);

    const pickerArticles = useMemo(() => {
        const q = pickerSearch.trim().toLowerCase();
        return eligibleArticles.filter((art) => {
            if (!q) return true;
            return `${art.skuCode || ''} ${art.articleColor || ''} ${art.name || ''}`.toLowerCase().includes(q);
        });
    }, [eligibleArticles, pickerSearch]);

    const flatRows = useMemo(() => {
        const rows = [];
        for (const art of visibleArticles) {
            const history = articleOrderHistory.get(String(art.id));
            const lockedTypeKeys = history?.lockedTypeKeys || new Set();
            for (const opt of typeOptions) {
                const kStr = String(opt.key);
                const isAssignedLocked = lockedTypeKeys.has(kStr);
                const isRateEnabled = Boolean(selectedAgency) && enabledTypeKeySet.has(kStr);
                const isLocked = isAssignedLocked || !isRateEnabled;
                const rateEntry = lookupRateEntry(form.category, opt.key, createRateMaps);
                const unitPrice =
                    isRateEnabled && rateEntry?.enabled !== false && rateEntry?.price != null
                        ? Number(rateEntry.price)
                        : null;

                rows.push({
                    rowKey: `${art.id}::${opt.key}`,
                    article: art,
                    opt,
                    kStr,
                    isAssignedLocked,
                    isRateEnabled,
                    isLocked,
                    unitPrice,
                });
            }
        }
        return rows;
    }, [visibleArticles, typeOptions, articleOrderHistory, selectedAgency, enabledTypeKeySet, form.category, createRateMaps]);

    const draftSummary = useMemo(() => {
        let totalQty = 0;
        let total = 0;
        for (const articleId of checkedArticleIds) {
            const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys || new Set();
            const row = itemSelections[articleId];
            if (!row?.checked) continue;
            for (const [typeKey, tRow] of Object.entries(row.types || {})) {
                if (!tRow.checked || lockedTypeKeys.has(String(typeKey)) || !enabledTypeKeySet.has(String(typeKey))) continue;
                const rateEntry = lookupRateEntry(form.category, typeKey, createRateMaps);
                if (rateEntry?.enabled === false || rateEntry?.price == null) continue;
                const unitPrice = Number(rateEntry.price);
                const qty = isSocial ? normalizeQty(tRow.qty) : 1;
                if (isSocial) totalQty += qty;
                if (Number.isFinite(unitPrice)) total += unitPrice * qty;
            }
        }
        return { totalQty, total };
    }, [checkedArticleIds, itemSelections, articleOrderHistory, enabledTypeKeySet, form.category, createRateMaps, isSocial]);

    const openArticlePicker = () => {
        if (!hasAgencyRatesForCategory) return;
        setPickerSearch('');
        setDraftArticleIds(addedArticleIds.map(String));
        setPickerOpen(true);
    };

    const toggleDraftArticle = (articleId) => {
        const idStr = String(articleId);
        setDraftArticleIds((prev) =>
            prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr],
        );
    };

    const handleConfirmPicker = () => {
        const prevSet = new Set(addedArticleIds.map(String));
        const nextIds = Array.from(new Set(draftArticleIds.map(String)));
        const nextSet = new Set(nextIds);

        for (const oldId of prevSet) {
            if (!nextSet.has(oldId)) {
                clearArticleSelection(oldId);
            }
        }

        setAddedArticleIds(nextIds);

        if (!isSocial) {
            for (const artId of nextIds) {
                if (!prevSet.has(artId) && enabledTypeKeySet.has(SHOOT_TYPE_KEY)) {
                    selectArticleForCategory(artId, SHOOT_TYPE_KEY);
                }
            }
        }

        setPickerOpen(false);
    };

    const handleRemoveAddedArticle = (articleId) => {
        const idStr = String(articleId);
        setAddedArticleIds((prev) => prev.filter((x) => x !== idStr));
        clearArticleSelection(articleId);
    };

    return (
        <Box sx={{ width: '100%', fontFamily: APP_FONT }}>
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
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1.5,
                        }}
                    >
                        <Button
                            variant="text"
                            startIcon={<ArrowBackIcon fontSize="small" />}
                            onClick={onCancel}
                            disabled={isSaving}
                            sx={{ fontFamily: 'inherit', color: tokens.inkSoft, borderRadius: '7px', py: 0.75, fontSize: 13, textTransform: 'none' }}
                        >
                            Discard
                        </Button>
                    </Box>

                    <Box sx={{ px: 3, pt: 3, pb: 2.5 }}>
                        <Typography sx={{ fontFamily: 'inherit', fontSize: 32, fontWeight: 600, color: tokens.ink, lineHeight: 1.15, mb: 2.5 }}>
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
                                    <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Agency</Typography>
                                    {isAgencyScoped ? (
                                        <Typography sx={{ ...VALUE_TEXT_SX, fontSize: 13.5 }}>
                                            {selectedAgencyName || activeCreateAgencyId || '—'}
                                        </Typography>
                                    ) : (
                                        <FormControl size="small" fullWidth required sx={FORM_FIELD_SX}>
                                            <Select
                                                displayEmpty
                                                value={form.agencyId ?? ''}
                                                onChange={(e) => {
                                                    setCreateFormError('');
                                                    setAddedArticleIds([]);
                                                    setDraftArticleIds([]);
                                                    setForm((f) => ({ ...f, agencyId: e.target.value }));
                                                }}
                                                MenuProps={{ PaperProps: { sx: { maxHeight: 280 } } }}
                                                renderValue={(selected) => {
                                                    if (!selected) {
                                                        return (
                                                            <Box component="span" sx={{ fontFamily: 'inherit', fontSize: 13, color: tokens.inkSoft }}>
                                                                {isLoadingAgencies
                                                                    ? 'Loading agencies...'
                                                                    : activeAgencies.length === 0
                                                                        ? 'No eligible agencies for this category'
                                                                        : 'Select an agency...'}
                                                            </Box>
                                                        );
                                                    }
                                                    const ag = agenciesById.get(selected);
                                                    return ag?.name || ag?.title || selected;
                                                }}
                                                sx={{ fontFamily: 'inherit', fontSize: 13 }}
                                            >
                                                {activeAgencies.map((ag) => (
                                                    <MenuItem key={ag.id} value={ag.id} sx={{ fontFamily: 'inherit', fontSize: 13 }}>
                                                        {ag.name || ag.title || ag.id}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                        </FormControl>
                                    )}
                                </Box>

                                <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Type</Typography>
                                    <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, color: tokens.inkSoft }}>
                                        {isSocial ? 'Social Media Deliverables' : 'Web & AI Shoot Deliverables'}
                                    </Typography>
                                </Box>
                            </Stack>

                            <Stack spacing={1.25}>
                                <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Order Date</Typography>
                                    <Typography sx={{ ...NUM_TEXT_SX, fontSize: 13.5 }}>
                                        {formatDateTime(createOpenedAt)}
                                    </Typography>
                                </Box>
                                <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>WO NO:</Typography>
                                    <Typography sx={{ ...NUM_TEXT_SX, fontSize: 13.5, color: tokens.inkSoft }}>
                                        {previewWorkOrderCode}
                                    </Typography>
                                </Box>
                                <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                    <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Articles</Typography>
                                    <Typography sx={{ ...NUM_TEXT_SX, fontSize: 13.5, color: tokens.inkSoft }}>
                                        {checkedArticleIds.length} / {addedArticleIds.length} selected
                                    </Typography>
                                </Box>
                            </Stack>
                        </Box>

                        {createFormError && (
                            <Alert severity="error" sx={{ mt: 2, borderRadius: '8px', fontFamily: 'inherit', fontSize: 13 }}>
                                {createFormError}
                            </Alert>
                        )}

                        {activeCreateAgencyId && !isLoadingAgencies && !hasAgencyRatesForCategory && (
                            <Alert severity="warning" sx={{ mt: 2, borderRadius: '8px', fontFamily: 'inherit', fontSize: 13 }}>
                                Is agency ke liye {isSocial ? 'Social Media content rates' : 'Web & AI Shoot rate'} active/configured nahi hai, isliye work order nahi ban sakta.
                            </Alert>
                        )}
                    </Box>

                    <Box
                        sx={{
                            px: 3,
                            borderBottom: `1px solid ${tokens.line}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 1,
                        }}
                    >
                        <Box
                            sx={{
                                py: 1.2,
                                fontFamily: 'inherit',
                                fontSize: 13.5,
                                fontWeight: 600,
                                color: tokens.accent,
                                borderBottom: `2px solid ${tokens.accent}`,
                            }}
                        >
                            WO Article List
                        </Box>

                        {activeCreateAgencyId && addedArticleIds.length > 0 && (
                            <TextField
                                size="small"
                                value={articleFilter}
                                onChange={(e) => setArticleFilter(e.target.value)}
                                placeholder="Filter added articles..."
                                sx={{ my: 0.5, width: 220, ...FORM_FIELD_SX, '& .MuiOutlinedInput-root': { bgcolor: tokens.bg, borderRadius: '7px', fontSize: 12.5 } }}
                            />
                        )}
                    </Box>

                    {!activeCreateAgencyId ? (
                        <Box sx={{ px: 3, py: 3 }}>
                            <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, color: tokens.inkSoft }}>
                                Select an agency above to add eligible articles.
                            </Typography>
                        </Box>
                    ) : isLoadingEligible || isLoadingContentTypes ? (
                        <Box sx={{ px: 3, py: 3 }}>
                            <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, color: tokens.inkSoft }}>Loading eligible articles...</Typography>
                        </Box>
                    ) : flatRows.length > 0 ? (
                        <TableContainer sx={{ width: '100%' }}>
                            <Table size="small" sx={{ tableLayout: 'fixed', width: '100%' }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                        <TableCell padding="checkbox" sx={{ width: 44 }} />
                                        <TableCell sx={{ fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Article</TableCell>
                                        <TableCell sx={{ width: 165, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Content type</TableCell>
                                        <TableCell sx={{ width: 115, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Size *</TableCell>
                                        {isSocial && (
                                            <TableCell sx={{ width: 95, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Activity</TableCell>
                                        )}
                                        <TableCell align="right" sx={{ width: 145, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Rate</TableCell>
                                        <TableCell align="center" sx={{ width: 52, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }} />
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {flatRows.map((r) => {
                                        const art = r.article;
                                        const opt = r.opt;
                                        const rowState = itemSelections[art.id] ?? EMPTY_ARTICLE_ROW;
                                        const tRow = rowState.types?.[opt.key] ?? EMPTY_TYPE_ROW;
                                        const checked = r.isAssignedLocked ? true : Boolean(rowState.checked && tRow.checked && r.isRateEnabled);
                                        const qty = isSocial ? normalizeQty(tRow.qty) : 1;
                                        const unitPrice = r.unitPrice ?? 0;
                                        const lineTotal = unitPrice * qty;

                                        return (
                                            <TableRow
                                                key={r.rowKey}
                                                hover={!r.isLocked}
                                                sx={{
                                                    opacity: r.isLocked ? 0.65 : 1,
                                                    bgcolor: checked && !r.isAssignedLocked ? tokens.bg : 'transparent',
                                                    '& td': { py: 1.1 },
                                                }}
                                            >
                                                <TableCell padding="checkbox">
                                                    <Checkbox
                                                        size="small"
                                                        disabled={r.isLocked}
                                                        checked={checked}
                                                        onChange={() => toggleItemType(art.id, opt.key)}
                                                    />
                                                </TableCell>
                                                <TableCell sx={{ ...VALUE_TEXT_SX, fontWeight: 600 }}>
                                                    {formatArticleLabel(art)}
                                                    {art.name ? ` — ${art.name}` : ''}
                                                </TableCell>
                                                <TableCell sx={{ ...VALUE_TEXT_SX, fontWeight: 500 }}>
                                                    {opt.label}
                                                </TableCell>
                                                <TableCell>
                                                    <TextField
                                                        size="small"
                                                        placeholder="Size *"
                                                        disabled={r.isLocked}
                                                        value={tRow.size}
                                                        onChange={(e) => updateItemTypeField(art.id, opt.key, 'size', e.target.value)}
                                                        sx={{ width: 100, ...FORM_FIELD_SX, '& .MuiOutlinedInput-root': { bgcolor: tokens.paper, fontSize: 12.5 } }}
                                                    />
                                                </TableCell>
                                                {isSocial && (
                                                    <TableCell>
                                                        <TextField
                                                            size="small"
                                                            type="number"
                                                            inputProps={{ min: 1, step: 1 }}
                                                            disabled={r.isLocked}
                                                            value={tRow.qty ?? '1'}
                                                            onChange={(e) => updateItemTypeField(art.id, opt.key, 'qty', e.target.value)}
                                                            sx={{ width: 76, ...FORM_FIELD_SX, '& .MuiOutlinedInput-root': { bgcolor: tokens.paper, fontSize: 12.5, fontVariantNumeric: 'tabular-nums' } }}
                                                        />
                                                    </TableCell>
                                                )}
                                                <TableCell align="right" sx={{ ...NUM_TEXT_SX, fontSize: 13, whiteSpace: 'nowrap' }}>
                                                    {r.unitPrice == null
                                                        ? '—'
                                                        : isSocial
                                                            ? `${formatMoney(lineTotal)} (${qty}×)`
                                                            : formatMoney(unitPrice)}
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Tooltip title="Remove article">
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => handleRemoveAddedArticle(art.id)}
                                                            sx={{ p: 0.25, color: tokens.inkSoft }}
                                                        >
                                                            <CloseIcon sx={{ fontSize: 15 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    ) : null}

                    {activeCreateAgencyId && (
                        <Box sx={{ px: 3, py: 1.5, borderTop: flatRows.length ? `1px solid ${tokens.line}` : 'none' }}>
                            <Button
                                type="button"
                                size="small"
                                startIcon={<AddIcon fontSize="small" />}
                                disabled={!hasAgencyRatesForCategory}
                                onClick={openArticlePicker}
                                sx={{ fontFamily: 'inherit', textTransform: 'none', fontSize: 13, fontWeight: 500, color: tokens.accent }}
                            >
                                Add article
                            </Button>
                        </Box>
                    )}

                    <Box
                        sx={{
                            px: 3,
                            py: 1.25,
                            borderTop: `1px solid ${tokens.line}`,
                            bgcolor: tokens.bg,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: 0.9,
                        }}
                    >
                        <Table
                            size="small"
                            sx={{
                                width: 240,
                                maxWidth: '100%',
                                tableLayout: 'fixed',
                                bgcolor: tokens.paper,
                                border: `1px solid ${tokens.line}`,
                                borderRadius: '7px',
                                borderCollapse: 'separate',
                                borderSpacing: 0,
                                overflow: 'hidden',
                                '& .MuiTableCell-root': {
                                    fontFamily: 'inherit',
                                    fontSize: 12,
                                    fontWeight: 400,
                                    lineHeight: 1.25,
                                    py: 0.45,
                                    px: 1,
                                    whiteSpace: 'nowrap',
                                    boxSizing: 'border-box',
                                    fontVariantNumeric: 'tabular-nums',
                                },
                            }}
                        >
                            <colgroup>
                                <col style={{ width: '55%' }} />
                                <col style={{ width: '45%' }} />
                            </colgroup>
                            <TableBody>
                                {isSocial && (
                                    <TableRow>
                                        <TableCell
                                            sx={{
                                                color: tokens.inkSoft,
                                                borderBottom: `1px solid ${tokens.line}`,
                                                borderRight: `1px solid ${tokens.line}`,
                                            }}
                                        >
                                            Total Activities
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                color: tokens.inkSoft,
                                                borderBottom: `1px solid ${tokens.line}`,
                                            }}
                                        >
                                            {draftSummary.totalQty}
                                        </TableCell>
                                    </TableRow>
                                )}
                                <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                    <TableCell sx={{ color: tokens.ink, borderRight: `1px solid ${tokens.line}` }}>
                                        WO Total Amount
                                    </TableCell>
                                    <TableCell align="right" sx={{ color: tokens.ink }}>
                                        {formatMoney(draftSummary.total)}
                                    </TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>

                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isSaving || !activeCreateAgencyId || !hasAgencyRatesForCategory}
                            sx={{
                                fontFamily: 'inherit',
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                px: 2,
                                py: 0.65,
                                borderRadius: '7px',
                                boxShadow: 'none',
                                fontSize: 12,
                                fontWeight: 500,
                                textTransform: 'none',
                            }}
                        >
                            {isSaving ? 'Saving...' : 'Save Work Order'}
                        </Button>
                    </Box>
                </Paper>
            </Box>

            <Dialog open={pickerOpen} onClose={() => setPickerOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'inherit', fontSize: 16, fontWeight: 600 }}>
                    Add Eligible Articles
                    <IconButton size="small" onClick={() => setPickerOpen(false)}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    <TextField
                        size="small"
                        fullWidth
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Search SKU, color or article..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{ mb: 1.25, ...FORM_FIELD_SX, '& .MuiOutlinedInput-root': { bgcolor: tokens.bg, borderRadius: '7px', fontSize: 12.5 } }}
                    />
                    {pickerArticles.length === 0 ? (
                        <Typography sx={{ fontFamily: 'inherit', fontSize: 13, color: tokens.inkSoft }}>No eligible articles available.</Typography>
                    ) : (
                        <Stack spacing={0.5}>
                            {pickerArticles.map((art) => {
                                const isChecked = draftArticleIds.includes(String(art.id));
                                return (
                                    <Box
                                        key={art.id}
                                        onClick={() => toggleDraftArticle(art.id)}
                                        sx={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 1,
                                            px: 1,
                                            py: 0.5,
                                            borderRadius: '6px',
                                            cursor: 'pointer',
                                            bgcolor: isChecked ? tokens.bg : 'transparent',
                                            '&:hover': { bgcolor: tokens.bg },
                                        }}
                                    >
                                        <Checkbox size="small" checked={isChecked} />
                                        <Typography sx={{ ...VALUE_TEXT_SX, fontWeight: 500 }}>
                                            {formatArticleLabel(art)}
                                            {art.name ? ` — ${art.name}` : ''}
                                        </Typography>
                                    </Box>
                                );
                            })}
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 2.5, py: 1.25 }}>
                    <Button
                        size="small"
                        onClick={() => setPickerOpen(false)}
                        sx={{ fontFamily: 'inherit', textTransform: 'none', color: tokens.inkSoft }}
                    >
                        Cancel
                    </Button>
                    <Button
                        size="small"
                        variant="contained"
                        onClick={handleConfirmPicker}
                        sx={{
                            fontFamily: 'inherit',
                            textTransform: 'none',
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            boxShadow: 'none',
                        }}
                    >
                        OK ({draftArticleIds.length})
                    </Button>
                </DialogActions>
            </Dialog>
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
    rejectingItemId,
    rejectReason,
    setRejectReason,
    startRejectItem,
    cancelRejectItem,
    confirmRejectItem,
    onApprove,
    onCancelItem,
    busyItemId,
}) {
    const [lineQuery, setLineQuery] = useState('');

    const categoryLabel = CATEGORY_META[wo?.category]?.label || wo?.category || 'Work Order';
    const totalAmount = getWorkOrderTotalAmount(wo);
    const rejectedAmount = getWorkOrderRejectedAmount(wo);
    const approvedAmount = getWorkOrderApprovedAmount(wo);

    const flatDetailRows = useMemo(() => {
        const q = lineQuery.trim().toLowerCase();
        const rows = [];
        for (const group of groupedItems) {
            for (const item of group.items) {
                const typeLabel = getItemTypeLabel(item, wo?.category, contentTypesById);
                const haystack = `${group.sku || ''} ${group.color || ''} ${group.name || ''} ${typeLabel} ${item.size || ''} ${item.color || ''} ${item.qaStatus || ''}`.toLowerCase();
                if (q && !haystack.includes(q)) continue;
                rows.push({ group, item, typeLabel });
            }
        }
        return rows;
    }, [groupedItems, lineQuery, wo?.category, contentTypesById]);

    const rejectingRow = useMemo(
        () => flatDetailRows.find((r) => r.item.id === rejectingItemId) || null,
        [flatDetailRows, rejectingItemId],
    );

    const colCount = isViewingSocial ? 7 : 6;

    return (
        <Box sx={{ width: '100%', maxWidth: '100%', minWidth: 0, fontFamily: APP_FONT }}>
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
                    <Button
                        variant="outlined"
                        startIcon={<ArrowBackIcon fontSize="small" />}
                        onClick={onBack}
                        sx={{
                            fontFamily: 'inherit',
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
                </Box>

                <Box sx={{ px: 3, pt: 3, pb: 2.5 }}>
                    <Typography
                        sx={{
                            fontFamily: 'inherit',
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
                                <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Agency</Typography>
                                <Typography sx={{ ...VALUE_TEXT_SX, fontSize: 13.5 }}>{agencyLabel}</Typography>
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Type</Typography>
                                <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, color: tokens.inkSoft }}>{categoryLabel}</Typography>
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '130px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Order Date</Typography>
                                <Typography sx={{ ...NUM_TEXT_SX, fontSize: 13.5 }}>
                                    {formatDateOnly(wo?.createdAt)}
                                </Typography>
                            </Box>
                        </Stack>

                        <Stack spacing={1.25}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: '140px 1fr', alignItems: 'center', gap: 1.5 }}>
                                <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Articles</Typography>
                                <Typography sx={{ ...NUM_TEXT_SX, fontSize: 13.5, color: tokens.inkSoft }}>
                                    {groupedItems.length}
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
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 1.5,
                    }}
                >
                    <Box
                        sx={{
                            py: 1.2,
                            fontFamily: 'inherit',
                            fontSize: 13.5,
                            fontWeight: 600,
                            color: tokens.accent,
                            borderBottom: `2px solid ${tokens.accent}`,
                        }}
                    >
                        WO Article List
                    </Box>

                    <TextField
                        size="small"
                        value={lineQuery}
                        onChange={(e) => setLineQuery(e.target.value)}
                        placeholder="Search SKU, color, type or status..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{ my: 0.75, width: 240, ...FORM_FIELD_SX, '& .MuiOutlinedInput-root': { bgcolor: tokens.paper, borderRadius: '7px', fontSize: 12.5 } }}
                    />
                </Box>

                <TableContainer sx={{ width: '100%' }}>
                    <Table size="small" sx={{ tableLayout: 'fixed', width: '100%' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell sx={{ fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Article</TableCell>
                                {isViewingSocial && (
                                    <TableCell align="center" sx={{ width: 78, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Activities</TableCell>
                                )}
                                <TableCell sx={{ width: 145, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Content type</TableCell>
                                <TableCell sx={{ width: 85, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Size *</TableCell>
                                <TableCell align="right" sx={{ width: 115, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Rate</TableCell>
                                <TableCell sx={{ width: 115, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Status</TableCell>
                                <TableCell align="center" sx={{ width: 235, fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5 }}>Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {flatDetailRows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={colCount} align="center" sx={{ py: 4, fontFamily: 'inherit', fontSize: 13, color: tokens.inkSoft }}>
                                        No WO articles match.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                flatDetailRows.map(({ group, item, typeLabel }) => {
                                    const isApproved = item.qaStatus === 'approved';
                                    const isCancelled = item.qaStatus === 'cancelled';
                                    const isRejected = item.qaStatus === 'rejected';
                                    const isLive = Boolean(item.liveAt || item.postLink);
                                    const isBusy = busyItemId === item.id;
                                    const statusKey = item.qaStatus || 'pending';
                                    const statusStyle = QA_STYLE[statusKey] || QA_STYLE.pending;
                                    const statusLabel = isLive ? 'Live' : statusStyle.label;
                                    const qty = normalizeQty(item?.qty);
                                    const lineTotal = getItemLineTotal(item, isViewingSocial);
                                    const isRedMix = !isLive && (isRejected || isCancelled);

                                    return (
                                        <Fragment key={item.id}>
                                            <TableRow
                                                hover
                                                sx={{
                                                    opacity: isCancelled ? 0.8 : 1,
                                                    bgcolor: isRedMix ? RED_MIX_STYLE.bg : 'transparent',
                                                }}
                                            >
                                                <TableCell sx={{ ...VALUE_TEXT_SX, fontWeight: 600 }}>
                                                    {formatArticleLabel(group.sku, group.color)}
                                                    {group.name ? ` — ${group.name}` : ''}
                                                </TableCell>
                                                {isViewingSocial && (
                                                    <TableCell align="center" sx={{ ...NUM_TEXT_SX, fontSize: 13 }}>
                                                        {qty}
                                                    </TableCell>
                                                )}
                                                <TableCell sx={VALUE_TEXT_SX}>{typeLabel}</TableCell>
                                                <TableCell sx={VALUE_TEXT_SX}>{item.size || '—'}</TableCell>
                                                <TableCell align="right" sx={{ ...NUM_TEXT_SX, fontSize: 13, whiteSpace: 'nowrap' }}>
                                                    {item.price == null ? '—' : formatMoney(lineTotal)}
                                                </TableCell>
                                                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                    <Chip
                                                        size="small"
                                                        label={statusLabel}
                                                        sx={{
                                                            fontFamily: 'inherit',
                                                            height: 22,
                                                            fontSize: 11.5,
                                                            fontWeight: isRedMix ? 600 : 500,
                                                            bgcolor: isLive ? tokens.surfaceMuted : statusStyle.bg,
                                                            color: isLive ? tokens.ink : statusStyle.color,
                                                            ...(statusStyle.border && !isLive
                                                                ? { border: `1px solid ${statusStyle.border}` }
                                                                : {}),
                                                        }}
                                                    />
                                                </TableCell>
                                                <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                                                    <Stack direction="row" spacing={0.5} justifyContent="center" alignItems="center">
                                                        {item.qaStatus === 'pending' && (
                                                            <>
                                                                <Button
                                                                    size="small"
                                                                    variant="outlined"
                                                                    disabled={isBusy}
                                                                    onClick={() => onApprove(item.id)}
                                                                    sx={{ fontFamily: 'inherit', fontSize: 11.5, textTransform: 'none', px: 1, py: 0.25 }}
                                                                >
                                                                    Approve
                                                                </Button>
                                                                <Button
                                                                    size="small"
                                                                    disabled={isBusy}
                                                                    onClick={() => startRejectItem(item.id)}
                                                                    sx={{ fontFamily: 'inherit', fontSize: 11.5, color: RED_MIX_STYLE.color, textTransform: 'none', px: 0.75, py: 0.25 }}
                                                                >
                                                                    Reject
                                                                </Button>
                                                            </>
                                                        )}
                                                        {!isApproved && !isCancelled && !isLive && (
                                                            <Button
                                                                size="small"
                                                                disabled={isBusy}
                                                                onClick={() => onCancelItem(item.id)}
                                                                sx={{ fontFamily: 'inherit', fontSize: 11.5, color: tokens.inkSoft, textTransform: 'none', px: 0.75, py: 0.25 }}
                                                            >
                                                                Cancel Item
                                                            </Button>
                                                        )}
                                                    </Stack>
                                                </TableCell>
                                            </TableRow>

                                            {isRejected && item.qaNote && (
                                                <TableRow sx={{ bgcolor: tokens.bg }}>
                                                    <TableCell colSpan={colCount} sx={{ py: 0.85, px: 3 }}>
                                                        <Typography sx={{ fontFamily: 'inherit', fontSize: 12, color: RED_MIX_STYLE.color }}>
                                                            Rejection reason: {item.qaNote}
                                                        </Typography>
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </Fragment>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>

                <Box
                    sx={{
                        px: 3,
                        py: 1.25,
                        borderTop: `1px solid ${tokens.line}`,
                        bgcolor: tokens.bg,
                        display: 'flex',
                        justifyContent: 'flex-end',
                    }}
                >
                    <Table
                        size="small"
                        sx={{
                            width: 255,
                            tableLayout: 'fixed',
                            bgcolor: tokens.paper,
                            border: `1px solid ${tokens.line}`,
                            borderRadius: '7px',
                            borderCollapse: 'separate',
                            borderSpacing: 0,
                            overflow: 'hidden',
                            '& .MuiTableCell-root': {
                                fontFamily: 'inherit',
                                fontSize: 12,
                                fontWeight: 400,
                                lineHeight: 1.25,
                                py: 0.45,
                                px: 1,
                                whiteSpace: 'nowrap',
                                fontVariantNumeric: 'tabular-nums',
                            },
                        }}
                    >
                        <TableBody>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell
                                    sx={{
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        borderRight: `1px solid ${tokens.line}`,
                                    }}
                                >
                                    WO Amount
                                </TableCell>
                                <TableCell
                                    align="right"
                                    sx={{
                                        width: 110,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                    }}
                                >
                                    {formatMoney(totalAmount)}
                                </TableCell>
                            </TableRow>
                            <TableRow>
                                <TableCell
                                    sx={{
                                        color: RED_MIX_STYLE.color,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        borderRight: `1px solid ${tokens.line}`,
                                    }}
                                >
                                    Rejected Amount
                                </TableCell>
                                <TableCell
                                    align="right"
                                    sx={{
                                        width: 110,
                                        color: RED_MIX_STYLE.color,
                                        borderBottom: `1px solid ${tokens.line}`,
                                    }}
                                >
                                    {formatMoney(rejectedAmount)}
                                </TableCell>
                            </TableRow>
                            <TableRow>
                                <TableCell sx={{ color: tokens.ink, fontWeight: 600, borderRight: `1px solid ${tokens.line}` }}>
                                    Approval Amount
                                </TableCell>
                                <TableCell align="right" sx={{ width: 110, color: tokens.ink, fontWeight: 600 }}>
                                    {formatMoney(approvedAmount)}
                                </TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </Box>
            </Paper>

            <Dialog
                open={Boolean(rejectingItemId)}
                onClose={cancelRejectItem}
                maxWidth="sm"
                fullWidth
                PaperProps={{
                    elevation: 0,
                    sx: {
                        borderRadius: '10px',
                        border: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                    },
                }}
            >
                <DialogTitle
                    sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontFamily: 'inherit',
                        fontSize: 16,
                        fontWeight: 600,
                        borderBottom: `1px solid ${tokens.line}`,
                        bgcolor: tokens.surfaceMuted,
                        py: 1.5,
                        px: 2.5,
                    }}
                >
                    Reject Content Type
                    <IconButton size="small" onClick={cancelRejectItem}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>
                <DialogContent sx={{ pt: 2.25, pb: 2, px: 2.5, '&.MuiDialogContent-root': { pt: 2.25 } }}>
                    {rejectingRow && (
                        <Typography sx={{ fontFamily: 'inherit', fontSize: 12.5, color: tokens.inkSoft, mb: 1.5 }}>
                            <Box component="span" sx={{ fontWeight: 600, color: tokens.ink }}>
                                {formatArticleLabel(rejectingRow.group.sku, rejectingRow.group.color)}
                            </Box>{' '}
                            — {rejectingRow.typeLabel}
                        </Typography>
                    )}
                    <TextField
                        autoFocus
                        fullWidth
                        multiline
                        rows={5}
                        label="Rejection Reason"
                        placeholder="Enter detailed reason for rejection..."
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        sx={{
                            fontFamily: 'inherit',
                            ...FORM_FIELD_SX,
                            '& .MuiOutlinedInput-root': {
                                fontFamily: 'inherit',
                                bgcolor: tokens.bg,
                                borderRadius: '8px',
                                fontSize: 13,
                            },
                        }}
                    />
                </DialogContent>
                <DialogActions
                    sx={{
                        px: 2.5,
                        py: 1.5,
                        borderTop: `1px solid ${tokens.line}`,
                        bgcolor: tokens.surfaceMuted,
                        gap: 1,
                    }}
                >
                    <Button
                        size="small"
                        onClick={cancelRejectItem}
                        sx={{ fontFamily: 'inherit', textTransform: 'none', color: tokens.inkSoft, borderRadius: '7px' }}
                    >
                        Cancel
                    </Button>
                    <Button
                        size="small"
                        variant="contained"
                        color="error"
                        disabled={!rejectReason.trim() || busyItemId === rejectingItemId}
                        onClick={() => confirmRejectItem(rejectingItemId)}
                        sx={{ fontFamily: 'inherit', textTransform: 'none', borderRadius: '7px', boxShadow: 'none', px: 2 }}
                    >
                        Confirm Rejection
                    </Button>
                </DialogActions>
            </Dialog>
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

    const [rejectingItemId, setRejectingItemId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [busyItemId, setBusyItemId] = useState(null);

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
    const eligibleAgenciesForCategory = useMemo(
        () => activeAgencies.filter((ag) => isAgencyEligibleForCategory(ag, form.category)),
        [activeAgencies, form.category],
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
        () => getNextWorkOrderCode(codeSourceOrders),
        [codeSourceOrders],
    );

    const enabledTypeKeysForAgency = useMemo(() => {
        if (!selectedAgency || !isAgencyEligibleForCategory(selectedAgency, form.category)) return [];
        if (form.category === 'web_shoot') {
            return (selectedAgency.shootRates || [])
                .filter(
                    (r) =>
                        normalizeShootTypeKey(r?.shootType) === SHOOT_TYPE_KEY &&
                        r?.enabled !== false &&
                        r?.price != null &&
                        Number.isFinite(Number(r.price)),
                )
                .map(() => SHOOT_TYPE_KEY);
        }
        return (selectedAgency.contentRates || [])
            .filter(
                (r) =>
                    r?.enabled !== false &&
                    r?.price != null &&
                    Number.isFinite(Number(r.price)) &&
                    r?.contentType?.active !== false &&
                    r?.contentTypeId,
            )
            .map((r) => String(r.contentTypeId));
    }, [selectedAgency, form.category]);

    const enabledTypeKeySet = useMemo(
        () => new Set(enabledTypeKeysForAgency.map(String)),
        [enabledTypeKeysForAgency],
    );

    const eligibleArticlesBase = isSocial ? eligibleSocialArticles : eligibleShootArticles;
    const isLoadingEligible = isSocial ? isLoadingEligibleSocial : isLoadingEligibleShoot;

    const typeOptions = useMemo(() => getTypeOptions(form.category, contentTypes), [form.category, contentTypes]);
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
                        ? normalizeShootTypeKey(item?.shootType)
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
        if (!activeCreateAgencyId || !enabledTypeKeySet.size) return [];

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
    }, [eligibleArticlesBase, activeCreateAgencyId, enabledTypeKeySet, allWorkOrdersForLocks, workOrders, form.category, articlesById, articleOrderHistory, typeOptions]);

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

    const clearArticleSelection = (articleId) => {
        setCreateFormError('');
        setItemSelections((prev) => {
            const next = { ...prev };
            delete next[articleId];
            return next;
        });
    };

    const selectArticleForCategory = (articleId, typeKey) => {
        if (!selectedAgency || !enabledTypeKeySet.has(String(typeKey))) return;
        const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys;
        if (lockedTypeKeys?.has(String(typeKey))) return;

        setCreateFormError('');
        const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
        if (!rate || rate.enabled === false || rate.price == null) return;

        setItemSelections((prev) => {
            const art = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const cur = art.types[typeKey] ?? EMPTY_TYPE_ROW;
            return {
                ...prev,
                [articleId]: {
                    checked: true,
                    types: {
                        ...art.types,
                        [typeKey]: {
                            ...cur,
                            checked: true,
                            qty: cur.qty || '1',
                            price: String(rate.price),
                            priceSource: 'rate_card',
                        },
                    },
                },
            };
        });
    };

    const toggleItemType = (articleId, typeKey) => {
        if (!selectedAgency || !enabledTypeKeySet.has(String(typeKey))) return;
        const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys;
        if (lockedTypeKeys?.has(String(typeKey))) return;

        setCreateFormError('');
        setItemSelections((prev) => {
            const art = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const cur = art.types[typeKey] ?? EMPTY_TYPE_ROW;
            if (cur.checked) {
                const nextTypes = { ...art.types, [typeKey]: EMPTY_TYPE_ROW };
                const anyChecked = Object.values(nextTypes).some((t) => t?.checked);
                return { ...prev, [articleId]: { checked: anyChecked, types: nextTypes } };
            }
            const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
            if (!rate || rate.enabled === false || rate.price == null) return prev;

            return {
                ...prev,
                [articleId]: {
                    checked: true,
                    types: {
                        ...art.types,
                        [typeKey]: {
                            ...cur,
                            checked: true,
                            qty: cur.qty || '1',
                            price: String(rate.price),
                            priceSource: 'rate_card',
                        },
                    },
                },
            };
        });
    };

    const updateItemTypeField = (articleId, typeKey, field, value) => {
        if (field === 'price') return;
        if (!selectedAgency || !enabledTypeKeySet.has(String(typeKey))) return;
        const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys;
        if (lockedTypeKeys?.has(String(typeKey))) return;

        setCreateFormError('');
        const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
        if (!rate || rate.enabled === false || rate.price == null) return;

        setItemSelections((prev) => {
            const art = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const cur = art.types[typeKey] ?? EMPTY_TYPE_ROW;
            return {
                ...prev,
                [articleId]: {
                    checked: true,
                    types: {
                        ...art.types,
                        [typeKey]: {
                            ...cur,
                            checked: true,
                            qty: cur.qty || '1',
                            price: String(rate.price),
                            priceSource: 'rate_card',
                            [field]: value,
                        },
                    },
                },
            };
        });
    };

    const handleSelectCategory = (category) => {
        const nextCode = getNextWorkOrderCode(codeSourceOrders);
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
        const agencyObj = agenciesById.get(resolvedAgencyId);
        if (!isAgencyEligibleForCategory(agencyObj, form.category)) {
            return setCreateFormError('Is agency ke liye yeh work order category active/priced nahi hai.');
        }
        if (checkedArticleIds.length === 0) return setCreateFormError('Check at least one article.');

        const entries = [];
        for (const articleId of checkedArticleIds) {
            const lockedTypeKeys = articleOrderHistory.get(String(articleId))?.lockedTypeKeys || new Set();
            const checkedTypes = Object.entries(itemSelections[articleId]?.types || {}).filter(
                ([typeKey, t]) => t.checked && !lockedTypeKeys.has(String(typeKey)),
            );
            if (!checkedTypes.length) return setCreateFormError('Select at least one unlocked content type for every checked article.');
            for (const [typeKey, typeRow] of checkedTypes) {
                if (!enabledTypeKeySet.has(String(typeKey))) {
                    return setCreateFormError('Yeh content/shoot type is agency ke liye active nahi hai.');
                }
                if (!typeRow.size.trim()) return setCreateFormError('Enter a shoe size for every ticked content type.');
                const parsedQty = Number(typeRow.qty ?? 1);
                if (isSocial && (!Number.isInteger(parsedQty) || parsedQty < 1)) {
                    return setCreateFormError('Quantity must be a positive integer (1 or more).');
                }
                const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
                if (!rate || rate.enabled === false || rate.price == null) {
                    return setCreateFormError('Rate card par yeh content/shoot type active/priced nahi hai.');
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

    const groupedViewedItems = useMemo(() => {
        if (!activeViewWo) return [];
        const map = new Map();
        for (const item of getRowItems(activeViewWo)) {
            const art = item?.article || articlesById.get(item?.articleId);
            const sku = art?.skuCode || item?.articleId || 'Unknown SKU';
            const color = art?.articleColor || art?.color || item?.articleColor || '';
            const name = art?.name || '';
            const key = String(item?.articleId || art?.id || `${sku}::${color}::${name}`);
            if (!map.has(key)) map.set(key, { key, sku, color, name, requestedAt: item?.createdAt || activeViewWo.createdAt, items: [] });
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
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: 'inherit', fontSize: 16, fontWeight: 600 }}>
                New Work Order
                <IconButton size="small" onClick={() => setTypeModalOpen(false)}><CloseIcon fontSize="small" /></IconButton>
            </DialogTitle>
            <DialogContent sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, pt: 1 }}>
                <Card variant="outlined" sx={{ borderRadius: '10px', bgcolor: tokens.bg }}>
                    <CardActionArea onClick={() => handleSelectCategory('social_media')} sx={{ p: 2.5, textAlign: 'center' }}>
                        <CardContent sx={{ p: 0 }}>
                            <ShareIcon sx={{ mb: 0.75, color: tokens.ink }} />
                            <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Social Media</Typography>
                        </CardContent>
                    </CardActionArea>
                </Card>
                <Card variant="outlined" sx={{ borderRadius: '10px', bgcolor: tokens.bg }}>
                    <CardActionArea onClick={() => handleSelectCategory('web_shoot')} sx={{ p: 2.5, textAlign: 'center' }}>
                        <CardContent sx={{ p: 0 }}>
                            <CameraAltIcon sx={{ mb: 0.75, color: tokens.ink }} />
                            <Typography sx={{ fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Web & AI Shoot</Typography>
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
                    onCancel={() => setViewMode('list')}
                    form={form}
                    setForm={setForm}
                    isAgencyScoped={isAgencyScoped}
                    activeCreateAgencyId={activeCreateAgencyId}
                    enabledTypeKeySet={enabledTypeKeySet}
                    activeAgencies={eligibleAgenciesForCategory}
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
                    toggleItemType={toggleItemType}
                    updateItemTypeField={updateItemTypeField}
                    selectArticleForCategory={selectArticleForCategory}
                    clearArticleSelection={clearArticleSelection}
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
                rejectingItemId={rejectingItemId}
                rejectReason={rejectReason}
                setRejectReason={setRejectReason}
                startRejectItem={(id) => { setEditingItemId(null); setRejectingItemId(id); setRejectReason(''); }}
                cancelRejectItem={() => { setRejectingItemId(null); setRejectReason(''); }}
                confirmRejectItem={confirmRejectItem}
                onApprove={handleApproveItem}
                onCancelItem={handleCancelItem}
                busyItemId={busyItemId}
            />
        );
    }

    return (
        <Box sx={{ width: '100%', fontFamily: APP_FONT }}>
            {typePickerModal}
            <PageHeaderBanner
                title="Work Orders"
                subtitle="Manage Web & AI Shoot and Social Media work orders and deliverables."
                action={
                    <Button
                        variant="contained"
                        startIcon={<AddIcon fontSize="small" />}
                        onClick={() => setTypeModalOpen(true)}
                        sx={{ fontFamily: 'inherit', bgcolor: tokens.accent, color: '#FAFAFA', borderRadius: '8px', px: 2.2, py: 0.95, fontSize: 13, fontWeight: 500, boxShadow: 'none' }}
                    >
                        New Work Order
                    </Button>
                }
            />

            {isError && <Alert severity="error" sx={{ mb: 2, borderRadius: '10px', fontFamily: 'inherit', fontSize: 13 }}>{error?.message || 'Work order request failed.'}</Alert>}

            <Paper
                elevation={0}
                sx={{
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '10px',
                    p: 1.25,
                    mb: 2,
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                }}
            >
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap alignItems="center">
                    {[
                        { key: 'all', label: `All (${statusCounts.all})` },
                        { key: 'done', label: `Done (${statusCounts.done})` },
                        { key: 'pending', label: `In Progress (${statusCounts.pending})` },
                        { key: 'delayed', label: `Delayed (${statusCounts.delayed})` },
                        { key: 'cancelled', label: `Cancelled (${statusCounts.cancelled})` },
                    ].map((chip) => {
                        const isCancelledChip = chip.key === 'cancelled';
                        const isSelected = filters.statusChip === chip.key;
                        return (
                            <Chip
                                key={chip.key}
                                size="small"
                                label={chip.label}
                                clickable
                                variant={isSelected ? 'filled' : 'outlined'}
                                color={chip.key === 'all' ? 'default' : WO_STATUS_META[chip.key]?.color || 'default'}
                                onClick={() => {
                                    setFilters((p) => ({ ...p, statusChip: chip.key }));
                                    setPage(0);
                                }}
                                sx={{
                                    fontFamily: 'inherit',
                                    fontSize: 12,
                                    ...(isCancelledChip
                                        ? {
                                            bgcolor: isSelected ? RED_MIX_STYLE.border : RED_MIX_STYLE.bg,
                                            color: isSelected ? '#FFFFFF' : RED_MIX_STYLE.color,
                                            borderColor: RED_MIX_STYLE.border,
                                            '&:hover': {
                                                bgcolor: isSelected ? RED_MIX_STYLE.border : RED_MIX_STYLE.bg,
                                            },
                                        }
                                        : {}),
                                }}
                            />
                        );
                    })}
                </Stack>

                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                    <FormControl size="small" sx={{ minWidth: 145, ...FORM_FIELD_SX }}>
                        <InputLabel>Category</InputLabel>
                        <Select
                            label="Category"
                            value={filters.category}
                            onChange={(e) => { setFilters((p) => ({ ...p, category: e.target.value })); setPage(0); }}
                            sx={{ fontFamily: 'inherit', fontSize: 13 }}
                        >
                            <MenuItem value="all" sx={{ fontFamily: 'inherit', fontSize: 13 }}>All Categories</MenuItem>
                            <MenuItem value="web_shoot" sx={{ fontFamily: 'inherit', fontSize: 13 }}>Web & AI Shoot</MenuItem>
                            <MenuItem value="social_media" sx={{ fontFamily: 'inherit', fontSize: 13 }}>Social Media</MenuItem>
                        </Select>
                    </FormControl>
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                        placeholder="Search WO#, agency or article..."
                        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} /></InputAdornment> }}
                        sx={{ width: { xs: '100%', sm: 220 }, ...FORM_FIELD_SX }}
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
                <TableContainer sx={{ width: '100%' }}>
                    <Table sx={{ tableLayout: 'fixed', width: '100%' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell align="left" sx={{ width: '10%', px: 0.75, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Date</TableCell>
                                <TableCell align="left" sx={{ width: '11.5%', px: 0.75, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>WO #</TableCell>
                                <TableCell align="center" sx={{ width: '11%', px: 0.75, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Type</TableCell>
                                <TableCell align="left" sx={{ width: '13%', px: 0.75, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Agency</TableCell>
                                <TableCell align="center" sx={{ width: '7.5%', px: 0.5, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Articles Count</TableCell>
                                <TableCell align="center" sx={{ width: '8%', px: 0.5, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Activities</TableCell>
                                <TableCell align="right" sx={{ width: '11.5%', px: 0.75, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>WO Total Amount</TableCell>
                                <TableCell align="right" sx={{ width: '12%', px: 0.75, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Approval Amount</TableCell>
                                <TableCell align="center" sx={{ width: '9.5%', px: 0.5, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Status</TableCell>
                                <TableCell align="center" sx={{ width: '6%', px: 0.5, py: 1.2, lineHeight: 1.2, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}` }}>Action</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {isLoading ? (
                                <TableRow><TableCell colSpan={10} align="center" sx={{ py: 5, ...CELL_TEXT_SX }}>Loading work orders...</TableCell></TableRow>
                            ) : paginatedRows.length === 0 ? (
                                <TableRow><TableCell colSpan={10} align="center" sx={{ py: 5, ...CELL_TEXT_SX }}>No work orders match the current filters.</TableCell></TableRow>
                            ) : (
                                paginatedRows.map((row) => {
                                    const derivedStatus = getDerivedWorkOrderStatus(row);
                                    const statusMeta = WO_STATUS_META[derivedStatus] || WO_STATUS_META.pending;
                                    const totalAmount = getWorkOrderTotalAmount(row);
                                    const approvedAmount = getWorkOrderApprovedAmount(row);
                                    const totalQty = getWorkOrderTotalQty(row);
                                    const isCancelledOrDelayed = derivedStatus === 'cancelled' || derivedStatus === 'delayed';

                                    return (
                                        <TableRow key={row.id} hover sx={{ '& td': { borderBottom: `1px solid ${tokens.line}`, verticalAlign: 'middle', py: 1.25 } }}>
                                            <TableCell align="left" sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={NUM_TEXT_SX}>{formatDateOnly(row.createdAt)}</Typography>
                                            </TableCell>
                                            <TableCell align="left" sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={NUM_TEXT_SX}>{row.workOrderCode || '—'}</Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={CELL_TEXT_SX}>{CATEGORY_META[row.category]?.label || row.category}</Typography>
                                            </TableCell>
                                            <TableCell align="left" sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={CELL_TEXT_SX}>{getAgencyLabel(row)}</Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 0.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography sx={NUM_TEXT_SX}>{getArticleCount(row)}</Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 0.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography sx={NUM_TEXT_SX}>{totalQty}</Typography>
                                            </TableCell>
                                            <TableCell align="right" sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ ...NUM_TEXT_SX, fontWeight: 500 }}>
                                                    {formatMoney(totalAmount)}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="right" sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}>
                                                <Typography noWrap sx={{ ...NUM_TEXT_SX, fontWeight: 600 }}>
                                                    {formatMoney(approvedAmount)}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 0.5, borderRight: `1px solid ${tokens.line}` }}>
                                                <Chip
                                                    size="small"
                                                    label={statusMeta.label}
                                                    color={statusMeta.color}
                                                    variant="outlined"
                                                    sx={{
                                                        fontFamily: 'inherit',
                                                        fontSize: 11.5,
                                                        ...(isCancelledOrDelayed
                                                            ? {
                                                                bgcolor: RED_MIX_STYLE.bg,
                                                                color: RED_MIX_STYLE.color,
                                                                borderColor: RED_MIX_STYLE.border,
                                                                fontWeight: 600,
                                                            }
                                                            : {}),
                                                    }}
                                                />
                                            </TableCell>
                                            <TableCell align="center" sx={{ px: 0.5 }}>
                                                <IconButton
                                                    size="small"
                                                    onClick={() => openViewPage(row)}
                                                    aria-label="View work order details"
                                                    sx={{ width: 28, height: 28, borderRadius: '7px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper, color: tokens.ink }}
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
                    sx={{
                        borderTop: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        color: tokens.inkSoft,
                        fontFamily: 'inherit',
                        fontSize: 12.5,
                        '& .MuiTablePagination-toolbar, & .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows, & .MuiInputBase-root': {
                            fontFamily: 'inherit',
                            fontSize: 12.5,
                        },
                    }}
                />
            </Paper>
        </Box>
    );
}
