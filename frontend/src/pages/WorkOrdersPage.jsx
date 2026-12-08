import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Card,
    CardActionArea,
    CardContent,
    Checkbox,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControl,
    FormControlLabel,
    InputAdornment,
    InputLabel,
    Link,
    MenuItem,
    Select,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TablePagination,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SearchIcon from '@mui/icons-material/Search';
import ShareIcon from '@mui/icons-material/Share';
import { useAuth } from '../context/AuthContext';
import { useArticles } from '../hooks/useArticles';
import {
    useAddShootItem,
    useAddSocialItem,
    useAgenciesList,
    useContentTypes,
    useCreateWorkOrder,
    useEligibleShootArticles,
    useEligibleSocialArticles,
    useUpdateShootItem,
    useUpdateSocialItem,
    useUpdateWorkOrder,
    useWorkOrders,
} from '../hooks/useWorkOrders';

const INITIAL_FILTERS = {
    category: 'all',
    qaStatus: 'all',
};

const INITIAL_FORM = {
    agencyId: '',
    category: 'social_media',
};

const QA_COLOR = {
    pending: 'default',
    approved: 'primary',
    rejected: 'error',
};

const CATEGORY_META = {
    web_shoot: { label: 'Web Shoot', color: 'primary' },
    social_media: { label: 'Social Media', color: 'info' },
};

const EMPTY_TYPE_ROW = { checked: false, size: '', color: '', price: '' };
const EMPTY_ARTICLE_ROW = { checked: false, types: {} };

function getSocialItems(row) {
    if (Array.isArray(row?.socialItems)) return row.socialItems;
    return [];
}

function getShootItems(row) {
    if (Array.isArray(row?.shootItems)) return row.shootItems;
    return [];
}

function getRowItems(row) {
    return row?.category === 'web_shoot' ? getShootItems(row) : getSocialItems(row);
}

function getDistinctItemArticles(items) {
    const map = new Map();
    for (const item of items) {
        const sku = item?.article?.skuCode;
        if (sku && !map.has(sku)) map.set(sku, item.article);
    }
    return Array.from(map.values());
}

function getContentTypeLabel(item, contentTypesById) {
    if (item?.contentType?.label || item?.contentType?.name || item?.contentType?.key) {
        return item.contentType.label || item.contentType.name || item.contentType.key;
    }
    const matched = contentTypesById.get(item?.contentTypeId);
    return matched?.label || matched?.name || matched?.key || item?.contentTypeId || 'Social Item';
}

function getItemTypeLabel(item, category, contentTypesById) {
    if (category === 'web_shoot') {
        return item.shootType === 'web_shoot' ? 'Web Shoot' : 'AI Shoot';
    }
    return getContentTypeLabel(item, contentTypesById);
}

function getTypeOptions(category, contentTypes) {
    if (category === 'web_shoot') {
        return [
            { key: 'web_shoot', label: 'Web Shoot' },
            { key: 'ai_shoot', label: 'AI Shoot' },
        ];
    }
    return contentTypes.map((ct) => ({ key: ct.id, label: ct.label || ct.name || ct.key }));
}

export default function WorkOrdersPage() {
    const { isAgencyScoped, agencyId } = useAuth();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const [typeChoiceOpen, setTypeChoiceOpen] = useState(false);
    const [openCreate, setOpenCreate] = useState(false);
    const [form, setForm] = useState({
        ...INITIAL_FORM,
        agencyId: isAgencyScoped ? agencyId : '',
    });
    const [itemSelections, setItemSelections] = useState({});
    const [createFormError, setCreateFormError] = useState('');

    const [addTargetWo, setAddTargetWo] = useState(null);
    const [addItemForm, setAddItemForm] = useState({ articleId: '', typeKey: '', size: '', color: '', price: '' });

    const [viewItemsWo, setViewItemsWo] = useState(null);
    const [editingItemId, setEditingItemId] = useState(null);
    const [editForm, setEditForm] = useState(null);
    const [rejectingItemId, setRejectingItemId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [liveLinkDrafts, setLiveLinkDrafts] = useState({});

    const queryParams = useMemo(() => {
        const p = {};
        if (search.trim()) p.q = search.trim();
        if (filters.category !== 'all') p.category = filters.category;
        if (filters.qaStatus !== 'all') p.qaStatus = filters.qaStatus;
        return p;
    }, [search, filters]);

    const isSocial = form.category === 'social_media';

    const { workOrders, isLoading, isError, error } = useWorkOrders(queryParams);
    const { contentTypes, isLoading: isLoadingContentTypes } = useContentTypes();
    const { eligibleArticles: eligibleSocialArticles, isLoading: isLoadingEligibleSocial } =
        useEligibleSocialArticles();
    const { eligibleShootArticles, isLoading: isLoadingEligibleShoot } = useEligibleShootArticles();
    const { articles } = useArticles();
    const { agencies } = useAgenciesList();
    const createMutation = useCreateWorkOrder();
    const updateMutation = useUpdateWorkOrder();
    const addSocialItemMutation = useAddSocialItem();
    const addShootItemMutation = useAddShootItem();
    const updateSocialItemMutation = useUpdateSocialItem();
    const updateShootItemMutation = useUpdateShootItem();

    const contentTypesById = useMemo(() => {
        const map = new Map();
        for (const ct of contentTypes) {
            if (ct?.id != null) map.set(ct.id, ct);
            if (ct?.key != null) map.set(ct.key, ct);
        }
        return map;
    }, [contentTypes]);

    const eligibleArticles = isSocial ? eligibleSocialArticles : eligibleShootArticles;
    const isLoadingEligible = isSocial ? isLoadingEligibleSocial : isLoadingEligibleShoot;
    const typeOptions = getTypeOptions(form.category, contentTypes);

    const addItemMutation = isSocial ? addSocialItemMutation : addShootItemMutation;
    const activeUpdateMutation = viewItemsWo?.category === 'web_shoot' ? updateShootItemMutation : updateSocialItemMutation;

    const toggleArticleSelection = (articleId) => {
        setCreateFormError('');
        setItemSelections((prev) => {
            const current = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const nextChecked = !current.checked;
            return {
                ...prev,
                [articleId]: nextChecked ? { ...current, checked: true } : EMPTY_ARTICLE_ROW,
            };
        });
    };

    const toggleItemType = (articleId, typeKey) => {
        setCreateFormError('');
        setItemSelections((prev) => {
            const article = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const currentType = article.types[typeKey] ?? EMPTY_TYPE_ROW;
            const nextChecked = !currentType.checked;
            return {
                ...prev,
                [articleId]: {
                    ...article,
                    types: {
                        ...article.types,
                        [typeKey]: nextChecked ? { ...currentType, checked: true } : EMPTY_TYPE_ROW,
                    },
                },
            };
        });
    };

    const updateItemTypeField = (articleId, typeKey, field, value) => {
        setItemSelections((prev) => {
            const article = prev[articleId] ?? EMPTY_ARTICLE_ROW;
            const currentType = article.types[typeKey] ?? EMPTY_TYPE_ROW;
            return {
                ...prev,
                [articleId]: {
                    ...article,
                    types: { ...article.types, [typeKey]: { ...currentType, [field]: value } },
                },
            };
        });
    };

    const checkedArticleIds = Object.entries(itemSelections)
        .filter(([, row]) => row.checked)
        .map(([articleId]) => articleId);

    const filterConfig = [
        {
            key: 'category',
            label: 'Category',
            value: filters.category,
            options: [
                { label: 'All Categories', value: 'all' },
                { label: 'Web Shoot', value: 'web_shoot' },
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

    const handleOpenAddItemModal = (row) => {
        addSocialItemMutation.reset();
        addShootItemMutation.reset();
        setAddTargetWo(row);
        setAddItemForm({ articleId: row.articleId || row.article?.id || '', typeKey: '', size: '', color: '', price: '' });
    };

    const handleCloseAddItemModal = () => {
        if (addSocialItemMutation.isPending || addShootItemMutation.isPending) return;
        setAddTargetWo(null);
    };

    const handleAddItemSubmit = async (e) => {
        e.preventDefault();
        if (!addTargetWo?.id) return;

        const payload = {
            articleId: addItemForm.articleId,
            size: addItemForm.size.trim(),
            color: addItemForm.color.trim() || null,
            price: addItemForm.price.trim() ? Number(addItemForm.price) : null,
        };

        if (addTargetWo.category === 'web_shoot') {
            payload.shootType = addItemForm.typeKey;
            await addShootItemMutation.mutateAsync({ workOrderId: addTargetWo.id, payload });
        } else {
            payload.contentTypeId = addItemForm.typeKey;
            await addSocialItemMutation.mutateAsync({ workOrderId: addTargetWo.id, payload });
        }

        setAddTargetWo(null);
    };

    const startEditItem = (item) => {
        setRejectingItemId(null);
        setEditingItemId(item.id);
        setEditForm({
            articleId: item.articleId || item.article?.id || '',
            agencyId: item.agencyId || item.agency?.id || '',
            typeKey: viewItemsWo?.category === 'web_shoot' ? item.shootType : item.contentTypeId || item.contentType?.id || '',
            size: item.size || '',
            color: item.color || '',
            price: item.price != null ? String(item.price) : '',
        });
    };

    const cancelEditItem = () => {
        setEditingItemId(null);
        setEditForm(null);
    };

    const saveEditItem = async () => {
        if (!editForm.size.trim()) return;
        const payload = {
            articleId: editForm.articleId,
            agencyId: editForm.agencyId,
            size: editForm.size.trim(),
            color: editForm.color.trim() || null,
            price: editForm.price.trim() ? Number(editForm.price) : null,
        };
        if (viewItemsWo?.category === 'web_shoot') {
            payload.shootType = editForm.typeKey;
        } else {
            payload.contentTypeId = editForm.typeKey;
        }
        await activeUpdateMutation.mutateAsync({ itemId: editingItemId, payload });
        cancelEditItem();
    };

    const handleItemApprove = (itemId) => {
        activeUpdateMutation.mutate({ itemId, payload: { qaStatus: 'approved' } });
    };

    const handleItemRejectStart = (itemId) => {
        setRejectingItemId(itemId);
        setRejectReason('');
    };

    const handleItemRejectCancel = () => {
        setRejectingItemId(null);
        setRejectReason('');
    };

    const handleItemRejectConfirm = async (itemId) => {
        if (!rejectReason.trim()) return;
        await activeUpdateMutation.mutateAsync({
            itemId,
            payload: { qaStatus: 'rejected', qaNote: rejectReason.trim() },
        });
        setRejectingItemId(null);
        setRejectReason('');
    };

    const handleItemSendBack = (itemId) => {
        activeUpdateMutation.mutate({ itemId, payload: { qaStatus: 'pending' } });
    };

    const closeViewItemsDialog = () => {
        setViewItemsWo(null);
        setEditingItemId(null);
        setEditForm(null);
        setRejectingItemId(null);
        setRejectReason('');
        setLiveLinkDrafts({});
    };

    const handleMarkLive = async (itemId) => {
        const link = (liveLinkDrafts[itemId] || '').trim();
        if (!link) return;
        await updateSocialItemMutation.mutateAsync({
            itemId,
            payload: { postLink: link, liveAt: new Date().toISOString() },
        });
        setLiveLinkDrafts((prev) => ({ ...prev, [itemId]: '' }));
    };

    const getRowAgencyLabel = (row) => {
        const items = getRowItems(row);
        const names = Array.from(new Set(items.map((it) => it.agency?.name).filter(Boolean)));
        if (names.length === 1) return names[0];
        if (names.length > 1) return 'Multiple';
        return row.agency?.name || '-';
    };

    const handleCreateSubmit = async (e) => {
        e.preventDefault();
        setCreateFormError('');

        const resolvedAgencyId = isAgencyScoped ? agencyId : form.agencyId;
        if (!resolvedAgencyId) {
            setCreateFormError('Please select an agency.');
            return;
        }

        if (checkedArticleIds.length === 0) {
            setCreateFormError('Check at least one article.');
            return;
        }

        // Flatten to one entry per (article, type) pair.
        const entries = [];
        for (const articleId of checkedArticleIds) {
            const articleRow = itemSelections[articleId];
            const checkedTypes = Object.entries(articleRow.types || {}).filter(([, t]) => t.checked);
            if (checkedTypes.length === 0) {
                setCreateFormError('Select at least one content type for every checked article.');
                return;
            }
            for (const [typeKey, typeRow] of checkedTypes) {
                if (!typeRow.size.trim()) {
                    setCreateFormError('Enter a shoe size for every ticked content type.');
                    return;
                }
                entries.push({ articleId, typeKey, ...typeRow });
            }
        }

        const createResult = await createMutation.mutateAsync({
            articleId: checkedArticleIds[0],
            agencyId: resolvedAgencyId,
            category: form.category,
        });
        const workOrderId = createResult?.workOrder?.id ?? createResult?.id;

        for (const entry of entries) {
            const payload = {
                articleId: entry.articleId,
                size: entry.size.trim(),
                color: entry.color.trim() || null,
                price: entry.price.trim() ? Number(entry.price) : null,
            };
            if (isSocial) {
                payload.contentTypeId = entry.typeKey;
                await addSocialItemMutation.mutateAsync({ workOrderId, payload });
            } else {
                payload.shootType = entry.typeKey;
                await addShootItemMutation.mutateAsync({ workOrderId, payload });
            }
        }

        setForm({ ...INITIAL_FORM, agencyId: isAgencyScoped ? agencyId : '' });
        setItemSelections({});
        setOpenCreate(false);
    };

    const openTypeChoice = () => {
        createMutation.reset();
        addSocialItemMutation.reset();
        addShootItemMutation.reset();
        setCreateFormError('');
        setItemSelections({});
        setTypeChoiceOpen(true);
    };

    const chooseType = (category) => {
        setForm({ category, agencyId: isAgencyScoped ? agencyId : '' });
        setItemSelections({});
        setTypeChoiceOpen(false);
        setOpenCreate(true);
    };

    const viewedItems = viewItemsWo ? getRowItems(viewItemsWo) : [];
    const isViewingSocial = viewItemsWo?.category === 'social_media';

    const filteredRows = workOrders.filter((row) => {
        if (filters.category !== 'all' && row.category !== filters.category) return false;
        if (filters.qaStatus !== 'all') {
            const items = getRowItems(row);
            if (!items.some((it) => (it.qaStatus || 'pending') === filters.qaStatus)) return false;
        }
        return true;
    });
    const paginatedRows = filteredRows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

    return (
        <Box sx={{ bgcolor: '#FAF8F4', px: { xs: 2, md: 4 }, py: 4, minHeight: '100%' }}>
            <Typography
                sx={{
                    fontFamily: 'Georgia, "Times New Roman", serif',
                    textTransform: 'uppercase',
                    color: '#292522',
                    fontSize: { xs: 32, md: 50 },
                    fontWeight: 500,
                    letterSpacing: 1,
                    mb: 3,
                }}
            >
                Work Order
            </Typography>

            {(isError || updateMutation.isError) && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || updateMutation.error?.message || 'Work order request failed.'}
                </Alert>
            )}

            <Box
                sx={{
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    justifyContent: 'space-between',
                    alignItems: { xs: 'stretch', sm: 'center' },
                    gap: 2,
                    mb: 3,
                }}
            >
                <Stack direction="row" spacing={1.5} flexWrap="wrap">
                    <TextField
                        size="medium"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(0);
                        }}
                        placeholder="Search work order, agency or article"
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: '#8C8170' }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            width: 345,
                            '& .MuiOutlinedInput-root': {
                                height: 56,
                                borderRadius: '12px',
                                bgcolor: '#fff',
                                '& fieldset': { borderColor: '#EAE3D8' },
                                '&:hover fieldset': { borderColor: '#EAE3D8' },
                            },
                            '& .MuiInputBase-input::placeholder': { color: '#8C8170', opacity: 1 },
                        }}
                    />
                    {filterConfig.map((f) => (
                        <FormControl key={f.key} size="small" sx={{ minWidth: 150 }}>
                            <InputLabel>{f.label}</InputLabel>
                            <Select
                                label={f.label}
                                value={f.value}
                                onChange={(e) => {
                                    setFilters((prev) => ({ ...prev, [f.key]: e.target.value }));
                                    setPage(0);
                                }}
                                sx={{ borderRadius: '12px', bgcolor: '#fff' }}
                            >
                                {f.options.map((opt) => (
                                    <MenuItem key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    ))}
                </Stack>

                <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={openTypeChoice}
                    sx={{
                        bgcolor: '#527C99',
                        color: '#fff',
                        borderRadius: '12px',
                        height: 55,
                        minWidth: 250,
                        fontWeight: 500,
                        boxShadow: '0 2px 6px rgba(82,124,153,0.35)',
                        '&:hover': { bgcolor: '#466b86' },
                        flexShrink: 0,
                    }}
                >
                    Add new work order
                </Button>
            </Box>

            <Box
                sx={{
                    bgcolor: '#fff',
                    borderRadius: '12px',
                    border: '1px solid #EAE3D8',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                    overflow: 'hidden',
                }}
            >
                <TableContainer sx={{ overflowX: 'auto' }}>
                    <Table sx={{ minWidth: 720 }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: '#EDF3F6', height: 55 }}>
                                {['#', 'WORK ORDER', 'TYPE', 'AGENCY', 'ARTICLES', 'ACTIONS'].map((label, i) => (
                                    <TableCell
                                        key={label}
                                        align={i === 0 || i === 4 ? 'center' : 'left'}
                                        sx={{
                                            textTransform: 'uppercase',
                                            color: '#3E607D',
                                            fontWeight: 600,
                                            fontSize: 13,
                                            letterSpacing: 0.5,
                                            border: 'none',
                                        }}
                                    >
                                        {label}
                                    </TableCell>
                                ))}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={6} align="center" sx={{ py: 5, border: 'none' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Loading work orders...
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : paginatedRows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} align="center" sx={{ py: 5, border: 'none' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            No work orders match the current filters.
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedRows.map((row, idx) => {
                                    const distinctArticles = getDistinctItemArticles(getRowItems(row));
                                    const isSocialRow = row.category === 'social_media';
                                    return (
                                        <TableRow
                                            key={row.id}
                                            sx={{
                                                height: 72,
                                                '& td': { borderBottom: '1px solid #EAE3D8' },
                                                '&:last-of-type td': { borderBottom: 'none' },
                                            }}
                                        >
                                            <TableCell align="center" sx={{ color: '#292522' }}>
                                                {page * rowsPerPage + idx + 1}
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    component="button"
                                                    type="button"
                                                    underline="hover"
                                                    onClick={() => setViewItemsWo(row)}
                                                    sx={{ color: '#527DA1', fontSize: 17, fontWeight: 500 }}
                                                >
                                                    {row.workOrderCode}
                                                </Link>
                                            </TableCell>
                                            <TableCell>
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 0.75,
                                                        bgcolor: isSocialRow ? '#E8F5EE' : '#EAF1FF',
                                                        color: isSocialRow ? '#176B48' : '#2A5DAE',
                                                        borderRadius: '999px',
                                                        px: 1.5,
                                                        py: 0.5,
                                                        fontSize: 15,
                                                    }}
                                                >
                                                    <Box
                                                        component="span"
                                                        sx={{
                                                            width: 7,
                                                            height: 7,
                                                            borderRadius: '50%',
                                                            bgcolor: isSocialRow ? '#176B48' : '#2A5DAE',
                                                        }}
                                                    />
                                                    {CATEGORY_META[row.category]?.label || row.category}
                                                </Box>
                                            </TableCell>
                                            <TableCell sx={{ color: '#8C8170' }}>{getRowAgencyLabel(row)}</TableCell>
                                            <TableCell align="center" sx={{ color: '#292522' }}>
                                                {distinctArticles.length}
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    component="button"
                                                    type="button"
                                                    underline="none"
                                                    onClick={() => setViewItemsWo(row)}
                                                    sx={{ color: '#527DA1', fontWeight: 500, fontSize: 16 }}
                                                >
                                                    View details
                                                </Link>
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
                    count={filteredRows.length}
                    page={page}
                    onPageChange={(_, nextPage) => setPage(nextPage)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    rowsPerPageOptions={[5, 10, 25]}
                />
            </Box>

            {/* Step 1 — choose the type of work order, matching the HTML file's two-card picker */}
            <Dialog open={typeChoiceOpen} onClose={() => setTypeChoiceOpen(false)} fullWidth maxWidth="xs">
                <DialogTitle fontWeight={600}>New work order</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                        Choose the type of work order
                    </Typography>
                    <Stack direction="row" spacing={2}>
                        <Card variant="outlined" sx={{ flex: 1 }}>
                            <CardActionArea onClick={() => chooseType('social_media')} sx={{ p: 2 }}>
                                <CardContent sx={{ p: 0, textAlign: 'center' }}>
                                    <ShareIcon color="info" sx={{ mb: 1 }} />
                                    <Typography variant="subtitle2" fontWeight={600}>
                                        Social Media
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        Reel / Shoot / Story content requests
                                    </Typography>
                                </CardContent>
                            </CardActionArea>
                        </Card>
                        <Card variant="outlined" sx={{ flex: 1 }}>
                            <CardActionArea onClick={() => chooseType('web_shoot')} sx={{ p: 2 }}>
                                <CardContent sx={{ p: 0, textAlign: 'center' }}>
                                    <CameraAltIcon color="primary" sx={{ mb: 1 }} />
                                    <Typography variant="subtitle2" fontWeight={600}>
                                        Web Shoot
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        Web Shoot / AI Shoot requests
                                    </Typography>
                                </CardContent>
                            </CardActionArea>
                        </Card>
                    </Stack>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setTypeChoiceOpen(false)}>Cancel</Button>
                </DialogActions>
            </Dialog>

            {/* Step 2 — add the work order: multi-article checklist, per-type size/colour/price */}
            <Dialog open={openCreate} onClose={() => setOpenCreate(false)} fullWidth maxWidth="sm">
                <Box component="form" onSubmit={handleCreateSubmit}>
                    <DialogTitle fontWeight={600}>
                        Add new {isSocial ? 'social media' : 'web shoot'} work order
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {(createFormError || createMutation.isError || addItemMutation.isError) && (
                            <Alert severity="error">
                                {createFormError ||
                                    createMutation.error?.message ||
                                    addItemMutation.error?.message ||
                                    'Could not create work order.'}
                            </Alert>
                        )}

                        <TextField
                            size="small"
                            label="Work Order ID"
                            value="Generated automatically on save"
                            disabled
                            fullWidth
                        />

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

                        <Box>
                            <Typography variant="body2" fontWeight={600} sx={{ mb: 0.5 }}>
                                Articles (check one or more)
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {isSocial
                                    ? 'Only articles with Step 6 (Live on Shopify) done are eligible.'
                                    : 'Only articles with Step 1 (Sample Received) done are eligible.'}
                            </Typography>
                            {isLoadingEligible ? (
                                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                    Loading eligible articles...
                                </Typography>
                            ) : eligibleArticles.length === 0 ? (
                                <Alert severity="warning" sx={{ mt: 1 }}>
                                    No eligible articles yet.
                                </Alert>
                            ) : (
                                <Stack
                                    spacing={1}
                                    sx={{
                                        mt: 1,
                                        maxHeight: 320,
                                        overflowY: 'auto',
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        borderRadius: 1,
                                        p: 1,
                                    }}
                                >
                                    {eligibleArticles.map((a) => {
                                        const articleRow = itemSelections[a.id] ?? EMPTY_ARTICLE_ROW;
                                        return (
                                            <Box key={a.id}>
                                                <FormControlLabel
                                                    control={
                                                        <Checkbox
                                                            size="small"
                                                            checked={Boolean(articleRow.checked)}
                                                            onChange={() => toggleArticleSelection(a.id)}
                                                        />
                                                    }
                                                    label={
                                                        <Typography variant="body2">
                                                            <strong>{a.skuCode}</strong> — {a.name}
                                                        </Typography>
                                                    }
                                                />
                                                {articleRow.checked && (
                                                    <Stack spacing={1} sx={{ pl: 4, pb: 1 }}>
                                                        {isSocial && isLoadingContentTypes ? (
                                                            <Typography variant="caption" color="text.secondary">
                                                                Loading content types...
                                                            </Typography>
                                                        ) : (
                                                            typeOptions.map((opt) => {
                                                                const typeRow =
                                                                    articleRow.types[opt.key] ?? EMPTY_TYPE_ROW;
                                                                return (
                                                                    <Box key={opt.key}>
                                                                        <FormControlLabel
                                                                            control={
                                                                                <Checkbox
                                                                                    size="small"
                                                                                    checked={Boolean(typeRow.checked)}
                                                                                    onChange={() =>
                                                                                        toggleItemType(a.id, opt.key)
                                                                                    }
                                                                                />
                                                                            }
                                                                            label={
                                                                                <Typography variant="body2">
                                                                                    {opt.label}
                                                                                </Typography>
                                                                            }
                                                                        />
                                                                        {typeRow.checked && (
                                                                            <Stack
                                                                                direction="row"
                                                                                spacing={1}
                                                                                sx={{ pl: 4, pb: 0.5 }}
                                                                            >
                                                                                <TextField
                                                                                    size="small"
                                                                                    label="Size"
                                                                                    required
                                                                                    fullWidth
                                                                                    value={typeRow.size}
                                                                                    onChange={(e) =>
                                                                                        updateItemTypeField(
                                                                                            a.id,
                                                                                            opt.key,
                                                                                            'size',
                                                                                            e.target.value,
                                                                                        )
                                                                                    }
                                                                                />
                                                                                <TextField
                                                                                    size="small"
                                                                                    label="Colour"
                                                                                    fullWidth
                                                                                    value={typeRow.color}
                                                                                    onChange={(e) =>
                                                                                        updateItemTypeField(
                                                                                            a.id,
                                                                                            opt.key,
                                                                                            'color',
                                                                                            e.target.value,
                                                                                        )
                                                                                    }
                                                                                />
                                                                                <TextField
                                                                                    size="small"
                                                                                    label="Price (Rs)"
                                                                                    type="number"
                                                                                    fullWidth
                                                                                    inputProps={{
                                                                                        min: 0,
                                                                                        step: '0.01',
                                                                                    }}
                                                                                    value={typeRow.price}
                                                                                    onChange={(e) =>
                                                                                        updateItemTypeField(
                                                                                            a.id,
                                                                                            opt.key,
                                                                                            'price',
                                                                                            e.target.value,
                                                                                        )
                                                                                    }
                                                                                />
                                                                            </Stack>
                                                                        )}
                                                                    </Box>
                                                                );
                                                            })
                                                        )}
                                                    </Stack>
                                                )}
                                                <Divider sx={{ mt: 1 }} />
                                            </Box>
                                        );
                                    })}
                                </Stack>
                            )}
                        </Box>
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2 }}>
                        <Button
                            onClick={() => setOpenCreate(false)}
                            disabled={createMutation.isPending || addItemMutation.isPending}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={createMutation.isPending || addItemMutation.isPending}
                        >
                            {createMutation.isPending || addItemMutation.isPending ? 'Saving...' : 'Create'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            {/* Add one more item to an existing work order */}
            <Dialog open={Boolean(addTargetWo)} onClose={handleCloseAddItemModal} fullWidth maxWidth="xs">
                <Box component="form" onSubmit={handleAddItemSubmit}>
                    <DialogTitle fontWeight={600}>
                        Add {addTargetWo?.category === 'web_shoot' ? 'Shoot' : 'Social'} Item
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {addItemMutation.isError && (
                            <Alert severity="error">{addItemMutation.error?.message || 'Could not add item.'}</Alert>
                        )}

                        <FormControl size="small" required>
                            <InputLabel>Article (SKU)</InputLabel>
                            <Select
                                label="Article (SKU)"
                                value={addItemForm.articleId}
                                onChange={(e) => setAddItemForm((f) => ({ ...f, articleId: e.target.value }))}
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
                                value={addItemForm.typeKey}
                                onChange={(e) => setAddItemForm((f) => ({ ...f, typeKey: e.target.value }))}
                            >
                                {getTypeOptions(addTargetWo?.category, contentTypes).map((opt) => (
                                    <MenuItem key={opt.key} value={opt.key}>
                                        {opt.label}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <Stack direction="row" spacing={2}>
                            <TextField
                                size="small"
                                label="Size"
                                required
                                fullWidth
                                value={addItemForm.size}
                                onChange={(e) => setAddItemForm((f) => ({ ...f, size: e.target.value }))}
                            />
                            <TextField
                                size="small"
                                label="Colour"
                                fullWidth
                                value={addItemForm.color}
                                onChange={(e) => setAddItemForm((f) => ({ ...f, color: e.target.value }))}
                            />
                        </Stack>

                        <TextField
                            size="small"
                            label="Price (Rs)"
                            type="number"
                            inputProps={{ min: 0, step: '0.01' }}
                            value={addItemForm.price}
                            onChange={(e) => setAddItemForm((f) => ({ ...f, price: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2 }}>
                        <Button onClick={handleCloseAddItemModal} disabled={addItemMutation.isPending}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="contained" disabled={addItemMutation.isPending}>
                            {addItemMutation.isPending ? 'Saving...' : 'Add Item'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            <Dialog open={Boolean(viewItemsWo)} onClose={closeViewItemsDialog} fullWidth maxWidth="sm">
                <DialogTitle sx={{ px: 3, py: 2 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                        <Box>
                            <Typography variant="h6" fontWeight={600} lineHeight={1.25}>
                                {isViewingSocial ? 'Social Items' : 'Shoot Items'} — {viewItemsWo?.workOrderCode || viewItemsWo?.id}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {getDistinctItemArticles(viewedItems)
                                    .map((a) => a.skuCode)
                                    .join(', ') ||
                                    viewItemsWo?.article?.skuCode ||
                                    '—'}
                            </Typography>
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
                                No items attached to this work order yet.
                            </Typography>
                        </Box>
                    ) : (
                        <Stack spacing={1.75}>
                            {viewedItems.map((item, idx) => {
                                const isEditing = editingItemId === item.id;
                                const isRejecting = rejectingItemId === item.id;

                                if (isEditing) {
                                    return (
                                        <Box
                                            key={item.id}
                                            sx={{
                                                p: 2,
                                                borderRadius: 1.5,
                                                border: '1px solid',
                                                borderColor: 'primary.main',
                                                bgcolor: 'background.paper',
                                            }}
                                        >
                                            <Typography variant="caption" fontWeight={600} sx={{ mb: 1 }} display="block">
                                                Editing item #{idx + 1}
                                            </Typography>
                                            <Stack spacing={1.25}>
                                                <Stack direction="row" spacing={1}>
                                                    <FormControl size="small" fullWidth>
                                                        <InputLabel>Article</InputLabel>
                                                        <Select
                                                            label="Article"
                                                            value={editForm.articleId}
                                                            onChange={(e) =>
                                                                setEditForm((f) => ({ ...f, articleId: e.target.value }))
                                                            }
                                                        >
                                                            {articles.map((a) => (
                                                                <MenuItem key={a.id} value={a.id}>
                                                                    {a.skuCode} — {a.name}
                                                                </MenuItem>
                                                            ))}
                                                        </Select>
                                                    </FormControl>
                                                    <FormControl size="small" fullWidth>
                                                        <InputLabel>Agency</InputLabel>
                                                        <Select
                                                            label="Agency"
                                                            value={editForm.agencyId}
                                                            onChange={(e) =>
                                                                setEditForm((f) => ({ ...f, agencyId: e.target.value }))
                                                            }
                                                        >
                                                            {agencies.map((ag) => (
                                                                <MenuItem key={ag.id} value={ag.id}>
                                                                    {ag.name}
                                                                </MenuItem>
                                                            ))}
                                                        </Select>
                                                    </FormControl>
                                                </Stack>
                                                <FormControl size="small" fullWidth>
                                                    <InputLabel>Content Type</InputLabel>
                                                    <Select
                                                        label="Content Type"
                                                        value={editForm.typeKey}
                                                        onChange={(e) =>
                                                            setEditForm((f) => ({ ...f, typeKey: e.target.value }))
                                                        }
                                                    >
                                                        {getTypeOptions(viewItemsWo?.category, contentTypes).map((opt) => (
                                                            <MenuItem key={opt.key} value={opt.key}>
                                                                {opt.label}
                                                            </MenuItem>
                                                        ))}
                                                    </Select>
                                                </FormControl>
                                                <Stack direction="row" spacing={1}>
                                                    <TextField
                                                        size="small"
                                                        label="Size"
                                                        required
                                                        fullWidth
                                                        value={editForm.size}
                                                        onChange={(e) =>
                                                            setEditForm((f) => ({ ...f, size: e.target.value }))
                                                        }
                                                    />
                                                    <TextField
                                                        size="small"
                                                        label="Colour"
                                                        fullWidth
                                                        value={editForm.color}
                                                        onChange={(e) =>
                                                            setEditForm((f) => ({ ...f, color: e.target.value }))
                                                        }
                                                    />
                                                    <TextField
                                                        size="small"
                                                        label="Price (Rs)"
                                                        type="number"
                                                        fullWidth
                                                        inputProps={{ min: 0, step: '0.01' }}
                                                        value={editForm.price}
                                                        onChange={(e) =>
                                                            setEditForm((f) => ({ ...f, price: e.target.value }))
                                                        }
                                                    />
                                                </Stack>
                                                <Stack direction="row" spacing={1} justifyContent="flex-end">
                                                    <Button size="small" onClick={cancelEditItem}>
                                                        Cancel
                                                    </Button>
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        disabled={activeUpdateMutation.isPending}
                                                        onClick={saveEditItem}
                                                    >
                                                        Save
                                                    </Button>
                                                </Stack>
                                            </Stack>
                                        </Box>
                                    );
                                }

                                return (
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
                                            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ flexWrap: 'wrap' }}>
                                                <Chip size="small" label={`#${idx + 1}`} variant="outlined" />
                                                {item.article?.skuCode && (
                                                    <Chip
                                                        size="small"
                                                        color="primary"
                                                        variant="outlined"
                                                        label={item.article.skuCode}
                                                    />
                                                )}
                                                <Chip
                                                    size="small"
                                                    color="info"
                                                    variant="outlined"
                                                    label={getItemTypeLabel(item, viewItemsWo?.category, contentTypesById)}
                                                />
                                                {item.agency?.name && (
                                                    <Chip size="small" variant="outlined" label={item.agency.name} />
                                                )}
                                                {item.size && (
                                                    <Chip
                                                        size="small"
                                                        variant="outlined"
                                                        label={`Size: ${item.size}`}
                                                    />
                                                )}
                                                {item.color && (
                                                    <Chip size="small" variant="outlined" label={item.color} />
                                                )}
                                                {item.price != null && (
                                                    <Chip size="small" variant="outlined" label={`Rs ${item.price}`} />
                                                )}
                                                <Chip
                                                    size="small"
                                                    color={QA_COLOR[item.qaStatus] || 'default'}
                                                    label={item.qaStatus || 'pending'}
                                                />
                                            </Stack>
                                            <Button size="small" onClick={() => startEditItem(item)}>
                                                Edit
                                            </Button>
                                        </Stack>

                                        {/* Quality check — matches the HTML file's per-item Approve/Reject/Send back */}
                                        <Box sx={{ mt: 1.25, pt: 1.25, borderTop: '1px solid', borderColor: 'divider' }}>
                                            {isRejecting ? (
                                                <Stack direction="row" spacing={1} alignItems="center">
                                                    <TextField
                                                        size="small"
                                                        label="Reason for rejection"
                                                        fullWidth
                                                        value={rejectReason}
                                                        onChange={(e) => setRejectReason(e.target.value)}
                                                    />
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        color="error"
                                                        disabled={activeUpdateMutation.isPending}
                                                        onClick={() => handleItemRejectConfirm(item.id)}
                                                    >
                                                        Confirm reject
                                                    </Button>
                                                    <Button size="small" onClick={handleItemRejectCancel}>
                                                        Cancel
                                                    </Button>
                                                </Stack>
                                            ) : item.qaStatus === 'approved' ? (
                                                <Stack direction="row" spacing={1} alignItems="center">
                                                    <Chip size="small" color="primary" label="Approved" />
                                                </Stack>
                                            ) : item.qaStatus === 'rejected' ? (
                                                <Stack spacing={0.5}>
                                                    <Stack direction="row" spacing={1} alignItems="center">
                                                        <Chip size="small" color="error" label="Rejected" />
                                                        <Button size="small" onClick={() => handleItemSendBack(item.id)}>
                                                            Send back
                                                        </Button>
                                                    </Stack>
                                                    {item.qaNote && (
                                                        <Typography variant="body2" color="text.secondary">
                                                            “{item.qaNote}”
                                                        </Typography>
                                                    )}
                                                </Stack>
                                            ) : (
                                                <Stack direction="row" spacing={1} alignItems="center">
                                                    <Chip size="small" label="Pending review" />
                                                    <Button
                                                        size="small"
                                                        color="primary"
                                                        disabled={activeUpdateMutation.isPending}
                                                        onClick={() => handleItemApprove(item.id)}
                                                    >
                                                        Approve
                                                    </Button>
                                                    <Button
                                                        size="small"
                                                        color="error"
                                                        disabled={activeUpdateMutation.isPending}
                                                        onClick={() => handleItemRejectStart(item.id)}
                                                    >
                                                        Reject
                                                    </Button>
                                                </Stack>
                                            )}
                                        </Box>

                                        {/* Social media — mark live, only once QA-approved, and only for content
                                            types the admin has configured for social publishing. No equivalent
                                            for Web Shoot. */}
                                        {isViewingSocial &&
                                            item.qaStatus === 'approved' &&
                                            item.contentType?.allowLiveLink !== false && (
                                            <Box
                                                sx={{
                                                    mt: 1.25,
                                                    pt: 1.25,
                                                    borderTop: '1px solid',
                                                    borderColor: 'divider',
                                                }}
                                            >
                                                {item.liveAt && item.postLink ? (
                                                    <Stack direction="row" spacing={1} alignItems="center">
                                                        <Chip size="small" color="primary" label="Live on social media" />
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
                                                            }}
                                                        >
                                                            {item.postLink} <OpenInNewIcon fontSize="inherit" />
                                                        </Link>
                                                    </Stack>
                                                ) : (
                                                    <Stack direction="row" spacing={1} alignItems="center">
                                                        <TextField
                                                            size="small"
                                                            label="Paste the post link"
                                                            type="url"
                                                            fullWidth
                                                            value={liveLinkDrafts[item.id] || ''}
                                                            onChange={(e) =>
                                                                setLiveLinkDrafts((prev) => ({
                                                                    ...prev,
                                                                    [item.id]: e.target.value,
                                                                }))
                                                            }
                                                        />
                                                        <Button
                                                            size="small"
                                                            variant="contained"
                                                            disabled={updateSocialItemMutation.isPending}
                                                            onClick={() => handleMarkLive(item.id)}
                                                        >
                                                            Mark live
                                                        </Button>
                                                    </Stack>
                                                )}
                                            </Box>
                                        )}
                                    </Box>
                                );
                            })}
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 3, py: 1.5, justifyContent: 'space-between' }}>
                    <Button
                        size="small"
                        variant="text"
                        disabled={addSocialItemMutation.isPending || addShootItemMutation.isPending}
                        onClick={() => {
                            closeViewItemsDialog();
                            handleOpenAddItemModal(viewItemsWo);
                        }}
                    >
                        {isViewingSocial ? '+ Add Social Item' : '+ Add Shoot Item'}
                    </Button>
                    <Button onClick={closeViewItemsDialog} variant="outlined" size="small">
                        Close
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
