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
    FormControl,
    IconButton,
    InputLabel,
    MenuItem,
    Select,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import FilterBar from '../components/FilterBar';
import DataTable from '../components/DataTable';
import { useAuth } from '../context/AuthContext';
import { useArticles } from '../hooks/useArticles';
import {
    useAgenciesList,
    useCreateWorkOrder,
    useUpdateWorkOrder,
    useWorkOrders,
} from '../hooks/useWorkOrders';

const INITIAL_FILTERS = {
    category: 'all',
    qaStatus: 'all',
};

const QA_COLOR = {
    pending: 'default',
    approved: 'primary',
    rejected: 'error',
};

export default function WorkOrdersPage() {
    const { isAdmin, isAgencyScoped, agencyId } = useAuth();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);

    const [form, setForm] = useState({
        articleId: '',
        agencyId: isAgencyScoped ? agencyId : '',
        category: 'web_shoot',
        notes: '',
    });

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        if (filters.category !== 'all') p.category = filters.category;
        if (filters.qaStatus !== 'all') p.qaStatus = filters.qaStatus;
        return p;
    }, [search, filters]);

    const { workOrders, isLoading, isError, error } = useWorkOrders(queryParams);
    const { articles } = useArticles();
    const { agencies } = useAgenciesList();
    const createMutation = useCreateWorkOrder();
    const updateMutation = useUpdateWorkOrder();

    const filterConfig = [
        {
            key: 'category',
            label: 'Category',
            value: filters.category,
            options: [
                { label: 'All Categories', value: 'all' },
                { label: 'Web Shoot', value: 'web_shoot' },
                { label: 'AI Shoot', value: 'ai_shoot' },
            ],
        },
        {
            key: 'qaStatus',
            label: 'QA Status',
            value: filters.qaStatus,
            options: [
                { label: 'All QA Statuses', value: 'all' },
                { label: 'Pending', value: 'pending' },
                { label: 'Approved', value: 'approved' },
                { label: 'Rejected', value: 'rejected' },
            ],
        },
    ];

    const handleQaAction = (id, qaStatus) => {
        updateMutation.mutate({ id, payload: { qaStatus } });
    };

    const columns = [
        {
            id: 'article',
            label: 'Article / SKU',
            render: (row) => (
                <Box>
                    <Typography variant="body2" fontWeight={600} color="primary.main">
                        {row.article?.skuCode || row.articleId}
                    </Typography>
                    {row.article?.name && (
                        <Typography variant="caption" color="text.secondary">
                            {row.article.name}
                        </Typography>
                    )}
                </Box>
            ),
        },
        {
            id: 'category',
            label: 'Category',
            render: (row) => (
                <Chip
                    size="small"
                    variant="outlined"
                    color={row.category === 'ai_shoot' ? 'secondary' : 'primary'}
                    label={row.category === 'ai_shoot' ? 'AI Shoot' : 'Web Shoot'}
                />
            ),
        },
        {
            id: 'agency',
            label: 'Agency',
            render: (row) => row.agency?.name || row.agencyId || '-',
        },
        {
            id: 'qaStatus',
            label: 'QA Status',
            render: (row) => (
                <Chip
                    size="small"
                    color={QA_COLOR[row.qaStatus] || 'default'}
                    label={row.qaStatus || 'pending'}
                />
            ),
        },
        {
            id: 'actions',
            label: 'QA Actions',
            align: 'right',
            render: (row) =>
                isAdmin ? (
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                        <Tooltip title="Approve QA">
                            <span>
                                <IconButton
                                    size="small"
                                    color="primary"
                                    disabled={row.qaStatus === 'approved' || updateMutation.isPending}
                                    onClick={() => handleQaAction(row.id, 'approved')}
                                >
                                    <CheckCircleIcon fontSize="small" />
                                </IconButton>
                            </span>
                        </Tooltip>
                        <Tooltip title="Reject QA">
                            <span>
                                <IconButton
                                    size="small"
                                    color="error"
                                    disabled={row.qaStatus === 'rejected' || updateMutation.isPending}
                                    onClick={() => handleQaAction(row.id, 'rejected')}
                                >
                                    <CancelIcon fontSize="small" />
                                </IconButton>
                            </span>
                        </Tooltip>
                    </Stack>
                ) : (
                    <Typography variant="caption" color="text.secondary">
                        Admin only
                    </Typography>
                ),
        },
    ];

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        await createMutation.mutateAsync({
            articleId: form.articleId,
            agencyId: isAgencyScoped ? agencyId : form.agencyId,
            category: form.category,
            notes: form.notes.trim() || undefined,
        });
        setForm({
            articleId: '',
            agencyId: isAgencyScoped ? agencyId : '',
            category: 'web_shoot',
            notes: '',
        });
        setOpenCreate(false);
    };

    return (
        <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5 }}>
                <Box>
                    <Typography variant="h5" fontWeight={600}>
                        Work Orders
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Manage shoot assignments and QA approvals.
                    </Typography>
                </Box>
                <Button
                    variant="contained"
                    color="primary"
                    startIcon={<AddIcon />}
                    onClick={() => setOpenCreate(true)}
                >
                    New Work Order
                </Button>
            </Box>

            {(isError || updateMutation.isError) && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || updateMutation.error?.message || 'Work order request failed.'}
                </Alert>
            )}

            <FilterBar
                searchValue={search}
                searchPlaceholder="Search SKU or notes..."
                onSearchChange={(val) => {
                    setSearch(val);
                    setPage(0);
                }}
                filters={filterConfig}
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
                rows={workOrders}
                loading={isLoading}
                emptyMessage="No work orders match the current filters."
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
                    <DialogTitle fontWeight={600}>Create Work Order</DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {createMutation.isError && (
                            <Alert severity="error">
                                {createMutation.error?.message || 'Could not create work order.'}
                            </Alert>
                        )}

                        <FormControl size="small" required>
                            <InputLabel>Article (SKU)</InputLabel>
                            <Select
                                label="Article (SKU)"
                                value={form.articleId}
                                onChange={(e) => setForm((f) => ({ ...f, articleId: e.target.value }))}
                            >
                                {articles.map((a) => (
                                    <MenuItem key={a.id} value={a.id}>
                                        {a.skuCode} — {a.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <FormControl size="small" required disabled={isAgencyScoped}>
                            <InputLabel>Agency</InputLabel>
                            <Select
                                label="Agency"
                                value={isAgencyScoped ? agencyId : form.agencyId}
                                onChange={(e) => setForm((f) => ({ ...f, agencyId: e.target.value }))}
                            >
                                {agencies.map((ag) => (
                                    <MenuItem key={ag.id} value={ag.id}>
                                        {ag.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <FormControl size="small" required>
                            <InputLabel>Category</InputLabel>
                            <Select
                                label="Category"
                                value={form.category}
                                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                            >
                                <MenuItem value="web_shoot">Web Shoot</MenuItem>
                                <MenuItem value="ai_shoot">AI Shoot</MenuItem>
                            </Select>
                        </FormControl>

                        <TextField
                            label="Notes (Optional)"
                            size="small"
                            multiline
                            rows={2}
                            value={form.notes}
                            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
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
        </Box>
    );
}