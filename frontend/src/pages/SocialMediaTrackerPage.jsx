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
    InputAdornment,
    Link,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useSocialMediaTracker } from '../hooks/useSocialMediaTracker';
import { useUpdateSocialItem } from '../hooks/useWorkOrders';

const STATUS_META = {
    pending: { label: 'Pending', bg: '#ECECEC', color: '#5F5F5F' },
    needs_qa: { label: 'Needs QA', bg: '#E3F2FD', color: '#1565C0' },
    approved: { label: 'Approved', bg: '#E8F5EE', color: '#176B48' },
    rejected: { label: 'Rejected', bg: '#FDECEA', color: '#B3261E' },
    live: { label: 'Live', bg: '#176B48', color: '#fff' },
};

function StatusBadge({ status }) {
    const meta = STATUS_META[status] || STATUS_META.pending;
    return (
        <Chip
            size="small"
            label={meta.label}
            sx={{ bgcolor: meta.bg, color: meta.color, fontWeight: 500, borderRadius: '999px' }}
        />
    );
}

export default function SocialMediaTrackerPage() {
    const [search, setSearch] = useState('');
    const [detailsRow, setDetailsRow] = useState(null);
    const [rejectingKey, setRejectingKey] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [liveLinkDrafts, setLiveLinkDrafts] = useState({});

    const { rows, columns, isLoading, isError, error } = useSocialMediaTracker();
    const tableColumnCount = 4 + columns.length + 1;
    const updateSocialItemMutation = useUpdateSocialItem();

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter((row) =>
            [row.article?.skuCode, row.article?.name, row.workOrderCode, row.agency?.name]
                .filter(Boolean)
                .some((v) => v.toLowerCase().includes(q)),
        );
    }, [rows, search]);

    const closeDetails = () => {
        setDetailsRow(null);
        setRejectingKey(null);
        setRejectReason('');
        setLiveLinkDrafts({});
    };

    const openDetails = (row) => setDetailsRow(row);

    const handleApprove = (itemId) => {
        updateSocialItemMutation.mutate({ itemId, payload: { qaStatus: 'approved' } });
    };

    const handleRejectStart = (key) => {
        setRejectingKey(key);
        setRejectReason('');
    };

    const handleRejectConfirm = async (itemId) => {
        if (!rejectReason.trim()) return;
        await updateSocialItemMutation.mutateAsync({
            itemId,
            payload: { qaStatus: 'rejected', qaNote: rejectReason.trim() },
        });
        setRejectingKey(null);
        setRejectReason('');
    };

    const handleSendBack = (itemId) => {
        updateSocialItemMutation.mutate({ itemId, payload: { qaStatus: 'pending' } });
    };

    const handleMarkLive = async (itemId, key) => {
        const link = (liveLinkDrafts[key] || '').trim();
        if (!link) return;
        await updateSocialItemMutation.mutateAsync({
            itemId,
            payload: { postLink: link, liveAt: new Date().toISOString() },
        });
        setLiveLinkDrafts((prev) => ({ ...prev, [key]: '' }));
    };

    return (
        <Box sx={{ bgcolor: '#FAF8F4', px: { xs: 2, md: 4 }, py: 4, minHeight: '100%' }}>
            <Typography
                sx={{
                    fontFamily: 'Georgia, "Times New Roman", serif',
                    textTransform: 'uppercase',
                    color: '#292522',
                    fontSize: { xs: 28, md: 44 },
                    fontWeight: 500,
                    letterSpacing: 1,
                    mb: 1,
                }}
            >
                Social Media Tracker
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Every article&apos;s Reel and Story social media status, pulled live from Work Order Tracker&apos;s
                QA + link approvals.
            </Typography>

            {isError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error?.message || 'Could not load the Social Media Tracker.'}
                </Alert>
            )}

            <TextField
                size="medium"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search article, work order or agency"
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchIcon fontSize="small" sx={{ color: '#8C8170' }} />
                        </InputAdornment>
                    ),
                }}
                sx={{
                    width: 345,
                    mb: 3,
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
                    <Table sx={{ minWidth: 480 + columns.length * 140 }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: '#EDF3F6', height: 55 }}>
                                {['#', 'Article', 'Work Order', 'Agency', ...columns.map((c) => c.label), 'Actions'].map(
                                    (label, i) => (
                                        <TableCell
                                            key={`${label}-${i}`}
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
                                    ),
                                )}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={tableColumnCount} align="center" sx={{ py: 5, border: 'none' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Loading tracker data...
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : filteredRows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={tableColumnCount} align="center" sx={{ py: 5, border: 'none' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            No articles with social media work yet.
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredRows.map((row, idx) => (
                                    <TableRow
                                        key={`${row.article?.id}-${row.workOrderId}`}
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
                                                {row.article?.skuCode}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {row.article?.name}
                                            </Typography>
                                        </TableCell>
                                        <TableCell>
                                            <Link
                                                component="button"
                                                type="button"
                                                underline="hover"
                                                onClick={() => openDetails(row)}
                                                sx={{ color: '#527DA1', fontWeight: 500 }}
                                            >
                                                {row.workOrderCode}
                                            </Link>
                                        </TableCell>
                                        <TableCell sx={{ color: '#8C8170' }}>{row.agency?.name || '-'}</TableCell>
                                        {columns.map((col) => (
                                            <TableCell key={col.key}>
                                                <StatusBadge status={row.columns?.[col.key]?.status} />
                                            </TableCell>
                                        ))}
                                        <TableCell>
                                            <Link
                                                component="button"
                                                type="button"
                                                underline="none"
                                                onClick={() => openDetails(row)}
                                                sx={{ color: '#527DA1', fontWeight: 500, fontSize: 16 }}
                                            >
                                                View details
                                            </Link>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Box>

            <Dialog open={Boolean(detailsRow)} onClose={closeDetails} fullWidth maxWidth="sm">
                <DialogTitle sx={{ px: 3, py: 2 }}>
                    <Typography variant="h6" fontWeight={600} lineHeight={1.25}>
                        {detailsRow?.article?.skuCode} — {detailsRow?.article?.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        {detailsRow?.workOrderCode} · {detailsRow?.agency?.name}
                    </Typography>
                </DialogTitle>
                <DialogContent dividers sx={{ px: 3, py: 2.5, bgcolor: 'grey.50' }}>
                    <Stack spacing={2}>
                        {columns.map(({ key, label, allowLiveLink: liveEligible }) => {
                            const col = detailsRow?.columns?.[key];
                            if (!col) return null;
                            const isRejecting = rejectingKey === key;

                            return (
                                <Box
                                    key={key}
                                    sx={{
                                        p: 2,
                                        borderRadius: 1.5,
                                        border: '1px solid',
                                        borderColor: 'divider',
                                        bgcolor: 'background.paper',
                                    }}
                                >
                                    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1, flexWrap: 'wrap' }}>
                                        <Typography variant="subtitle2" fontWeight={600}>
                                            {label}
                                        </Typography>
                                        <StatusBadge status={col.status} />
                                        {col.size && <Chip size="small" variant="outlined" label={`Size: ${col.size}`} />}
                                        {col.color && <Chip size="small" variant="outlined" label={col.color} />}
                                        {col.price != null && (
                                            <Chip size="small" variant="outlined" label={`Rs ${col.price}`} />
                                        )}
                                    </Stack>

                                    {!col.itemId ? (
                                        <Typography variant="body2" color="text.secondary">
                                            No {label.toLowerCase()} work has been added for this article yet.
                                        </Typography>
                                    ) : (
                                        <>
                                            <Box sx={{ mb: liveEligible ? 1.25 : 0 }}>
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
                                                            disabled={updateSocialItemMutation.isPending}
                                                            onClick={() => handleRejectConfirm(col.itemId)}
                                                        >
                                                            Confirm reject
                                                        </Button>
                                                        <Button size="small" onClick={() => setRejectingKey(null)}>
                                                            Cancel
                                                        </Button>
                                                    </Stack>
                                                ) : col.status === 'approved' || col.status === 'live' ? (
                                                    <Chip size="small" color="primary" label="Approved" />
                                                ) : col.status === 'rejected' ? (
                                                    <Stack spacing={0.5}>
                                                        <Stack direction="row" spacing={1} alignItems="center">
                                                            <Button size="small" onClick={() => handleSendBack(col.itemId)}>
                                                                Send back
                                                            </Button>
                                                        </Stack>
                                                        {col.qaNote && (
                                                            <Typography variant="body2" color="text.secondary">
                                                                “{col.qaNote}”
                                                            </Typography>
                                                        )}
                                                    </Stack>
                                                ) : (
                                                    <Stack direction="row" spacing={1} alignItems="center">
                                                        <Button
                                                            size="small"
                                                            color="primary"
                                                            disabled={updateSocialItemMutation.isPending}
                                                            onClick={() => handleApprove(col.itemId)}
                                                        >
                                                            Approve
                                                        </Button>
                                                        <Button
                                                            size="small"
                                                            color="error"
                                                            disabled={updateSocialItemMutation.isPending}
                                                            onClick={() => handleRejectStart(key)}
                                                        >
                                                            Reject
                                                        </Button>
                                                    </Stack>
                                                )}
                                            </Box>

                                            {liveEligible && (col.status === 'approved' || col.status === 'live') && (
                                                <Box sx={{ pt: 1.25, borderTop: '1px solid', borderColor: 'divider' }}>
                                                    {col.status === 'live' ? (
                                                        <Stack direction="row" spacing={1} alignItems="center">
                                                            <Chip size="small" sx={{ bgcolor: STATUS_META.live.bg, color: STATUS_META.live.color }} label="Live on social media" />
                                                            <Link
                                                                href={col.postLink}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                underline="hover"
                                                                sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: '0.8125rem', fontWeight: 600 }}
                                                            >
                                                                View post <OpenInNewIcon fontSize="inherit" />
                                                            </Link>
                                                        </Stack>
                                                    ) : (
                                                        <Stack direction="row" spacing={1} alignItems="center">
                                                            <TextField
                                                                size="small"
                                                                label="Paste the post link"
                                                                type="url"
                                                                fullWidth
                                                                value={liveLinkDrafts[key] || ''}
                                                                onChange={(e) =>
                                                                    setLiveLinkDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                                                                }
                                                            />
                                                            <Button
                                                                size="small"
                                                                variant="contained"
                                                                disabled={updateSocialItemMutation.isPending}
                                                                onClick={() => handleMarkLive(col.itemId, key)}
                                                            >
                                                                Mark live
                                                            </Button>
                                                        </Stack>
                                                    )}
                                                </Box>
                                            )}
                                        </>
                                    )}
                                </Box>
                            );
                        })}
                    </Stack>
                </DialogContent>
                <DialogActions sx={{ px: 3, py: 1.5 }}>
                    <Button onClick={closeDetails} variant="outlined" size="small">
                        Close
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
