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

function extractWorkOrders(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.workOrders)) return data.workOrders;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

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

function getShootTypeLabel(wo) {
    const raw = String(
        wo?.shootType ||
            wo?.type ||
            wo?.category ||
            wo?.contentType?.key ||
            wo?.contentType?.slug ||
            wo?.contentType?.label ||
            wo?.contentTypeName ||
            ''
    ).toLowerCase();

    if (raw.includes('ai')) return 'AI Shoot';
    if (raw.includes('web')) return 'Web Shoot';
    return (
        wo?.contentType?.label ||
        wo?.contentTypeName ||
        wo?.shootType ||
        wo?.type ||
        'Work Order'
    );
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

    const linkedWorkOrders = Array.isArray(embeddedWorkOrders)
        ? embeddedWorkOrders
        : extractWorkOrders(workOrdersQuery.data);

    const isLoading =
        detailQuery.isLoading || (workOrdersQuery.isLoading && !Array.isArray(embeddedWorkOrders));
    const isError = detailQuery.isError || workOrdersQuery.isError;
    const error = detailQuery.error || workOrdersQuery.error;

    const currentArticle = article || fallbackArticle;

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
                        {/* Steps Status Overview */}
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

                        {/* Bottom: Assigned Work Orders Detail */}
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
                                Assigned Work Orders ({linkedWorkOrders.length})
                            </Typography>

                            {linkedWorkOrders.length === 0 ? (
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
                                        No work orders assigned to this article.
                                    </Typography>
                                </Paper>
                            ) : (
                                <Stack spacing={1}>
                                    {linkedWorkOrders.map((wo) => {
                                        const woNumber =
                                            wo.workOrderNumber || wo.orderNumber || wo.code || `WO-${wo.id}`;
                                        const shootType = getShootTypeLabel(wo);
                                        const assignedDate = formatDateTime(
                                            wo.assignedAt || wo.createdAt || wo.updatedAt
                                        );

                                        return (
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
                                                        {woNumber}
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
                                                        Assigned: {assignedDate}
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
                                                        {shootType}
                                                    </Typography>
                                                    <Typography
                                                        noWrap
                                                        sx={{
                                                            fontSize: 11,
                                                            color: tokens.inkSoft,
                                                            mt: 0.2,
                                                        }}
                                                    >
                                                        {wo.agency?.name || wo.agencyName || '—'}
                                                    </Typography>
                                                </Box>
                                            </Paper>
                                        );
                                    })}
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
