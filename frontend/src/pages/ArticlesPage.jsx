import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    InputAdornment,
    Paper,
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
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { keyframes } from '@mui/material/styles';
import ArticleDetailDrawer from '../components/ArticleDetailDrawer';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useArticles, useCreateArticle } from '../hooks/useArticles';
import { tokens } from '../theme/theme';

const FILTER_TABS = [
    { key: 'all', label: 'All' },
    { key: 'live_on_website', label: 'Live on website' },
    { key: 'web_shoot_in_progress', label: 'Web shoot in progress' },
    { key: 'sample_received', label: 'Sample Received' },
];

const INITIAL_FORM = {
    skuCode: '',
    name: '',
};

const ARTICLE_STEPS = [
    {
        key: 'step1SampleReceived',
        label: 'Sample Received',
        dateKeys: ['step1SampleReceivedAt', 'sampleReceivedAt', 'step1Date'],
    },
    {
        key: 'step2WebShootReceived',
        label: 'Web Shoot',
        dateKeys: ['step2WebShootReceivedAt', 'webShootReceivedAt', 'step2Date'],
    },
    {
        key: 'step3AiShootReceived',
        label: 'AI Shoot',
        dateKeys: ['step3AiShootReceivedAt', 'aiShootReceivedAt', 'step3Date'],
    },
    {
        key: 'step4SampleReturned',
        label: 'Sample Returned',
        dateKeys: ['step4SampleReturnedAt', 'sampleReturnedAt', 'step4Date'],
    },
    {
        key: 'step5ProductionReceived',
        label: 'Production Received',
        dateKeys: ['step5ProductionReceivedAt', 'productionReceivedAt', 'step5Date'],
    },
    {
        key: 'step6LiveOnShopify',
        label: 'Live on Website',
        dateKeys: ['step6LiveOnShopifyAt', 'liveOnShopifyAt', 'step6Date'],
    },
];

const MANUAL_STEP_KEYS = [
    'step1SampleReceived',
    'step4SampleReturned',
    'step5ProductionReceived',
    'step6LiveOnShopify',
];

const ping = keyframes`
  0% { transform: scale(.6); opacity: .9; }
  100% { transform: scale(1.8); opacity: 0; }
`;

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: .15; }
`;

function formatStepDate(article, dateKeys = []) {
    for (const k of dateKeys) {
        const val = article?.[k];
        if (!val) continue;
        const d = new Date(val);
        if (!Number.isNaN(d.getTime())) {
            return d.toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
            });
        }
        return String(val);
    }
    return null;
}

function getStepDetails(article) {
    return ARTICLE_STEPS.map((st, idx) => {
        const done = Boolean(article[st.key]);
        const prevDone = idx === 0 ? true : Boolean(article[ARTICLE_STEPS[idx - 1].key]);
        const inProgress = !done && prevDone;
        const statusLabel = done ? 'Completed' : inProgress ? 'In progress' : 'Pending';
        const date = formatStepDate(article, st.dateKeys);

        return {
            key: st.key,
            label: st.label,
            done,
            inProgress,
            statusLabel,
            date,
        };
    });
}

function matchesFilter(article, filterKey) {
    if (filterKey === 'all') return true;

    const isLive =
        Boolean(article.step6LiveOnShopify) ||
        String(article.overallStatus || '').toLowerCase() === 'done';

    const isWebShootInProgress =
        !article.step2WebShootReceived &&
        Boolean(article.step1SampleReceived) &&
        !isLive;

    const isSampleReceived = Boolean(article.step1SampleReceived);

    if (filterKey === 'live_on_website') return isLive;
    if (filterKey === 'web_shoot_in_progress') return isWebShootInProgress;
    if (filterKey === 'sample_received') return isSampleReceived;

    return true;
}

function hasNextActionableStep(article) {
    return MANUAL_STEP_KEYS.some((key) => !article[key]);
}

function NeedsAction({ article }) {
    if (article.overallStatus === 'done' || !hasNextActionableStep(article)) return null;
    return (
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.7, mb: 0.4 }}>
            <Box
                sx={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    bgcolor: tokens.ink,
                    position: 'relative',
                    flexShrink: 0,
                    animation: `${blink} 1.2s ease-in-out infinite`,
                    '&::after': {
                        content: '""',
                        position: 'absolute',
                        inset: -3,
                        borderRadius: '50%',
                        border: `1px solid ${tokens.ink}`,
                        animation: `${ping} 1.8s cubic-bezier(.2,.7,.2,1) infinite`,
                    },
                }}
            />
            <Typography
                sx={{
                    fontSize: 10,
                    fontWeight: 600,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: tokens.inkSoft,
                }}
            >
                Needs action
            </Typography>
        </Box>
    );
}

export default function ArticlesPage() {
    const [search, setSearch] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);
    const [selectedArticleId, setSelectedArticleId] = useState(null);

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        return p;
    }, [search]);

    const { articles, isLoading, isError, error } = useArticles(queryParams);
    const createMutation = useCreateArticle();

    const filteredArticles = useMemo(() => {
        const q = search.trim().toLowerCase();
        const list = articles.filter((a) => {
            if (!matchesFilter(a, activeFilter)) return false;
            if (!q) return true;
            const sku = String(a.skuCode || '').toLowerCase();
            const name = String(a.name || '').toLowerCase();
            return sku.includes(q) || name.includes(q);
        });

        return [...list].sort(
            (a, b) => (a.overallStatus === 'done' ? 1 : 0) - (b.overallStatus === 'done' ? 1 : 0)
        );
    }, [articles, activeFilter, search]);

    const paginatedArticles = useMemo(() => {
        const start = page * rowsPerPage;
        return filteredArticles.slice(start, start + rowsPerPage);
    }, [filteredArticles, page, rowsPerPage]);

    const handleReset = () => {
        setSearch('');
        setActiveFilter('all');
        setPage(0);
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        const payload = { skuCode: form.skuCode.trim() };
        if (form.name.trim()) payload.name = form.name.trim();

        await createMutation.mutateAsync(payload);
        setForm(INITIAL_FORM);
        setOpenCreate(false);
    };

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Articles"
                subtitle="Track article milestones, step dates, and linked work orders."
                action={
                    <Button
                        variant="contained"
                        startIcon={<AddIcon fontSize="small" />}
                        onClick={() => setOpenCreate(true)}
                        sx={{
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            borderRadius: '8px',
                            px: 2.2,
                            py: 0.95,
                            fontSize: 13,
                            fontWeight: 500,
                            boxShadow: 'none',
                            '&:hover': {
                                bgcolor: tokens.accentHover,
                                boxShadow: 'none',
                            },
                        }}
                    >
                        New Article
                    </Button>
                }
            />

            {isError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {error?.message || 'Failed to load articles.'}
                </Alert>
            )}

            {/* Filter Tabs + Search Row */}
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
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {FILTER_TABS.map((tab) => {
                        const isSelected = activeFilter === tab.key;
                        return (
                            <Button
                                key={tab.key}
                                size="small"
                                onClick={() => {
                                    setActiveFilter(tab.key);
                                    setPage(0);
                                }}
                                sx={{
                                    borderRadius: '8px',
                                    px: 1.5,
                                    py: 0.7,
                                    fontSize: 12.5,
                                    fontWeight: isSelected ? 600 : 500,
                                    bgcolor: isSelected ? tokens.accent : tokens.surfaceMuted,
                                    color: isSelected ? '#FAFAFA' : tokens.inkSoft,
                                    border: `1px solid ${isSelected ? tokens.accent : tokens.line}`,
                                    '&:hover': {
                                        bgcolor: isSelected ? tokens.accentHover : tokens.surface,
                                        color: isSelected ? '#FAFAFA' : tokens.ink,
                                    },
                                }}
                            >
                                {tab.label}
                            </Button>
                        );
                    })}
                </Stack>

                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(0);
                        }}
                        placeholder="Search SKU or name..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            minWidth: { xs: '100%', sm: 240 },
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
                    {(activeFilter !== 'all' || search) && (
                        <Tooltip title="Reset filters">
                            <IconButton
                                size="small"
                                onClick={handleReset}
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

            {/* Symmetrical 4-Column Table: Article | Current Status | # Orders | View */}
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
                    <Table sx={{ minWidth: 760, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell
                                    sx={{
                                        width: '25%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                    }}
                                >
                                    Article
                                </TableCell>
                                <TableCell
                                    sx={{
                                        width: '47%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                    }}
                                >
                                    Current Status
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '14%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                    }}
                                >
                                    # Orders
                                </TableCell>
                                <TableCell
                                    align="right"
                                    sx={{
                                        width: '14%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                    }}
                                >
                                    View
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={4} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading articles...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedArticles.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No articles match the current filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedArticles.map((row) => {
                                    const steps = getStepDetails(row);
                                    const orderCount = row._count?.workOrders ?? 0;

                                    return (
                                        <TableRow
                                            key={row.id}
                                            hover
                                            sx={{
                                                '&:hover': { bgcolor: tokens.bg },
                                                '& td': {
                                                    borderBottom: `1px solid ${tokens.line}`,
                                                    verticalAlign: 'middle',
                                                    py: 1.5,
                                                },
                                            }}
                                        >
                                            {/* Column 1: Article */}
                                            <TableCell>
                                                <NeedsAction article={row} />
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 13.5,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {row.skuCode}
                                                </Typography>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 12.5,
                                                        color: tokens.inkSoft,
                                                        mt: 0.2,
                                                    }}
                                                >
                                                    {row.name || '—'}
                                                </Typography>
                                            </TableCell>

                                            {/* Column 2: Current Status (Every step detail + date) */}
                                            <TableCell>
                                                <Stack spacing={0.55}>
                                                    {steps.map((st) => (
                                                        <Box
                                                            key={st.key}
                                                            sx={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                gap: 1.5,
                                                                px: 1,
                                                                py: 0.4,
                                                                borderRadius: '6px',
                                                                bgcolor: st.done || st.inProgress ? tokens.surfaceMuted : 'transparent',
                                                                border: `1px solid ${st.done || st.inProgress ? tokens.line : 'transparent'}`,
                                                            }}
                                                        >
                                                            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                                                                <Box
                                                                    sx={{
                                                                        width: 7,
                                                                        height: 7,
                                                                        borderRadius: '50%',
                                                                        flexShrink: 0,
                                                                        bgcolor: st.done
                                                                            ? tokens.accent
                                                                            : st.inProgress
                                                                                ? tokens.inkSoft
                                                                                : '#BDBDBD',
                                                                    }}
                                                                />
                                                                <Typography
                                                                    noWrap
                                                                    sx={{
                                                                        fontSize: 12,
                                                                        fontWeight: st.done || st.inProgress ? 600 : 400,
                                                                        color: st.done || st.inProgress ? tokens.ink : tokens.inkSoft,
                                                                    }}
                                                                >
                                                                    {st.label}
                                                                </Typography>
                                                                <Typography sx={{ fontSize: 11, color: tokens.inkSoft }}>
                                                                    · {st.statusLabel}
                                                                </Typography>
                                                            </Stack>

                                                            <Typography
                                                                sx={{
                                                                    fontSize: 11,
                                                                    color: st.date ? tokens.ink : tokens.inkSoft,
                                                                    fontVariantNumeric: 'tabular-nums',
                                                                    flexShrink: 0,
                                                                }}
                                                            >
                                                                {st.date || '—'}
                                                            </Typography>
                                                        </Box>
                                                    ))}
                                                </Stack>
                                            </TableCell>

                                            {/* Column 3: # Orders */}
                                            <TableCell align="center">
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: 'inline-block',
                                                        px: 1.25,
                                                        py: 0.35,
                                                        borderRadius: '6px',
                                                        bgcolor: tokens.surfaceMuted,
                                                        border: `1px solid ${tokens.line}`,
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {orderCount}
                                                </Box>
                                            </TableCell>

                                            {/* Column 4: View */}
                                            <TableCell align="right">
                                                <Button
                                                    size="small"
                                                    variant="outlined"
                                                    startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                                                    onClick={() => setSelectedArticleId(row.id)}
                                                    sx={{
                                                        borderColor: tokens.line,
                                                        color: tokens.ink,
                                                        bgcolor: tokens.paper,
                                                        borderRadius: '8px',
                                                        px: 1.35,
                                                        py: 0.55,
                                                        fontSize: 12,
                                                        fontWeight: 500,
                                                        '&:hover': {
                                                            bgcolor: tokens.accent,
                                                            borderColor: tokens.accent,
                                                            color: '#FAFAFA',
                                                        },
                                                    }}
                                                >
                                                    View
                                                </Button>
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
                    count={filteredArticles.length}
                    page={page}
                    onPageChange={(_, nextPage) => setPage(nextPage)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    rowsPerPageOptions={[10, 20, 50]}
                    sx={{
                        borderTop: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        color: tokens.inkSoft,
                        fontSize: 12.5,
                    }}
                />
            </Paper>

            {/* Create Article Modal */}
            <Dialog
                open={openCreate}
                onClose={() => setOpenCreate(false)}
                fullWidth
                maxWidth="xs"
                PaperProps={{
                    elevation: 0,
                    sx: {
                        bgcolor: tokens.paper,
                        border: `1px solid ${tokens.line}`,
                        borderRadius: '12px',
                    },
                }}
            >
                <Box component="form" onSubmit={handleCreateSubmit}>
                    <DialogTitle
                        sx={{
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 24,
                            fontWeight: 700,
                            color: tokens.ink,
                        }}
                    >
                        Create Article
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {createMutation.isError && (
                            <Alert severity="error">
                                {createMutation.error?.message || 'Could not create article.'}
                            </Alert>
                        )}
                        <TextField
                            label="SKU Code"
                            size="small"
                            required
                            value={form.skuCode}
                            onChange={(e) => setForm((f) => ({ ...f, skuCode: e.target.value }))}
                        />
                        <TextField
                            label="Name"
                            size="small"
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2 }}>
                        <Button
                            onClick={() => setOpenCreate(false)}
                            disabled={createMutation.isPending}
                            sx={{ color: tokens.inkSoft }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={createMutation.isPending}
                            sx={{
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                '&:hover': { bgcolor: tokens.accentHover },
                            }}
                        >
                            {createMutation.isPending ? 'Saving...' : 'Create'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            <ArticleDetailDrawer
                articleId={selectedArticleId}
                fallbackArticle={articles.find((a) => a.id === selectedArticleId) || null}
                onClose={() => setSelectedArticleId(null)}
            />
        </Box>
    );
}
