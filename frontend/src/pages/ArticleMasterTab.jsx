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
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { articlesApi } from '../api/articles.api';
import { tokens } from '../theme/theme';

const MASTER_FIELDS = [
    { key: 'skuCode', label: 'Article Code', required: true },
    { key: 'articleColor', label: 'Color', required: false },
    { key: 'articleDepartment', label: 'Department', required: false },
    { key: 'articleClass', label: 'Class', required: false },
    { key: 'articleSubclass', label: 'Subclass', required: false },
    { key: 'articleType', label: 'Type', required: false },
];

const EMPTY_FORM = {
    skuCode: '',
    articleColor: '',
    articleDepartment: '',
    articleClass: '',
    articleSubclass: '',
    articleType: '',
};

function extractErrorMessage(err, fallback) {
    return (
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        fallback
    );
}

function normalizeArticlesList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.articles)) return data.articles;
    if (Array.isArray(data?.data)) return data.data;
    return [];
}

export default function ArticleMasterTab() {
    const queryClient = useQueryClient();

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingArticle, setEditingArticle] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formError, setFormError] = useState('');

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleteError, setDeleteError] = useState('');

    const articlesQuery = useQuery({
        queryKey: ['articles-master'],
        queryFn: () => articlesApi.list(),
    });

    const articles = useMemo(
        () => normalizeArticlesList(articlesQuery.data),
        [articlesQuery.data],
    );

    const invalidateAll = async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['articles-master'] }),
            queryClient.invalidateQueries({ queryKey: ['articles'] }),
        ]);
    };

    const createMutation = useMutation({
        mutationFn: (payload) => articlesApi.create(payload),
        onSuccess: async () => {
            await invalidateAll();
            handleCloseDialog();
        },
        onError: (err) => {
            setFormError(extractErrorMessage(err, 'Could not create article.'));
        },
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, payload }) => {
            if (typeof articlesApi.update === 'function') {
                return articlesApi.update(id, payload);
            }
            return articlesApi.patch(id, payload);
        },
        onSuccess: async () => {
            await invalidateAll();
            handleCloseDialog();
        },
        onError: (err) => {
            setFormError(extractErrorMessage(err, 'Could not update article.'));
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id) => (articlesApi.remove ? articlesApi.remove(id) : articlesApi.delete(id)),
        onSuccess: async () => {
            await invalidateAll();
            setDeleteTarget(null);
            setDeleteError('');
        },
        onError: (err) => {
            setDeleteError(extractErrorMessage(err, 'Could not delete article.'));
        },
    });

    const filteredArticles = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return articles;
        return articles.filter((a) =>
            MASTER_FIELDS.some(({ key }) =>
                String(a?.[key] || '').toLowerCase().includes(q),
            ),
        );
    }, [articles, search]);

    const paginatedArticles = useMemo(
        () => filteredArticles.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredArticles, page, rowsPerPage],
    );

    const handleOpenCreate = () => {
        setEditingArticle(null);
        setForm(EMPTY_FORM);
        setFormError('');
        setDialogOpen(true);
    };

    const handleOpenEdit = (article) => {
        setEditingArticle(article);
        setForm({
            skuCode: article?.skuCode || '',
            articleColor: article?.articleColor || '',
            articleDepartment: article?.articleDepartment || '',
            articleClass: article?.articleClass || '',
            articleSubclass: article?.articleSubclass || '',
            articleType: article?.articleType || '',
        });
        setFormError('');
        setDialogOpen(true);
    };

    const handleCloseDialog = () => {
        setDialogOpen(false);
        setEditingArticle(null);
        setForm(EMPTY_FORM);
        setFormError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setFormError('');

        const code = String(form.skuCode || '').trim().toUpperCase();
        if (!code) {
            setFormError('Article Code is required.');
            return;
        }

        const isDuplicate = articles.some((a) => {
            if (editingArticle && String(a.id) === String(editingArticle.id)) return false;
            return String(a?.skuCode || '').trim().toUpperCase() === code;
        });
        if (isDuplicate) {
            setFormError(`Article Code "${code}" already exists.`);
            return;
        }

        const payload = {
            skuCode: code,
            articleColor: form.articleColor.trim() || null,
            articleDepartment: form.articleDepartment.trim() || null,
            articleClass: form.articleClass.trim() || null,
            articleSubclass: form.articleSubclass.trim() || null,
            articleType: form.articleType.trim() || null,
        };

        if (editingArticle) {
            await updateMutation.mutateAsync({ id: editingArticle.id, payload });
        } else {
            await createMutation.mutateAsync(payload);
        }
    };

    const isSaving = createMutation.isPending || updateMutation.isPending;

    return (
        <Box sx={{ width: '100%' }}>
            <Box
                sx={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    alignItems: { xs: 'stretch', sm: 'center' },
                    justifyContent: 'space-between',
                    gap: 1.5,
                    mb: 2,
                }}
            >
                <Typography
                    sx={{
                        fontSize: 18,
                        fontWeight: 500,
                        letterSpacing: '-0.01em',
                        color: tokens.ink,
                        lineHeight: 1.25,
                        flexShrink: 0,
                    }}
                >
                    Article Master
                </Typography>

                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        alignItems: { xs: 'stretch', sm: 'center' },
                        justifyContent: 'flex-end',
                        gap: 1.25,
                        flex: 1,
                        minWidth: 0,
                    }}
                >
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(0);
                        }}
                        placeholder="Search article..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            width: { xs: '100%', sm: 230 },
                            '& .MuiOutlinedInput-root': { bgcolor: tokens.paper, borderRadius: '8px', fontSize: 13 },
                        }}
                    />

                    <Button
                        variant="contained"
                        startIcon={<AddIcon fontSize="small" />}
                        onClick={handleOpenCreate}
                        sx={{
                            bgcolor: tokens.accent,
                            color: '#FAFAFA',
                            borderRadius: '8px',
                            textTransform: 'none',
                            boxShadow: 'none',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                            '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                        }}
                    >
                        Add Article
                    </Button>
                </Box>
            </Box>

            {articlesQuery.isError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '8px' }}>
                    {extractErrorMessage(articlesQuery.error, 'Failed to load articles.')}
                </Alert>
            )}

            <Paper
                elevation={0}
                sx={{ border: `1px solid ${tokens.line}`, borderRadius: '10px', overflow: 'hidden', bgcolor: tokens.paper }}
            >
                <TableContainer>
                    <Table size="small">
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                {MASTER_FIELDS.map(({ key, label }) => (
                                    <TableCell key={key} sx={{ fontWeight: 600, fontSize: 12.5, py: 1.15 }}>
                                        {label}
                                    </TableCell>
                                ))}
                                <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12.5, py: 1.15, width: 100 }}>
                                    Actions
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {articlesQuery.isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={MASTER_FIELDS.length + 1} align="center" sx={{ py: 4 }}>
                                        Loading...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedArticles.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={MASTER_FIELDS.length + 1} align="center" sx={{ py: 4, color: tokens.inkSoft }}>
                                        No articles found.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedArticles.map((row) => (
                                    <TableRow key={row.id} hover>
                                        {MASTER_FIELDS.map(({ key }) => (
                                            <TableCell
                                                key={key}
                                                sx={{
                                                    fontSize: 12.5,
                                                    fontWeight: key === 'skuCode' ? 600 : 400,
                                                    color: key === 'skuCode' ? tokens.ink : tokens.inkSoft,
                                                }}
                                            >
                                                {row?.[key] || '—'}
                                            </TableCell>
                                        ))}
                                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                            <Tooltip title="Edit">
                                                <IconButton size="small" onClick={() => handleOpenEdit(row)}>
                                                    <EditOutlinedIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                            <Tooltip title="Delete">
                                                <IconButton
                                                    size="small"
                                                    onClick={() => {
                                                        setDeleteError('');
                                                        setDeleteTarget(row);
                                                    }}
                                                    sx={{ color: '#991B1B' }}
                                                >
                                                    <DeleteOutlineIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        </TableCell>
                                    </TableRow>
                                ))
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
                    rowsPerPageOptions={[10, 25, 50]}
                />
            </Paper>

            <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
                <Box component="form" onSubmit={handleSubmit}>
                    <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
                        {editingArticle ? 'Edit Article' : 'New Article'}
                    </DialogTitle>
                    <DialogContent dividers>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: 0.5 }}>
                            {formError && (
                                <Alert severity="error" sx={{ borderRadius: '8px' }}>
                                    {formError}
                                </Alert>
                            )}
                            {MASTER_FIELDS.map(({ key, label, required }) => (
                                <TextField
                                    key={key}
                                    label={label}
                                    size="small"
                                    required={required}
                                    fullWidth
                                    value={form[key]}
                                    onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                                />
                            ))}
                        </Box>
                    </DialogContent>
                    <DialogActions sx={{ px: 2.5, py: 1.5 }}>
                        <Button onClick={handleCloseDialog} disabled={isSaving} sx={{ textTransform: 'none', color: tokens.inkSoft }}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isSaving}
                            sx={{
                                bgcolor: tokens.accent,
                                color: '#FAFAFA',
                                textTransform: 'none',
                                boxShadow: 'none',
                                '&:hover': { bgcolor: tokens.accentHover, boxShadow: 'none' },
                            }}
                        >
                            {isSaving ? 'Saving...' : editingArticle ? 'Update' : 'Create'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            <Dialog
                open={Boolean(deleteTarget)}
                onClose={() => !deleteMutation.isPending && setDeleteTarget(null)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>Delete Article</DialogTitle>
                <DialogContent dividers>
                    {deleteError && (
                        <Alert severity="error" sx={{ mb: 1.5, borderRadius: '8px' }}>
                            {deleteError}
                        </Alert>
                    )}
                    <Typography sx={{ fontSize: 13.5, color: tokens.ink }}>
                        Delete <strong>{deleteTarget?.skuCode}</strong>?
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 2.5, py: 1.5 }}>
                    <Button
                        onClick={() => setDeleteTarget(null)}
                        disabled={deleteMutation.isPending}
                        sx={{ textTransform: 'none', color: tokens.inkSoft }}
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        color="error"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(deleteTarget.id)}
                        sx={{ textTransform: 'none', boxShadow: 'none' }}
                    >
                        {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
