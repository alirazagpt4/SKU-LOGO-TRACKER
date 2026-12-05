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
    Link,
    Menu,
    MenuItem,
    Select,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import CancelIcon from '@mui/icons-material/Cancel';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import VisibilityIcon from '@mui/icons-material/Visibility';
import FilterBar from '../components/FilterBar';
import DataTable from '../components/DataTable';
import { useAuth } from '../context/AuthContext';
import { useArticles } from '../hooks/useArticles';
import {
    useAddSocialItem,
    useAgenciesList,
    useContentTypes,
    useCreateWorkOrder,
    useEligibleSocialArticles,
    useUpdateWorkOrder,
    useWorkOrders,
} from '../hooks/useWorkOrders';

const INITIAL_FILTERS = {
    category: 'all',
    qaStatus: 'all',
};

const INITIAL_FORM = {
    articleId: '',
    agencyId: '',
    category: 'web_shoot',
};

const INITIAL_SOCIAL_ITEM_FORM = {
    articleId: '',
    contentTypeId: '',
    postLink: '',
    qaNote: '',
};

const QA_COLOR = {
    pending: 'default',
    approved: 'primary',
    rejected: 'error',
};

const CATEGORY_META = {
    web_shoot: { label: 'Web Shoot', color: 'primary' },
    ai_web_shoot: { label: 'AI Shoot', color: 'secondary' },
    social_media: { label: 'Social Media', color: 'info' },
};

function getSocialItems(row) {
    if (Array.isArray(row?.socialItems)) return row.socialItems;
    if (Array.isArray(row?.social_items)) return row.social_items;
    if (Array.isArray(row?.items)) return row.items;
    return [];
}

function getContentTypeLabel(item, contentTypesById) {
    if (typeof item?.contentType === 'string') return item.contentType;
    if (item?.contentType?.label || item?.contentType?.name || item?.contentType?.key) {
        return item.contentType.label || item.contentType.name || item.contentType.key;
    }
    const matched = contentTypesById.get(item?.contentTypeId);
    return matched?.label || matched?.name || matched?.key || item?.contentTypeId || 'Social Item';
}

export default function WorkOrdersPage() {
    const { isAdmin, isAgencyScoped, agencyId } = useAuth();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [openCreate, setOpenCreate] = useState(false);

    const [form, setForm] = useState({
        ...INITIAL_FORM,
        agencyId: isAgencyScoped ? agencyId : '',
    });

    const [socialTargetWo, setSocialTargetWo] = useState(null);
    const [socialForm, setSocialForm] = useState(INITIAL_SOCIAL_ITEM_FORM);
    const [viewItemsWo, setViewItemsWo] = useState(null);

    const [menuState, setMenuState] = useState({ anchorEl: null, row: null });

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        if (filters.category !== 'all') p.category = filters.category;
        if (filters.qaStatus !== 'all') p.qaStatus = filters.qaStatus;
        return p;
    }, [search, filters]);

    const isSocialCreate = form.category === 'social_media';

    const { workOrders, isLoading, isError, error } = useWorkOrders(queryParams);
    const { contentTypes, isLoading: isLoadingContentTypes } = useContentTypes();
    const { eligibleArticles, isLoading: isLoadingEligible } = useEligibleSocialArticles();
    const { articles } = useArticles();
    const { agencies } = useAgenciesList();
    const createMutation = useCreateWorkOrder();
    const updateMutation = useUpdateWorkOrder();
    const addSocialItemMutation = useAddSocialItem();

    const contentTypesById = useMemo(() => {
        const map = new Map();
        for (const ct of contentTypes) {
            if (ct?.id != null) map.set(ct.id, ct);
            if (ct?.key != null) map.set(ct.key, ct);
        }
        return map;
    }, [contentTypes]);

    const selectableArticles = isSocialCreate ? eligibleArticles : articles;

    const filterConfig = [
        {
            key: 'category',
            label: 'Category',
            value: filters.category,
            options: [
                { label: 'All Categories', value: 'all' },
                { label: 'Web Shoot', value: 'web_shoot' },
                { label: 'AI Shoot', value: 'ai_web_shoot' },
                { label: 'Social Media', value: 'social_media' },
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

    const handleOpenRowMenu = (event, row) => {
        event.stopPropagation();
        setMenuState({ anchorEl: event.currentTarget, row });
    };

    const handleCloseRowMenu = () => {
        setMenuState({ anchorEl: null, row: null });
    };

    const handleOpenSocialModal = (row) => {
        addSocialItemMutation.reset();
        setSocialTargetWo(row);
        setSocialForm({
            articleId: row.articleId || row.article?.id || '',
            contentTypeId: '',
            postLink: '',
            qaNote: '',
        });
    };

    const handleCloseSocialModal = () => {
        if (addSocialItemMutation.isPending) return;
        setSocialTargetWo(null);
        setSocialForm(INITIAL_SOCIAL_ITEM_FORM);
    };

    const handleSocialItemSubmit = async (e) => {
        e.preventDefault();
        if (!socialTargetWo?.id) return;

        await addSocialItemMutation.mutateAsync({
            workOrderId: socialTargetWo.id,
            payload: {
                articleId: socialForm.articleId,
                contentTypeId: socialForm.contentTypeId,
                postLink: socialForm.postLink.trim(),
                qaNote: socialForm.qaNote.trim(),
            },
        });

        setSocialTargetWo(null);
        setSocialForm(INITIAL_SOCIAL_ITEM_FORM);
    };

    const getRowActions = (row) => {
        const list = [];
        const items = getSocialItems(row);

        if (row.category === 'social_media') {
            list.push({
                key: 'view',
                label: `View Items (${items.length})`,
                icon: <VisibilityIcon fontSize="small" />,
                color: 'default',
                disabled: false,
                onClick: () => setViewItemsWo(row),
            });
            list.push({
                key: 'add-social',
                label: 'Add Social Item',
                icon: <AddPhotoAlternateIcon fontSize="small" color="info" />,
                color: 'info',
                disabled: addSocialItemMutation.isPending,
                onClick: () => handleOpenSocialModal(row),
            });
        }

        if (isAdmin) {
            list.push({
                key: 'approve',
                label: 'Approve QA',
                icon: <CheckCircleIcon fontSize="small" color="primary" />,
                color: 'primary',
                disabled: row.qaStatus === 'approved' || updateMutation.isPending,
                onClick: () => handleQaAction(row.id, 'approved'),
            });
            list.push({
                key: 'reject',
                label: 'Reject QA',
                icon: <CancelIcon fontSize="small" color="error" />,
                color: 'error',
                disabled: row.qaStatus === 'rejected' || updateMutation.isPending,
                onClick: () => handleQaAction(row.id, 'rejected'),
            });
        }

        return list;
    };

    const columns = [
        {
            id: 'article',
            label: 'Article / SKU',
            minWidth: 190,
            render: (row) => (
                <Box
                    sx={{
                        minHeight: 38,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                    }}
                >
                    <Typography variant="body2" fontWeight={600} color="primary.main" noWrap>
                        {row.article?.skuCode || row.articleId}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                        {row.article?.name || '—'}
                    </Typography>
                </Box>
            ),
        },
        {
            id: 'category',
            label: 'Category',
            minWidth: 150,
            render: (row) => {
                const meta = CATEGORY_META[row.category] || {
                    label: row.category || '-',
                    color: 'default',
                };
                return (
                    <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 38 }}>
                        <Chip size="small" variant="outlined" color={meta.color} label={meta.label} />
                    </Box>
                );
            },
        },
        {
            id: 'agency',
            label: 'Agency',
            minWidth: 170,
            render: (row) => (
                <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 38 }}>
                    <Typography variant="body2" noWrap>
                        {row.agency?.name || row.agencyId || '-'}
                    </Typography>
                </Box>
            ),
        },
        {
            id: 'qaStatus',
            label: 'QA Status',
            minWidth: 130,
            render: (row) => (
                <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 38 }}>
                    <Chip
                        size="small"
                        color={QA_COLOR[row.qaStatus] || 'default'}
                        label={row.qaStatus || 'pending'}
                    />
                </Box>
            ),
        },
        {
            id: 'actions',
            label: 'Actions',
            align: 'right',
            minWidth: 130,
            render: (row) => {
                const actions = getRowActions(row);

                return (
                    <Box
                        sx={{
                            minHeight: 38,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            pr: 0.5,
                        }}
                    >
                        {actions.length === 0 ? (
                            <Typography variant="caption" color="text.secondary" noWrap>
                                Admin only
                            </Typography>
                        ) : actions.length > 3 ? (
                            <Tooltip title="More actions">
                                <IconButton size="small" onClick={(e) => handleOpenRowMenu(e, row)}>
                                    <MoreVertIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        ) : (
                            <Stack direction="row" spacing={0.5} alignItems="center">
                                {actions.map((act) => (
                                    <Tooltip key={act.key} title={act.label}>
                                        <span>
                                            <IconButton
                                                size="small"
                                                color={act.color}
                                                disabled={act.disabled}
                                                onClick={act.onClick}
                                            >
                                                {act.icon}
                                            </IconButton>
                                        </span>
                                    </Tooltip>
                                ))}
                            </Stack>
                        )}
                    </Box>
                );
            },
        },
    ];

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        await createMutation.mutateAsync({
            articleId: form.articleId,
            agencyId: isAgencyScoped ? agencyId : form.agencyId,
            category: form.category,
        });
        setForm({
            ...INITIAL_FORM,
            agencyId: isAgencyScoped ? agencyId : '',
        });
        setOpenCreate(false);
    };

    const menuRowActions = menuState.row ? getRowActions(menuState.row) : [];
    const viewedItems = viewItemsWo ? getSocialItems(viewItemsWo) : [];

    return (
        <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5 }}>
                <Box>
                    <Typography variant="h5" fontWeight={600}>
                        Work Orders
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Manage shoot assignments, social posts, and QA approvals.
                    </Typography>
                </Box>
                <Button
                    variant="contained"
                    color="primary"
                    startIcon={<AddIcon />}
                    onClick={() => {
                        createMutation.reset();
                        setOpenCreate(true);
                    }}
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

            <Box
                sx={{
                    '& .MuiTableCell-root': {
                        verticalAlign: 'middle',
                    },
                    '& .MuiTableCell-head': {
                        fontWeight: 600,
                    },
                }}
            >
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
            </Box>

            <Menu
                anchorEl={menuState.anchorEl}
                open={Boolean(menuState.anchorEl)}
                onClose={handleCloseRowMenu}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
                {menuRowActions.map((act) => (
                    <MenuItem
                        key={act.key}
                        disabled={act.disabled}
                        onClick={() => {
                            handleCloseRowMenu();
                            act.onClick();
                        }}
                    >
                        <Stack direction="row" spacing={1.25} alignItems="center">
                            {act.icon}
                            <Typography variant="body2">{act.label}</Typography>
                        </Stack>
                    </MenuItem>
                ))}
            </Menu>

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
                            <InputLabel>Category</InputLabel>
                            <Select
                                label="Category"
                                value={form.category}
                                onChange={(e) => {
                                    const nextCat = e.target.value;
                                    setForm((f) => ({
                                        ...f,
                                        category: nextCat,
                                        articleId: '',
                                    }));
                                }}
                            >
                                <MenuItem value="web_shoot">Web Shoot</MenuItem>
                                <MenuItem value="ai_web_shoot">AI Shoot</MenuItem>
                                <MenuItem value="social_media">Social Media</MenuItem>
                            </Select>
                        </FormControl>

                        <FormControl size="small" required>
                            <InputLabel>Article (SKU)</InputLabel>
                            <Select
                                label="Article (SKU)"
                                value={form.articleId}
                                disabled={isSocialCreate && isLoadingEligible}
                                onChange={(e) => setForm((f) => ({ ...f, articleId: e.target.value }))}
                            >
                                {selectableArticles.map((a) => (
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

            <Dialog open={Boolean(socialTargetWo)} onClose={handleCloseSocialModal} fullWidth maxWidth="xs">
                <Box component="form" onSubmit={handleSocialItemSubmit}>
                    <DialogTitle fontWeight={600}>Add Social Item</DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {addSocialItemMutation.isError && (
                            <Alert severity="error">
                                {addSocialItemMutation.error?.message || 'Could not add social item.'}
                            </Alert>
                        )}

                        <FormControl size="small" required>
                            <InputLabel>Article (SKU)</InputLabel>
                            <Select
                                label="Article (SKU)"
                                value={socialForm.articleId}
                                disabled={isLoadingEligible}
                                onChange={(e) => setSocialForm((f) => ({ ...f, articleId: e.target.value }))}
                            >
                                {(eligibleArticles.length ? eligibleArticles : articles).map((a) => (
                                    <MenuItem key={a.id} value={a.id}>
                                        {a.skuCode} — {a.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <FormControl size="small" required>
                            <InputLabel>Content Type</InputLabel>
                            <Select
                                label="Content Type"
                                value={socialForm.contentTypeId}
                                disabled={isLoadingContentTypes}
                                onChange={(e) => setSocialForm((f) => ({ ...f, contentTypeId: e.target.value }))}
                            >
                                {contentTypes.map((ct) => (
                                    <MenuItem key={ct.id} value={ct.id}>
                                        {ct.label || ct.name || ct.key}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <TextField
                            size="small"
                            label="Post Link"
                            type="url"
                            required
                            placeholder="https://www.instagram.com/reel/..."
                            value={socialForm.postLink}
                            onChange={(e) => setSocialForm((f) => ({ ...f, postLink: e.target.value }))}
                        />

                        <TextField
                            size="small"
                            label="QA Note"
                            multiline
                            minRows={2}
                            value={socialForm.qaNote}
                            onChange={(e) => setSocialForm((f) => ({ ...f, qaNote: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2 }}>
                        <Button onClick={handleCloseSocialModal} disabled={addSocialItemMutation.isPending}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="contained" disabled={addSocialItemMutation.isPending}>
                            {addSocialItemMutation.isPending ? 'Saving...' : 'Add Item'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            <Dialog open={Boolean(viewItemsWo)} onClose={() => setViewItemsWo(null)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ px: 3, py: 2 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                        <Box>
                            <Typography variant="h6" fontWeight={600} lineHeight={1.25}>
                                Social Items — {viewItemsWo?.article?.skuCode || viewItemsWo?.id}
                            </Typography>
                            {viewItemsWo?.article?.name && (
                                <Typography variant="caption" color="text.secondary">
                                    {viewItemsWo.article.name}
                                </Typography>
                            )}
                        </Box>
                        <Chip
                            size="small"
                            color="info"
                            variant="outlined"
                            label={`${viewedItems.length} ${viewedItems.length === 1 ? 'Item' : 'Items'}`}
                        />
                    </Stack>
                </DialogTitle>
                <DialogContent dividers sx={{ px: 3, py: 2.5, bgcolor: 'grey.50' }}>
                    {viewedItems.length === 0 ? (
                        <Box sx={{ py: 3, textAlign: 'center' }}>
                            <Typography variant="body2" color="text.secondary">
                                No social items attached to this work order yet.
                            </Typography>
                        </Box>
                    ) : (
                        <Stack spacing={1.75}>
                            {viewedItems.map((item, idx) => (
                                <Box
                                    key={item.id || `${viewItemsWo?.id}-${idx}`}
                                    sx={{
                                        p: 2,
                                        borderRadius: 1.5,
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        bgcolor: 'background.paper',
                                    }}
                                >
                                    <Stack
                                        direction="row"
                                        justifyContent="space-between"
                                        alignItems="center"
                                        spacing={1.5}
                                    >
                                        <Stack direction="row" spacing={1.25} alignItems="center">
                                            <Chip
                                                size="small"
                                                label={`#${idx + 1}`}
                                                variant="outlined"
                                            />
                                            <Chip
                                                size="small"
                                                color="info"
                                                variant="outlined"
                                                label={getContentTypeLabel(item, contentTypesById)}
                                            />
                                        </Stack>
                                        {item.postLink && (
                                            <Link
                                                href={item.postLink}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                underline="hover"
                                                sx={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 0.5,
                                                    fontSize: '0.8125rem',
                                                    fontWeight: 600,
                                                    flexShrink: 0,
                                                }}
                                            >
                                                Open Post <OpenInNewIcon fontSize="inherit" />
                                            </Link>
                                        )}
                                    </Stack>

                                    {item.postLink && (
                                        <Box
                                            sx={{
                                                mt: 1.25,
                                                px: 1.25,
                                                py: 0.75,
                                                borderRadius: 1,
                                                bgcolor: 'grey.50',
                                                border: '1px solid',
                                                borderColor: 'divider',
                                            }}
                                        >
                                            <Typography
                                                variant="caption"
                                                color="text.secondary"
                                                sx={{ wordBreak: 'break-all' }}
                                            >
                                                {item.postLink}
                                            </Typography>
                                        </Box>
                                    )}

                                    {item.qaNote && (
                                        <Box
                                            sx={{
                                                mt: 1.25,
                                                pt: 1.25,
                                                borderTop: '1px solid',
                                                borderColor: 'divider',
                                            }}
                                        >
                                            <Typography variant="caption" color="text.secondary" display="block">
                                                QA Note
                                            </Typography>
                                            <Typography variant="body2" sx={{ mt: 0.25 }}>
                                                {item.qaNote}
                                            </Typography>
                                        </Box>
                                    )}
                                </Box>
                            ))}
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 3, py: 1.5 }}>
                    <Button onClick={() => setViewItemsWo(null)} variant="outlined" size="small">
                        Close
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}