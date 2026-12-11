import { useEffect, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    IconButton,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { useQuery } from '@tanstack/react-query';
import { articlesApi } from '../api/articles.api';
import { useUpdateArticleStep } from '../hooks/useArticles';
import { tokens } from '../theme/theme';

const STEPS_CONFIG = [
    {
        step: 1,
        title: 'Sample Received',
        type: 'manual',
        doneKey: 'step1SampleReceived',
        atKey: 'step1SampleReceivedAt',
        payloadKey: 'step1SampleReceived',
        pendingLabel: 'Sample not received yet',
    },
    {
        step: 2,
        title: 'Web Shoot Received',
        type: 'qa_auto',
        doneKey: 'step2WebShootReceived',
        atKey: 'step2WebShootReceivedAt',
        pendingLabel: 'Waiting for Web Shoot QA approval',
    },
    {
        step: 3,
        title: 'AI Shoot Received',
        type: 'qa_auto',
        doneKey: 'step3AiShootReceived',
        atKey: 'step3AiShootReceivedAt',
        pendingLabel: 'Waiting for AI Shoot QA approval',
    },
    {
        step: 4,
        title: 'Sample Returned',
        type: 'manual',
        doneKey: 'step4SampleReturned',
        atKey: 'step4SampleReturnedAt',
        payloadKey: 'step4SampleReturned',
        pendingLabel: 'Sample not returned yet',
    },
    {
        step: 5,
        title: 'Production Received',
        type: 'manual',
        doneKey: 'step5ProductionReceived',
        atKey: 'step5ProductionReceivedAt',
        payloadKey: 'step5ProductionReceived',
        pendingLabel: 'Production not received yet',
    },
    {
        step: 6,
        title: 'Live on Shopify',
        type: 'manual',
        doneKey: 'step6LiveOnShopify',
        atKey: 'step6LiveOnShopifyAt',
        payloadKey: 'step6LiveOnShopify',
        pendingLabel: 'Not live on Shopify yet',
    },
];

const WORK_ORDER_CATEGORY_LABEL = {
    web_shoot: 'Web Shoot',
    social_media: 'Social Media',
};

function extractArticleDetail(data, fallback) {
    return data?.article || data?.data || data || fallback || null;
}

// A work order can carry items for several articles at once, and QA
// approval happens per item — the WorkOrder's own qaStatus field is never
// updated once items exist, so it can't be trusted. This derives each work
// order's real status (and real completion date) from this article's own
// items within it instead.
function deriveWorkOrders(article) {
    const items = [
        ...(Array.isArray(article?.shootWorkOrderItems) ? article.shootWorkOrderItems : []),
        ...(Array.isArray(article?.socialWorkOrderItems) ? article.socialWorkOrderItems : []),
    ];

    const byWorkOrder = new Map();
    for (const item of items) {
        const wo = item.workOrder;
        if (!wo) continue;
        if (!byWorkOrder.has(wo.id)) byWorkOrder.set(wo.id, { ...wo, items: [] });
        byWorkOrder.get(wo.id).items.push(item);
    }

    return Array.from(byWorkOrder.values())
        .map((wo) => {
            const statuses = wo.items.map((i) => i.qaStatus || 'pending');
            const qaStatus = statuses.some((s) => s === 'rejected')
                ? 'rejected'
                : statuses.every((s) => s === 'approved')
                    ? 'approved'
                    : 'pending';
            const approvedTimes = wo.items
                .filter((i) => i.qaStatus === 'approved' && i.qaApprovedAt)
                .map((i) => new Date(i.qaApprovedAt).getTime());
            const qaApprovedAt = approvedTimes.length ? new Date(Math.max(...approvedTimes)).toISOString() : null;
            return {
                id: wo.id,
                workOrderCode: wo.workOrderCode,
                category: wo.category,
                createdAt: wo.createdAt,
                agency: wo.agency,
                qaStatus,
                qaApprovedAt,
            };
        })
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

// Full date + time, never an abbreviated day/time — see design-system.md's
// non-negotiable rule #1.
function formatDateTime(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `${date} · ${time}`;
}

// The single next-actionable step: the first not-yet-done *manual* step.
// Only this step ever gets a "Mark Done" button — one primary action per
// row, per design-system.md rule #2.
function getNextActionablePayloadKey(article) {
    const next = STEPS_CONFIG.find((s) => s.type === 'manual' && !article[s.doneKey]);
    if (!next) return null;
    // Live on Shopify is blocked server-side until both shoot steps are
    // received — don't offer a button here that would just fail; the real
    // next step is "wait for QA to approve the shoot items" elsewhere.
    if (next.payloadKey === 'step6LiveOnShopify' && !(article.step2WebShootReceived && article.step3AiShootReceived)) {
        return null;
    }
    return next.payloadKey;
}

export default function ArticleDetailDrawer({ articleId, fallbackArticle = null, onClose }) {
    const [activeStepKey, setActiveStepKey] = useState(null);
    const [actionError, setActionError] = useState('');

    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['article-detail', articleId],
        queryFn: () => articlesApi.getById(articleId),
        enabled: Boolean(articleId),
    });

    const updateStepMutation = useUpdateArticleStep();

    const article = extractArticleDetail(data, fallbackArticle);
    const workOrders = article ? deriveWorkOrders(article) : [];

    useEffect(() => {
        setActionError('');
        setActiveStepKey(null);
    }, [articleId]);

    const handleMarkDone = async (stepItem) => {
        if (!article?.id || stepItem.type !== 'manual' || !stepItem.payloadKey) return;
        setActionError('');
        setActiveStepKey(stepItem.payloadKey);
        try {
            await updateStepMutation.mutateAsync({
                id: article.id,
                payload: { [stepItem.payloadKey]: true },
            });
        } catch (err) {
            setActionError(err?.response?.data?.message || err?.message || 'Failed to update step.');
        } finally {
            setActiveStepKey(null);
        }
    };

    const completedCount = STEPS_CONFIG.filter((s) => Boolean(article?.[s.doneKey])).length;
    const overallStatus = article?.overallStatus || 'not_started';
    const nextActionablePayloadKey = article ? getNextActionablePayloadKey(article) : null;

    return (
        <Dialog
            open={Boolean(articleId)}
            onClose={onClose}
            fullWidth
            maxWidth="sm"
            slotProps={{
                paper: {
                    sx: {
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                        maxHeight: '85vh',
                    },
                },
            }}
        >
            <Box
                sx={{
                    backgroundImage: tokens.gradient,
                    color: '#fff',
                    px: 3.5,
                    py: 3,
                    position: 'relative',
                    flexShrink: 0,
                }}
            >
                <IconButton
                    onClick={onClose}
                    size="small"
                    sx={{ position: 'absolute', top: 18, right: 18, color: '#fff', bgcolor: 'rgba(255,255,255,.16)', '&:hover': { bgcolor: 'rgba(255,255,255,.28)' } }}
                >
                    <CloseIcon fontSize="small" />
                </IconButton>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                    {article?.skuCode || 'Article Detail'}
                </Typography>
                <Typography variant="body2" sx={{ opacity: 0.85, mb: 1.5 }}>
                    {article?.name || '-'}
                </Typography>
                {article && (
                    <Box
                        sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 1,
                            bgcolor: 'rgba(255,255,255,.16)',
                            borderRadius: '9px',
                            px: 1.5,
                            py: 0.75,
                            fontSize: 13,
                            fontWeight: 600,
                        }}
                    >
                        {article.vendor || 'No vendor'} · {completedCount}/6 steps
                    </Box>
                )}
            </Box>

            <Box sx={{ p: 3, overflowY: 'auto', flex: 1 }}>
                {isLoading && !article ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                        <CircularProgress size={28} />
                    </Box>
                ) : isError && !article ? (
                    <Alert severity="error">
                        {error?.response?.data?.message || error?.message || 'Failed to load article details.'}
                    </Alert>
                ) : !article ? (
                    <Typography variant="body2" color="text.secondary">
                        No article selected.
                    </Typography>
                ) : (
                    <Stack spacing={2.5}>
                        {actionError && (
                            <Alert severity="error" onClose={() => setActionError('')}>
                                {actionError}
                            </Alert>
                        )}

                        <Box>
                            <Typography
                                sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'text.secondary', mb: 1.25 }}
                            >
                                6-Step Lifecycle Pipeline
                            </Typography>

                            <Stack spacing={1}>
                                {STEPS_CONFIG.map((item) => {
                                    const isDone = Boolean(article[item.doneKey]);
                                    const timestamp = formatDateTime(article[item.atKey]);
                                    const isManual = item.type === 'manual';
                                    const isNextActionable = item.payloadKey === nextActionablePayloadKey;
                                    const isThisRowSaving =
                                        updateStepMutation.isPending && activeStepKey === item.payloadKey;

                                    return (
                                        <Box
                                            key={item.step}
                                            sx={{
                                                p: 1.5,
                                                borderRadius: '10px',
                                                bgcolor: isNextActionable ? tokens.coralTint : 'background.default',
                                                border: '1px solid',
                                                borderColor: isNextActionable ? tokens.coral : 'divider',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                gap: 1.5,
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25, minWidth: 0 }}>
                                                {isDone ? (
                                                    <CheckCircleIcon sx={{ color: tokens.mint, fontSize: 20, mt: 0.3 }} />
                                                ) : (
                                                    <RadioButtonUncheckedIcon color="disabled" fontSize="small" sx={{ mt: 0.3 }} />
                                                )}
                                                <Box sx={{ minWidth: 0 }}>
                                                    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                                            Step {item.step} — {item.title}
                                                        </Typography>
                                                        <Chip
                                                            size="small"
                                                            label={isManual ? 'Manual' : 'QA Auto'}
                                                            variant="outlined"
                                                            sx={{ height: 20, fontSize: '0.7rem' }}
                                                        />
                                                    </Stack>
                                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                                        {isDone
                                                            ? `Completed · ${timestamp}`
                                                            : item.payloadKey === 'step6LiveOnShopify' && !(article.step2WebShootReceived && article.step3AiShootReceived)
                                                                ? 'Blocked: waiting on Web Shoot & AI Shoot QA approval'
                                                                : item.pendingLabel}
                                                    </Typography>
                                                </Box>
                                            </Box>

                                            <Box sx={{ flexShrink: 0 }}>
                                                {isDone ? (
                                                    <Chip size="small" sx={{ bgcolor: tokens.mint, color: '#fff', fontWeight: 700 }} label="Done" />
                                                ) : isNextActionable ? (
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        disabled={updateStepMutation.isPending}
                                                        onClick={() => handleMarkDone(item)}
                                                    >
                                                        {isThisRowSaving ? 'Saving...' : 'Mark Done'}
                                                    </Button>
                                                ) : isManual ? null : (
                                                    <Chip size="small" variant="outlined" label="QA Auto" />
                                                )}
                                            </Box>
                                        </Box>
                                    );
                                })}
                            </Stack>
                        </Box>

                        <Box>
                            <Typography
                                sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}
                            >
                                Linked Work Orders ({workOrders.length})
                            </Typography>
                            {workOrders.length === 0 ? (
                                <Box sx={{ p: 2, borderRadius: '10px', border: '1px solid', borderColor: 'divider', textAlign: 'center' }}>
                                    <Typography variant="body2" color="text.secondary">
                                        No work orders linked to this article.
                                    </Typography>
                                </Box>
                            ) : (
                                <Box sx={{ borderRadius: '10px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
                                  <TableContainer sx={{ overflowX: 'auto' }}>
                                    <Table size="small">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Work Order #</TableCell>
                                                <TableCell>Category</TableCell>
                                                <TableCell>Agency</TableCell>
                                                <TableCell>Assigned</TableCell>
                                                <TableCell>Completed</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {workOrders.map((wo) => {
                                                const qaStatus = wo.qaStatus || wo.qa_status || 'pending';
                                                const completedLabel =
                                                    qaStatus === 'approved' && wo.qaApprovedAt
                                                        ? formatDateTime(wo.qaApprovedAt)
                                                        : qaStatus === 'rejected'
                                                            ? 'Rejected'
                                                            : 'Pending';
                                                return (
                                                    <TableRow key={wo.id}>
                                                        <TableCell sx={{ fontWeight: 700 }}>{wo.workOrderCode || '-'}</TableCell>
                                                        <TableCell>{WORK_ORDER_CATEGORY_LABEL[wo.category] || wo.category || '-'}</TableCell>
                                                        <TableCell>{wo.agency?.name || wo.agencyName || '-'}</TableCell>
                                                        <TableCell>{formatDateTime(wo.createdAt) || '-'}</TableCell>
                                                        <TableCell>{completedLabel}</TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                  </TableContainer>
                                </Box>
                            )}
                        </Box>
                    </Stack>
                )}
            </Box>
        </Dialog>
    );
}
