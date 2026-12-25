import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    InputAdornment,
    Menu,
    MenuItem,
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
import TuneIcon from '@mui/icons-material/Tune';
import { keyframes } from '@mui/material/styles';
import ArticleDetailDrawer from '../components/ArticleDetailDrawer';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useArticles, useCreateArticle, useUpdateArticleStep } from '../hooks/useArticles';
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
        width: 148,
        dateKeys: ['step1SampleReceivedAt', 'sampleReceivedAt', 'step1Date'],
    },
    {
        key: 'step2WebShootReceived',
        label: 'Web Shoot',
        width: 142,
        dateKeys: ['step2WebShootReceivedAt', 'webShootReceivedAt', 'step2Date'],
    },
    {
        key: 'step3AiShootReceived',
        label: 'AI Shoot',
        width: 142,
        dateKeys: ['step3AiShootReceivedAt', 'aiShootReceivedAt', 'step3Date'],
    },
    {
        key: 'step4SampleReturned',
        label: 'Sample Returned',
        width: 148,
        dateKeys: ['step4SampleReturnedAt', 'sampleReturnedAt', 'step4Date'],
    },
    {
        key: 'step5ProductionReceived',
        label: 'Production Received',
        width: 158,
        dateKeys: ['step5ProductionReceivedAt', 'productionReceivedAt', 'step5Date'],
    },
    {
        key: 'step6LiveOnShopify',
        label: 'Live on Website',
        width: 148,
        dateKeys: ['step6LiveOnShopifyAt', 'liveOnShopifyAt', 'step6Date'],
    },
];

const MANUAL_STEP_KEYS = new Set([
    'step1SampleReceived',
    'step4SampleReturned',
    'step5ProductionReceived',
    'step6LiveOnShopify',
]);

const ACTION_MENU_STEPS = [
    { key: 'step1SampleReceived', label: 'Sample Received', manual: true },
    { key: 'step2WebShootReceived', label: 'Web Shoot (Automated)', manual: false },
    { key: 'step3AiShootReceived', label: 'AI Shoot (Automated)', manual: false },
    { key: 'step4SampleReturned', label: 'Sample Returned', manual: true },
    { key: 'step5ProductionReceived', label: 'Production Received', manual: true },
    { key: 'step6LiveOnShopify', label: 'Live on Website', manual: true },
];

const ping = keyframes`
  0% { transform: scale(.6); opacity: .9; }
  100% { transform: scale(1.8); opacity: 0; }
`;

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: .15; }
`;

function getUniqueWorkOrderCount(article) {
    const shootItems = Array.isArray(article?.shootWorkOrderItems)
        ? article.shootWorkOrderItems
        : [];
    const socialItems = Array.isArray(article?.socialWorkOrderItems)
        ? article.socialWorkOrderItems
        : [];

    const uniqueIds = new Set();

    for (const item of shootItems) {
        const key = item?.workOrder?.id || item?.workOrderId || item?.workOrder?.workOrderCode;
        if (key) uniqueIds.add(key);
    }

    for (const item of socialItems) {
        const key = item?.workOrder?.id || item?.workOrderId || item?.workOrder?.workOrderCode;
        if (key) uniqueIds.add(key);
    }

    if (shootItems.length > 0 || socialItems.length > 0) {
        return uniqueIds.size;
    }

    return article?._count?.workOrders ?? 0;
}

function formatDateTimeParts(article, dateKeys = []) {
    for (const k of dateKeys) {
        const val = article?.[k];
        if (!val) continue;
        const d = new Date(val);
        if (!Number.isNaN(d.getTime())) {
            return {
                date: d.toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                }),
                time: d.toLocaleTimeString('en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                }),
            };
        }
        return { date: String(val), time: null };
    }
    return null;
}

function getStepDetails(article) {
    return ARTICLE_STEPS.map((st, idx) => {
        const done = Boolean(article[st.key]);
        const prevDone = idx === 0 ? true : Boolean(article[ARTICLE_STEPS[idx - 1].key]);
        const inProgress = !done && prevDone;
        const isManual = MANUAL_STEP_KEYS.has(st.key);
        const dateTime = formatDateTimeParts(article, st.dateKeys);

        const statusText = done
            ? isManual
                ? 'Done'
                : 'Received'
            : inProgress
                ? 'In Progress'
                : isManual
                    ? 'Pending'
                    : 'Auto';

        return {
            key: st.key,
            label: st.label,
            width: st.width,
            done,
            inProgress,
            isManual,
            statusText,
            dateTime,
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
    return Array.from(MANUAL_STEP_KEYS).some((key) => !article[key]);
}

function NeedsAction({ article }) {
    if (article.overallStatus === 'done' || !hasNextActionableStep(article)) return null;
    return (
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.7, mb: 0.35 }}>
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
                    fontSize: 9.5,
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

// Tick icon is rendered ONLY when step is done; pending/in-progress stay read-only in list.
function EnterpriseStepCell({ step }) {
    const { done, inProgress, statusText, dateTime } = step;

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.45,
                py: 0.5,
                px: 0.75,
                borderRadius: '8px',
                bgcolor: done ? tokens.surfaceMuted : inProgress ? tokens.bg : 'transparent',
                border: `1px solid ${done || inProgress ? tokens.line : 'transparent'}`,
            }}
        >
            <Stack direction="row" spacing={0.7} alignItems="center" justifyContent="center">
                {done ? (
                    <Box
                        sx={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            border: `1px solid ${tokens.accent}`,
                        }}
                    >
                        <CheckIcon sx={{ fontSize: 12, strokeWidth: 2.5 }} />
                    </Box>
                ) : (
                    <Box
                        sx={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: tokens.paper,
                            border: `1px solid ${tokens.line}`,
                        }}
                    >
                        <Box
                            sx={{
                                width: 5,
                                height: 5,
                                borderRadius: '50%',
                                bgcolor: inProgress ? tokens.ink : '#BDBDBD',
                            }}
                        />
                    </Box>
                )}

                <Typography
                    noWrap
                    sx={{
                        fontSize: 11,
                        fontWeight: done || inProgress ? 600 : 500,
                        color: done ? tokens.ink : tokens.inkSoft,
                    }}
                >
                    {statusText}
                </Typography>
            </Stack>

            {dateTime ? (
                <Box sx={{ textAlign: 'center', lineHeight: 1.2 }}>
                    <Typography
                        noWrap
                        sx={{
                            fontSize: 10.5,
                            fontWeight: 500,
                            color: tokens.ink,
                            fontVariantNumeric: 'tabular-nums',
                        }}
                    >
                        {dateTime.date}
                    </Typography>
                    {dateTime.time && (
                        <Typography
                            noWrap
                            sx={{
                                fontSize: 10,
                                color: tokens.inkSoft,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {dateTime.time}
                        </Typography>
                    )}
                </Box>
            ) : (
                <Typography
                    sx={{
                        fontSize: 10.5,
                        color: tokens.inkSoft,
                        lineHeight: 1.2,
                        fontVariantNumeric: 'tabular-nums',
                    }}
                >
                    No timestamp
                </Typography>
            )}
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
    const [updatingKey, setUpdatingKey] = useState(null);
    const [stepError, setStepError] = useState('');
    const [actionMenu, setActionMenu] = useState({ anchorEl: null, article: null });

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        return p;
    }, [search]);

    const { articles = [], isLoading, isError, error } = useArticles(queryParams);
    const createMutation = useCreateArticle();
    const updateStepMutation = useUpdateArticleStep();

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

    const handleToggleStep = async (article, stepKey) => {
        if (!article?.id || !MANUAL_STEP_KEYS.has(stepKey) || updatingKey) return;
        const lockId = `${article.id}:${stepKey}`;
        const nextVal = !Boolean(article[stepKey]);

        setStepError('');
        setUpdatingKey(lockId);
        try {
            await updateStepMutation.mutateAsync({
                id: article.id,
                payload: { [stepKey]: nextVal },
            });
        } catch (err) {
            setStepError(err?.message || 'Could not update article step.');
        } finally {
            setUpdatingKey(null);
        }
    };

    const openActionMenu = (event, article) => {
        setActionMenu({ anchorEl: event.currentTarget, article });
    };

    const closeActionMenu = () => {
        setActionMenu({ anchorEl: null, article: null });
    };

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Articles List"
                subtitle="Track all 6 lifecycle steps with timestamps and linked work orders."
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
                            '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                        }}
                    >
                        New Article
                    </Button>
                }
            />

            {(isError || stepError) && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {stepError || error?.message || 'Failed to load articles.'}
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
                        placeholder="Search SKU or category..."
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

            {/* Symmetrical Enterprise Table */}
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
                    <Table sx={{ minWidth: 1330, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell
                                    align="left"
                                    sx={{
                                        width: 210,
                                        px: 2,
                                        py: 1.5,
                                        fontSize: 11.5,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        borderRight: `1px solid ${tokens.line}`,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Article
                                </TableCell>

                                {ARTICLE_STEPS.map((st) => (
                                    <TableCell
                                        key={st.key}
                                        align="center"
                                        sx={{
                                            width: st.width,
                                            px: 1,
                                            py: 1.5,
                                            fontSize: 11.5,
                                            fontWeight: 600,
                                            color: tokens.ink,
                                            borderBottom: `1px solid ${tokens.line}`,
                                            borderRight: `1px solid ${tokens.line}`,
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {st.label}
                                    </TableCell>
                                ))}

                                <TableCell
                                    align="center"
                                    sx={{
                                        width: 90,
                                        px: 1,
                                        py: 1.5,
                                        fontSize: 11.5,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        borderRight: `1px solid ${tokens.line}`,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    # Orders
                                </TableCell>

                                <TableCell
                                    align="center"
                                    sx={{
                                        width: 110,
                                        px: 1,
                                        py: 1.5,
                                        fontSize: 11.5,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={9} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading articles...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedArticles.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={9} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No articles match the current filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedArticles.map((row) => {
                                    const steps = getStepDetails(row);
                                    const orderCount = getUniqueWorkOrderCount(row);

                                    return (
                                        <TableRow
                                            key={row.id}
                                            hover
                                            sx={{
                                                '&:hover': { bgcolor: tokens.bg },
                                                '& td': {
                                                    borderBottom: `1px solid ${tokens.line}`,
                                                    verticalAlign: 'middle',
                                                    py: 1.2,
                                                },
                                            }}
                                        >
                                            <TableCell
                                                align="left"
                                                sx={{ px: 2, borderRight: `1px solid ${tokens.line}` }}
                                            >
                                                <NeedsAction article={row} />
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {row.skuCode}
                                                </Typography>
                                                <Typography noWrap sx={{ fontSize: 12, color: tokens.inkSoft, mt: 0.15 }}>
                                                    {row.name || 'No article category'}
                                                </Typography>
                                            </TableCell>

                                            {steps.map((st) => (
                                                <TableCell
                                                    key={st.key}
                                                    align="center"
                                                    sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}
                                                >
                                                    <EnterpriseStepCell step={st} />
                                                </TableCell>
                                            ))}

                                            <TableCell
                                                align="center"
                                                sx={{ px: 1, borderRight: `1px solid ${tokens.line}` }}
                                            >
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

                                            <TableCell align="center" sx={{ px: 1 }}>
                                                <Stack direction="row" spacing={0.6} justifyContent="center" alignItems="center">
                                                    <Tooltip disableInteractive title="Step actions" placement="top">
                                                        <span>
                                                            <IconButton
                                                                size="small"
                                                                type="button"
                                                                disabled={Boolean(updatingKey)}
                                                                onClick={(e) => openActionMenu(e, row)}
                                                                aria-label="Article actions"
                                                                sx={{
                                                                    width: 30,
                                                                    height: 30,
                                                                    borderRadius: '8px',
                                                                    border: `1px solid ${tokens.line}`,
                                                                    bgcolor: tokens.paper,
                                                                    color: tokens.ink,
                                                                    '&:hover': {
                                                                        bgcolor: tokens.surfaceMuted,
                                                                    },
                                                                }}
                                                            >
                                                                {updatingKey?.startsWith(`${row.id}:`) ? (
                                                                    <CircularProgress size={14} color="inherit" />
                                                                ) : (
                                                                    <TuneIcon sx={{ fontSize: 15 }} />
                                                                )}
                                                            </IconButton>
                                                        </span>
                                                    </Tooltip>

                                                    <Tooltip disableInteractive title="View details & work orders" placement="top">
                                                        <IconButton
                                                            size="small"
                                                            type="button"
                                                            onClick={() => setSelectedArticleId(row.id)}
                                                            aria-label="View article details"
                                                            sx={{
                                                                width: 30,
                                                                height: 30,
                                                                borderRadius: '8px',
                                                                border: `1px solid ${tokens.line}`,
                                                                bgcolor: tokens.paper,
                                                                color: tokens.ink,
                                                                '&:hover': {
                                                                    bgcolor: tokens.accent,
                                                                    borderColor: tokens.accent,
                                                                    color: '#FAFAFA',
                                                                },
                                                            }}
                                                        >
                                                            <VisibilityOutlinedIcon sx={{ fontSize: 16 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                </Stack>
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

            {/* Row Actions Menu */}
            <Menu
                anchorEl={actionMenu.anchorEl}
                open={Boolean(actionMenu.anchorEl && actionMenu.article)}
                onClose={closeActionMenu}
                PaperProps={{
                    sx: {
                        bgcolor: tokens.paper,
                        border: `1px solid ${tokens.line}`,
                        borderRadius: '10px',
                        minWidth: 230,
                    },
                }}
            >
                {actionMenu.article &&
                    ACTION_MENU_STEPS.map((st) => {
                        const isDone = Boolean(actionMenu.article[st.key]);
                        const isBusy = updatingKey === `${actionMenu.article.id}:${st.key}`;
                        return (
                            <MenuItem
                                key={st.key}
                                disabled={!st.manual || isBusy}
                                onClick={async () => {
                                    const target = actionMenu.article;
                                    closeActionMenu();
                                    if (st.manual) {
                                        await handleToggleStep(target, st.key);
                                    }
                                }}
                                sx={{ fontSize: 13, justifyContent: 'space-between', gap: 2 }}
                            >
                                <span>{st.label}</span>
                                <Typography sx={{ fontSize: 11.5, color: isDone ? tokens.ink : tokens.inkSoft }}>
                                    {!st.manual ? (isDone ? 'Done' : 'Auto') : isDone ? 'Undo' : 'Mark Done'}
                                </Typography>
                            </MenuItem>
                        );
                    })}
            </Menu>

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
