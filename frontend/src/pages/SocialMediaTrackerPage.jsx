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
import CheckIcon from '@mui/icons-material/Check';
import SearchIcon from '@mui/icons-material/Search';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import CloseIcon from '@mui/icons-material/Close';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useSocialMediaTracker } from '../hooks/useSocialMediaTracker';
import { tokens, qaAttentionSx } from '../theme/theme';
import PageHeaderBanner from '../components/PageHeaderBanner';

const COL_WIDTHS = {
    article: 220,
    shoot: 145,
    deliverable: 155,
    view: 84,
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

function firstIso(obj, keys = []) {
    if (!obj) return null;
    for (const key of keys) {
        const val = obj[key];
        if (val) return val;
    }
    return null;
}

function formatDateTimeParts(isoString) {
    if (!isoString) return null;
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return { date: String(isoString), time: null };
    return {
        date: d.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        }),
        time: d.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
        }),
    };
}

function formatDateTimeInline(isoString) {
    const parts = formatDateTimeParts(isoString);
    if (!parts) return null;
    return parts.time ? `${parts.date} · ${parts.time}` : parts.date;
}

function isDistinctTimestamp(candidateIso, referenceIso) {
    if (!candidateIso) return false;
    if (!referenceIso) return true;
    const a = new Date(candidateIso).getTime();
    const b = new Date(referenceIso).getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b)) return candidateIso !== referenceIso;
    return Math.abs(a - b) > 1000;
}

function formatAgencyPoc(agency) {
    const rawParts = [agency?.pocName, agency?.pocPhone]
        .map((v) => String(v || '').trim())
        .filter(Boolean);

    if (rawParts.length === 0) return '—';

    const seen = new Set();
    const unique = [];
    for (const part of rawParts) {
        const key = part.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            unique.push(part);
        }
    }
    return unique.join(' · ');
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

function MetaInfoCard({ label, value, monospace = false, lines = [], children }) {
    return (
        <Box
            sx={{
                p: 1.5,
                borderRadius: '8px',
                bgcolor: tokens.paper,
                border: `1px solid ${tokens.line}`,
                minWidth: 0,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
            }}
        >
            <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 11, color: tokens.inkSoft, mb: children ? 0.55 : 0.25 }}>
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

            {lines.length > 0 && (
                <Stack spacing={0.3} sx={{ mt: 0.85 }}>
                    {lines.map((line) => (
                        <Typography
                            key={line.label}
                            noWrap
                            sx={{
                                fontSize: 11,
                                color: tokens.inkSoft,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {line.label}:{' '}
                            <Box component="span" sx={{ color: tokens.ink, fontWeight: 500 }}>
                                {line.value || 'Pending'}
                            </Box>
                        </Typography>
                    ))}
                </Stack>
            )}
        </Box>
    );
}

function TrackerTickCell({ done, isPending = false, statusText, dateTime, isRejected = false }) {
    const dt = formatDateTimeParts(dateTime);

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.45,
                py: 0.55,
                px: 0.75,
                borderRadius: '8px',
                bgcolor: done ? tokens.surfaceMuted : isRejected ? tokens.coralTint : tokens.bg,
                border: `1px solid ${isRejected ? tokens.coralText : tokens.line}`,
            }}
        >
            <Stack direction="row" spacing={0.7} alignItems="center" justifyContent="center">
                <Box
                    sx={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: done ? tokens.accent : tokens.paper,
                        color: done ? '#FAFAFA' : isRejected ? tokens.coralText : tokens.inkSoft,
                        border: `1px solid ${
                            done ? tokens.accent : isRejected ? tokens.coralText : tokens.line
                        }`,
                        flexShrink: 0,
                    }}
                >
                    {done ? (
                        <CheckIcon sx={{ fontSize: 12, strokeWidth: 2.5 }} />
                    ) : (
                        <Box
                            sx={{
                                width: 5,
                                height: 5,
                                borderRadius: '50%',
                                bgcolor: isPending ? tokens.ink : '#BDBDBD',
                            }}
                        />
                    )}
                </Box>

                <Typography
                    noWrap
                    sx={{
                        fontSize: 11,
                        fontWeight: done || isPending ? 600 : 500,
                        color: isRejected ? tokens.coralText : done ? tokens.ink : tokens.inkSoft,
                    }}
                >
                    {statusText}
                </Typography>
            </Stack>

            {dt ? (
                <Box sx={{ textAlign: 'center', lineHeight: 1.2 }}>
                    <Typography
                        noWrap
                        sx={{
                            fontSize: 10.5,
                            fontWeight: 500,
                            color: tokens.ink,
                            fontVariantNumeric: 'tabular-nums',
                        }}
                    >
                        {dt.date}
                    </Typography>
                    {dt.time && (
                        <Typography
                            noWrap
                            sx={{
                                fontSize: 10,
                                color: tokens.inkSoft,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {dt.time}
                        </Typography>
                    )}
                </Box>
            ) : (
                <Typography
                    sx={{
                        fontSize: 10.5,
                        color: tokens.inkSoft,
                        lineHeight: 1.2,
                        fontVariantNumeric: 'tabular-nums',
                    }}
                >
                    No timestamp
                </Typography>
            )}
        </Box>
    );
}

export default function SocialMediaTrackerPage() {
    const [search, setSearch] = useState('');
    const [selectedRowKey, setSelectedRowKey] = useState(null);

    const { rows = [], columns = [], isLoading, isError, error } = useSocialMediaTracker();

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

    const orderedModalColumns = useMemo(() => {
        if (!detailsRow) return columns;
        const active = [];
        const inactive = [];
        for (const col of columns) {
            const cell = detailsRow.columns?.[col.key];
            const isActive = Boolean(cell?.itemId) || (cell?.status && cell.status !== 'pending');
            if (isActive) active.push(col);
            else inactive.push(col);
        }
        return [...active, ...inactive];
    }, [columns, detailsRow]);

    const totalColumnCount = 3 + columns.length + 1;
    const computedMinWidth =
        COL_WIDTHS.article +
        COL_WIDTHS.shoot * 2 +
        columns.length * COL_WIDTHS.deliverable +
        COL_WIDTHS.view;

    const closeDetails = () => setSelectedRowKey(null);
    const openDetails = (row, idx) => setSelectedRowKey(getRowKey(row, idx));

    const headerCellSx = {
        px: 1.25,
        py: 1.5,
        fontSize: 11.5,
        fontWeight: 600,
        color: tokens.ink,
        borderBottom: `1px solid ${tokens.line}`,
        borderRight: `1px solid ${tokens.line}`,
        whiteSpace: 'nowrap',
    };

    const detailsWebShoot = resolveShootValue(detailsRow, 'webShoot', 'step2WebShootReceived');
    const detailsAiShoot = resolveShootValue(detailsRow, 'aiShoot', 'step3AiShootReceived');

    const woAssignedAt = firstIso(detailsRow, ['assignedAt', 'createdAt']);
    const woCompletedAt = firstIso(detailsRow, ['completedAt']);

    const webCompletedAt =
        firstIso(detailsRow, ['webShootCompletedAt']) ||
        detailsRow?.article?.step2WebShootReceivedAt ||
        null;

    const aiCompletedAt =
        firstIso(detailsRow, ['aiShootCompletedAt']) ||
        detailsRow?.article?.step3AiShootReceivedAt ||
        null;

    const agencyContact = formatAgencyPoc(detailsRow?.agency);
    const skuCode = detailsRow?.article?.skuCode?.trim() || '—';
    const articleName = detailsRow?.article?.name?.trim() || '';
    const modalTitle = articleName ? `${skuCode} — ${articleName}` : skuCode;

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Social Media Tracker"
                subtitle="Read-only overview of shoot readiness, QA statuses, and live posts."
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
                    <Table sx={{ minWidth: computedMinWidth, tableLayout: 'fixed' }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: tokens.surfaceMuted }}>
                                <TableCell
                                    align="left"
                                    sx={{ ...headerCellSx, width: COL_WIDTHS.article, px: 2 }}
                                >
                                    Article
                                </TableCell>

                                <TableCell align="center" sx={{ ...headerCellSx, width: COL_WIDTHS.shoot }}>
                                    Web Shoot
                                </TableCell>

                                <TableCell align="center" sx={{ ...headerCellSx, width: COL_WIDTHS.shoot }}>
                                    AI Shoot
                                </TableCell>

                                {columns.map((col) => (
                                    <TableCell
                                        key={col.key}
                                        align="center"
                                        sx={{ ...headerCellSx, width: COL_WIDTHS.deliverable }}
                                    >
                                        {col.label}
                                    </TableCell>
                                ))}

                                <TableCell
                                    align="center"
                                    sx={{
                                        ...headerCellSx,
                                        width: COL_WIDTHS.view,
                                        borderRight: 'none',
                                    }}
                                >
                                    View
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
                                filteredRows.map((row, idx) => {
                                    const webShoot = resolveShootValue(row, 'webShoot', 'step2WebShootReceived');
                                    const aiShoot = resolveShootValue(row, 'aiShoot', 'step3AiShootReceived');

                                    return (
                                        <TableRow
                                            key={getRowKey(row, idx)}
                                            hover
                                            sx={{
                                                '&:hover': { bgcolor: tokens.bg },
                                                '& td': {
                                                    borderBottom: `1px solid ${tokens.line}`,
                                                    verticalAlign: 'middle',
                                                    py: 1.2,
                                                },
                                            }}
                                        >
                                            <TableCell
                                                align="left"
                                                sx={{ px: 2, borderRight: `1px solid ${tokens.line}` }}
                                            >
                                                <Typography
                                                    noWrap
                                                    sx={{
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        color: tokens.ink,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {row.article?.skuCode || '—'}
                                                </Typography>
                                                <Typography
                                                    noWrap
                                                    sx={{ fontSize: 12, color: tokens.inkSoft, mt: 0.15 }}
                                                >
                                                    {row.article?.name?.trim() || 'No article name'}
                                                </Typography>
                                            </TableCell>

                                            <TableCell
                                                align="center"
                                                sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}
                                            >
                                                <TrackerTickCell
                                                    done={Boolean(webShoot)}
                                                    statusText={
                                                        typeof webShoot === 'boolean'
                                                            ? webShoot
                                                                ? 'Done'
                                                                : 'Pending'
                                                            : 'N/A'
                                                    }
                                                    dateTime={row.webShootCompletedAt || row.article?.step2WebShootReceivedAt}
                                                />
                                            </TableCell>

                                            <TableCell
                                                align="center"
                                                sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}
                                            >
                                                <TrackerTickCell
                                                    done={Boolean(aiShoot)}
                                                    statusText={
                                                        typeof aiShoot === 'boolean'
                                                            ? aiShoot
                                                                ? 'Done'
                                                                : 'Pending'
                                                            : 'N/A'
                                                    }
                                                    dateTime={row.aiShootCompletedAt || row.article?.step3AiShootReceivedAt}
                                                />
                                            </TableCell>

                                            {columns.map((col) => {
                                                const cell = row.columns?.[col.key] || {};
                                                const status = String(cell.status || 'pending').toLowerCase();
                                                const isDone = status === 'approved' || status === 'live';
                                                const isRejected = status === 'rejected';
                                                const isPending = status === 'needs_qa';
                                                const statusMeta = STATUS_META[status] || STATUS_META.pending;

                                                return (
                                                    <TableCell
                                                        key={col.key}
                                                        align="center"
                                                        sx={{ px: 0.75, borderRight: `1px solid ${tokens.line}` }}
                                                    >
                                                        <TrackerTickCell
                                                            done={isDone}
                                                            isPending={isPending}
                                                            isRejected={isRejected}
                                                            statusText={statusMeta.label}
                                                            dateTime={cell.liveAt || cell.updatedAt}
                                                        />
                                                    </TableCell>
                                                );
                                            })}

                                            <TableCell align="center" sx={{ px: 1 }}>
                                                <Tooltip disableInteractive title="View details" placement="top">
                                                    <IconButton
                                                        size="small"
                                                        type="button"
                                                        onClick={() => openDetails(row, idx)}
                                                        aria-label="View work order details"
                                                        sx={{
                                                            width: 30,
                                                            height: 30,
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
                            {modalTitle}
                        </Typography>
                        <Typography noWrap sx={{ fontSize: 12.5, color: tokens.inkSoft, mt: 0.25 }}>
                            Work Order: {detailsRow?.workOrderCode || '—'} · Agency: {detailsRow?.agency?.name || '—'}
                        </Typography>
                    </Box>

                    <IconButton
                        size="small"
                        onClick={closeDetails}
                        aria-label="Close details"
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
                            gridAutoRows: '1fr',
                            gap: 1.25,
                            mb: 2,
                        }}
                    >
                        <MetaInfoCard
                            label="Work Order"
                            value={detailsRow?.workOrderCode}
                            monospace
                            lines={[
                                { label: 'Assigned', value: formatDateTimeInline(woAssignedAt) },
                                { label: 'Completed', value: formatDateTimeInline(woCompletedAt) },
                            ]}
                        />
                        <MetaInfoCard
                            label="Agency"
                            value={detailsRow?.agency?.name}
                            lines={[
                                { label: 'POC', value: agencyContact },
                            ]}
                        />
                        <MetaInfoCard
                            label="Web Shoot"
                            lines={[
                                {
                                    label: detailsWebShoot ? 'Received' : 'Status',
                                    value: detailsWebShoot ? formatDateTimeInline(webCompletedAt) : 'Pending',
                                }
                            ]}
                        >
                            <ShootFlagBadge value={detailsWebShoot} />
                        </MetaInfoCard>
                        <MetaInfoCard
                            label="AI Shoot"
                            lines={[
                                {
                                    label: detailsAiShoot ? 'Received' : 'Status',
                                    value: detailsAiShoot ? formatDateTimeInline(aiCompletedAt) : 'Pending',
                                }
                                
                            ]}
                        >
                            <ShootFlagBadge value={detailsAiShoot} />
                        </MetaInfoCard>
                    </Box>

                    <Stack spacing={1.5}>
                        {orderedModalColumns.map(({ key, label }) => {
                            const col = detailsRow?.columns?.[key];
                            if (!col) return null;

                            const showLinkUpdated =
                                Boolean(col.postLink) &&
                                isDistinctTimestamp(col.updatedAt, col.liveAt || col.approvedAt || col.submittedAt);

                            const timelineRows = [
                                { label: 'Submitted', value: formatDateTimeInline(col.submittedAt) },
                                { label: 'Approved / QA', value: formatDateTimeInline(col.approvedAt) },
                                { label: 'Rejected', value: formatDateTimeInline(col.rejectedAt) },
                                { label: 'Posted / Live', value: formatDateTimeInline(col.liveAt) },
                                {
                                    label: 'Link updated',
                                    value: showLinkUpdated ? formatDateTimeInline(col.updatedAt) : null,
                                },
                            ].filter((item) => Boolean(item.value));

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

                                    {!col.itemId ? (
                                        <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                            No {label.toLowerCase()} work has been added for this article yet.
                                        </Typography>
                                    ) : (
                                        <Stack spacing={0.75}>
                                            {timelineRows.length > 0 && (
                                                <Box
                                                    sx={{
                                                        display: 'grid',
                                                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                                                        gap: 0.5,
                                                        columnGap: 2,
                                                    }}
                                                >
                                                    {timelineRows.map((item) => (
                                                        <Typography
                                                            key={item.label}
                                                            sx={{
                                                                fontSize: 12,
                                                                color: tokens.inkSoft,
                                                                fontVariantNumeric: 'tabular-nums',
                                                            }}
                                                        >
                                                            {item.label}:{' '}
                                                            <Box component="span" sx={{ color: tokens.ink, fontWeight: 500 }}>
                                                                {item.value}
                                                            </Box>
                                                        </Typography>
                                                    ))}
                                                </Box>
                                            )}

                                            {hasQaNote && (
                                                <Typography sx={{ fontSize: 12.5, color: tokens.inkSoft }}>
                                                    QA note: “{col.qaNote}”
                                                </Typography>
                                            )}

                                            {col.postLink && (
                                                <Box>
                                                    <Link
                                                        href={col.postLink}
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
                                                </Box>
                                            )}
                                        </Stack>
                                    )}
                                </Paper>
                            );
                        })}
                    </Stack>
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 1.5, borderTop: `1px solid ${tokens.line}`, bgcolor: tokens.paper }}>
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
