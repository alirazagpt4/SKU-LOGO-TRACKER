import { useEffect, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Divider,
    Drawer,
    IconButton,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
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

function extractArticleDetail(data, fallback) {
    return data?.article || data?.data || data || fallback || null;
}

function formatDateTime(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString();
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
    const workOrders = Array.isArray(article?.workOrders) ? article.workOrders : [];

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

    return (
        <Drawer
            anchor="right"
            open={Boolean(articleId)}
            onClose={onClose}
            PaperProps={{ sx: { width: { xs: '100%', sm: 520 }, p: 3 } }}
        >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                <Box>
                    <Typography variant="h6" fontWeight={700}>
                        {article?.skuCode || 'Article Detail'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {article?.name || '-'}
                    </Typography>
                </Box>
                <IconButton onClick={onClose} size="small">
                    <CloseIcon />
                </IconButton>
            </Box>

            <Divider sx={{ mb: 2.5 }} />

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
                    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                            <Box>
                                <Typography variant="caption" color="text.secondary">
                                    Vendor
                                </Typography>
                                <Typography variant="body1" fontWeight={600}>
                                    {article.vendor || '-'}
                                </Typography>
                            </Box>
                            <Stack direction="row" spacing={1} alignItems="center">
                                <Chip
                                    size="small"
                                    label={`${completedCount}/6 Steps`}
                                    variant="outlined"
                                />
                                <Chip
                                    size="small"
                                    label={overallStatus}
                                    color={
                                        overallStatus === 'done'
                                            ? 'primary'
                                            : overallStatus === 'pending'
                                                ? 'secondary'
                                                : 'default'
                                    }
                                    variant={overallStatus === 'done' ? 'filled' : 'outlined'}
                                />
                            </Stack>
                        </Box>

                        {article.updatedBy?.name && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                                Last updated by {article.updatedBy.name}
                                {article.updatedAt ? ` • ${formatDateTime(article.updatedAt)}` : ''}
                            </Typography>
                        )}
                    </Paper>

                    {actionError && (
                        <Alert severity="error" onClose={() => setActionError('')}>
                            {actionError}
                        </Alert>
                    )}

                    <Box>
                        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1.5 }}>
                            6-Step Lifecycle Pipeline
                        </Typography>

                        <Stack spacing={1.25}>
                            {STEPS_CONFIG.map((item) => {
                                const isDone = Boolean(article[item.doneKey]);
                                const timestamp = formatDateTime(article[item.atKey]);
                                const isManual = item.type === 'manual';
                                const isThisRowSaving =
                                    updateStepMutation.isPending && activeStepKey === item.payloadKey;

                                return (
                                    <Paper
                                        key={item.step}
                                        variant="outlined"
                                        sx={{
                                            p: 1.5,
                                            borderRadius: 2,
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 1.5,
                                        }}
                                    >
                                        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25, minWidth: 0 }}>
                                            {isDone ? (
                                                <CheckCircleIcon color="primary" fontSize="small" sx={{ mt: 0.3 }} />
                                            ) : (
                                                <RadioButtonUncheckedIcon
                                                    color="disabled"
                                                    fontSize="small"
                                                    sx={{ mt: 0.3 }}
                                                />
                                            )}
                                            <Box sx={{ minWidth: 0 }}>
                                                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                                                    <Typography variant="body2" fontWeight={600}>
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
                                                        ? `Completed${timestamp ? ` • ${timestamp}` : ''}`
                                                        : item.pendingLabel}
                                                </Typography>
                                            </Box>
                                        </Box>

                                        <Box sx={{ flexShrink: 0 }}>
                                            {isDone ? (
                                                <Chip size="small" color="primary" label="Done" />
                                            ) : isManual ? (
                                                <Button
                                                    size="small"
                                                    variant="contained"
                                                    disabled={updateStepMutation.isPending}
                                                    onClick={() => handleMarkDone(item)}
                                                >
                                                    {isThisRowSaving ? 'Saving...' : 'Mark Done'}
                                                </Button>
                                            ) : (
                                                <Chip size="small" variant="outlined" label="QA Auto" />
                                            )}
                                        </Box>
                                    </Paper>
                                );
                            })}
                        </Stack>
                    </Box>

                    <Box>
                        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1 }}>
                            Linked Work Orders ({article._count?.workOrders ?? workOrders.length})
                        </Typography>
                        {workOrders.length === 0 ? (
                            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, textAlign: 'center' }}>
                                <Typography variant="body2" color="text.secondary">
                                    No work orders linked to this article.
                                </Typography>
                            </Paper>
                        ) : (
                            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Category</TableCell>
                                            <TableCell>Agency</TableCell>
                                            <TableCell>QA Status</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {workOrders.map((wo) => (
                                            <TableRow key={wo.id}>
                                                <TableCell>{wo.category || '-'}</TableCell>
                                                <TableCell>{wo.agency?.name || wo.agencyName || '-'}</TableCell>
                                                <TableCell>{wo.qaStatus || wo.qa_status || 'pending'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </Paper>
                        )}
                    </Box>
                </Stack>
            )}
        </Drawer>
    );
}