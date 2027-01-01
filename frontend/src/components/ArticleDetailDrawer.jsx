import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Link,
    Paper,
    Stack,
    Typography,
} from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { articlesApi } from '../api/articles.api';
import { workOrdersApi } from '../api/workOrders.api';
import { tokens } from '../theme/theme';

const ARTICLE_META_ITEMS = [
    { key: 'articleColor', label: 'Color' },
    { key: 'articleDepartment', label: 'Dept' },
    { key: 'articleClass', label: 'Class' },
    { key: 'articleSubclass', label: 'Subclass' },
    { key: 'articleType', label: 'Type' },
];

const STEPS_SUMMARY = [
    {
        key: 'step5ProductionReceived',
        keys: ['step5ProductionReceived'],
        label: 'Production Received',
        dateKeys: ['step5ProductionReceivedAt', 'productionReceivedAt', 'step5Date'],
        manual: true,
    },
    {
        key: 'step2ShootReceived',
        keys: ['step2WebShootReceived', 'step3AiShootReceived'],
        label: 'Web / AI Shoot',
        dateKeys: [
            'step2WebShootReceivedAt',
            'webShootReceivedAt',
            'step2Date',
            'step3AiShootReceivedAt',
            'aiShootReceivedAt',
            'step3Date',
        ],
        manual: false,
    },
    {
        key: 'step6LiveOnShopify',
        keys: ['step6LiveOnShopify'],
        label: 'Live on Website',
        dateKeys: ['step6LiveOnShopifyAt', 'liveOnShopifyAt', 'step6Date'],
        manual: true,
    },
];

const SOCIAL_DELIVERABLE_DEFS = [
    { key: 'reel', label: 'Reel', matchers: ['reel', 'reels'] },
    { key: 'story', label: 'Story', matchers: ['story', 'stories'] },
    { key: 'post', label: 'Post', matchers: ['post', 'posts', 'feed'] },
    { key: 'carousel', label: 'Carousel', matchers: ['carousel', 'carousels'] },
];

function formatDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const datePart = d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
    const timePart = d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
    return `${datePart} · ${timePart}`;
}

function getStepDateText(article, dateKeys = []) {
    if (!article) return '—';
    let bestDate = null;
    let fallbackRaw = null;

    for (const k of dateKeys) {
        const val = article[k];
        if (!val) continue;
        const d = new Date(val);
        if (!Number.isNaN(d.getTime())) {
            if (!bestDate || d.getTime() > bestDate.getTime()) bestDate = d;
        } else if (!fallbackRaw) {
            fallbackRaw = String(val);
        }
    }

    if (bestDate) return formatDateTime(bestDate.toISOString());
    return fallbackRaw || '—';
}

function maxDateIso(a, b) {
    if (!a) return b || null;
    if (!b) return a || null;
    return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

function getTypeFlag(item, fallbackCategory) {
    const raw = String(
        item?.shootType ||
        fallbackCategory ||
        item?.workOrder?.category ||
        ''
    ).toLowerCase();

    if (raw.includes('ai')) return 'ai';
    if (raw.includes('web')) return 'web';
    if (raw.includes('social')) return 'social';
    return 'other';
}

function hasMeaningfulSocialData(cell) {
    if (!cell || typeof cell !== 'object') return false;
    const hasIdentityOrEvent = Boolean(
        cell.itemId ||
        cell.socialItemId ||
        cell.workOrderId ||
        cell.postLink ||
        cell.url ||
        cell.liveAt ||
        cell.approvedAt ||
        cell.submittedAt
    );
    const status = String(cell.status || cell.qaStatus || '').toLowerCase().trim();
    const hasExplicitState =
        status === 'approved' ||
        status === 'live' ||
        status === 'cancelled' ||
        status === 'rejected' ||
        status === 'needs_qa' ||
        status === 'in_progress' ||
        (status === 'pending' && hasIdentityOrEvent);

    return hasIdentityOrEvent || hasExplicitState;
}

function normalizeWorkOrderItems(article, fallbackList) {
    const byOrderKey = new Map();

    const upsertItems = (items, defaultCategory) => {
        if (!Array.isArray(items)) return;

        for (const item of items) {
            const wo = item?.workOrder || item;
            const orderKey =
                wo?.id ||
                item?.workOrderId ||
                wo?.workOrderCode ||
                wo?.workOrderNumber ||
                wo?.orderNumber ||
                wo?.code ||
                item?.id;
            if (!orderKey) continue;

            const code =
                wo?.workOrderCode ||
                wo?.workOrderNumber ||
                wo?.orderNumber ||
                wo?.code ||
                `WO-${orderKey}`;

            const qaStatus = String(item?.qaStatus || wo?.status || '').toLowerCase().trim();
            const isApproved = qaStatus === 'approved' || qaStatus === 'live' || qaStatus === 'done';
            const isRejected = qaStatus === 'rejected';
            const isCancelled = qaStatus === 'cancelled';
            const isPending = !isApproved && !isCancelled; // rejected ya unapproved items pending count honge

            const completedAt =
                item?.qaApprovedAt ||
                wo?.completedAt ||
                (isApproved && article?.step6LiveOnShopify ? article?.step6LiveOnShopifyAt : null);

            const flag = getTypeFlag(item, defaultCategory);
            const agencyName = wo?.agency?.name || wo?.agencyName || '—';
            const assignedAt = wo?.assignedAt || wo?.createdAt || null;

            const existing = byOrderKey.get(orderKey);
            if (!existing) {
                const flags = new Set(flag !== 'other' ? [flag] : []);
                byOrderKey.set(orderKey, {
                    id: String(orderKey),
                    code,
                    flags,
                    fallbackType: item?.shootType || wo?.category || 'Work Order',
                    agencyName,
                    assignedAt,
                    completedAt,
                    hasRejected: isRejected,
                    hasApproved: isApproved,
                    hasPending: isPending,
                    allCancelled: isCancelled,
                    itemCount: 1,
                });
            } else {
                existing.itemCount += 1;
                if (flag !== 'other') existing.flags.add(flag);
                existing.hasRejected = existing.hasRejected || isRejected;
                existing.hasApproved = existing.hasApproved || isApproved;
                existing.hasPending = existing.hasPending || isPending;
                existing.allCancelled = existing.allCancelled && isCancelled;
                existing.completedAt = maxDateIso(existing.completedAt, completedAt);
                if (!existing.assignedAt && assignedAt) existing.assignedAt = assignedAt;
                if (existing.agencyName === '—' && agencyName !== '—') {
                    existing.agencyName = agencyName;
                }
            }
        }
    };

    upsertItems(article?.shootWorkOrderItems, 'shoot');
    upsertItems(article?.socialWorkOrderItems, 'social');

    if (byOrderKey.size === 0 && Array.isArray(fallbackList)) {
        upsertItems(fallbackList, 'work_order');
    }

    return Array.from(byOrderKey.values()).map((entry) => {
        const labels = [];
        const hasShoot =
            entry.flags.has('web') ||
            entry.flags.has('ai') ||
            /shoot/i.test(String(entry.fallbackType || ''));
        if (hasShoot) labels.push('Web + AI Shoot');
        if (entry.flags.has('social')) labels.push('Social Media');

        const typeLabel = labels.length > 0 ? labels.join(' + ') : entry.fallbackType;

        let statusLabel = 'Pending';
        let isCompleted = false;
        let isClosedIncomplete = false;

        if (entry.allCancelled) {
            statusLabel = 'Closed (Not Completed)';
            isClosedIncomplete = true;
        } else if (entry.hasRejected || entry.hasPending) {
            statusLabel = 'Pending';
        } else if (entry.hasApproved) {
            statusLabel = 'Completed';
            isCompleted = true;
        }

        return {
            id: entry.id,
            code: entry.code,
            typeLabel,
            agencyName: entry.agencyName,
            assignedAt: entry.assignedAt,
            completedAt: isCompleted ? entry.completedAt : null,
            statusLabel,
            isCompleted,
            isClosedIncomplete,
        };
    });
}

function normalizeSocialDeliverables(article, fallbackArticle, socialColumns = []) {
    const rows = Array.isArray(article?.socialTrackerRows)
        ? article.socialTrackerRows
        : Array.isArray(fallbackArticle?.socialTrackerRows)
            ? fallbackArticle.socialTrackerRows
            : [];

    const defs = [...SOCIAL_DELIVERABLE_DEFS];
    if (Array.isArray(socialColumns)) {
        for (const col of socialColumns) {
            const key = String(col?.key || col?.id || col || '').toLowerCase();
            if (!key) continue;
            if (!defs.some((d) => d.key === key || d.matchers.includes(key))) {
                defs.push({
                    key,
                    label: col?.label || col?.title || key,
                    matchers: [key],
                });
            }
        }
    }

    return defs.map((def) => {
        const candidates = [];

        for (const row of rows) {
            const cols = row?.columns || {};
            if (cols[def.key]) {
                candidates.push(cols[def.key]);
                continue;
            }
            for (const [k, cell] of Object.entries(cols)) {
                const lower = String(k).toLowerCase();
                if (def.matchers.some((m) => lower.includes(m))) {
                    candidates.push(cell);
                    break;
                }
            }
        }

        const active = candidates.filter(hasMeaningfulSocialData);
        const chosen =
            active.find((c) => {
                const st = String(c?.status || c?.qaStatus || '').toLowerCase();
                return st === 'live' || st === 'approved';
            }) || active[0] || null;

        const rawStatus = String(chosen?.status || chosen?.qaStatus || '').toLowerCase().trim();
        const isDone = rawStatus === 'live' || rawStatus === 'approved';
        const isCancelled = rawStatus === 'cancelled';
        const isRejected = rawStatus === 'rejected';
        const rawDate =
            chosen?.liveAt ||
            chosen?.approvedAt ||
            chosen?.updatedAt ||
            chosen?.submittedAt ||
            null;

        let statusLabel = '—';
        if (chosen) {
            if (rawStatus === 'live') statusLabel = 'Live';
            else if (rawStatus === 'approved') statusLabel = 'Approved';
            else if (rawStatus === 'cancelled') statusLabel = 'Cancelled';
            else if (
                rawStatus === 'rejected' ||
                rawStatus === 'needs_qa' ||
                rawStatus === 'pending' ||
                rawStatus === 'in_progress'
            ) {
                statusLabel = 'Pending';
            } else if (rawStatus) {
                statusLabel = chosen.status || chosen.qaStatus;
            }
        }

        return {
            key: def.key,
            label: def.label,
            statusLabel,
            isDone,
            isCancelled,
            isRejected,
            hasData: Boolean(chosen),
            dateText: chosen && rawDate ? formatDateTime(rawDate) : '—',
            postLink: chosen?.postLink || chosen?.url || null,
        };
    });
}

const sectionTitleSx = {
    fontSize: 10.5,
    fontWeight: 600,
    letterSpacing: '0.07em',
    textTransform: 'uppercase',
    color: tokens.inkSoft,
    mb: 0.85,
    lineHeight: 1.2,
};

const gridSx = {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
    gap: 1,
};

export default function ArticleDetailDrawer({
    articleId,
    fallbackArticle,
    socialColumns = [],
    onClose,
}) {
    const queryClient = useQueryClient();
    const [updatingStepKey, setUpdatingStepKey] = useState(null);
    const [actionError, setActionError] = useState('');

    const detailQuery = useQuery({
        queryKey: ['article-detail', articleId],
        queryFn: () => articlesApi.getById(articleId),
        enabled: Boolean(articleId),
    });

    const embeddedWorkOrders =
        detailQuery.data?.article?.workOrders ||
        detailQuery.data?.workOrders ||
        detailQuery.data?.data?.workOrders;

    const workOrdersQuery = useQuery({
        queryKey: ['work-orders', { articleId }],
        queryFn: () => workOrdersApi.list({ articleId }),
        enabled: Boolean(articleId) && !Array.isArray(embeddedWorkOrders),
    });

    const updateStepMutation = useMutation({
        mutationFn: async (payload) => {
            if (typeof articlesApi.updateStep === 'function') {
                return articlesApi.updateStep(articleId, payload);
            }
            if (typeof articlesApi.update === 'function') {
                return articlesApi.update(articleId, payload);
            }
            throw new Error('No step update method found on articlesApi.');
        },
        onSuccess: async () => {
            setActionError('');
            await Promise.all([
                detailQuery.refetch(),
                queryClient.invalidateQueries({ queryKey: ['article-detail', articleId] }),
                queryClient.invalidateQueries({ queryKey: ['articles'] }),
                queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
                queryClient.invalidateQueries({ queryKey: ['social-media-tracker'] }),
            ]);
        },
        onError: (err) => {
            setActionError(err?.message || 'Could not update step status.');
        },
        onSettled: () => {
            setUpdatingStepKey(null);
        },
    });

    const article =
        detailQuery.data?.article || detailQuery.data?.data || detailQuery.data || null;

    const fallbackList = Array.isArray(embeddedWorkOrders)
        ? embeddedWorkOrders
        : Array.isArray(workOrdersQuery.data?.workOrders)
            ? workOrdersQuery.data.workOrders
            : Array.isArray(workOrdersQuery.data?.data)
                ? workOrdersQuery.data.data
                : Array.isArray(workOrdersQuery.data)
                    ? workOrdersQuery.data
                    : [];

    const currentArticle = article || fallbackArticle;
    const workOrderRows = useMemo(
        () => normalizeWorkOrderItems(currentArticle, fallbackList),
        [currentArticle, fallbackList]
    );
    const socialDeliverables = useMemo(
        () => normalizeSocialDeliverables(article, fallbackArticle, socialColumns),
        [article, fallbackArticle, socialColumns]
    );

    const isLoading =
        detailQuery.isLoading || (workOrdersQuery.isLoading && !Array.isArray(embeddedWorkOrders));
    const isError = detailQuery.isError || workOrdersQuery.isError;
    const error = detailQuery.error || workOrdersQuery.error;

    const handleMarkDone = (step) => {
        if (!articleId || !step.manual || updatingStepKey) return;
        const keys = step.keys || [step.key];
        if (keys.some((k) => Boolean(currentArticle?.[k]))) return;

        const payload = keys.reduce((acc, k) => {
            acc[k] = true;
            return acc;
        }, {});

        setActionError('');
        setUpdatingStepKey(step.key);
        updateStepMutation.mutate(payload);
    };

    return (
        <Dialog
            open={Boolean(articleId)}
            onClose={onClose}
            fullWidth
            maxWidth="lg"
            PaperProps={{
                elevation: 0,
                sx: {
                    width: '100%',
                    maxWidth: 1080,
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '12px',
                    overflow: 'hidden',
                },
            }}
        >
            <DialogTitle
                sx={{
                    bgcolor: tokens.surfaceMuted,
                    borderBottom: `1px solid ${tokens.line}`,
                    px: 2.5,
                    py: 1.6,
                }}
            >
                <Typography
                    sx={{
                        fontFamily: 'inherit',
                        fontSize: 22,
                        fontWeight: 600,
                        letterSpacing: '-0.015em',
                        color: tokens.ink,
                        lineHeight: 1.2,
                    }}
                >
                    {currentArticle?.skuCode || currentArticle?.articleCode || 'Article Details'}
                </Typography>

                <Box
                    sx={{
                        mt: 0.6,
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 1,
                    }}
                >
                    {ARTICLE_META_ITEMS.map(({ key, label }, idx) => (
                        <Box
                            key={key}
                            sx={{
                                display: 'inline-flex',
                                alignItems: 'baseline',
                                gap: 0.4,
                                fontSize: 12,
                            }}
                        >
                            {idx > 0 && (
                                <Box component="span" sx={{ color: '#C5C5C0', mr: 0.6 }}>
                                    ·
                                </Box>
                            )}
                            <Box
                                component="span"
                                sx={{
                                    fontWeight: 700,
                                    color: '#111827',
                                    letterSpacing: '0.01em',
                                }}
                            >
                                {label}:
                            </Box>
                            <Box
                                component="span"
                                sx={{
                                    fontWeight: 400,
                                    color: '#6B7280',
                                }}
                            >
                                {currentArticle?.[key] || '—'}
                            </Box>
                        </Box>
                    ))}
                </Box>
            </DialogTitle>

            <DialogContent sx={{ px: 2.5, pt: 2.25, pb: 2.75, '&.MuiDialogContent-root': { pt: 2.25, pb: 2.75 } }}>
                {isLoading && !currentArticle ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                        <CircularProgress size={24} sx={{ color: tokens.accent }} />
                    </Box>
                ) : isError ? (
                    <Alert severity="error" sx={{ borderRadius: '8px' }}>
                        {error?.message || 'Could not load article details.'}
                    </Alert>
                ) : (
                    <Stack spacing={2.25}>
                        {actionError && (
                            <Alert severity="error" sx={{ borderRadius: '8px' }}>
                                {actionError}
                            </Alert>
                        )}

                        <Box>
                            <Typography sx={sectionTitleSx}>Step Status & Dates</Typography>
                            <Box sx={gridSx}>
                                {STEPS_SUMMARY.map((st) => {
                                    const keys = st.keys || [st.key];
                                    const done = keys.some((k) => Boolean(currentArticle?.[k]));
                                    const isBusy = updatingStepKey === st.key;
                                    return (
                                        <Box
                                            key={st.key}
                                            sx={{
                                                px: 1.25,
                                                py: 0.85,
                                                borderRadius: '8px',
                                                bgcolor: tokens.bg,
                                                border: `1px solid ${tokens.line}`,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 1.25,
                                            }}
                                        >
                                            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                                                <Box
                                                    sx={{
                                                        width: 7,
                                                        height: 7,
                                                        borderRadius: '50%',
                                                        flexShrink: 0,
                                                        bgcolor: done ? tokens.accent : '#C5C5C0',
                                                    }}
                                                />
                                                <Box sx={{ minWidth: 0 }}>
                                                    <Typography
                                                        noWrap
                                                        sx={{
                                                            fontSize: 12.5,
                                                            fontWeight: done ? 600 : 400,
                                                            color: done ? tokens.ink : tokens.inkSoft,
                                                        }}
                                                    >
                                                        {st.label}
                                                    </Typography>
                                                    <Typography
                                                        noWrap
                                                        sx={{
                                                            fontSize: 11,
                                                            color: tokens.inkSoft,
                                                            fontVariantNumeric: 'tabular-nums',
                                                        }}
                                                    >
                                                        {done ? getStepDateText(currentArticle, st.dateKeys) : '—'}
                                                    </Typography>
                                                </Box>
                                            </Stack>

                                            {st.manual ? (
                                                done ? (
                                                    <Chip
                                                        size="small"
                                                        label="Done"
                                                        color="success"
                                                        variant="outlined"
                                                        sx={{ fontSize: 11, height: 24, flexShrink: 0 }}
                                                    />
                                                ) : (
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        disabled={Boolean(updatingStepKey)}
                                                        onClick={() => handleMarkDone(st)}
                                                        sx={{
                                                            flexShrink: 0,
                                                            textTransform: 'none',
                                                            fontSize: 11,
                                                            borderRadius: '7px',
                                                            bgcolor: tokens.accent,
                                                            color: '#FAFAFA',
                                                            boxShadow: 'none',
                                                            '&:hover': {
                                                                bgcolor: tokens.accentHover,
                                                                boxShadow: 'none',
                                                            },
                                                        }}
                                                    >
                                                        {isBusy ? <CircularProgress size={13} color="inherit" /> : 'Mark Done'}
                                                    </Button>
                                                )
                                            ) : (
                                                <Chip
                                                    size="small"
                                                    label={done ? 'Synced' : 'Work Order'}
                                                    variant="outlined"
                                                    sx={{ fontSize: 10.5, height: 24, flexShrink: 0 }}
                                                />
                                            )}
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Box>

                        <Divider sx={{ borderColor: tokens.line }} />

                        <Box>
                            <Typography sx={sectionTitleSx}>Social Deliverables</Typography>
                            <Box sx={gridSx}>
                                {socialDeliverables.map((item) => (
                                    <Paper
                                        key={item.key}
                                        elevation={0}
                                        sx={{
                                            px: 1.25,
                                            py: 0.85,
                                            borderRadius: '8px',
                                            bgcolor: tokens.bg,
                                            border: `1px solid ${tokens.line}`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 1.25,
                                        }}
                                    >
                                        <Box sx={{ minWidth: 0 }}>
                                            <Typography noWrap sx={{ fontSize: 12.5, fontWeight: 600, color: tokens.ink }}>
                                                {item.label}
                                            </Typography>
                                            <Typography
                                                noWrap
                                                sx={{
                                                    fontSize: 11,
                                                    color: tokens.inkSoft,
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {item.dateText}
                                            </Typography>
                                        </Box>

                                        <Stack direction="row" spacing={0.75} alignItems="center">
                                            {item.postLink && (
                                                <Link
                                                    href={item.postLink}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    underline="hover"
                                                    sx={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 0.25,
                                                        fontSize: 11,
                                                        fontWeight: 600,
                                                    }}
                                                >
                                                    Link <OpenInNewIcon sx={{ fontSize: 12 }} />
                                                </Link>
                                            )}
                                            <Chip
                                                size="small"
                                                label={item.statusLabel}
                                                color={item.isDone ? 'success' : 'default'}
                                                variant={item.hasData ? 'filled' : 'outlined'}
                                                sx={{
                                                    fontSize: 10.5,
                                                    height: 24,
                                                    ...(item.isCancelled && {
                                                        bgcolor: '#FDECEC',
                                                        color: '#991B1B',
                                                        border: '1px solid #D32F2F',
                                                    }),
                                                }}
                                            />
                                        </Stack>
                                    </Paper>
                                ))}
                            </Box>
                        </Box>

                        <Divider sx={{ borderColor: tokens.line }} />

                        <Box>
                            <Typography sx={sectionTitleSx}>
                                Work Orders ({workOrderRows.length})
                            </Typography>

                            {workOrderRows.length === 0 ? (
                                <Paper
                                    elevation={0}
                                    sx={{
                                        p: 1.75,
                                        borderRadius: '8px',
                                        bgcolor: tokens.bg,
                                        border: `1px solid ${tokens.line}`,
                                    }}
                                >
                                    <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                        No work orders linked to this article.
                                    </Typography>
                                </Paper>
                            ) : (
                                <Box sx={gridSx}>
                                    {workOrderRows.map((wo) => (
                                        <Paper
                                            key={wo.id}
                                            elevation={0}
                                            sx={{
                                                p: 1.5,
                                                borderRadius: '8px',
                                                bgcolor: tokens.bg,
                                                border: `1px solid ${tokens.line}`,
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 0.65,
                                            }}
                                        >
                                            <Box
                                                sx={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    columnGap: 2,
                                                    width: '100%',
                                                }}
                                            >
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {wo.code}
                                                </Typography>
                                                <Chip
                                                    size="small"
                                                    label={wo.statusLabel}
                                                    color={wo.isCompleted ? 'success' : 'default'}
                                                    variant="outlined"
                                                    sx={{
                                                        height: 22,
                                                        fontSize: 10.5,
                                                        fontWeight: 600,
                                                        flexShrink: 0,
                                                        ...(wo.isClosedIncomplete && {
                                                            bgcolor: '#FDECEC',
                                                            color: '#991B1B',
                                                            borderColor: '#D32F2F',
                                                        }),
                                                    }}
                                                />
                                            </Box>

                                            <Typography sx={{ fontSize: 12, fontWeight: 500, color: tokens.ink }}>
                                                {wo.typeLabel}
                                            </Typography>
                                            <Typography sx={{ fontSize: 12, color: tokens.inkSoft }}>
                                                {wo.agencyName}
                                            </Typography>

                                            <Box sx={{ mt: 0.35, display: 'flex', flexDirection: 'column', gap: 0.2 }}>
                                                <Typography
                                                    sx={{
                                                        fontSize: 11,
                                                        color: tokens.inkSoft,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    Assigned: {formatDateTime(wo.assignedAt)}
                                                </Typography>
                                                <Typography
                                                    sx={{
                                                        fontSize: 11,
                                                        color: tokens.inkSoft,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    Completed: {formatDateTime(wo.completedAt)}
                                                </Typography>
                                            </Box>
                                        </Paper>
                                    ))}
                                </Box>
                            )}
                        </Box>
                    </Stack>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                <Button
                    onClick={onClose}
                    variant="contained"
                    sx={{
                        bgcolor: tokens.accent,
                        color: '#FAFAFA',
                        borderRadius: '8px',
                        textTransform: 'none',
                        boxShadow: 'none',
                        '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                    }}
                >
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
}

