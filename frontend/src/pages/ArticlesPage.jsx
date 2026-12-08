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
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import VisibilityIcon from '@mui/icons-material/Visibility';
import FilterBar from '../components/FilterBar';
import DataTable from '../components/DataTable';
import ArticleDetailDrawer from '../components/ArticleDetailDrawer';
import { useArticles, useCreateArticle } from '../hooks/useArticles';

const INITIAL_FILTERS = {
    overallStatus: 'all',
};

const INITIAL_FORM = {
    skuCode: '',
    name: '',
};

const STEP_COLUMNS_CONFIG = [
    {
        id: 'step1',
        label: '1. Sample Recv',
        doneKey: 'step1SampleReceived',
        atKey: 'step1SampleReceivedAt',
    },
    {
        id: 'step2',
        label: '2. Web Shoot',
        doneKey: 'step2WebShootReceived',
        atKey: 'step2WebShootReceivedAt',
    },
    {
        id: 'step3',
        label: '3. AI Shoot',
        doneKey: 'step3AiShootReceived',
        atKey: 'step3AiShootReceivedAt',
    },
    {
        id: 'step4',
        label: '4. Sample Ret',
        doneKey: 'step4SampleReturned',
        atKey: 'step4SampleReturnedAt',
    },
    {
        id: 'step5',
        label: '5. Prod Recv',
        doneKey: 'step5ProductionReceived',
        atKey: 'step5ProductionReceivedAt',
    },
    {
        id: 'step6',
        label: '6. Shopify',
        doneKey: 'step6LiveOnShopify',
        atKey: 'step6LiveOnShopifyAt',
    },
];

function formatShortTime(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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

    const statusFilterConfig = [
        {
            key: 'overallStatus',
            label: 'Status',
            value: filters.overallStatus,
            options: [
                { label: 'All Statuses', value: 'all' },
                { label: 'Not Started', value: 'not_started' },
                { label: 'Pending', value: 'pending' },
                { label: 'Done', value: 'done' },
            ],
        },
    ];

    const columns = useMemo(() => {
        const stepCols = STEP_COLUMNS_CONFIG.map((s) => ({
            id: s.id,
            label: s.label,
            render: (row) => {
                const done = Boolean(row[s.doneKey]);
                const time = formatShortTime(row[s.atKey]);
                return (
                    <Stack direction="row" spacing={0.6} alignItems="center" sx={{ minWidth: 92 }}>
                        {done ? (
                            <CheckCircleIcon color="primary" sx={{ fontSize: 15, flexShrink: 0 }} />
                        ) : (
                            <RadioButtonUncheckedIcon color="disabled" sx={{ fontSize: 15, flexShrink: 0 }} />
                        )}
                        <Typography
                            variant="caption"
                            fontWeight={done ? 600 : 400}
                            color={done ? 'primary.main' : 'text.secondary'}
                            noWrap
                        >
                            {done ? time || 'Done' : 'Pending'}
                        </Typography>
                    </Stack>
                );
            },
        }));

        return [
            {
                id: 'skuCode',
                label: 'SKU Code',
                render: (row) => (
                    <Typography variant="body2" fontWeight={700} noWrap>
                        {row.skuCode}
                    </Typography>
                ),
            },
            ...stepCols,
            {
                id: 'workOrders',
                label: 'Work Orders',
                align: 'center',
                render: (row) => row._count?.workOrders ?? 0,
            },
            {
                id: 'overallStatus',
                label: 'Overall Status',
                render: (row) => (
                    <Chip
                        size="small"
                        color={
                            row.overallStatus === 'done'
                                ? 'primary'
                                : row.overallStatus === 'pending'
                                    ? 'secondary'
                                    : 'default'
                        }
                        variant={row.overallStatus === 'done' ? 'filled' : 'outlined'}
                        label={row.overallStatus || 'not_started'}
                    />
                ),
            },
            {
                id: 'viewDetails',
                label: 'View Details',
                align: 'center',
                render: (row) => (
                    <Tooltip title="View Details">
                        <IconButton
                            size="small"
                            color="primary"
                            onClick={() => setSelectedArticleId(row.id)}
                        >
                            <VisibilityIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                ),
            },
        ];
    }, []);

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
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    justifyContent: 'space-between',
                    alignItems: { xs: 'flex-start', sm: 'center' },
                    gap: 2,
                    mb: 3,
                }}
            >
                <Box>
                    <Typography
                        sx={{
                            fontFamily: 'Georgia, "Times New Roman", serif',
                            textTransform: 'uppercase',
                            color: 'text.primary',
                            fontSize: { xs: 28, md: 44 },
                            fontWeight: 500,
                            letterSpacing: 1,
                        }}
                    >
                        Articles
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Track SKU lifecycle steps and linked shoot work orders.
                    </Typography>
                </Box>
                <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={() => setOpenCreate(true)}
                    sx={{
                        borderRadius: '12px',
                        height: 55,
                        minWidth: 220,
                        fontWeight: 500,
                        boxShadow: '0 2px 6px rgba(82,124,153,0.35)',
                        flexShrink: 0,
                    }}
                >
                    New Article
                </Button>
            </Box>

            {isError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || 'Failed to load articles.'}
                </Alert>
            )}

            <FilterBar
                searchValue={search}
                searchPlaceholder="Search SKU or name..."
                onSearchChange={(val) => {
                    setSearch(val);
                    setPage(0);
                }}
                filters={statusFilterConfig}
                onFilterChange={(key, val) => {
                    setFilters((prev) => ({ ...prev, [key]: val }));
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
                rows={articles}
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
                    <DialogTitle fontWeight={600}>Create Article</DialogTitle>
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