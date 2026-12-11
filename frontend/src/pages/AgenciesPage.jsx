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
    Switch,
    TextField,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import FilterBar from '../components/FilterBar';
import DataTable from '../components/DataTable';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { frostedButtonSx } from '../theme/theme';
import { useAuth } from '../context/AuthContext';
import { useAgencies, useCreateAgency, useUpdateAgency } from '../hooks/useAgencies';

const INITIAL_FILTERS = {
    status: 'all',
};

const INITIAL_FORM = {
    name: '',
};

function getAgencyActiveState(row) {
    return Boolean(row.active ?? row.isActive ?? row.status !== 'inactive');
}

export default function AgenciesPage() {
    const { isAdmin } = useAuth();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);

    const { agencies, isLoading, isError, error } = useAgencies();
    const createMutation = useCreateAgency();
    const updateMutation = useUpdateAgency();

    const filteredAgencies = useMemo(() => {
        const term = search.trim().toLowerCase();

        return agencies.filter((row) => {
            const isActive = getAgencyActiveState(row);

            if (filters.status === 'active' && !isActive) return false;
            if (filters.status === 'inactive' && isActive) return false;

            if (term) {
                const nameMatch = (row.name || '').toLowerCase().includes(term);
                if (!nameMatch) return false;
            }

            return true;
        });
    }, [agencies, search, filters.status]);

    const filterConfig = [
        {
            key: 'status',
            label: 'Status',
            value: filters.status,
            options: [
                { label: 'All Agencies', value: 'all' },
                { label: 'Active', value: 'active' },
                { label: 'Inactive', value: 'inactive' },
            ],
        },
    ];

    const handleToggleActive = (row) => {
        const currentActive = getAgencyActiveState(row);
        updateMutation.mutate({
            id: row.id,
            payload: { active: !currentActive },
        });
    };

    const columns = [
        {
            id: 'name',
            label: 'Agency Name',
            render: (row) => (
                <Typography variant="body2" color="primary.main" sx={{ fontWeight: 600 }}>
                    {row.name}
                </Typography>
            ),
        },
        {
            id: 'workOrders',
            label: 'Work Orders',
            align: 'center',
            render: (row) => row._count?.workOrders ?? 0,
        },
        {
            id: 'status',
            label: 'Status',
            render: (row) => {
                const isActive = getAgencyActiveState(row);
                return (
                    <Chip
                        size="small"
                        color={isActive ? 'success' : 'default'}
                        variant={isActive ? 'filled' : 'outlined'}
                        label={isActive ? 'Active' : 'Inactive'}
                    />
                );
            },
        },
        {
            id: 'toggle',
            label: 'Enabled',
            align: 'right',
            render: (row) => {
                const isActive = getAgencyActiveState(row);
                return (
                    <Switch
                        size="small"
                        color="success"
                        checked={isActive}
                        disabled={!isAdmin || updateMutation.isPending}
                        onChange={() => handleToggleActive(row)}
                    />
                );
            },
        },
    ];

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        await createMutation.mutateAsync({
            name: form.name.trim(),
        });
        setForm(INITIAL_FORM);
        setOpenCreate(false);
    };

    return (
        <Box>
            <PageHeaderBanner
                eyebrow="SKU Tracker / Agencies"
                title="Agencies"
                subtitle="Manage shoot agencies and work order assignment availability."
                action={
                    isAdmin && (
                        <Button
                            variant="contained"
                            startIcon={<AddIcon />}
                            onClick={() => setOpenCreate(true)}
                            sx={{ height: 46, minWidth: 180, ...frostedButtonSx }}
                        >
                            New Agency
                        </Button>
                    )
                }
            />

            {(isError || updateMutation.isError) && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || updateMutation.error?.message || 'Agency request failed.'}
                </Alert>
            )}

            <FilterBar
                searchValue={search}
                searchPlaceholder="Search agency name..."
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
                rows={filteredAgencies}
                loading={isLoading}
                emptyMessage="No agencies match the current filters."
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
                    <DialogTitle sx={{ fontWeight: 600 }}>Create Agency</DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {createMutation.isError && (
                            <Alert severity="error">
                                {createMutation.error?.message || 'Could not create agency.'}
                            </Alert>
                        )}
                        <TextField
                            label="Agency Name"
                            size="small"
                            required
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
        </Box>
    );
}