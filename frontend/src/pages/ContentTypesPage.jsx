import { useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Link,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useAuth } from '../context/AuthContext';
import { useContentTypes, useCreateContentType, useUpdateContentType } from '../hooks/useWorkOrders';

const EMPTY_FORM = { label: '', description: '' };

function slugify(label) {
    return label
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

function formatDate(value) {
    if (!value) return '-';
    return new Date(value).toLocaleDateString();
}

export default function ContentTypesPage() {
    const { isAdmin } = useAuth();
    const { contentTypes, isLoading, isError, error } = useContentTypes({ includeInactive: true });
    const createMutation = useCreateContentType();
    const updateMutation = useUpdateContentType();

    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [deactivatingType, setDeactivatingType] = useState(null);

    if (!isAdmin) {
        return (
            <Box sx={{ p: 4 }}>
                <Alert severity="warning">Content Type Management is only available to admins.</Alert>
            </Box>
        );
    }

    const openAddDialog = () => {
        createMutation.reset();
        setEditingId(null);
        setForm(EMPTY_FORM);
        setDialogOpen(true);
    };

    const openEditDialog = (ct) => {
        updateMutation.reset();
        setEditingId(ct.id);
        setForm({ label: ct.label, description: ct.description || '' });
        setDialogOpen(true);
    };

    const closeDialog = () => {
        if (createMutation.isPending || updateMutation.isPending) return;
        setDialogOpen(false);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const label = form.label.trim();
        if (!label) return;

        if (editingId) {
            await updateMutation.mutateAsync({
                id: editingId,
                payload: { label, description: form.description.trim() || null },
            });
        } else {
            await createMutation.mutateAsync({
                key: slugify(label),
                label,
                description: form.description.trim() || null,
            });
        }
        setDialogOpen(false);
    };

    const confirmDeactivate = async () => {
        if (!deactivatingType) return;
        await updateMutation.mutateAsync({ id: deactivatingType.id, payload: { active: false } });
        setDeactivatingType(null);
    };

    const handleReactivate = (ct) => {
        updateMutation.mutate({ id: ct.id, payload: { active: true } });
    };

    const activeError = createMutation.error || updateMutation.error;

    return (
        <Box sx={{ bgcolor: '#FAF8F4', px: { xs: 2, md: 4 }, py: 4, minHeight: '100%' }}>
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
                <Typography
                    sx={{
                        fontFamily: 'Georgia, "Times New Roman", serif',
                        textTransform: 'uppercase',
                        color: '#292522',
                        fontSize: { xs: 28, md: 44 },
                        fontWeight: 500,
                        letterSpacing: 1,
                    }}
                >
                    Content Type Management
                </Typography>
                <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={openAddDialog}
                    sx={{
                        bgcolor: '#527C99',
                        color: '#fff',
                        borderRadius: '12px',
                        height: 55,
                        minWidth: 220,
                        fontWeight: 500,
                        boxShadow: '0 2px 6px rgba(82,124,153,0.35)',
                        '&:hover': { bgcolor: '#466b86' },
                        flexShrink: 0,
                    }}
                >
                    Add Content Type
                </Button>
            </Box>

            {isError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || 'Could not load content types.'}
                </Alert>
            )}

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
                    <Table sx={{ minWidth: 640 }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: '#EDF3F6', height: 55 }}>
                                {['#', 'Content Type', 'Status', 'Created Date', 'Actions'].map((label, i) => (
                                    <TableCell
                                        key={label}
                                        align={i === 0 ? 'center' : 'left'}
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
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, border: 'none' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Loading content types...
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : contentTypes.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} align="center" sx={{ py: 5, border: 'none' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            No content types yet.
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                contentTypes.map((ct, idx) => (
                                    <TableRow
                                        key={ct.id}
                                        sx={{
                                            height: 72,
                                            '& td': { borderBottom: '1px solid #EAE3D8' },
                                            '&:last-of-type td': { borderBottom: 'none' },
                                        }}
                                    >
                                        <TableCell align="center" sx={{ color: '#292522' }}>
                                            {idx + 1}
                                        </TableCell>
                                        <TableCell>
                                            <Typography variant="body2" fontWeight={600} color="#292522">
                                                {ct.label}
                                            </Typography>
                                            {ct.description && (
                                                <Typography variant="caption" color="text.secondary">
                                                    {ct.description}
                                                </Typography>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                size="small"
                                                label={ct.active ? 'Active' : 'Inactive'}
                                                sx={{
                                                    bgcolor: ct.active ? '#E8F5EE' : '#ECECEC',
                                                    color: ct.active ? '#176B48' : '#5F5F5F',
                                                    fontWeight: 500,
                                                    borderRadius: '999px',
                                                }}
                                            />
                                        </TableCell>
                                        <TableCell sx={{ color: '#8C8170' }}>{formatDate(ct.createdAt)}</TableCell>
                                        <TableCell>
                                            <Link
                                                component="button"
                                                type="button"
                                                underline="hover"
                                                onClick={() => openEditDialog(ct)}
                                                sx={{ color: '#527DA1', fontWeight: 500, mr: 2 }}
                                            >
                                                Edit
                                            </Link>
                                            {ct.active ? (
                                                <Link
                                                    component="button"
                                                    type="button"
                                                    underline="hover"
                                                    onClick={() => setDeactivatingType(ct)}
                                                    sx={{ color: '#B3261E', fontWeight: 500 }}
                                                >
                                                    Deactivate
                                                </Link>
                                            ) : (
                                                <Link
                                                    component="button"
                                                    type="button"
                                                    underline="hover"
                                                    onClick={() => handleReactivate(ct)}
                                                    sx={{ color: '#176B48', fontWeight: 500 }}
                                                >
                                                    Activate
                                                </Link>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Box>

            <Dialog open={dialogOpen} onClose={closeDialog} fullWidth maxWidth="xs">
                <Box component="form" onSubmit={handleSubmit}>
                    <DialogTitle fontWeight={600}>
                        {editingId ? 'Edit Content Type' : 'Add Content Type'}
                    </DialogTitle>
                    <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
                        {activeError && (
                            <Alert severity="error">{activeError.message || 'Could not save content type.'}</Alert>
                        )}
                        <TextField
                            size="small"
                            label="Content Type Name"
                            required
                            fullWidth
                            value={form.label}
                            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                        />
                        <TextField
                            size="small"
                            label="Description (optional)"
                            multiline
                            minRows={2}
                            fullWidth
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        />
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2 }}>
                        <Button
                            onClick={closeDialog}
                            disabled={createMutation.isPending || updateMutation.isPending}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={createMutation.isPending || updateMutation.isPending}
                        >
                            {createMutation.isPending || updateMutation.isPending ? 'Saving...' : 'Save'}
                        </Button>
                    </DialogActions>
                </Box>
            </Dialog>

            <Dialog open={Boolean(deactivatingType)} onClose={() => setDeactivatingType(null)} fullWidth maxWidth="xs">
                <DialogTitle fontWeight={600}>Deactivate Content Type</DialogTitle>
                <DialogContent>
                    <Typography variant="body2">
                        Deactivate &ldquo;{deactivatingType?.label}&rdquo;? It will be hidden from new Work Order
                        creation, but existing records that already use it will be preserved and remain visible.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setDeactivatingType(null)} disabled={updateMutation.isPending}>
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        color="error"
                        disabled={updateMutation.isPending}
                        onClick={confirmDeactivate}
                    >
                        Deactivate
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
