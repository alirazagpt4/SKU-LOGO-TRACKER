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

const RED_MIX_BG = '#FDECEC';
const RED_MIX_BORDER = '#D32F2F';
const RED_MIX_TEXT = '#991B1B';

const INITIAL_FORM = {
    skuCode: '',
    articleColor: '',
    articleDepartment: '',
    articleClass: '',
    articleSubclass: '',
    articleType: '',
};

const CLASSIFICATION_FORM_FIELDS = [
    { key: 'articleColor', label: 'Color' },
    { key: 'articleDepartment', label: 'Department' },
    { key: 'articleType', label: 'Type' },
     { key: 'articleClass', label: 'Class' },
    { key: 'articleSubclass', label: 'Subclass' },
];

const SKU_CODE_REGEX = /^[A-Z0-9._-]+$/;

// Step 1 (Sample Received) and Step 4 (Sample Returned) are deprecated/hidden;
// UI prioritizes Production Received first, followed by Web & AI Shoot -> Live on Shopify.
const MANUAL_STEP_KEYS = [
    // 'step1SampleReceived',
    // 'step4SampleReturned',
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
        key: 'step5ProductionReceived',
        label: 'Production Received',
        width: '13.5%',
        manual: true,
        requiresShootDone: false,
        dateKeys: ['step5ProductionReceivedAt', 'productionReceivedAt'],
        isDone: (a) => Boolean(a?.step5ProductionReceived),
    },
    {
        key: 'step2ShootReceived',
        label: 'Web & AI Shoot',
        width: '13%',
        manual: false,
        requiresShootDone: false,
        dateKeys: ['step2WebShootReceivedAt', 'step3AiShootReceivedAt'],
        isDone: (a) => isShootWorkOrderDone(a),
        isInProgress: (a) => !isShootWorkOrderDone(a) && hasShootWorkOrderActivity(a),
    },
    {
        key: 'step6LiveOnShopify',
        label: 'Live on Shopify',
        width: '13%',
        manual: true,
        requiresShootDone: true,
        dateKeys: ['step6LiveOnShopifyAt', 'liveOnShopifyAt'],
        isDone: (a) => Boolean(a?.step6LiveOnShopify),
    },
];

const SOCIAL_DELIVERABLE_COLS = [
    { key: 'reel', label: 'Reel', width: '9.5%', matchers: ['reel', 'reels'] },
    { key: 'story', label: 'Story', width: '9.5%', matchers: ['story', 'stories'] },
    { key: 'post', label: 'Post', width: '9.5%', matchers: ['post', 'posts', 'feed'] },
    { key: 'carousel', label: 'Carousel', width: '10%', matchers: ['carousel', 'carousels'] },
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

    const isAssignedCell = (c) => {
        if (!c || typeof c !== 'object') return false;
        const hasIdentityOrEvent = Boolean(
            c.itemId ||
            c.socialItemId ||
            c.workOrderId ||
            c.postLink ||
            c.liveAt ||
            c.approvedAt ||
            c.submittedAt
        );
        const st = String(c.status || c.qaStatus || '').toLowerCase().trim();
        const hasExplicitState =
            st === 'approved' ||
            st === 'live' ||
            st === 'cancelled' ||
            st === 'rejected' ||
            st === 'needs_qa' ||
            st === 'in_progress' ||
            (st === 'pending' && hasIdentityOrEvent);

        return hasIdentityOrEvent || hasExplicitState;
    };

    const active = candidates.filter(isAssignedCell);

    if (active.length === 0) {
        return { ...targetCol, variant: 'dash', statusText: '—', dateText: null };
    }

    const sorted = [...active].sort((a, b) => {
        const ta = new Date(a?.liveAt || a?.approvedAt || a?.updatedAt || a?.submittedAt || 0).getTime();
        const tb = new Date(b?.liveAt || b?.approvedAt || b?.updatedAt || b?.submittedAt || 0).getTime();
        return tb - ta;
    });

    const doneCell = sorted.find((c) => {
        const st = String(c?.status || c?.qaStatus || '').toLowerCase().trim();
        return st === 'approved' || st === 'live';
    });

    if (doneCell) {
        const st = String(doneCell?.status || doneCell?.qaStatus || '').toLowerCase().trim();
        const rawDate =
            doneCell?.liveAt ||
            doneCell?.approvedAt ||
            doneCell?.updatedAt ||
            doneCell?.submittedAt;
        return {
            ...targetCol,
            variant: 'done',
            statusText: st === 'live' ? 'Live' : 'Done',
            dateText: formatDateShort(rawDate),
        };
    }

    const latest = sorted[0];
    const latestStatus = String(latest?.status || latest?.qaStatus || '').toLowerCase().trim();
    const rawDate =
        latest?.liveAt ||
        latest?.approvedAt ||
        latest?.updatedAt ||
        latest?.submittedAt;

    if (latestStatus === 'cancelled') {
        return {
            ...targetCol,
            variant: 'cancelled',
            statusText: 'Cancelled',
            dateText: formatDateShort(rawDate),
        };
    }

    if (latestStatus === 'rejected') {
        return {
            ...targetCol,
            variant: 'cancelled',
            statusText: 'Rejected',
            dateText: formatDateShort(rawDate),
        };
    }

    return {
        ...targetCol,
        variant: 'pending',
        statusText: 'In Progress',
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
                fontSize: 9,
                fontWeight: 600,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                color: tokens.inkSoft,
                mb: 0.2,
                lineHeight: 1.1,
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
                    minHeight: 42,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '7px',
                    bgcolor: tokens.bg,
                    border: `1px dashed ${tokens.line}`,
                }}
            >
                <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: tokens.inkSoft }}>
                    —
                </Typography>
            </Box>
        );
    }

    if (variant === 'cancelled' || variant === 'rejected') {
        return (
            <Box
                sx={{
                    minHeight: 42,
                    py: 0.45,
                    px: 0.4,
                    borderRadius: '7px',
                    bgcolor: RED_MIX_BG,
                    border: `1px solid ${RED_MIX_BORDER}`,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.15,
                }}
            >
                <Typography noWrap sx={{ fontSize: 10.5, fontWeight: 600, color: RED_MIX_TEXT, lineHeight: 1.15 }}>
                    {statusText}
                </Typography>
                {dateText && (
                    <Typography noWrap sx={{ fontSize: 9.5, color: RED_MIX_TEXT, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
                        {dateText}
                    </Typography>
                )}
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
                minHeight: 42,
                py: 0.45,
                px: 0.4,
                borderRadius: '7px',
                bgcolor: bg,
                border: `1px solid ${border}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.15,
            }}
        >
            <Stack direction="row" spacing={0.35} alignItems="center" justifyContent="center" sx={{ maxWidth: '100%' }}>
                {isDone ? (
                    <CheckIcon sx={{ fontSize: 12, color, flexShrink: 0 }} />
                ) : (
                    <Box sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: ORANGE_BORDER, flexShrink: 0 }} />
                )}
                <Typography noWrap sx={{ fontSize: 10.5, fontWeight: 600, color, lineHeight: 1.15 }}>
                    {statusText}
                </Typography>
            </Stack>
            {dateText && (
                <Typography noWrap sx={{ fontSize: 9.5, color, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
                    {dateText}
                </Typography>
            )}
        </Box>
    );
}

const gridHeaderCellSx = {
    px: 0.5,
    py: 1.1,
    fontSize: 11,
    fontWeight: 600,
    lineHeight: 1.2,
    color: tokens.ink,
    borderBottom: `1px solid ${tokens.lineStrong || tokens.line}`,
    borderRight: `1px solid ${tokens.line}`,
    whiteSpace: 'normal',
    wordBreak: 'break-word',
};

const gridBodyCellSx = {
    px: 0.45,
    py: 0.9,
    borderBottom: `1px solid ${tokens.line}`,
    borderRight: `1px solid ${tokens.line}`,
    verticalAlign: 'middle',
    overflow: 'hidden',
};

const formInputSx = {
    '& .MuiOutlinedInput-root': {
        bgcolor: tokens.bg,
        borderRadius: '8px',
        fontSize: 13,
        '& fieldset': { borderColor: tokens.line },
        '&:hover fieldset': { borderColor: tokens.inkSoft },
        '&.Mui-focused fieldset': { borderColor: tokens.accent },
    },
};

export default function ArticlesPage() {
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);
    const [fieldErrors, setFieldErrors] = useState({});
    const [formError, setFormError] = useState('');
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
        return combinedArticles.filter((a) =>
            [
                a.skuCode,
                a.name,
                a.articleCode,
                a.articleColor,
                a.articleDepartment,
                a.articleClass,
                a.articleSubclass,
                a.articleType,
            ].some((val) => String(val || '').toLowerCase().includes(q))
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

    const validateCreateForm = (values) => {
        const errors = {};
        const code = String(values.skuCode || '').trim().toUpperCase();

        if (!code) {
            errors.skuCode = 'Article Code is required.';
        } else if (
            articles.some((a) => String(a?.skuCode || '').trim().toUpperCase() === code)
        ) {
            errors.skuCode = 'This Article Code already exists.';
        }

        return { errors, normalizedSku: code };
    };


    const handleCloseCreate = () => {
        setOpenCreate(false);
        setForm(INITIAL_FORM);
        setFieldErrors({});
        setFormError('');
        createMutation.reset?.();
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        setFormError('');

        const { errors, normalizedSku } = validateCreateForm(form);
        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) return;

        const payload = { skuCode: normalizedSku };
        for (const { key } of CLASSIFICATION_FORM_FIELDS) {
            const trimmed = String(form[key] || '').trim();
            if (trimmed) {
                payload[key] = trimmed;
            }
        }

        try {
            await createMutation.mutateAsync(payload);
            handleCloseCreate();
        } catch (err) {
            const status = err?.response?.status ?? err?.status;
            const apiMessage =
                err?.response?.data?.message ||
                err?.response?.data?.error ||
                err?.message ||
                'Failed to create article.';

            if (status === 409 || /unique|duplicate|already exists|p2002/i.test(apiMessage)) {
                setFieldErrors((prev) => ({
                    ...prev,
                    skuCode: `Article Code "${normalizedSku}" already exists.`,
                }));
            } else {
                setFormError(apiMessage);
            }
        }
    };

    const totalCols = 1 + ARTICLE_STEPS.length + SOCIAL_DELIVERABLE_COLS.length + 1;

    return (
        <Box sx={{ width: '100%', minWidth: 0 }}>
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
                            placeholder="Search SKU, code, class..."
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                    </InputAdornment>
                                ),
                            }}
                            sx={{
                                minWidth: { xs: 180, sm: 230 },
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
                            onClick={() => {
                                setFieldErrors({});
                                setFormError('');
                                setOpenCreate(true);
                            }}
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
                <TableContainer sx={{ width: '100%', overflowX: 'hidden' }}>
                    <Table
                        sx={{
                            width: '100%',
                            tableLayout: 'fixed',
                            borderCollapse: 'separate',
                            borderSpacing: 0,
                        }}
                    >
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell sx={{ ...gridHeaderCellSx, width: '17.5%', px: 1 }}>Article Name</TableCell>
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
                                <TableCell align="center" sx={{ ...gridHeaderCellSx, width: '5.5%', borderRight: 'none' }}>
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
                                            <TableCell sx={{ ...gridBodyCellSx, px: 1 }}>
                                                <NeedsAction article={row} />
                                                <Typography noWrap sx={{ fontSize: 12, fontWeight: 600 }}>
                                                    {row.skuCode} - {row.articleColor}
                                                </Typography>
                                                <Typography noWrap sx={{ fontSize: 11, color: tokens.inkSoft }}>
                                                    {row.articleDepartment || '—'}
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

            <Dialog
                open={openCreate}
                onClose={handleCloseCreate}
                fullWidth
                maxWidth="md"
                PaperProps={{
                    elevation: 0,
                    sx: {
                        width: '100%',
                        maxWidth: 760,
                        bgcolor: tokens.paper,
                        border: `1px solid ${tokens.line}`,
                        borderRadius: '12px',
                        overflow: 'hidden',
                    },
                }}
            >
                <Box
                    component="form"
                    onSubmit={handleCreateSubmit}
                    noValidate
                    sx={{ display: 'flex', flexDirection: 'column', maxHeight: '88vh' }}
                >
                    <DialogTitle
                        sx={{
                            borderBottom: `1px solid ${tokens.line}`,
                            bgcolor: tokens.surfaceMuted,
                            px: 3,
                            py: 1.75,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 0.25,
                        }}
                    >
                        <Typography sx={{ fontSize: 17, fontWeight: 600, color: tokens.ink, lineHeight: 1.25 }}>
                            Create Article
                        </Typography>
                        <Typography sx={{ fontSize: 12, color: tokens.inkSoft, lineHeight: 1.3 }}>
                            Enter a unique article code and its details.
                        </Typography>
                    </DialogTitle>

                    <DialogContent
                        dividers
                        sx={{
                            flex: 1,
                            px: 3,
                            py: 3,
                            bgcolor: tokens.paper,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            gap: 2,
                        }}
                    >
                        {formError && (
                            <Alert severity="error" onClose={() => setFormError('')}>
                                {formError}
                            </Alert>
                        )}

                        <Box
                            sx={{
                                width: '100%',
                                display: 'grid',
                                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                                columnGap: 2.25,
                                rowGap: 2,
                                alignContent: 'center',
                            }}
                        >
                            <TextField
                                label="Article Code"
                                size="small"
                                required
                                fullWidth
                                value={form.skuCode}
                                error={Boolean(fieldErrors.skuCode)}
                                helperText={fieldErrors.skuCode || ''}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setForm((f) => ({ ...f, skuCode: val }));
                                    if (fieldErrors.skuCode) {
                                        setFieldErrors((prev) => ({ ...prev, skuCode: undefined }));
                                    }
                                }}
                                sx={formInputSx}
                            />
                            {CLASSIFICATION_FORM_FIELDS.map(({ key, label }) => (
                                <TextField
                                    key={key}
                                    label={label}
                                    size="small"
                                    fullWidth
                                    value={form[key]}
                                    error={Boolean(fieldErrors[key])}
                                    helperText={fieldErrors[key] || ''}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setForm((f) => ({ ...f, [key]: val }));
                                        if (fieldErrors[key]) {
                                            setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
                                        }
                                    }}
                                    sx={formInputSx}
                                />
                            ))}
                        </Box>
                    </DialogContent>

                    <DialogActions
                        sx={{
                            px: 3,
                            py: 1.75,
                            bgcolor: tokens.surfaceMuted,
                            borderTop: `1px solid ${tokens.line}`,
                            gap: 1,
                        }}
                    >
                        <Button
                            onClick={handleCloseCreate}
                            sx={{ color: tokens.inkSoft, textTransform: 'none', borderRadius: '8px' }}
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
                                textTransform: 'none',
                                borderRadius: '8px',
                                boxShadow: 'none',
                                px: 2.25,
                                '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                            }}
                        >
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
