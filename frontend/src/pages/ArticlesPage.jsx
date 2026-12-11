import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { keyframes } from '@mui/material/styles';
import FilterBar from '../components/FilterBar';
import DataTable from '../components/DataTable';
import ArticleDetailDrawer from '../components/ArticleDetailDrawer';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useArticles, useCreateArticle } from '../hooks/useArticles';
import { tokens, frostedButtonSx } from '../theme/theme';

const INITIAL_FILTERS = {
    overallStatus: 'all',
};

const INITIAL_FORM = {
    skuCode: '',
    name: '',
};

// Same 6 steps as ArticleDetailDrawer's STEPS_CONFIG — kept as a flat key list
// here since the table only needs done/not-done per step, not the full config.
const STEP_KEYS = [
    'step1SampleReceived',
    'step2WebShootReceived',
    'step3AiShootReceived',
    'step4SampleReturned',
    'step5ProductionReceived',
    'step6LiveOnShopify',
];

const STATUS_CHIP_SX = {
    done: { bgcolor: tokens.mint, color: '#fff' },
    pending: { bgcolor: tokens.coral, color: '#fff' },
    not_started: { bgcolor: tokens.line, color: tokens.inkFaint },
};

function StatusChip({ status }) {
    const s = status || 'not_started';
    const sx = STATUS_CHIP_SX[s] || STATUS_CHIP_SX.not_started;
    return (
        <Chip
            size="small"
            label={s === 'not_started' ? 'Not started' : s}
            sx={{ ...sx, fontWeight: 700, textTransform: 'capitalize' }}
        />
    );
}

function PipelineSegments({ article }) {
    return (
        <Stack direction="row" spacing={0.5}>
            {STEP_KEYS.map((key) => {
                const done = Boolean(article[key]);
                return (
                    <Box
                        key={key}
                        sx={{
                            width: 13,
                            height: 13,
                            borderRadius: '4px',
                            flexShrink: 0,
                            ...(done
                                ? { backgroundImage: tokens.gradient }
                                : { border: '1.5px solid', borderColor: tokens.lineStrong }),
                        }}
                    />
                );
            })}
        </Stack>
    );
}

const ping = keyframes`
  0% { transform: scale(.6); opacity: .9; }
  100% { transform: scale(1.8); opacity: 0; }
`;

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: .15; }
`;

function hasNextActionableStep(article) {
    // Mirrors ArticleDetailDrawer's rule: the next actionable step is the first
    // not-yet-done *manual* step (QA-auto steps never block on a person).
    const manualKeys = ['step1SampleReceived', 'step4SampleReturned', 'step5ProductionReceived', 'step6LiveOnShopify'];
    return manualKeys.some((key) => !article[key]);
}

function NeedsAction({ article }) {
    if (article.overallStatus === 'done' || !hasNextActionableStep(article)) return null;
    return (
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
            <Box
                sx={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    bgcolor: tokens.coral,
                    position: 'relative',
                    flexShrink: 0,
                    animation: `${blink} 1.1s ease-in-out infinite`,
                    '&::after': {
                        content: '""',
                        position: 'absolute',
                        inset: -4,
                        borderRadius: '50%',
                        border: `1.5px solid ${tokens.coral}`,
                        animation: `${ping} 1.8s cubic-bezier(.2,.7,.2,1) infinite`,
                    },
                }}
            />
            <Typography
                sx={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '.04em',
                    textTransform: 'uppercase',
                    color: tokens.coralText,
                }}
            >
                Needs action
            </Typography>
        </Box>
    );
}

export default function ArticlesPage() {
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);
    const [selectedArticleId, setSelectedArticleId] = useState(null);

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        if (filters.overallStatus !== 'all') p.overallStatus = filters.overallStatus;
        return p;
    }, [search, filters]);

    const { articles, isLoading, isError, error } = useArticles(queryParams);
    const createMutation = useCreateArticle();

    // Done articles sink to the bottom, unfinished ones stay on top — a
    // stable sort (ties keep the API's original order), so this only moves
    // a row when it actually finishes, not on every unrelated re-render.
    const sortedArticles = useMemo(
        () => [...articles].sort((a, b) => (a.overallStatus === 'done' ? 1 : 0) - (b.overallStatus === 'done' ? 1 : 0)),
        [articles],
    );

    const statusCounts = useMemo(() => {
        const counts = { done: 0, pending: 0, not_started: 0 };
        for (const a of articles) {
            const s = a.overallStatus || 'not_started';
            if (counts[s] != null) counts[s] += 1;
        }
        return counts;
    }, [articles]);

    const statDefs = [
        { key: 'all', label: 'All articles', value: articles.length, color: 'text.primary' },
        { key: 'done', label: 'Done', value: statusCounts.done, color: tokens.mint },
        { key: 'pending', label: 'Pending', value: statusCounts.pending, color: tokens.coral },
        { key: 'not_started', label: 'Not started', value: statusCounts.not_started, color: tokens.inkFaint },
    ];

    const columns = useMemo(
        () => [
            {
                id: 'skuCode',
                label: 'SKU',
                render: (row) => (
                    <Box>
                        <NeedsAction article={row} />
                        <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                            {row.skuCode}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                            {row.name}
                        </Typography>
                    </Box>
                ),
            },
            {
                id: 'pipeline',
                label: 'Pipeline',
                render: (row) => <PipelineSegments article={row} />,
            },
            {
                id: 'workOrders',
                label: 'Orders',
                align: 'center',
                render: (row) => row._count?.workOrders ?? 0,
            },
            {
                id: 'overallStatus',
                label: 'Status',
                render: (row) => <StatusChip status={row.overallStatus} />,
            },
            {
                id: 'viewDetails',
                label: 'View',
                align: 'center',
                render: (row) => (
                    <Tooltip title="View details">
                        <IconButton
                            size="small"
                            onClick={() => setSelectedArticleId(row.id)}
                            sx={{
                                bgcolor: tokens.violetTint,
                                color: tokens.violet,
                                borderRadius: '9px',
                                '&:hover': { backgroundImage: tokens.gradient, color: '#fff' },
                            }}
                        >
                            <VisibilityIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                ),
            },
        ],
        [],
    );

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        const payload = { skuCode: form.skuCode.trim() };
        if (form.name.trim()) payload.name = form.name.trim();

        await createMutation.mutateAsync(payload);
        setForm(INITIAL_FORM);
        setOpenCreate(false);
    };

    return (
        <Box>
            <PageHeaderBanner
                eyebrow="SKU Tracker / Articles"
                title="Articles"
                subtitle="Track SKU lifecycle steps and linked shoot work orders."
                action={
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        onClick={() => setOpenCreate(true)}
                        sx={{ height: 46, minWidth: 180, ...frostedButtonSx }}
                    >
                        New Article
                    </Button>
                }
            />

            {isError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || 'Failed to load articles.'}
                </Alert>
            )}

            {/* Stats double as the status filter — click one to narrow the table */}
            <Stack direction="row" spacing={1.5} sx={{ mb: 3, flexWrap: 'wrap' }}>
                {statDefs.map((s) => (
                    <Box
                        key={s.key}
                        component="button"
                        type="button"
                        aria-pressed={filters.overallStatus === s.key}
                        onClick={() => {
                            setFilters((prev) => ({ ...prev, overallStatus: s.key }));
                            setPage(0);
                        }}
                        sx={{
                            flex: '1 1 160px',
                            textAlign: 'left',
                            border: '1.5px solid',
                            borderColor: filters.overallStatus === s.key ? 'primary.main' : 'divider',
                            bgcolor: 'background.paper',
                            cursor: 'pointer',
                            px: 2.5,
                            py: 2,
                            fontFamily: 'inherit',
                            borderRadius: '14px',
                            boxShadow: filters.overallStatus === s.key
                                ? `0 10px 24px ${tokens.violet}26`
                                : '0 1px 2px rgba(32,35,56,.05)',
                            transition: 'box-shadow 150ms ease-out, border-color 150ms ease-out, transform 150ms ease-out',
                            '&:hover': { transform: 'translateY(-1px)', boxShadow: '0 10px 24px rgba(32,35,56,.1)' },
                            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                        }}
                    >
                        <Typography sx={{ fontWeight: 800, fontSize: 26, letterSpacing: '-.3px', color: s.color }}>
                            {s.value}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            {s.label}
                        </Typography>
                    </Box>
                ))}
            </Stack>

            <FilterBar
                searchValue={search}
                searchPlaceholder="Search SKU or name..."
                onSearchChange={(val) => {
                    setSearch(val);
                    setPage(0);
                }}
                onReset={() => {
                    setSearch('');
                    setFilters(INITIAL_FILTERS);
                    setPage(0);
                }}
            />

            <DataTable
                columns={columns}
                rows={sortedArticles}
                loading={isLoading}
                emptyMessage="No articles match the current filters."
                page={page}
                rowsPerPage={rowsPerPage}
                onPageChange={setPage}
                onRowsPerPageChange={(nextSize) => {
                    setRowsPerPage(nextSize);
                    setPage(0);
                }}
            />

            <Dialog open={openCreate} onClose={() => setOpenCreate(false)} fullWidth maxWidth="xs">
                <Box component="form" onSubmit={handleCreateSubmit}>
                    <DialogTitle sx={{ fontWeight: 700 }}>Create Article</DialogTitle>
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
                        <Button onClick={() => setOpenCreate(false)} disabled={createMutation.isPending}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="contained" disabled={createMutation.isPending}>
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
