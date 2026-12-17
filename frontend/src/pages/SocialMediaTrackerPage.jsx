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
    InputAdornment,
    Link,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import CloseIcon from '@mui/icons-material/Close';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useSocialMediaTracker } from '../hooks/useSocialMediaTracker';
import { useUpdateSocialItem } from '../hooks/useWorkOrders';
import { tokens, qaAttentionSx } from '../theme/theme';
import PageHeaderBanner from '../components/PageHeaderBanner';

const STATUS_META = {
    pending: { label: 'Pending', bg: tokens.surfaceMuted, color: tokens.inkSoft },
    needs_qa: { label: 'Needs QA', bg: tokens.neutralTint, color: tokens.ink },
    approved: { label: 'Approved', bg: tokens.surfaceMuted, color: tokens.ink },
    rejected: { label: 'Rejected', bg: tokens.coralTint, color: tokens.coralText },
    live: { label: 'Live', bg: tokens.accent, color: '#FAFAFA' },
};

function StatusBadge({ status }) {
    const meta = STATUS_META[status] || STATUS_META.pending;
    return (
        <Chip
            size="small"
            label={meta.label}
            sx={{
                bgcolor: meta.bg,
                color: meta.color,
                border: `1px solid ${tokens.line}`,
                fontWeight: 600,
                fontSize: 11.5,
                whiteSpace: 'nowrap',
                ...(status === 'needs_qa' ? qaAttentionSx : {}),
            }}
        />
    );
}

function getShootState(row, type) {
    const article = row?.article || {};
    if (type === 'web') {
        const done = Boolean(
            article.step2WebShootReceived ??
            article.webShootReceived ??
            article.webShootDone ??
            row?.webShootDone
        );
        return {
            done,
            label: done ? 'Done' : 'Pending',
        };
    }

    const done = Boolean(
        article.step3AiShootReceived ??
        article.aiShootReceived ??
        article.aiShootDone ??
        row?.aiShootDone
    );
    return {
        done,
        label: done ? 'Done' : 'Pending',
    };
}

function ShootCell({ state }) {
    return (
        <Box
            sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                px: 1.1,
                py: 0.35,
                borderRadius: '6px',
                bgcolor: state.done ? tokens.surfaceMuted : 'transparent',
                border: `1px solid ${state.done ? tokens.line : 'transparent'}`,
                whiteSpace: 'nowrap',
            }}
        >
            <Box
                sx={{
                    width: 6.5,
                    height: 6.5,
                    borderRadius: '50%',
                    bgcolor: state.done ? tokens.accent : '#C6CBD1',
                    flexShrink: 0,
                }}
            />
            <Typography
                noWrap
                sx={{
                    fontSize: 12,
                    fontWeight: state.done ? 600 : 400,
                    color: state.done ? tokens.ink : tokens.inkSoft,
                }}
            >
                {state.label}
            </Typography>
        </Box>
    );
}

export default function SocialMediaTrackerPage() {
    const [search, setSearch] = useState('');
    const [detailsRow, setDetailsRow] = useState(null);
    const [rejectingKey, setRejectingKey] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [liveLinkDrafts, setLiveLinkDrafts] = useState({});

    const { rows = [], columns = [], isLoading, isError, error } = useSocialMediaTracker();
    const updateSocialItemMutation = useUpdateSocialItem();

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter((row) =>
            [row.article?.skuCode, row.article?.name, row.workOrderCode, row.agency?.name]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q)),
        );
    }, [rows, search]);

    const totalColumnCount = 3 + columns.length + 1;
    const computedMinWidth = 240 + 120 + 120 + columns.length * 135 + 175;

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
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Social Media Tracker"
                subtitle="Track Web, AI, and social deliverables with work order details."
            />

            {isError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>
                    {error?.message || 'Could not load the Social Media Tracker.'}
                </Alert>
            )}

            <Paper
                elevation={0}
                sx={{
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '10px',
                    p: 1.5,
                    mb: 2,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1.5,
                    flexWrap: 'wrap',
                }}
            >
                <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft, pl: 0.5 }}>
                    Showing{' '}
                    <Box
                        component="span"
                        sx={{ fontWeight: 600, color: tokens.ink, fontVariantNumeric: 'tabular-nums' }}
                    >
                        {filteredRows.length}
                    </Box>{' '}
                    tracked items
                </Typography>

                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search article or work order..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            minWidth: { xs: '100%', sm: 245 },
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
                    {search && (
                        <Tooltip title="Clear search">
                            <IconButton
                                size="small"
                                onClick={() => setSearch('')}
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

            <Paper
                elevation={0}
                sx={{
                    bgcolor: tokens.paper,
                    border: `1px solid ${tokens.line}`,
                    borderRadius: '10px',
                    overflow: 'hidden',
                }}
            >
                <TableContainer
                    sx={{
                        width: '100%',
                        overflowX: 'auto',
                        '&::-webkit-scrollbar': { height: 7 },
                        '&::-webkit-scrollbar-thumb': {
                            bgcolor: tokens.lineStrong,
                            borderRadius: '999px',
                        },
                        '&::-webkit-scrollbar-track': {
                            bgcolor: tokens.bg,
                        },
                    }}
                >
                    <Table sx={{ minWidth: computedMinWidth }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell
                                    sx={{
                                        minWidth: 240,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Articles
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        minWidth: 120,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Web
                                </TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        minWidth: 120,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    AI
                                </TableCell>
                                {columns.map((col) => (
                                    <TableCell
                                        key={col.key}
                                        align="center"
                                        sx={{
                                            minWidth: 135,
                                            fontSize: 12,
                                            fontWeight: 600,
                                            color: tokens.ink,
                                            borderBottom: `1px solid ${tokens.line}`,
                                            py: 1.5,
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {col.label}
                                    </TableCell>
                                ))}
                                <TableCell
                                    align="center"
                                    sx={{
                                        minWidth: 175,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: tokens.ink,
                                        borderBottom: `1px solid ${tokens.line}`,
                                        py: 1.5,
                                        whiteSpace: 'nowrap',
                                    }}
                                >
                                    Work Order
                                </TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={totalColumnCount}
                                        align="center"
                                        sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}
                                    >
                                        Loading tracker data...
                                    </TableCell>
                                </TableRow>
                            ) : filteredRows.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={totalColumnCount}
                                        align="center"
                                        sx={{ py: 5, color: tokens.inkSoft, fontSize: 13 }}
                                    >
                                        No articles with social media work yet.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredRows.map((row) => {
                                    const webState = getShootState(row, 'web');
                                    const aiState = getShootState(row, 'ai');

                                    return (
                                        <TableRow
                                            key={`${row.article?.id}-${row.workOrderId}`}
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
                                            <TableCell sx={{ minWidth: 240 }}>
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 13.5,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {row.article?.skuCode || '—'}
                                                </Typography>
                                                <Typography
                                                    noWrap
                                                    sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.2 }}
                                                >
                                                    {row.article?.name || '—'}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="center" sx={{ minWidth: 120 }}>
                                                <ShootCell state={webState} />
                                            </TableCell>

                                            <TableCell align="center" sx={{ minWidth: 120 }}>
                                                <ShootCell state={aiState} />
                                            </TableCell>

                                            {columns.map((col) => (
                                                <TableCell key={col.key} align="center" sx={{ minWidth: 135 }}>
                                                    <StatusBadge status={row.columns?.[col.key]?.status} />
                                                </TableCell>
                                            ))}

                                            <TableCell align="center" sx={{ minWidth: 175 }}>
                                                <Box
                                                    sx={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 1.5,
                                                    }}
                                                >
                                                    <Typography
                                                        noWrap
                                                        sx={{
                                                            width: 108,
                                                            textAlign: 'left',
                                                            fontSize: 12.5,
                                                            fontWeight: 600,
                                                            color: tokens.ink,
                                                            fontVariantNumeric: 'tabular-nums',
                                                        }}
                                                    >
                                                        {row.workOrderCode || '—'}
                                                    </Typography>

                                                    <Tooltip title="View details">
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => openDetails(row)}
                                                            aria-label="View work order details"
                                                            sx={{
                                                                width: 30,
                                                                height: 30,
                                                                flexShrink: 0,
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
                                                            <VisibilityOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                </Box>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Paper>

            <Dialog
                open={Boolean(detailsRow)}
                onClose={closeDetails}
                fullWidth
                maxWidth="sm"
                PaperProps={{
                    elevation: 0,
                    sx: {
                        bgcolor: tokens.paper,
                        border: `1px solid ${tokens.line}`,
                        borderRadius: '12px',
                        overflow: 'hidden',
                    },
                }}
            >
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
                            {detailsRow?.article?.skuCode} — {detailsRow?.article?.name}
                        </Typography>
                        <Typography noWrap sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.25 }}>
                            Work Order: {detailsRow?.workOrderCode || '—'} · Agency: {detailsRow?.agency?.name || '—'}
                        </Typography>
                    </Box>

                    <IconButton
                        size="small"
                        onClick={closeDetails}
                        sx={{
                            color: tokens.inkSoft,
                            borderRadius: '8px',
                            '&:hover': { bgcolor: tokens.surfaceMuted, color: tokens.ink },
                        }}
                    >
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>

                <DialogContent sx={{ px: 3, py: 2.5, bgcolor: tokens.bg }}>
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                            gap: 1.25,
                            mb: 2,
                        }}
                    >
                        <Box
                            sx={{
                                p: 1.5,
                                borderRadius: '8px',
                                bgcolor: tokens.paper,
                                border: `1px solid ${tokens.line}`,
                            }}
                        >
                            <Typography sx={{ fontSize: 11, color: tokens.inkSoft }}>Work Order</Typography>
                            <Typography
                                sx={{
                                    fontSize: 13.5,
                                    fontWeight: 600,
                                    color: tokens.ink,
                                    mt: 0.25,
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {detailsRow?.workOrderCode || '—'}
                            </Typography>
                        </Box>

                        <Box
                            sx={{
                                p: 1.5,
                                borderRadius: '8px',
                                bgcolor: tokens.paper,
                                border: `1px solid ${tokens.line}`,
                            }}
                        >
                            <Typography sx={{ fontSize: 11, color: tokens.inkSoft }}>Agency</Typography>
                            <Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink, mt: 0.25 }}>
                                {detailsRow?.agency?.name || '—'}
                            </Typography>
                        </Box>
                    </Box>

                    <Stack spacing={1.5}>
                        {columns.map(({ key, label, allowLiveLink: liveEligible }) => {
                            const col = detailsRow?.columns?.[key];
                            if (!col) return null;
                            const isRejecting = rejectingKey === key;

                            return (
                                <Paper
                                    key={key}
                                    elevation={0}
                                    sx={{
                                        p: 2,
                                        borderRadius: '10px',
                                        border: `1px solid ${tokens.line}`,
                                        bgcolor: tokens.paper,
                                    }}
                                >
                                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1, flexWrap: 'wrap' }}>
                                        <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }}>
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
                                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                            No {label.toLowerCase()} work has been added for this article yet.
                                        </Typography>
                                    ) : (
                                        <>
                                            <Box sx={{ mb: liveEligible ? 1.25 : 0 }}>
                                                {isRejecting ? (
                                                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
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
                                                    <Chip
                                                        size="small"
                                                        label="Approved"
                                                        sx={{
                                                            bgcolor: tokens.surfaceMuted,
                                                            color: tokens.ink,
                                                            border: `1px solid ${tokens.line}`,
                                                            fontWeight: 600,
                                                            fontSize: 11.5,
                                                        }}
                                                    />
                                                ) : col.status === 'rejected' ? (
                                                    <Stack spacing={0.5}>
                                                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                                            <Button size="small" onClick={() => handleSendBack(col.itemId)}>
                                                                Send back
                                                            </Button>
                                                        </Stack>
                                                        {col.qaNote && (
                                                            <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                                                “{col.qaNote}”
                                                            </Typography>
                                                        )}
                                                    </Stack>
                                                ) : (
                                                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                                        <Button
                                                            size="small"
                                                            disabled={updateSocialItemMutation.isPending}
                                                            onClick={() => handleApprove(col.itemId)}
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
                                                            disabled={updateSocialItemMutation.isPending}
                                                            onClick={() => handleRejectStart(key)}
                                                        >
                                                            Reject
                                                        </Button>
                                                    </Stack>
                                                )}
                                            </Box>

                                            {liveEligible && (col.status === 'approved' || col.status === 'live') && (
                                                <Box sx={{ pt: 1.25, borderTop: `1px solid ${tokens.line}` }}>
                                                    {col.status === 'live' ? (
                                                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                                            <Chip
                                                                size="small"
                                                                sx={{ bgcolor: STATUS_META.live.bg, color: STATUS_META.live.color }}
                                                                label="Live on social media"
                                                            />
                                                            <Link
                                                                href={col.postLink}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                underline="hover"
                                                                sx={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: 0.5,
                                                                    fontSize: '0.8125rem',
                                                                    fontWeight: 600,
                                                                    color: tokens.ink,
                                                                }}
                                                            >
                                                                View post <OpenInNewIcon fontSize="inherit" />
                                                            </Link>
                                                        </Stack>
                                                    ) : (
                                                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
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
                                                                sx={{
                                                                    bgcolor: tokens.accent,
                                                                    color: '#FAFAFA',
                                                                    '&:hover': { bgcolor: tokens.accentHover },
                                                                }}
                                                            >
                                                                Mark live
                                                            </Button>
                                                        </Stack>
                                                    )}
                                                </Box>
                                            )}
                                        </>
                                    )}
                                </Paper>
                            );
                        })}
                    </Stack>
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}` }}>
                    <Button
                        onClick={closeDetails}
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
