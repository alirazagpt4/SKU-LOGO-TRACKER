import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Paper,
    Stack,
    Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { articlesApi } from '../api/articles.api';
import { workOrdersApi } from '../api/workOrders.api';
import { tokens } from '../theme/theme';

const STEPS_SUMMARY = [
    { key: 'step1SampleReceived', label: 'Sample Received', dateKeys: ['step1SampleReceivedAt', 'sampleReceivedAt', 'step1Date'] },
    { key: 'step2WebShootReceived', label: 'Web Shoot', dateKeys: ['step2WebShootReceivedAt', 'webShootReceivedAt', 'step2Date'] },
    { key: 'step3AiShootReceived', label: 'AI Shoot', dateKeys: ['step3AiShootReceivedAt', 'aiShootReceivedAt', 'step3Date'] },
    { key: 'step4SampleReturned', label: 'Sample Returned', dateKeys: ['step4SampleReturnedAt', 'sampleReturnedAt', 'step4Date'] },
    { key: 'step5ProductionReceived', label: 'Production Received', dateKeys: ['step5ProductionReceivedAt', 'productionReceivedAt', 'step5Date'] },
    { key: 'step6LiveOnShopify', label: 'Live on Website', dateKeys: ['step6LiveOnShopifyAt', 'liveOnShopifyAt', 'step6Date'] },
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
    for (const k of dateKeys) {
        if (article[k]) return formatDateTime(article[k]);
    }
    return '—';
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

function buildStatusLabel(flags, allApproved, article) {
    if (allApproved) {
        return article?.step6LiveOnShopify ? 'Approved · Live' : 'Completed';
    }
    if (article?.step6LiveOnShopify) return 'Live';
    if (flags.has('social') && flags.size === 1) return 'In Progress';
    return 'In Progress';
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

            const qaStatus = String(item?.qaStatus || wo?.status || '').toLowerCase();
            const isApproved = qaStatus === 'approved' || qaStatus === 'done';
            const isRejected = qaStatus === 'rejected';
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
                    allApproved: isApproved,
                    itemCount: 1,
                });
            } else {
                existing.itemCount += 1;
                if (flag !== 'other') existing.flags.add(flag);
                existing.hasRejected = existing.hasRejected || isRejected;
                existing.allApproved = existing.allApproved && isApproved;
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
        if (entry.flags.has('web')) labels.push('Web Shoot');
        if (entry.flags.has('ai')) labels.push('AI Shoot');
        if (entry.flags.has('social')) labels.push('Social Media');

        const typeLabel = labels.length > 0 ? labels.join(' + ') : entry.fallbackType;
        const isCompleted = entry.allApproved || Boolean(entry.completedAt && !entry.hasRejected);
        const statusLabel = entry.hasRejected
            ? 'Rejected'
            : buildStatusLabel(entry.flags, entry.allApproved, article);

        return {
            id: entry.id,
            code: entry.code,
            typeLabel,
            agencyName: entry.agencyName,
            assignedAt: entry.assignedAt,
            completedAt: entry.completedAt,
            statusLabel,
            isCompleted,
        };
    });
}

export default function ArticleDetailDrawer({ articleId, fallbackArticle, onClose }) {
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
    const workOrderRows = normalizeWorkOrderItems(currentArticle, fallbackList);

    const isLoading =
        detailQuery.isLoading || (workOrdersQuery.isLoading && !Array.isArray(embeddedWorkOrders));
    const isError = detailQuery.isError || workOrdersQuery.isError;
    const error = detailQuery.error || workOrdersQuery.error;

    return (
        <Dialog
            open={Boolean(articleId)}
            onClose={onClose}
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
                    fontFamily: '"Cormorant Garamond", "Georgia", serif',
                    fontSize: 26,
                    fontWeight: 700,
                    color: tokens.ink,
                    borderBottom: `1px solid ${tokens.line}`,
                    pb: 1.5,
                }}
            >
                {currentArticle?.skuCode || 'Article Details'}
                <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.25 }}>
                    {currentArticle?.name || '—'}
                </Typography>
            </DialogTitle>

            <DialogContent sx={{ pt: 2.5, pb: 2 }}>
                {isLoading && !currentArticle ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                        <CircularProgress size={24} sx={{ color: tokens.accent }} />
                    </Box>
                ) : isError ? (
                    <Alert severity="error" sx={{ borderRadius: '8px' }}>
                        {error?.message || 'Could not load article details.'}
                    </Alert>
                ) : (
                    <Stack spacing={2.5}>
                        <Box>
                            <Typography
                                sx={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    letterSpacing: '0.06em',
                                    textTransform: 'uppercase',
                                    color: tokens.inkSoft,
                                    mb: 1,
                                }}
                            >
                                Step Status & Dates
                            </Typography>

                            <Stack spacing={0.75}>
                                {STEPS_SUMMARY.map((st) => {
                                    const done = Boolean(currentArticle?.[st.key]);
                                    return (
                                        <Box
                                            key={st.key}
                                            sx={{
                                                px: 1.25,
                                                py: 0.75,
                                                borderRadius: '8px',
                                                bgcolor: tokens.bg,
                                                border: `1px solid ${tokens.line}`,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 1,
                                            }}
                                        >
                                            <Stack direction="row" spacing={1} alignItems="center">
                                                <Box
                                                    sx={{
                                                        width: 7,
                                                        height: 7,
                                                        borderRadius: '50%',
                                                        bgcolor: done ? tokens.accent : '#C5C5C0',
                                                    }}
                                                />
                                                <Typography
                                                    sx={{
                                                        fontSize: 12.5,
                                                        fontWeight: done ? 600 : 400,
                                                        color: done ? tokens.ink : tokens.inkSoft,
                                                    }}
                                                >
                                                    {st.label}
                                                </Typography>
                                            </Stack>

                                            <Typography
                                                sx={{
                                                    fontSize: 11,
                                                    color: tokens.inkSoft,
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {done ? getStepDateText(currentArticle, st.dateKeys) : 'Pending'}
                                            </Typography>
                                        </Box>
                                    );
                                })}
                            </Stack>
                        </Box>

                        <Divider sx={{ borderColor: tokens.line }} />

                        <Box>
                            <Typography
                                sx={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    letterSpacing: '0.06em',
                                    textTransform: 'uppercase',
                                    color: tokens.inkSoft,
                                    mb: 1,
                                }}
                            >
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
                                <Stack spacing={1}>
                                    {workOrderRows.map((wo) => (
                                        <Paper
                                            key={wo.id}
                                            elevation={0}
                                            sx={{
                                                p: 1.4,
                                                borderRadius: '8px',
                                                bgcolor: tokens.bg,
                                                border: `1px solid ${tokens.line}`,
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                justifyContent: 'space-between',
                                                gap: 1.5,
                                            }}
                                        >
                                            <Box sx={{ minWidth: 0 }}>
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
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 11,
                                                        color: tokens.inkSoft,
                                                        mt: 0.3,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    Assigned: {formatDateTime(wo.assignedAt)}
                                                </Typography>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 11,
                                                        color: wo.isCompleted ? tokens.ink : tokens.inkSoft,
                                                        fontWeight: wo.isCompleted ? 600 : 400,
                                                        mt: 0.2,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    Completed: {wo.completedAt ? formatDateTime(wo.completedAt) : 'Pending'}
                                                </Typography>
                                            </Box>

                                            <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                    }}
                                                >
                                                    {wo.typeLabel}
                                                </Typography>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 11,
                                                        color: tokens.inkSoft,
                                                        mt: 0.2,
                                                    }}
                                                >
                                                    {wo.agencyName}
                                                </Typography>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 10.5,
                                                        fontWeight: 600,
                                                        color: wo.isCompleted ? tokens.accent : tokens.inkSoft,
                                                        mt: 0.25,
                                                    }}
                                                >
                                                    {wo.statusLabel}
                                                </Typography>
                                            </Box>
                                        </Paper>
                                    ))}
                                </Stack>
                            )}
                        </Box>
                    </Stack>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                <Button
                    onClick={onClose}
                    sx={{
                        bgcolor: tokens.accent,
                        color: '#FAFAFA',
                        borderRadius: '8px',
                        px: 2,
                        fontSize: 12.5,
                        '&:hover': { bgcolor: tokens.accentHover },
                    }}
                >
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
}
