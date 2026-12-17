import { useMemo } from 'react';
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useArticles } from '../hooks/useArticles';
import { tokens } from '../theme/theme';

const SOFT_DARK = '#232629';
const SOFT_DARK_HOVER = '#34383D';

const STEPS_META = [
    { key: 'step1SampleReceived', label: 'Sample Received', dateKeys: ['step1SampleReceivedAt', 'sampleReceivedAt'] },
    { key: 'step2WebShootReceived', label: 'Web Shoot', dateKeys: ['step2WebShootReceivedAt', 'webShootReceivedAt'] },
    { key: 'step3AiShootReceived', label: 'AI Shoot', dateKeys: ['step3AiShootReceivedAt', 'aiShootReceivedAt'] },
    { key: 'step4SampleReturned', label: 'Sample Returned', dateKeys: ['step4SampleReturnedAt', 'sampleReturnedAt'] },
    { key: 'step5ProductionReceived', label: 'Production Received', dateKeys: ['step5ProductionReceivedAt', 'productionReceivedAt'] },
    { key: 'step6LiveOnShopify', label: 'Live on Website', dateKeys: ['step6LiveOnShopifyAt', 'liveOnShopifyAt'] },
];

function formatDate(article, keys = []) {
    for (const k of keys) {
        const v = article?.[k];
        if (!v) continue;
        const d = new Date(v);
        if (!Number.isNaN(d.getTime())) {
            return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        }
        return String(v);
    }
    return '—';
}

export default function ArticleDetailDrawer({ articleId, fallbackArticle = null, onClose }) {
    const { articles = [] } = useArticles();
    const open = Boolean(articleId);

    const article = useMemo(() => {
        if (!articleId) return null;
        return articles.find((a) => a.id === articleId) || fallbackArticle;
    }, [articles, articleId, fallbackArticle]);

    const orderCount =
        article?._count?.workOrders ??
        (Array.isArray(article?.workOrders) ? article.workOrders.length : 0);

    const statusText = article?.step6LiveOnShopify
        ? 'Live on Website'
        : article?.overallStatus === 'done'
          ? 'Completed'
          : article?.overallStatus === 'pending'
            ? 'In Progress'
            : 'Not Started';

    return (
        <Dialog
            open={open}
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
            {/* Header */}
            <DialogTitle
                sx={{
                    px: 3,
                    py: 2,
                    borderBottom: `1px solid ${tokens.line}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                }}
            >
                <Box sx={{ minWidth: 0 }}>
                    <Typography
                        noWrap
                        sx={{
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 28,
                            fontWeight: 700,
                            lineHeight: 1.15,
                            color: SOFT_DARK,
                        }}
                    >
                        {article?.skuCode || 'Article'}
                    </Typography>
                    <Typography noWrap sx={{ fontSize: 13, color: tokens.inkSoft, mt: 0.25 }}>
                        {article?.name || 'Article lifecycle breakdown'}
                    </Typography>
                </Box>

                <IconButton
                    size="small"
                    onClick={onClose}
                    sx={{
                        color: tokens.inkSoft,
                        borderRadius: '8px',
                        '&:hover': { bgcolor: tokens.surfaceMuted, color: SOFT_DARK },
                    }}
                >
                    <CloseIcon fontSize="small" />
                </IconButton>
            </DialogTitle>

            {/* Content */}
            <DialogContent sx={{ px: 3, py: 2.5 }}>
                {/* Symmetrical 2x2 Summary Grid */}
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                        gap: 1.25,
                        mb: 2.5,
                    }}
                >
                    <Box
                        sx={{
                            p: 1.5,
                            borderRadius: '8px',
                            bgcolor: tokens.bg,
                            border: `1px solid ${tokens.line}`,
                        }}
                    >
                        <Typography sx={{ fontSize: 11, color: tokens.inkSoft }}>SKU Code</Typography>
                        <Typography
                            sx={{
                                fontSize: 13.5,
                                fontWeight: 600,
                                color: SOFT_DARK,
                                mt: 0.25,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {article?.skuCode || '—'}
                        </Typography>
                    </Box>

                    <Box
                        sx={{
                            p: 1.5,
                            borderRadius: '8px',
                            bgcolor: tokens.bg,
                            border: `1px solid ${tokens.line}`,
                        }}
                    >
                        <Typography sx={{ fontSize: 11, color: tokens.inkSoft }}>Article Name</Typography>
                        <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: SOFT_DARK, mt: 0.25 }}>
                            {article?.name || '—'}
                        </Typography>
                    </Box>

                    <Box
                        sx={{
                            p: 1.5,
                            borderRadius: '8px',
                            bgcolor: tokens.bg,
                            border: `1px solid ${tokens.line}`,
                        }}
                    >
                        <Typography sx={{ fontSize: 11, color: tokens.inkSoft }}>Current Stage</Typography>
                        <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: SOFT_DARK, mt: 0.25 }}>
                            {statusText}
                        </Typography>
                    </Box>

                    <Box
                        sx={{
                            p: 1.5,
                            borderRadius: '8px',
                            bgcolor: tokens.bg,
                            border: `1px solid ${tokens.line}`,
                        }}
                    >
                        <Typography sx={{ fontSize: 11, color: tokens.inkSoft }}>Linked Work Orders</Typography>
                        <Typography
                            sx={{
                                fontSize: 13.5,
                                fontWeight: 600,
                                color: SOFT_DARK,
                                mt: 0.25,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {orderCount}
                        </Typography>
                    </Box>
                </Box>

                {/* Step-by-Step Rows */}
                <Typography sx={{ fontSize: 12, fontWeight: 600, color: SOFT_DARK, mb: 1 }}>
                    Steps & Dates
                </Typography>

                <Box sx={{ border: `1px solid ${tokens.line}`, borderRadius: '8px', overflow: 'hidden' }}>
                    {STEPS_META.map((step, idx) => {
                        const done = Boolean(article?.[step.key]);
                        const prevDone = idx === 0 ? true : Boolean(article?.[STEPS_META[idx - 1].key]);
                        const inProgress = !done && prevDone;
                        const dateLabel = formatDate(article, step.dateKeys);
                        const isLast = idx === STEPS_META.length - 1;

                        return (
                            <Box
                                key={step.key}
                                sx={{
                                    px: 2,
                                    py: 1.15,
                                    bgcolor: done || inProgress ? tokens.surfaceMuted : tokens.paper,
                                    borderBottom: isLast ? 'none' : `1px solid ${tokens.line}`,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 2,
                                }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                                    <Box
                                        sx={{
                                            width: 7,
                                            height: 7,
                                            borderRadius: '50%',
                                            flexShrink: 0,
                                            bgcolor: done ? SOFT_DARK : inProgress ? '#7A7F85' : '#D0D4D9',
                                        }}
                                    />
                                    <Typography
                                        noWrap
                                        sx={{
                                            fontSize: 13,
                                            fontWeight: done || inProgress ? 600 : 400,
                                            color: done || inProgress ? SOFT_DARK : tokens.inkSoft,
                                        }}
                                    >
                                        {step.label}
                                    </Typography>
                                </Box>

                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                                    <Typography sx={{ fontSize: 11.5, color: tokens.inkSoft }}>
                                        {done ? 'Done' : inProgress ? 'In progress' : 'Pending'}
                                    </Typography>
                                    <Typography
                                        sx={{
                                            fontSize: 12,
                                            fontWeight: 500,
                                            color: dateLabel !== '—' ? SOFT_DARK : tokens.inkSoft,
                                            fontVariantNumeric: 'tabular-nums',
                                            minWidth: 82,
                                            textAlign: 'right',
                                        }}
                                    >
                                        {dateLabel}
                                    </Typography>
                                </Box>
                            </Box>
                        );
                    })}
                </Box>
            </DialogContent>

            {/* Footer */}
            <DialogActions
                sx={{
                    px: 3,
                    py: 1.5,
                    borderTop: `1px solid ${tokens.line}`,
                }}
            >
                <Button
                    onClick={onClose}
                    sx={{
                        bgcolor: SOFT_DARK,
                        color: '#FAFAFA',
                        borderRadius: '8px',
                        px: 2.25,
                        py: 0.75,
                        fontSize: 12.5,
                        fontWeight: 500,
                        '&:hover': { bgcolor: SOFT_DARK_HOVER },
                    }}
                >
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
}
