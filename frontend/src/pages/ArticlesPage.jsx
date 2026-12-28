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
import CheckIcon from '@mui/icons-material/Check';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import ArticleDetailDrawer from '../components/ArticleDetailDrawer';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useArticles, useCreateArticle } from '../hooks/useArticles';
import { useSocialMediaTracker } from '../hooks/useSocialMediaTracker';
import { combineArticlesWithSocial } from '../utils/mergeArticleSocial';
import { tokens } from '../theme/theme';

const GREEN_BG = '#EAF6EE';
const GREEN_BORDER = '#2E7D32';
const GREEN_TEXT = '#1B5E20';

const ORANGE_BG = '#FFF4E5';
const ORANGE_BORDER = '#ED6C02';
const ORANGE_TEXT = '#B25000';

const INITIAL_FORM = { skuCode: '', name: '' };

const MANUAL_STEP_KEYS = [
    'step1SampleReceived',
    'step4SampleReturned',
    'step5ProductionReceived',
    'step6LiveOnShopify',
];

function hasShootWorkOrderActivity(article) {
    const items = Array.isArray(article?.shootWorkOrderItems)
        ? article.shootWorkOrderItems
        : [];
    return items.some((item) => {
        const status = String(item?.qaStatus || item?.workOrder?.status || '').toLowerCase();
        return Boolean(item?.workOrderId || item?.workOrder?.id) && status !== 'cancelled';
    });
}

function isShootWorkOrderDone(article) {
    if (article?.step2WebShootReceived || article?.step3AiShootReceived) return true;
    const items = Array.isArray(article?.shootWorkOrderItems)
        ? article.shootWorkOrderItems
        : [];
    if (items.length === 0) return false;
    return items.some((item) => {
        const status = String(item?.qaStatus || item?.workOrder?.status || '').toLowerCase();
        return status === 'approved' || status === 'done' || Boolean(item?.qaApprovedAt);
    });
}

const ARTICLE_STEPS = [
    {
        key: 'step1SampleReceived',
        label: 'Sample Received',
        width: 148,
        manual: true,
        requiresShootDone: false,
        dateKeys: ['step1SampleReceivedAt', 'sampleReceivedAt'],
        isDone: (a) => Boolean(a?.step1SampleReceived),
    },
    {
        key: 'step2ShootReceived',
        label: 'Web & AI Shoot',
        width: 164,
        manual: false,
        requiresShootDone: false,
        dateKeys: ['step2WebShootReceivedAt', 'step3AiShootReceivedAt'],
        isDone: (a) => isShootWorkOrderDone(a),
        isInProgress: (a) => !isShootWorkOrderDone(a) && hasShootWorkOrderActivity(a),
    },
    {
        key: 'step4SampleReturned',
        label: 'Sample Returned',
        width: 148,
        manual: true,
        requiresShootDone: true,
        dateKeys: ['step4SampleReturnedAt', 'sampleReturnedAt'],
        isDone: (a) => Boolean(a?.step4SampleReturned),
    },
    {
        key: 'step5ProductionReceived',
        label: 'Production Received',
        width: 158,
        manual: true,
        requiresShootDone: true,
        dateKeys: ['step5ProductionReceivedAt', 'productionReceivedAt'],
        isDone: (a) => Boolean(a?.step5ProductionReceived),
    },
    {
        key: 'step6LiveOnShopify',
        label: 'Live on Shopify',
        width: 148,
        manual: true,
        requiresShootDone: true,
        dateKeys: ['step6LiveOnShopifyAt', 'liveOnShopifyAt'],
        isDone: (a) => Boolean(a?.step6LiveOnShopify),
    },
];

const SOCIAL_DELIVERABLE_COLS = [
    { key: 'reel', label: 'Reel', width: 136, matchers: ['reel', 'reels'] },
    { key: 'story', label: 'Story', width: 136, matchers: ['story', 'stories'] },
    { key: 'post', label: 'Post', width: 136, matchers: ['post', 'posts', 'feed'] },
    { key: 'carousel', label: 'Carousel', width: 136, matchers: ['carousel', 'carousels'] },
];

function formatDateShort(rawDate) {
    if (!rawDate) return null;
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) return String(rawDate);
    return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function getStepDetails(article) {
    const shootDone = isShootWorkOrderDone(article);
    let foundManualCurrent = false;

    return ARTICLE_STEPS.map((st) => {
        const done = st.isDone(article);
        const rawDate = st.dateKeys.map((k) => article?.[k]).find(Boolean);
        const dateText = formatDateShort(rawDate);

        if (done) {
            return { ...st, variant: 'done', statusText: 'Done', dateText };
        }

        if (!st.manual) {
            const inProgress = typeof st.isInProgress === 'function' && st.isInProgress(article);
            if (inProgress || dateText) {
                return { ...st, variant: 'pending', statusText: 'In Progress', dateText };
            }
            return { ...st, variant: 'dash', statusText: '—', dateText: null };
        }

        if (st.requiresShootDone && !shootDone) {
            return { ...st, variant: 'dash', statusText: '—', dateText: null };
        }

        if (!foundManualCurrent) {
            foundManualCurrent = true;
            return { ...st, variant: 'pending', statusText: 'In Progress', dateText };
        }

        return { ...st, variant: 'dash', statusText: '—', dateText: null };
    });
}

function findSocialCell(socialTrackerRows = [], targetCol) {
    const candidates = [];

    for (const row of socialTrackerRows) {
        const cols = row?.columns || {};
        if (cols[targetCol.key]) {
            candidates.push(cols[targetCol.key]);
            continue;
        }
        for (const [k, cell] of Object.entries(cols)) {
            const lower = String(k).toLowerCase();
            if (targetCol.matchers.some((m) => lower.includes(m))) {
                candidates.push(cell);
                break;
            }
        }
    }

    const active = candidates.filter(
        (c) =>
            c &&
            (c.itemId ||
                c.postLink ||
                c.liveAt ||
                c.approvedAt ||
                c.submittedAt ||
                c.updatedAt ||
                (c.status && String(c.status).toLowerCase() !== 'pending'))
    );

    if (active.length === 0) {
        return { ...targetCol, variant: 'dash', statusText: '—', dateText: null };
    }

    const doneCell = active.find((c) => {
        const st = String(c.status || '').toLowerCase();
        return st === 'approved' || st === 'live';
    });

    const chosen = doneCell || active[0];
    const st = String(chosen.status || '').toLowerCase();
    const isDone = st === 'approved' || st === 'live';
    const rawDate = chosen.liveAt || chosen.approvedAt || chosen.updatedAt || chosen.submittedAt;

    return {
        ...targetCol,
        variant: isDone ? 'done' : 'pending',
        statusText: isDone
            ? st === 'live'
                ? 'Live'
                : 'Done'
            : st === 'rejected'
                ? 'Rejected'
                : st === 'needs_qa'
                    ? 'Needs QA'
                    : 'Pending',
        dateText: formatDateShort(rawDate),
    };
}

function hasNextManualStep(article) {
    return MANUAL_STEP_KEYS.some((key) => !article?.[key]);
}

function NeedsAction({ article }) {
    if (article?.overallStatus === 'done' || !hasNextManualStep(article)) return null;
    return (
        <Typography
            sx={{
                fontSize: 9.5,
                fontWeight: 600,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: tokens.inkSoft,
                mb: 0.25,
            }}
        >
            Needs action
        </Typography>
    );
}

function StatusCell({ variant, statusText, dateText }) {
    if (variant === 'dash') {
        return (
            <Box
                sx={{
                    minHeight: 46,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '8px',
                    bgcolor: tokens.bg,
                    border: `1px dashed ${tokens.line}`,
                }}
            >
                <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.inkSoft }}>
                    —
                </Typography>
            </Box>
        );
    }

    const isDone = variant === 'done';
    const bg = isDone ? GREEN_BG : ORANGE_BG;
    const border = isDone ? GREEN_BORDER : ORANGE_BORDER;
    const color = isDone ? GREEN_TEXT : ORANGE_TEXT;

    return (
        <Box
            sx={{
                minHeight: 46,
                py: 0.55,
                px: 0.75,
                borderRadius: '8px',
                bgcolor: bg,
                border: `1px solid ${border}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.25,
            }}
        >
            <Stack direction="row" spacing={0.5} alignItems="center">
                {isDone ? (
                    <CheckIcon sx={{ fontSize: 13, color }} />
                ) : (
                    <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: ORANGE_BORDER }} />
                )}
                <Typography noWrap sx={{ fontSize: 11, fontWeight: 600, color }}>
                    {statusText}
                </Typography>
            </Stack>
            {dateText && (
                <Typography noWrap sx={{ fontSize: 10, color, fontVariantNumeric: 'tabular-nums' }}>
                    {dateText}
                </Typography>
            )}
        </Box>
    );
}

const gridHeaderCellSx = {
    px: 1,
    py: 1.4,
    fontSize: 11.5,
    fontWeight: 600,
    color: tokens.ink,
    borderBottom: `1px solid ${tokens.lineStrong || tokens.line}`,
    borderRight: `1px solid ${tokens.line}`,
    whiteSpace: 'nowrap',
};

const gridBodyCellSx = {
    px: 0.75,
    py: 1.15,
    borderBottom: `1px solid ${tokens.line}`,
    borderRight: `1px solid ${tokens.line}`,
    verticalAlign: 'middle',
};

export default function ArticlesPage() {
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);
    const [selectedArticleId, setSelectedArticleId] = useState(null);

    const { articles = [], isLoading, isError, error } = useArticles();
    const {
        rows: socialRows = [],
        columns: socialColumns = [],
        isError: isSocialError,
        error: socialError,
    } = useSocialMediaTracker();
    const createMutation = useCreateArticle();

    const combinedArticles = useMemo(
        () => combineArticlesWithSocial(articles, socialRows),
        [articles, socialRows]
    );

    const filteredArticles = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return combinedArticles;
        return combinedArticles.filter(
            (a) =>
                String(a.skuCode || '').toLowerCase().includes(q) ||
                String(a.name || '').toLowerCase().includes(q)
        );
    }, [combinedArticles, search]);

    const paginatedArticles = useMemo(
        () => filteredArticles.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredArticles, page, rowsPerPage]
    );

    const selectedArticle = useMemo(
        () => combinedArticles.find((a) => a.id === selectedArticleId) || null,
        [combinedArticles, selectedArticleId]
    );

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        await createMutation.mutateAsync({
            skuCode: form.skuCode.trim(),
            ...(form.name.trim() ? { name: form.name.trim() } : {}),
        });
        setForm(INITIAL_FORM);
        setOpenCreate(false);
    };

    const totalCols = 1 + ARTICLE_STEPS.length + SOCIAL_DELIVERABLE_COLS.length + 1;

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Articles Media Tracker"
                subtitle="Lifecycle steps (with work-order shoot sync) and social deliverables in one grid."
                action={
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                        <TextField
                            size="small"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(0);
                            }}
                            placeholder="Search SKU or category..."
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                    </InputAdornment>
                                ),
                            }}
                            sx={{
                                minWidth: { xs: 200, sm: 250 },
                                '& .MuiOutlinedInput-root': {
                                    bgcolor: tokens.paper,
                                    borderRadius: '8px',
                                    fontSize: 13,
                                    '& fieldset': { borderColor: tokens.line },
                                    '&:hover fieldset': { borderColor: tokens.inkSoft },
                                    '&.Mui-focused fieldset': { borderColor: tokens.accent },
                                },
                            }}
                        />

                        {search && (
                            <Tooltip title="Reset search">
                                <IconButton
                                    size="small"
                                    onClick={() => {
                                        setSearch('');
                                        setPage(0);
                                    }}
                                    sx={{
                                        border: `1px solid ${tokens.line}`,
                                        borderRadius: '8px',
                                        bgcolor: tokens.paper,
                                        color: tokens.inkSoft,
                                        '&:hover': { bgcolor: tokens.surfaceMuted, color: tokens.ink },
                                    }}
                                >
                                    <RestartAltIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        )}

                        <Button
                            variant="contained"
                            startIcon={<AddIcon fontSize="small" />}
                            onClick={() => setOpenCreate(true)}
                            sx={{
                                bgcolor: tokens.accent,
                                borderRadius: '8px',
                                whiteSpace: 'nowrap',
                                boxShadow: 'none',
                                '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                            }}
                        >
                            New Article
                        </Button>
                    </Stack>
                }
            />

            {(isError || isSocialError) && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || socialError?.message || 'Failed to load data.'}
                </Alert>
            )}

            <Paper elevation={0} sx={{ border: `1px solid ${tokens.line}`, borderRadius: '10px', overflow: 'hidden' }}>
                <TableContainer sx={{ overflowX: 'auto' }}>
                    <Table
                        sx={{
                            minWidth: 1620,
                            tableLayout: 'fixed',
                            borderCollapse: 'separate',
                            borderSpacing: 0,
                        }}
                    >
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell sx={{ ...gridHeaderCellSx, width: 220, px: 2 }}>Article Name</TableCell>
                                {ARTICLE_STEPS.map((st) => (
                                    <TableCell key={st.key} align="center" sx={{ ...gridHeaderCellSx, width: st.width }}>
                                        {st.label}
                                    </TableCell>
                                ))}
                                {SOCIAL_DELIVERABLE_COLS.map((col) => (
                                    <TableCell key={col.key} align="center" sx={{ ...gridHeaderCellSx, width: col.width }}>
                                        {col.label}
                                    </TableCell>
                                ))}
                                <TableCell align="center" sx={{ ...gridHeaderCellSx, width: 80, borderRight: 'none' }}>
                                    View
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={totalCols} align="center" sx={{ py: 5 }}>
                                        Loading articles...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedArticles.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={totalCols} align="center" sx={{ py: 5 }}>
                                        No articles found.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedArticles.map((row) => {
                                    const stepCells = getStepDetails(row);
                                    const socialCells = SOCIAL_DELIVERABLE_COLS.map((col) =>
                                        findSocialCell(row.socialTrackerRows, col)
                                    );

                                    return (
                                        <TableRow key={row.id} hover sx={{ '&:hover': { bgcolor: tokens.bg } }}>
                                            <TableCell sx={{ ...gridBodyCellSx, px: 2 }}>
                                                <NeedsAction article={row} />
                                                <Typography noWrap sx={{ fontSize: 13, fontWeight: 600 }}>
                                                    {row.skuCode}
                                                </Typography>
                                                <Typography noWrap sx={{ fontSize: 12, color: tokens.inkSoft }}>
                                                    {row.name || 'No article category'}
                                                </Typography>
                                            </TableCell>

                                            {stepCells.map((st) => (
                                                <TableCell key={st.key} align="center" sx={gridBodyCellSx}>
                                                    <StatusCell
                                                        variant={st.variant}
                                                        statusText={st.statusText}
                                                        dateText={st.dateText}
                                                    />
                                                </TableCell>
                                            ))}

                                            {socialCells.map((cell) => (
                                                <TableCell key={cell.key} align="center" sx={gridBodyCellSx}>
                                                    <StatusCell
                                                        variant={cell.variant}
                                                        statusText={cell.statusText}
                                                        dateText={cell.dateText}
                                                    />
                                                </TableCell>
                                            ))}

                                            <TableCell align="center" sx={{ ...gridBodyCellSx, borderRight: 'none' }}>
                                                <IconButton size="small" onClick={() => setSelectedArticleId(row.id)}>
                                                    <VisibilityOutlinedIcon fontSize="small" />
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
                    count={filteredArticles.length}
                    page={page}
                    onPageChange={(_, p) => setPage(p)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    rowsPerPageOptions={[10, 20, 50]}
                />
            </Paper>

            <Dialog open={openCreate} onClose={() => setOpenCreate(false)} fullWidth maxWidth="xs">
                <Box component="form" onSubmit={handleCreateSubmit}>
                    <DialogTitle>Create Article</DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        <TextField
                            label="Article Name"
                            size="small"
                            required
                            value={form.skuCode}
                            onChange={(e) => setForm((f) => ({ ...f, skuCode: e.target.value }))}
                        />
                        <TextField
                            label="Category"
                            size="small"
                            value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOpenCreate(false)}>Cancel</Button>
                        <Button type="submit" variant="contained" disabled={createMutation.isPending}>
                            {createMutation.isPending ? 'Saving...' : 'Create'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            <ArticleDetailDrawer
                articleId={selectedArticleId}
                fallbackArticle={selectedArticle}
                socialColumns={socialColumns}
                onClose={() => setSelectedArticleId(null)}
            />
        </Box>
    );
}

