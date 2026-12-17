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
    IconButton,
    InputAdornment,
    InputLabel,
    Link,
    MenuItem,
    Paper,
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
    Tooltip,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CameraAltIcon from '@mui/icons-material/CameraAlt';
import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import SearchIcon from '@mui/icons-material/Search';
import ShareIcon from '@mui/icons-material/Share';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useAuth } from '../context/AuthContext';
import { tokens, qaAttentionSx } from '../theme/theme';
import PageHeaderBanner from '../components/PageHeaderBanner';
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

const QA_STYLE = {
    pending: { bg: tokens.surfaceMuted, color: tokens.inkSoft, label: 'Pending' },
    needs_qa: { bg: tokens.neutralTint, color: tokens.ink, label: 'Needs QA' },
    approved: { bg: tokens.surfaceMuted, color: tokens.ink, label: 'Approved' },
    rejected: { bg: tokens.coralTint, color: tokens.coralText, label: 'Rejected' },
};

const CATEGORY_META = {
    web_shoot: { label: 'Web Shoot' },
    social_media: { label: 'Social Media' },
};

const EMPTY_TYPE_ROW = { checked: false, size: '', color: '', price: '' };
const EMPTY_ARTICLE_ROW = { checked: false, types: {} };

function getSocialItems(row) {
    return Array.isArray(row?.socialItems) ? row.socialItems : [];
}

function getShootItems(row) {
    return Array.isArray(row?.shootItems) ? row.shootItems : [];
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

function QaBadge({ status }) {
    const key = status || 'pending';
    const st = QA_STYLE[key] || QA_STYLE.pending;
    return (
        <Chip
            size="small"
            label={st.label}
            sx={{
                bgcolor: st.bg,
                color: st.color,
                border: `1px solid ${tokens.line}`,
                fontWeight: 600,
                fontSize: 11.5,
                ...(key === 'needs_qa' ? qaAttentionSx : {}),
            }}
        />
    );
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

    const { workOrders = [], isLoading, isError, error } = useWorkOrders(queryParams);
    const { contentTypes = [], isLoading: isLoadingContentTypes } = useContentTypes();
    const { eligibleArticles: eligibleSocialArticles = [], isLoading: isLoadingEligibleSocial } =
        useEligibleSocialArticles();
    const { eligibleShootArticles = [], isLoading: isLoadingEligibleShoot } = useEligibleShootArticles();
    const { articles = [] } = useArticles();
    const { agencies = [] } = useAgenciesList();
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
    const activeUpdateMutation =
        viewItemsWo?.category === 'web_shoot' ? updateShootItemMutation : updateSocialItemMutation;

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
            typeKey:
                viewItemsWo?.category === 'web_shoot'
                    ? item.shootType
                    : item.contentTypeId || item.contentType?.id || '',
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
        return row.agency?.name || '—';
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

    const handleResetFilters = () => {
        setSearch('');
        setFilters(INITIAL_FILTERS);
        setPage(0);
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
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Work Orders"
                subtitle="Manage Web Shoot and Social Media work orders and deliverables."
                action={
                    <Button
                        variant="contained"
                        startIcon={<AddIcon fontSize="small" />}
                        onClick={openTypeChoice}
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
                        New Work Order
                    </Button>
                }
            />

            {(isError || updateMutation.isError) && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {error?.message || updateMutation.error?.message || 'Work order request failed.'}
                </Alert>
            )}

            {/* Symmetrical Filter & Search Card */}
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
                <Stack direction="row" spacing={1.25} flexWrap="wrap" useFlexGap alignItems="center">
                    {filterConfig.map((f) => (
                        <FormControl key={f.key} size="small" sx={{ minWidth: 165 }}>
                            <InputLabel>{f.label}</InputLabel>
                            <Select
                                label={f.label}
                                value={f.value}
                                onChange={(e) => {
                                    setFilters((prev) => ({ ...prev, [f.key]: e.target.value }));
                                    setPage(0);
                                }}
                                sx={{
                                    bgcolor: tokens.bg,
                                    borderRadius: '8px',
                                    fontSize: 13,
                                }}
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

                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(0);
                        }}
                        placeholder="Search WO#, agency or article..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            minWidth: { xs: '100%', sm: 250 },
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
                    {(search || filters.category !== 'all' || filters.qaStatus !== 'all') && (
                        <Tooltip title="Reset filters">
                            <IconButton
                                size="small"
                                onClick={handleResetFilters}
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

            {/* Symmetrical Fixed Table: WO# | Type | Agency | # Articles | Action */}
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
                    <Table sx={{ minWidth: 740, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell
                                    sx={{
                                        width: '19%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    WO#
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '17%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Type
                                </TableCell>
                                <TableCell
                                    sx={{
                                        width: '24%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Agency
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '15%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    # Articles
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        width: '25%',
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Action
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        Loading work orders...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedRows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}>
                                        No work orders match the current filters.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedRows.map((row) => {
                                    const distinctArticles = getDistinctItemArticles(getRowItems(row));
                                    const typeLabel = CATEGORY_META[row.category]?.label || row.category;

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
                                            {/* WO# */}
                                            <TableCell>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 13.5,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {row.workOrderCode || '—'}
                                                </Typography>
                                            </TableCell>

                                            {/* Type */}
                                            <TableCell align="center">
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: 'inline-block',
                                                        px: 1.2,
                                                        py: 0.4,
                                                        borderRadius: '6px',
                                                        bgcolor: tokens.surfaceMuted,
                                                        border: `1px solid ${tokens.line}`,
                                                        color: tokens.ink,
                                                        fontSize: 12,
                                                        fontWeight: 600,
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {typeLabel}
                                                </Box>
                                            </TableCell>

                                            {/* Agency */}
                                            <TableCell>
                                                <Typography noWrap sx={{ fontSize: 13, color: tokens.ink }}>
                                                    {getRowAgencyLabel(row)}
                                                </Typography>
                                            </TableCell>

                                            {/* # Articles */}
                                            <TableCell align="center">
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: 'inline-block',
                                                        px: 1.2,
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
                                                    {distinctArticles.length}
                                                </Box>
                                            </TableCell>

                                            {/* Action (Only clean eye icon button) */}
                                            <TableCell align="center">
                                                <Tooltip title="View work order details">
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => setViewItemsWo(row)}
                                                        aria-label="View work order details"
                                                        sx={{
                                                            width: 32,
                                                            height: 32,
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
                    sx={{
                        borderTop: `1px solid ${tokens.line}`,
                        bgcolor: tokens.paper,
                        color: tokens.inkSoft,
                        fontSize: 12.5,
                    }}
                />
            </Paper>

            {/* Step 1 — Choose work order type */}
            <Dialog open={typeChoiceOpen} onClose={() => setTypeChoiceOpen(false)} fullWidth maxWidth="xs">
                <DialogTitle
                    sx={{
                        fontFamily: '"Cormorant Garamond", "Georgia", serif',
                        fontSize: 26,
                        fontWeight: 700,
                        color: tokens.ink,
                        borderBottom: `1px solid ${tokens.line}`,
                    }}
                >
                    New Work Order
                </DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2.5 }}>
                    <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>
                        Choose the type of work order
                    </Typography>
                    <Stack direction="row" spacing={1.5}>
                        <Card variant="outlined" sx={{ flex: 1, borderRadius: '10px', bgcolor: tokens.bg }}>
                            <CardActionArea onClick={() => chooseType('social_media')} sx={{ p: 2 }}>
                                <CardContent sx={{ p: 0, textAlign: 'center' }}>
                                    <ShareIcon sx={{ mb: 1, color: tokens.ink }} />
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                        Social Media
                                    </Typography>
                                    <Typography sx={{ fontSize: 11.5, color: tokens.inkSoft, mt: 0.25 }}>
                                        Reel / Shoot / Story requests
                                    </Typography>
                                </CardContent>
                            </CardActionArea>
                        </Card>
                        <Card variant="outlined" sx={{ flex: 1, borderRadius: '10px', bgcolor: tokens.bg }}>
                            <CardActionArea onClick={() => chooseType('web_shoot')} sx={{ p: 2 }}>
                                <CardContent sx={{ p: 0, textAlign: 'center' }}>
                                    <CameraAltIcon sx={{ mb: 1, color: tokens.ink }} />
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                        Web Shoot
                                    </Typography>
                                    <Typography sx={{ fontSize: 11.5, color: tokens.inkSoft, mt: 0.25 }}>
                                        Web Shoot / AI Shoot requests
                                    </Typography>
                                </CardContent>
                            </CardActionArea>
                        </Card>
                    </Stack>
                </DialogContent>
                <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                    <Button onClick={() => setTypeChoiceOpen(false)} sx={{ color: tokens.inkSoft }}>
                        Cancel
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Step 2 — Create work order */}
            <Dialog open={openCreate} onClose={() => setOpenCreate(false)} fullWidth maxWidth="sm">
                <Box component="form" onSubmit={handleCreateSubmit}>
                    <DialogTitle
                        sx={{
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 26,
                            fontWeight: 700,
                            color: tokens.ink,
                            borderBottom: `1px solid ${tokens.line}`,
                        }}
                    >
                        New {isSocial ? 'Social Media' : 'Web Shoot'} Work Order
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2.5, bgcolor: tokens.bg }}>
                        {(createFormError || createMutation.isError || addItemMutation.isError) && (
                            <Alert severity="error">
                                {createFormError ||
                                    createMutation.error?.message ||
                                    addItemMutation.error?.message ||
                                    'Could not create work order.'}
                            </Alert>
                        )}

                        {!isAgencyScoped && (
                            <FormControl size="small" fullWidth required>
                                <InputLabel>Agency</InputLabel>
                                <Select
                                    label="Agency"
                                    value={form.agencyId}
                                    onChange={(e) => setForm((f) => ({ ...f, agencyId: e.target.value }))}
                                >
                                    {agencies.map((ag) => (
                                        <MenuItem key={ag.id} value={ag.id}>
                                            {ag.name}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        )}

                        <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: tokens.ink }}>
                            Select Articles & {isSocial ? 'Content Types' : 'Shoot Types'}
                        </Typography>

                        {isLoadingEligible || isLoadingContentTypes ? (
                            <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                Loading eligible articles...
                            </Typography>
                        ) : eligibleArticles.length === 0 ? (
                            <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                No eligible articles available.
                            </Typography>
                        ) : (
                            <Stack spacing={1.25}>
                                {eligibleArticles.map((art) => {
                                    const rowState = itemSelections[art.id] ?? EMPTY_ARTICLE_ROW;
                                    return (
                                        <Paper
                                            key={art.id}
                                            elevation={0}
                                            sx={{
                                                p: 1.5,
                                                borderRadius: '8px',
                                                border: `1px solid ${tokens.line}`,
                                                bgcolor: tokens.paper,
                                            }}
                                        >
                                            <FormControlLabel
                                                control={
                                                    <Checkbox
                                                        size="small"
                                                        checked={rowState.checked}
                                                        onChange={() => toggleArticleSelection(art.id)}
                                                    />
                                                }
                                                label={
                                                    <Typography sx={{ fontSize: 13, fontWeight: 600, color: tokens.ink }}>
                                                        {art.skuCode} {art.name ? `— ${art.name}` : ''}
                                                    </Typography>
                                                }
                                            />

                                            {rowState.checked && (
                                                <Stack spacing={1} sx={{ pl: 3.5, pt: 1 }}>
                                                    {typeOptions.map((opt) => {
                                                        const tRow = rowState.types[opt.key] ?? EMPTY_TYPE_ROW;
                                                        return (
                                                            <Box key={opt.key}>
                                                                <FormControlLabel
                                                                    control={
                                                                        <Checkbox
                                                                            size="small"
                                                                            checked={tRow.checked}
                                                                            onChange={() => toggleItemType(art.id, opt.key)}
                                                                        />
                                                                    }
                                                                    label={
                                                                        <Typography sx={{ fontSize: 12.5, color: tokens.ink }}>
                                                                            {opt.label}
                                                                        </Typography>
                                                                    }
                                                                />
                                                                {tRow.checked && (
                                                                    <Stack direction="row" spacing={1} sx={{ pl: 3.5, pt: 0.5 }}>
                                                                        <TextField
                                                                            size="small"
                                                                            label="Size"
                                                                            required
                                                                            value={tRow.size}
                                                                            onChange={(e) =>
                                                                                updateItemTypeField(art.id, opt.key, 'size', e.target.value)
                                                                            }
                                                                        />
                                                                        <TextField
                                                                            size="small"
                                                                            label="Color"
                                                                            value={tRow.color}
                                                                            onChange={(e) =>
                                                                                updateItemTypeField(art.id, opt.key, 'color', e.target.value)
                                                                            }
                                                                        />
                                                                        <TextField
                                                                            size="small"
                                                                            label="Price"
                                                                            type="number"
                                                                            value={tRow.price}
                                                                            onChange={(e) =>
                                                                                updateItemTypeField(art.id, opt.key, 'price', e.target.value)
                                                                            }
                                                                        />
                                                                    </Stack>
                                                                )}
                                                            </Box>
                                                        );
                                                    })}
                                                </Stack>
                                            )}
                                        </Paper>
                                    );
                                })}
                            </Stack>
                        )}
                    </DialogContent>

                    <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                        <Button
                            onClick={() => setOpenCreate(false)}
                            disabled={createMutation.isPending || addItemMutation.isPending}
                            sx={{ color: tokens.inkSoft }}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={createMutation.isPending || addItemMutation.isPending}
                            sx={{
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                '&:hover': { bgcolor: tokens.accentHover },
                            }}
                        >
                            {createMutation.isPending || addItemMutation.isPending ? 'Saving...' : 'Create Work Order'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            {/* Add Item to Existing Work Order Modal */}
            <Dialog open={Boolean(addTargetWo)} onClose={handleCloseAddItemModal} fullWidth maxWidth="xs">
                <Box component="form" onSubmit={handleAddItemSubmit}>
                    <DialogTitle
                        sx={{
                            fontFamily: '"Cormorant Garamond", "Georgia", serif',
                            fontSize: 24,
                            fontWeight: 700,
                            color: tokens.ink,
                            borderBottom: `1px solid ${tokens.line}`,
                        }}
                    >
                        Add Item — {addTargetWo?.workOrderCode}
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: 2.5 }}>
                        <FormControl size="small" fullWidth required>
                            <InputLabel>Article</InputLabel>
                            <Select
                                label="Article"
                                value={addItemForm.articleId}
                                onChange={(e) => setAddItemForm((f) => ({ ...f, articleId: e.target.value }))}
                            >
                                {articles.map((a) => (
                                    <MenuItem key={a.id} value={a.id}>
                                        {a.skuCode} {a.name ? `— ${a.name}` : ''}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <FormControl size="small" fullWidth required>
                            <InputLabel>Type</InputLabel>
                            <Select
                                label="Type"
                                value={addItemForm.typeKey}
                                onChange={(e) => setAddItemForm((f) => ({ ...f, typeKey: e.target.value }))}
                            >
                                {getTypeOptions(addTargetWo?.category || 'social_media', contentTypes).map((opt) => (
                                    <MenuItem key={opt.key} value={opt.key}>
                                        {opt.label}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <TextField
                            size="small"
                            label="Size"
                            required
                            value={addItemForm.size}
                            onChange={(e) => setAddItemForm((f) => ({ ...f, size: e.target.value }))}
                        />
                        <TextField
                            size="small"
                            label="Color"
                            value={addItemForm.color}
                            onChange={(e) => setAddItemForm((f) => ({ ...f, color: e.target.value }))}
                        />
                        <TextField
                            size="small"
                            label="Price"
                            type="number"
                            value={addItemForm.price}
                            onChange={(e) => setAddItemForm((f) => ({ ...f, price: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                        <Button onClick={handleCloseAddItemModal} sx={{ color: tokens.inkSoft }}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={addSocialItemMutation.isPending || addShootItemMutation.isPending}
                            sx={{
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                '&:hover': { bgcolor: tokens.accentHover },
                            }}
                        >
                            Add Item
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            {/* View Work Order Items & QA Modal */}
            <Dialog open={Boolean(viewItemsWo)} onClose={closeViewItemsDialog} fullWidth maxWidth="sm">
                <DialogTitle
                    sx={{
                        px: 3,
                        py: 2,
                        borderBottom: `1px solid ${tokens.line}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                    }}
                >
                    <Box sx={{ minWidth: 0 }}>
                        <Typography
                            noWrap
                            sx={{
                                fontFamily: '"Cormorant Garamond", "Georgia", serif',
                                fontSize: 28,
                                fontWeight: 700,
                                lineHeight: 1.15,
                                color: tokens.ink,
                            }}
                        >
                            {viewItemsWo?.workOrderCode || 'Work Order'}
                        </Typography>
                        <Typography noWrap sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.25 }}>
                            {CATEGORY_META[viewItemsWo?.category]?.label || viewItemsWo?.category} ·{' '}
                            {viewItemsWo ? getRowAgencyLabel(viewItemsWo) : '—'}
                        </Typography>
                    </Box>

                    <Stack direction="row" spacing={1} alignItems="center">
                        <Button
                            size="small"
                            variant="outlined"
                            startIcon={<AddIcon fontSize="small" />}
                            onClick={() => handleOpenAddItemModal(viewItemsWo)}
                            sx={{ borderRadius: '8px', fontSize: 12 }}
                        >
                            Add Item
                        </Button>
                        <IconButton
                            size="small"
                            onClick={closeViewItemsDialog}
                            sx={{
                                border: `1px solid ${tokens.line}`,
                                borderRadius: '8px',
                                color: tokens.inkSoft,
                            }}
                        >
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Stack>
                </DialogTitle>

                <DialogContent sx={{ px: 3, py: 2.5, bgcolor: tokens.bg }}>
                    {viewedItems.length === 0 ? (
                        <Typography sx={{ fontSize: 13, color: tokens.inkSoft }}>
                            No items added to this work order yet.
                        </Typography>
                    ) : (
                        <Stack spacing={1.5}>
                            {viewedItems.map((item) => {
                                const isEditing = editingItemId === item.id;
                                const isRejecting = rejectingItemId === item.id;
                                const typeLabel = getItemTypeLabel(item, viewItemsWo?.category, contentTypesById);

                                return (
                                    <Paper
                                        key={item.id}
                                        elevation={0}
                                        sx={{
                                            p: 2,
                                            borderRadius: '10px',
                                            border: `1px solid ${tokens.line}`,
                                            bgcolor: tokens.paper,
                                        }}
                                    >
                                        <Stack
                                            direction="row"
                                            justifyContent="space-between"
                                            alignItems="center"
                                            spacing={1}
                                            flexWrap="wrap"
                                            sx={{ mb: 1 }}
                                        >
                                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                                <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
                                                    {item.article?.skuCode || 'Article'} — {typeLabel}
                                                </Typography>
                                                <QaBadge status={item.qaStatus} />
                                            </Stack>

                                            {!isEditing && (
                                                <Button size="small" onClick={() => startEditItem(item)} sx={{ fontSize: 12 }}>
                                                    Edit
                                                </Button>
                                            )}
                                        </Stack>

                                        {isEditing && editForm ? (
                                            <Stack spacing={1.25} sx={{ mt: 1 }}>
                                                <Stack direction="row" spacing={1}>
                                                    <TextField
                                                        size="small"
                                                        label="Size"
                                                        value={editForm.size}
                                                        onChange={(e) => setEditForm((f) => ({ ...f, size: e.target.value }))}
                                                    />
                                                    <TextField
                                                        size="small"
                                                        label="Color"
                                                        value={editForm.color}
                                                        onChange={(e) => setEditForm((f) => ({ ...f, color: e.target.value }))}
                                                    />
                                                    <TextField
                                                        size="small"
                                                        label="Price"
                                                        type="number"
                                                        value={editForm.price}
                                                        onChange={(e) => setEditForm((f) => ({ ...f, price: e.target.value }))}
                                                    />
                                                </Stack>
                                                <Stack direction="row" spacing={1} justifyContent="flex-end">
                                                    <Button size="small" onClick={cancelEditItem}>
                                                        Cancel
                                                    </Button>
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        onClick={saveEditItem}
                                                        sx={{
                                                            bgcolor: tokens.accent,
                                                            color: '#FAFAFA',
                                                            '&:hover': { bgcolor: tokens.accentHover },
                                                        }}
                                                    >
                                                        Save
                                                    </Button>
                                                </Stack>
                                            </Stack>
                                        ) : (
                                            <>
                                                <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mb: 1.25 }}>
                                                    {item.size && (
                                                        <Chip size="small" variant="outlined" label={`Size: ${item.size}`} />
                                                    )}
                                                    {item.color && <Chip size="small" variant="outlined" label={item.color} />}
                                                    {item.price != null && (
                                                        <Chip size="small" variant="outlined" label={`Rs ${item.price}`} />
                                                    )}
                                                </Stack>

                                                <Divider sx={{ borderColor: tokens.line, mb: 1.25 }} />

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
                                                            onClick={() => handleItemRejectConfirm(item.id)}
                                                        >
                                                            Confirm
                                                        </Button>
                                                        <Button size="small" onClick={handleItemRejectCancel}>
                                                            Cancel
                                                        </Button>
                                                    </Stack>
                                                ) : item.qaStatus === 'approved' ? (
                                                    <Stack spacing={1}>
                                                        <Stack direction="row" spacing={1} alignItems="center">
                                                            <Button size="small" onClick={() => handleItemSendBack(item.id)}>
                                                                Send back
                                                            </Button>
                                                        </Stack>

                                                        {isViewingSocial && (
                                                            item.postLink ? (
                                                                <Link
                                                                    href={item.postLink}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    underline="hover"
                                                                    sx={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: 0.5,
                                                                        fontSize: 12.5,
                                                                        fontWeight: 600,
                                                                        color: tokens.ink,
                                                                    }}
                                                                >
                                                                    View live post <OpenInNewIcon fontSize="inherit" />
                                                                </Link>
                                                            ) : (
                                                                <Stack direction="row" spacing={1} alignItems="center">
                                                                    <TextField
                                                                        size="small"
                                                                        label="Paste post link"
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
                                                                        onClick={() => handleMarkLive(item.id)}
                                                                        sx={{
                                                                            bgcolor: tokens.accent,
                                                                            color: '#FAFAFA',
                                                                            '&:hover': { bgcolor: tokens.accentHover },
                                                                        }}
                                                                    >
                                                                        Mark live
                                                                    </Button>
                                                                </Stack>
                                                            )
                                                        )}
                                                    </Stack>
                                                ) : item.qaStatus === 'rejected' ? (
                                                    <Stack spacing={0.5}>
                                                        <Button size="small" onClick={() => handleItemSendBack(item.id)}>
                                                            Send back
                                                        </Button>
                                                        {item.qaNote && (
                                                            <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                                                “{item.qaNote}”
                                                            </Typography>
                                                        )}
                                                    </Stack>
                                                ) : (
                                                    <Stack direction="row" spacing={1} alignItems="center">
                                                        <Button
                                                            size="small"
                                                            onClick={() => handleItemApprove(item.id)}
                                                            sx={{
                                                                bgcolor: tokens.accent,
                                                                color: '#FAFAFA',
                                                                borderRadius: '8px',
                                                                px: 1.5,
                                                                fontSize: 12,
                                                                '&:hover': { bgcolor: tokens.accentHover },
                                                            }}
                                                        >
                                                            Approve
                                                        </Button>
                                                        <Button
                                                            size="small"
                                                            color="error"
                                                            onClick={() => handleItemRejectStart(item.id)}
                                                        >
                                                            Reject
                                                        </Button>
                                                    </Stack>
                                                )}
                                            </>
                                        )}
                                    </Paper>
                                );
                            })}
                        </Stack>
                    )}
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
                    <Button
                        onClick={closeViewItemsDialog}
                        sx={{
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            borderRadius: '8px',
                            px: 2.25,
                            py: 0.7,
                            fontSize: 12.5,
                            fontWeight: 500,
                            '&:hover': { bgcolor: tokens.accentHover },
                        }}
                    >
                        Close
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
