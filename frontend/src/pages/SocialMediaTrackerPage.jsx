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

const COL_WIDTHS = {
    article: 240,
    shoot: 120,
    deliverable: 145,
    workOrder: 185,
};

const STATUS_META = {
    pending: { label: 'Pending', bg: tokens.surfaceMuted, color: tokens.inkSoft },
    needs_qa: { label: 'Needs QA', bg: tokens.neutralTint, color: tokens.ink },
    approved: { label: 'Approved', bg: tokens.surfaceMuted, color: tokens.ink },
    rejected: { label: 'Rejected', bg: tokens.coralTint, color: tokens.coralText },
    live: { label: 'Live', bg: tokens.accent, color: '#FAFAFA' },
};

const CHIP_BASE_SX = {
    border: `1px solid ${tokens.line}`,
    fontWeight: 600,
    fontSize: 11.5,
    whiteSpace: 'nowrap',
};

function getRowKey(row, index = 0) {
    const articlePart = row?.article?.id ?? 'art';
    const woPart = row?.workOrderId ?? row?.workOrderCode ?? index;
    return `${articlePart}-${woPart}`;
}

function formatDateTime(isoString) {
    if (!isoString) return null;
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return String(isoString);
    return `${d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    })} · ${d.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    })}`;
}

function resolveShootValue(row, rowKey, articleKey) {
    if (typeof row?.[rowKey] === 'boolean') return row[rowKey];
    if (typeof row?.article?.[articleKey] === 'boolean') return row.article[articleKey];
    return null;
}

function StatusBadge({ status }) {
    const normalized = String(status || 'pending').toLowerCase();
    const meta = STATUS_META[normalized] || STATUS_META.pending;
    return (
        <Chip
            size="small"
            label={meta.label}
            sx={{
                ...CHIP_BASE_SX,
                bgcolor: meta.bg,
                color: meta.color,
                ...(normalized === 'needs_qa' ? qaAttentionSx : {}),
            }}
        />
    );
}

function ShootFlagBadge({ value }) {
    if (typeof value !== 'boolean') {
        return (
            <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft, fontWeight: 500 }}>
                —
            </Typography>
        );
    }

    return (
        <Chip
            size="small"
            label={value ? 'Done' : 'Pending'}
            sx={{
                ...CHIP_BASE_SX,
                bgcolor: value ? tokens.surfaceMuted : tokens.coralTint,
                color: value ? tokens.ink : tokens.coralText,
            }}
        />
    );
}

function MetaInfoCard({ label, value, monospace = false, children }) {
    return (
        <Box
            sx={{
                p: 1.5,
                borderRadius: '8px',
                bgcolor: tokens.paper,
                border: `1px solid ${tokens.line}`,
                minWidth: 0,
            }}
        >
            <Typography sx={{ fontSize: 11, color: tokens.inkSoft, mb: children ? 0.5 : 0.25 }}>
                {label}
            </Typography>
            {children ?? (
                <Typography
                    noWrap
                    sx={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: tokens.ink,
                        ...(monospace ? { fontVariantNumeric: 'tabular-nums' } : {}),
                    }}
                >
                    {value || '—'}
                </Typography>
            )}
        </Box>
    );
}

export default function SocialMediaTrackerPage() {
    const [search, setSearch] = useState('');
    const [selectedRowKey, setSelectedRowKey] = useState(null);
    const [rejectingKey, setRejectingKey] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [liveLinkDrafts, setLiveLinkDrafts] = useState({});
    const [actionError, setActionError] = useState('');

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

    const detailsRow = useMemo(() => {
        if (!selectedRowKey) return null;
        return rows.find((row, idx) => getRowKey(row, idx) === selectedRowKey) || null;
    }, [rows, selectedRowKey]);

    const totalColumnCount = 3 + columns.length + 1;
    const computedMinWidth =
        COL_WIDTHS.article +
        COL_WIDTHS.shoot * 2 +
        columns.length * COL_WIDTHS.deliverable +
        COL_WIDTHS.workOrder;

    const resetTransientDialogState = () => {
        setRejectingKey(null);
        setRejectReason('');
        setActionError('');
    };

    const closeDetails = () => {
        setSelectedRowKey(null);
        setLiveLinkDrafts({});
        resetTransientDialogState();
    };

    const openDetails = (row, idx) => {
        resetTransientDialogState();
        setSelectedRowKey(getRowKey(row, idx));
    };

    const handleApprove = async (itemId) => {
        if (!itemId) return;
        setActionError('');
        try {
            await updateSocialItemMutation.mutateAsync({
                itemId,
                payload: { qaStatus: 'approved' },
            });
        } catch (err) {
            setActionError(err?.message || 'Could not approve item.');
        }
    };

    const handleRejectStart = (key) => {
        setActionError('');
        setRejectingKey(key);
        setRejectReason('');
    };

    const handleRejectConfirm = async (itemId) => {
        if (!itemId || !rejectReason.trim()) return;
        setActionError('');
        try {
            await updateSocialItemMutation.mutateAsync({
                itemId,
                payload: { qaStatus: 'rejected', qaNote: rejectReason.trim() },
            });
            setRejectingKey(null);
            setRejectReason('');
        } catch (err) {
            setActionError(err?.message || 'Could not reject item.');
        }
    };

    const handleSendBack = async (itemId) => {
        if (!itemId) return;
        setActionError('');
        try {
            await updateSocialItemMutation.mutateAsync({
                itemId,
                payload: { qaStatus: 'pending' },
            });
        } catch (err) {
            setActionError(err?.message || 'Could not update status.');
        }
    };

    const handleMarkLive = async (itemId, key) => {
        const link = (liveLinkDrafts[key] || '').trim();
        if (!itemId || !link) return;
        setActionError('');
        try {
            await updateSocialItemMutation.mutateAsync({
                itemId,
                payload: { postLink: link, liveAt: new Date().toISOString() },
            });
            setLiveLinkDrafts((prev) => ({ ...prev, [key]: '' }));
        } catch (err) {
            setActionError(err?.message || 'Could not mark item live.');
        }
    };

    const headerCellSx = {
        fontSize: 12,
        fontWeight: 600,
        color: tokens.ink,
        borderBottom: `1px solid ${tokens.line}`,
        py: 1.5,
        whiteSpace: 'nowrap',
    };

    const detailsWebShoot = resolveShootValue(detailsRow, 'webShoot', 'step2WebShootReceived');
    const detailsAiShoot = resolveShootValue(detailsRow, 'aiShoot', 'step3AiShootReceived');

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner title="Social Media Tracker" />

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
                        placeholder="Search SKU, name, WO, agency..."
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" sx={{ color: tokens.inkSoft }} />
                                </InputAdornment>
                            ),
                        }}
                        sx={{
                            minWidth: { xs: '100%', sm: 255 },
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
                                <TableCell sx={{ ...headerCellSx, minWidth: COL_WIDTHS.article }}>
                                    Article
                                </TableCell>

                                <TableCell align="center" sx={{ ...headerCellSx, minWidth: COL_WIDTHS.shoot }}>
                                    Web Shoot
                                </TableCell>

                                <TableCell align="center" sx={{ ...headerCellSx, minWidth: COL_WIDTHS.shoot }}>
                                    AI Shoot
                                </TableCell>

                                {columns.map((col) => (
                                    <TableCell
                                        key={col.key}
                                        align="center"
                                        sx={{ ...headerCellSx, minWidth: COL_WIDTHS.deliverable }}
                                    >
                                        {col.label}
                                    </TableCell>
                                ))}

                                <TableCell align="center" sx={{ ...headerCellSx, minWidth: COL_WIDTHS.workOrder }}>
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
                                filteredRows.map((row, idx) => (
                                    <TableRow
                                        key={getRowKey(row, idx)}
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
                                        <TableCell sx={{ minWidth: COL_WIDTHS.article }}>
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

                                        <TableCell align="center" sx={{ minWidth: COL_WIDTHS.shoot }}>
                                            <ShootFlagBadge
                                                value={resolveShootValue(row, 'webShoot', 'step2WebShootReceived')}
                                            />
                                        </TableCell>

                                        <TableCell align="center" sx={{ minWidth: COL_WIDTHS.shoot }}>
                                            <ShootFlagBadge
                                                value={resolveShootValue(row, 'aiShoot', 'step3AiShootReceived')}
                                            />
                                        </TableCell>

                                        {columns.map((col) => (
                                            <TableCell
                                                key={col.key}
                                                align="center"
                                                sx={{ minWidth: COL_WIDTHS.deliverable }}
                                            >
                                                <StatusBadge status={row.columns?.[col.key]?.status} />
                                            </TableCell>
                                        ))}

                                        <TableCell align="center" sx={{ minWidth: COL_WIDTHS.workOrder }}>
                                            <Box
                                                sx={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 1.5,
                                                }}
                                            >
                                                

                                                <Tooltip title="View details">
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => openDetails(row, idx)}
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
                                ))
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
                            {detailsRow?.article?.skuCode || '—'} — {detailsRow?.article?.name || '—'}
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
                    {actionError && (
                        <Alert severity="error" sx={{ mb: 1.5, borderRadius: '8px' }}>
                            {actionError}
                        </Alert>
                    )}

                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                            gap: 1.25,
                            mb: 2,
                        }}
                    >
                        <MetaInfoCard label="Work Order" value={detailsRow?.workOrderCode} monospace />
                        <MetaInfoCard label="Agency" value={detailsRow?.agency?.name} />
                        <MetaInfoCard label="Web Shoot">
                            <ShootFlagBadge value={detailsWebShoot} />
                        </MetaInfoCard>
                        <MetaInfoCard label="AI Shoot">
                            <ShootFlagBadge value={detailsAiShoot} />
                        </MetaInfoCard>
                    </Box>

                    <Stack spacing={1.5}>
                        {columns.map(({ key, label, allowLiveLink: liveEligible }) => {
                            const col = detailsRow?.columns?.[key];
                            if (!col) return null;
                            const isRejecting = rejectingKey === key;
                            const liveFormatted = formatDateTime(col.liveAt);
                            const hasQaNote = Boolean(col.qaNote && String(col.qaNote).trim());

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

                                    {liveFormatted && (
                                        <Typography
                                            sx={{
                                                fontSize: 11.5,
                                                color: tokens.inkSoft,
                                                mb: 1,
                                                fontVariantNumeric: 'tabular-nums',
                                            }}
                                        >
                                            Live at: {liveFormatted}
                                        </Typography>
                                    )}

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
                                                            ...CHIP_BASE_SX,
                                                            bgcolor: tokens.surfaceMuted,
                                                            color: tokens.ink,
                                                        }}
                                                    />
                                                ) : col.status === 'rejected' ? (
                                                    <Stack spacing={0.5}>
                                                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                                            <Button
                                                                size="small"
                                                                disabled={updateSocialItemMutation.isPending}
                                                                onClick={() => handleSendBack(col.itemId)}
                                                            >
                                                                Send back
                                                            </Button>
                                                        </Stack>
                                                        {hasQaNote && (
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
                                                            {col.postLink && (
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
                                                            )}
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
