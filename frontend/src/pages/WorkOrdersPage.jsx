import { useEffect, useMemo, useRef, useState } from 'react';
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

const INITIAL_FILTERS = { category: 'all', qaStatus: 'all' };
const INITIAL_FORM = { agencyId: '', category: 'social_media', strictRates: true };

const QA_STYLE = {
    pending: { bg: tokens.surfaceMuted, color: tokens.inkSoft, label: 'Pending' },
    approved: { bg: tokens.surfaceMuted, color: tokens.ink, label: 'Approved' },
    rejected: { bg: tokens.coralTint, color: tokens.coralText, label: 'Rejected' },
    cancelled: { bg: tokens.surfaceMuted, color: tokens.inkSoft, label: 'Cancelled' },
};

const CATEGORY_META = {
    web_shoot: { label: 'Web Shoot' },
    social_media: { label: 'Social Media' },
};

const EMPTY_TYPE_ROW = { checked: false, size: '', color: '', price: '', priceSource: 'rate_card' };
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
        return [
            { key: 'web_shoot', label: 'Web Shoot' },
            { key: 'ai_shoot', label: 'AI Shoot' },
        ];
    }
    return contentTypes.map((ct) => ({ key: ct.id, label: ct.label || ct.name || ct.key }));
}

function getItemTypeLabel(item, category, contentTypesById) {
    if (category === 'web_shoot') return item.shootType === 'web_shoot' ? 'Web Shoot' : 'AI Shoot';
    const ct = item?.contentType || contentTypesById.get(item?.contentTypeId);
    return ct?.label || ct?.name || ct?.key || item?.contentTypeId || 'Social Item';
}

function lookupRateEntry(category, typeKey, rateMaps) {
    if (!typeKey) return null;
    return category === 'web_shoot' ? rateMaps.shootRateMap.get(typeKey) : rateMaps.contentRateMap.get(typeKey);
}

function getRateWarning(rateEntry, label) {
    if (!rateEntry) return `No rate card entry for ${label} on this agency.`;
    if (rateEntry.enabled === false) return `${label} rate is disabled on this agency's rate card.`;
    if (rateEntry.price == null) return `${label} rate has no price set on this agency's rate card.`;
    return '';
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

    return (
        <Box sx={{ width: '100%', fontFamily: SANS_FONT }}>
            <Paper
                elevation={0}
                sx={{
                    px: 2.5,
                    py: 2,
                    mb: 2,
                    borderRadius: '10px',
                    border: `1px solid ${tokens.line}`,
                    bgcolor: tokens.paper,
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    alignItems: { xs: 'flex-start', sm: 'center' },
                    justifyContent: 'space-between',
                    gap: 1.5,
                }}
            >
                <Box>
                    <Typography sx={{ fontFamily: SANS_FONT, fontSize: 20, fontWeight: 600, color: tokens.ink, lineHeight: 1.25 }}>
                        New {isSocial ? 'Social Media' : 'Web Shoot'} Work Order
                    </Typography>
                    <Typography sx={{ fontFamily: SANS_FONT, fontSize: 12.5, color: tokens.inkSoft, mt: 0.4, fontVariantNumeric: 'tabular-nums' }}>
                        {previewWorkOrderCode} · Opened {formatDateTime(createOpenedAt)}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1}>
                    <Button
                        variant="outlined"
                        onClick={onChangeType}
                        disabled={isSaving}
                        sx={{ fontFamily: SANS_FONT, borderColor: tokens.line, color: tokens.ink, borderRadius: '8px', px: 1.75, py: 0.85, fontSize: 13, textTransform: 'none' }}
                    >
                        Change Type
                    </Button>
                    <Button
                        variant="outlined"
                        startIcon={<ArrowBackIcon fontSize="small" />}
                        onClick={onCancel}
                        disabled={isSaving}
                        sx={{ fontFamily: SANS_FONT, borderColor: tokens.line, color: tokens.ink, borderRadius: '8px', px: 1.75, py: 0.85, fontSize: 13, textTransform: 'none' }}
                    >
                        Back to List
                    </Button>
                </Stack>
            </Paper>

            <Box component="form" onSubmit={onSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {createFormError && (
                    <Alert severity="error" sx={{ borderRadius: '8px' }}>
                        {createFormError}
                    </Alert>
                )}

                {!isAgencyScoped && (
                    <Paper elevation={0} sx={{ p: 2, borderRadius: '10px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                        <FormControl size="small" fullWidth required>
                            <InputLabel shrink>Agency</InputLabel>
                            <Select
                                label="Agency"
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
                                                {isLoadingAgencies ? 'Loading agencies...' : 'Select an agency'}
                                            </Box>
                                        );
                                    }
                                    const ag = agenciesById.get(selected);
                                    return ag?.name || ag?.title || selected;
                                }}
                                sx={{ bgcolor: tokens.bg, borderRadius: '8px', fontSize: 13, fontFamily: SANS_FONT }}
                            >
                                {activeAgencies.map((ag) => (
                                    <MenuItem key={ag.id} value={ag.id} sx={{ fontSize: 13, fontFamily: SANS_FONT }}>
                                        {ag.name || ag.title || ag.id}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Paper>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Typography sx={{ fontFamily: SANS_FONT, fontSize: 12.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                        {checkedArticleIds.length} / {eligibleArticles.length} selected
                    </Typography>
                </Box>

                {!activeCreateAgencyId ? (
                    <Paper elevation={0} sx={{ p: 2.5, borderRadius: '10px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13, color: tokens.inkSoft }}>
                            Select an agency to view eligible articles.
                        </Typography>
                    </Paper>
                ) : isLoadingEligible || isLoadingContentTypes ? (
                    <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13, color: tokens.inkSoft }}>Loading eligible articles...</Typography>
                ) : eligibleArticles.length === 0 ? (
                    <Paper elevation={0} sx={{ p: 2.5, borderRadius: '10px', border: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13, color: tokens.inkSoft }}>No eligible articles available.</Typography>
                    </Paper>
                ) : (
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: eligibleArticles.length === 1 ? '1fr' : { xs: '1fr', lg: '1fr 1fr' },
                            gap: 2,
                            alignItems: 'start',
                        }}
                    >
                        {eligibleArticles.map((art) => {
                            const rowState = itemSelections[art.id] ?? EMPTY_ARTICLE_ROW;
                            const history = articleOrderHistory.get(String(art.id));
                            const lockedTypeKeys = history?.lockedTypeKeys || new Set();
                            return (
                                <Paper
                                    key={art.id}
                                    elevation={0}
                                    sx={{
                                        p: 2,
                                        borderRadius: '10px',
                                        border: `1px solid ${rowState.checked ? tokens.accent : tokens.line}`,
                                        bgcolor: tokens.paper,
                                    }}
                                >
                                    <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1.5}>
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
                                                <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13.5, fontWeight: 500, color: tokens.ink }}>
                                                    {art.skuCode}
                                                    {art.name ? ` — ${art.name}` : ''}
                                                </Typography>
                                            }
                                        />
                                        {history?.hasRejected && (
                                            <Chip
                                                size="small"
                                                label="Rejected"
                                                sx={{ bgcolor: tokens.coralTint, color: tokens.coralText, fontSize: 11.5, height: 22 }}
                                            />
                                        )}
                                    </Stack>

                                    {rowState.checked && (
                                        <Stack spacing={1.25} sx={{ pl: 3.5, pt: 1.5 }}>
                                            {typeOptions.map((opt) => {
                                                const typeKeyStr = String(opt.key);
                                                const isAssignedLocked = lockedTypeKeys.has(typeKeyStr);
                                                const isRateEnabled = enabledTypeKeySet.size === 0 || enabledTypeKeySet.has(typeKeyStr);
                                                const isTypeLocked = isAssignedLocked || !isRateEnabled;
                                                const latestItem = history?.latestByType?.get(typeKeyStr);
                                                const isLive = Boolean(latestItem?.liveAt || latestItem?.postLink);
                                                const latestStatus = latestItem?.qaStatus;
                                                const tRow = rowState.types[opt.key] ?? EMPTY_TYPE_ROW;
                                                const rateEntry = lookupRateEntry(form.category, opt.key, createRateMaps);
                                                const warn = !isTypeLocked && tRow.checked ? getRateWarning(rateEntry, opt.label) : '';

                                                return (
                                                    <Box key={opt.key}>
                                                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                            <FormControlLabel
                                                                sx={{ m: 0 }}
                                                                control={
                                                                    <Checkbox
                                                                        size="small"
                                                                        checked={isAssignedLocked ? true : tRow.checked}
                                                                        disabled={isTypeLocked}
                                                                        onChange={() => {
                                                                            if (!isTypeLocked) toggleItemType(art.id, opt.key);
                                                                        }}
                                                                    />
                                                                }
                                                                label={
                                                                    <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13, color: isTypeLocked ? tokens.inkSoft : tokens.ink }}>
                                                                        {opt.label}
                                                                    </Typography>
                                                                }
                                                            />
                                                            {isAssignedLocked ? (
                                                                <Chip
                                                                    size="small"
                                                                    label={`${isLive ? 'Live' : QA_STYLE[latestStatus]?.label || latestStatus || 'Assigned'} · Locked`}
                                                                    variant="outlined"
                                                                    sx={{ height: 20, fontSize: 11 }}
                                                                />
                                                            ) : !isRateEnabled ? (
                                                                <Chip
                                                                    size="small"
                                                                    label="Rate disabled · Locked"
                                                                    variant="outlined"
                                                                    sx={{ height: 20, fontSize: 11 }}
                                                                />
                                                            ) : (
                                                                tRow.checked && (
                                                                    <Chip size="small" label="Rate card (locked)" variant="outlined" sx={{ height: 20, fontSize: 11 }} />
                                                                )
                                                            )}
                                                        </Stack>
                                                        {!isTypeLocked && tRow.checked && (
                                                            <Stack spacing={0.75} sx={{ pl: 3.5, pt: 0.75 }}>
                                                                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1.25 }}>
                                                                    <TextField size="small" label="Size" required value={tRow.size} onChange={(e) => updateItemTypeField(art.id, opt.key, 'size', e.target.value)} />
                                                                    <TextField size="small" label="Color" value={tRow.color} onChange={(e) => updateItemTypeField(art.id, opt.key, 'color', e.target.value)} />
                                                                    <TextField size="small" label="Price (locked)" type="number" disabled value={tRow.price} InputProps={{ readOnly: true }} />
                                                                </Box>
                                                                {warn && <Alert severity="warning" sx={{ py: 0.2, fontSize: 12 }}>{warn}</Alert>}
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
                    </Box>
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
                    <Button onClick={onCancel} disabled={isSaving} sx={{ fontFamily: SANS_FONT, color: tokens.inkSoft, fontSize: 13, textTransform: 'none' }}>
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        variant="contained"
                        disabled={isSaving || !activeCreateAgencyId}
                        sx={{ fontFamily: SANS_FONT, bgcolor: tokens.accent, color: '#FAFAFA', px: 3, borderRadius: '8px', boxShadow: 'none', fontSize: 13, textTransform: 'none' }}
                    >
                        {isSaving ? 'Saving...' : 'Create Work Order'}
                    </Button>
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
    const categoryLabel = CATEGORY_META[wo?.category]?.label || wo?.category || 'Work Order';

    return (
        <Box sx={{ width: '100%', fontFamily: SANS_FONT }}>
            <Paper
                elevation={0}
                sx={{
                    px: 2.5,
                    py: 2,
                    mb: 2.25,
                    borderRadius: '10px',
                    border: `1px solid ${tokens.line}`,
                    bgcolor: tokens.paper,
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    alignItems: { xs: 'flex-start', sm: 'center' },
                    justifyContent: 'space-between',
                    gap: 1.5,
                }}
            >
                <Box>
                    <Stack direction="row" spacing={1.5} alignItems="baseline" flexWrap="wrap">
                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 20, fontWeight: 600, color: tokens.ink, lineHeight: 1.25, fontVariantNumeric: 'tabular-nums' }}>
                            {wo?.workOrderCode || 'Work Order'}
                        </Typography>
                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13, color: tokens.inkSoft }}>
                            {categoryLabel}
                        </Typography>
                    </Stack>
                    <Stack direction="row" spacing={2.5} flexWrap="wrap" sx={{ mt: 0.5 }}>
                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 12.5, color: tokens.inkSoft }}>
                            Agency: <Box component="span" sx={{ color: tokens.ink, fontWeight: 500 }}>{agencyLabel}</Box>
                        </Typography>
                        <Typography sx={{ fontFamily: SANS_FONT, fontSize: 12.5, color: tokens.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                            Articles: <Box component="span" sx={{ color: tokens.ink, fontWeight: 500 }}>{groupedItems.length}</Box>
                        </Typography>
                    </Stack>
                </Box>

                <Button
                    variant="outlined"
                    startIcon={<ArrowBackIcon fontSize="small" />}
                    onClick={onBack}
                    sx={{ fontFamily: SANS_FONT, borderColor: tokens.line, color: tokens.ink, borderRadius: '8px', px: 2, py: 0.85, fontSize: 13, textTransform: 'none' }}
                >
                    Back to List
                </Button>
            </Paper>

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
                                p: 2.5,
                                borderRadius: '10px',
                                border: `1px solid ${tokens.line}`,
                                bgcolor: tokens.paper,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 1.5,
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
                                    const parts = [getItemTypeLabel(item, wo?.category, contentTypesById)];
                                    if (item.size) parts.push(`Size ${item.size}`);
                                    if (item.color) parts.push(item.color);
                                    if (item.price != null) parts.push(`Rs ${Number(item.price).toFixed(2)}`);
                                    parts.push(statusLabel);

                                    return (
                                        <Chip
                                            key={item.id}
                                            size="small"
                                            label={parts.join(' · ')}
                                            sx={{
                                                fontFamily: SANS_FONT,
                                                bgcolor: statusKey === 'rejected' ? tokens.coralTint : tokens.surfaceMuted,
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
                                                        <TextField size="small" label="Reason for rejection" required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} sx={{ width: 210 }} />
                                                        <Button size="small" variant="contained" color="error" disabled={!rejectReason.trim() || isBusy} onClick={() => confirmRejectItem(item.id)} sx={{ textTransform: 'none' }}>
                                                            Confirm
                                                        </Button>
                                                        <Button size="small" onClick={cancelRejectItem} sx={{ textTransform: 'none' }}>Cancel</Button>
                                                    </Stack>
                                                ) : (
                                                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" justifyContent={{ xs: 'flex-start', md: 'flex-end' }}>
                                                        {item.qaStatus === 'pending' && (
                                                            <>
                                                                <Button size="small" variant="outlined" disabled={isBusy} onClick={() => onApprove(item.id)} sx={{ fontFamily: SANS_FONT, fontSize: 12, borderColor: tokens.line, color: tokens.ink, textTransform: 'none', px: 1.5 }}>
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
                                                        {!isCancelled && !isLive && (
                                                            <Button size="small" disabled={isBusy} onClick={() => onCancelItem(item.id)} sx={{ fontFamily: SANS_FONT, fontSize: 12, color: tokens.inkSoft, textTransform: 'none', px: 1 }}>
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
                                                                        sx={{ width: 170 }}
                                                                    />
                                                                    <Button size="small" variant="outlined" disabled={isBusy} onClick={() => onMarkLive(item.id)} sx={{ fontFamily: SANS_FONT, fontSize: 12, borderColor: tokens.line, color: tokens.ink, textTransform: 'none', px: 1.5 }}>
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
                                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.25 }}>
                                        <TextField size="small" label="Size" value={editForm.size} onChange={(e) => setEditForm((f) => ({ ...f, size: e.target.value }))} />
                                        <TextField size="small" label="Color" value={editForm.color} onChange={(e) => setEditForm((f) => ({ ...f, color: e.target.value }))} />
                                        <TextField size="small" label="Price (locked)" disabled value={editForm.price} InputProps={{ readOnly: true }} />
                                    </Box>
                                    <TextField size="small" label="Edit remark" value={editForm.remark} onChange={(e) => setEditForm((f) => ({ ...f, remark: e.target.value }))} />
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

    // 1. Keep all type options visible so assigned/locked types render as read-only locks.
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

    // 2. Keep articles visible after assignment; hide only when every known type is approved.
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

    }, [eligibleArticlesBase, activeCreateAgencyId, allWorkOrdersForLocks, workOrders, form.category, articlesById, articleOrderHistory]);

    const activeViewWo = useMemo(
        () => (viewItemsWoId ? workOrders.find((w) => w.id === viewItemsWoId) || viewItemsWoSnapshot : null),
        [workOrders, viewItemsWoId, viewItemsWoSnapshot],
    );
    const activeUpdateMutation = activeViewWo?.category === 'web_shoot' ? updateShootItemMutation : updateSocialItemMutation;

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
                const rate = lookupRateEntry(form.category, typeKey, createRateMaps);
                if (rate?.enabled === false || rate?.price == null) {
                    return setCreateFormError('Rate card par yeh content type active/priced nahi hai.');
                }
                entries.push({ articleId, typeKey, ...typeRow, lockedPrice: Number(rate.price) });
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
                        payload: { ...payload, contentTypeId: entry.typeKey },
                    });
                } else {
                    await addShootItemMutation.mutateAsync({
                        workOrderId,
                        payload: { ...payload, shootType: entry.typeKey },
                    });
                }
            }

            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
                queryClient.invalidateQueries({ queryKey: ['agencies'] }),
                queryClient.invalidateQueries({ queryKey: ['eligible-social-articles'] }),
                queryClient.invalidateQueries({ queryKey: ['eligible-shoot-articles'] }),
            ]);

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
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
                queryClient.invalidateQueries({ queryKey: ['eligible-social-articles'] }),
                queryClient.invalidateQueries({ queryKey: ['eligible-shoot-articles'] }),
            ]);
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
            typeKey: activeViewWo?.category === 'web_shoot' ? item.shootType : item.contentTypeId || item.contentType?.id || '',
            originalSize: item.size || '',
            originalColor: item.color || '',
            size: item.size || '',
            color: item.color || '',
            price: item.price != null ? String(item.price) : '',
            remark: '',
        });
    };

    const saveEditItem = async () => {
        if (!editForm?.size?.trim()) return;
        const targetItemId = editingItemId;
        const nextSize = editForm.size.trim();
        const nextColor = editForm.color.trim() || null;
        const payload = { articleId: editForm.articleId, agencyId: editForm.agencyId, size: nextSize, color: nextColor, strictRates: true };
        if (activeViewWo?.category === 'web_shoot') payload.shootType = editForm.typeKey;
        else payload.contentTypeId = editForm.typeKey;

        setBusyItemId(targetItemId);
        try {
            await activeUpdateMutation.mutateAsync({ itemId: targetItemId, payload });

            const parts = [];
            if (nextSize !== (editForm.originalSize || '').trim()) parts.push(`size: ${editForm.originalSize || '—'} → ${nextSize}`);
            if ((nextColor || '') !== (editForm.originalColor || '').trim()) parts.push(`color: ${editForm.originalColor || '—'} → ${nextColor || '—'}`);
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
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
                queryClient.invalidateQueries({ queryKey: ['eligible-social-articles'] }),
                queryClient.invalidateQueries({ queryKey: ['eligible-shoot-articles'] }),
            ]);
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
            const key = `${sku}::${name}`;
            if (!map.has(key)) map.set(key, { key, sku, name, requestedAt: item?.createdAt || activeViewWo.createdAt, items: [] });
            map.get(key).items.push(item);
        }
        return Array.from(map.values());
    }, [activeViewWo, articlesById]);

    const filteredRows = workOrders.filter((row) => {
        if (filters.category !== 'all' && row.category !== filters.category) return false;
        if (filters.qaStatus !== 'all' && !getRowItems(row).some((it) => (it.qaStatus || 'pending') === filters.qaStatus)) return false;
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
                            <Typography sx={{ fontFamily: SANS_FONT, fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>Web Shoot</Typography>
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
                isViewingSocial={activeViewWo.category === 'social_media'}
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
                subtitle="Manage Web Shoot and Social Media work orders and deliverables."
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
                            <MenuItem value="web_shoot">Web Shoot</MenuItem>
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
                    {(search || filters.category !== 'all' || filters.qaStatus !== 'all') && (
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
                    <Table sx={{ minWidth: 740, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell align="left" sx={{ width: '19%', px: 1.75, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>WO#</TableCell>
                                <TableCell align="center" sx={{ width: '17%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Type</TableCell>
                                <TableCell align="left" sx={{ width: '24%', px: 1.75, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}>Agency</TableCell>
                                <TableCell align="center" sx={{ width: '15%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}`, borderRight: `1px solid ${tokens.line}` }}># Articles</TableCell>
                                <TableCell align="center" sx={{ width: '25%', px: 1.5, py: 1.5, fontSize: 13, fontWeight: 600, color: tokens.ink, borderBottom: `1px solid ${tokens.line}` }}>Action</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {isLoading ? (
                                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, ...CELL_TEXT_SX }}>Loading work orders...</TableCell></TableRow>
                            ) : paginatedRows.length === 0 ? (
                                <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5, ...CELL_TEXT_SX }}>No work orders match the current filters.</TableCell></TableRow>
                            ) : (
                                paginatedRows.map((row) => (
                                    <TableRow key={row.id} hover sx={{ '& td': { borderBottom: `1px solid ${tokens.line}`, verticalAlign: 'middle', py: 1.4 } }}>
                                        <TableCell align="left" sx={{ px: 1.75, borderRight: `1px solid ${tokens.line}` }}>
                                            <Typography noWrap sx={CELL_TEXT_SX}>{row.workOrderCode || '—'}</Typography>
                                        </TableCell>
                                        <TableCell align="center" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                            <Typography noWrap sx={CELL_TEXT_SX}>{CATEGORY_META[row.category]?.label || row.category}</Typography>
                                        </TableCell>
                                        <TableCell align="left" sx={{ px: 1.75, borderRight: `1px solid ${tokens.line}` }}>
                                            <Typography noWrap sx={CELL_TEXT_SX}>{getAgencyLabel(row)}</Typography>
                                        </TableCell>
                                        <TableCell align="center" sx={{ px: 1.5, borderRight: `1px solid ${tokens.line}` }}>
                                            <Typography sx={{ ...CELL_TEXT_SX, fontVariantNumeric: 'tabular-nums' }}>{getArticleCount(row)}</Typography>
                                        </TableCell>
                                        <TableCell align="center" sx={{ px: 1.5 }}>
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
                                ))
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
