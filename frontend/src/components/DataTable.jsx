import {
    Box,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TablePagination,
    TableRow,
    Typography,
} from '@mui/material';
import InboxIcon from '@mui/icons-material/Inbox';
import { TableSkeletonRows } from './PageLoader';

/**
 * columns example:
 * [{ id: 'skuCode', label: 'SKU Code', render: (row) => row.skuCode, align: 'left', minWidth: 120 }]
 */
export default function DataTable({
    columns = [],
    rows = [],
    rowKey = (row) => row.id,
    loading = false,
    emptyMessage = 'No records found.',
    page = 0,
    rowsPerPage = 10,
    totalCount,
    onPageChange,
    onRowsPerPageChange,
}) {
    const count = typeof totalCount === 'number' ? totalCount : rows.length;
    const paginatedRows =
        typeof totalCount === 'number'
            ? rows
            : rows.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

    return (
        <Paper
            elevation={0}
            sx={{
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '12px',
                boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                overflow: 'hidden',
            }}
        >
            <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                    <TableHead>
                        <TableRow sx={{ bgcolor: 'background.default', height: 55 }}>
                            {columns.map((col) => (
                                <TableCell
                                    key={col.id}
                                    align={col.align || 'left'}
                                    sx={{
                                        textTransform: 'uppercase',
                                        color: 'text.secondary',
                                        fontWeight: 700,
                                        fontSize: 11,
                                        letterSpacing: '.07em',
                                        py: 1.5,
                                        px: 2,
                                        verticalAlign: 'middle',
                                        whiteSpace: 'nowrap',
                                        border: 'none',
                                        minWidth: col.minWidth,
                                        width: col.width,
                                    }}
                                >
                                    {col.label}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>

                    <TableBody>
                        {loading ? (
                            <TableSkeletonRows columns={columns.length || 4} rows={5} />
                        ) : paginatedRows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={columns.length || 1} align="center" sx={{ py: 6, border: 'none' }}>
                                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                                        <InboxIcon color="disabled" fontSize="large" />
                                        <Typography variant="body2" color="text.secondary">
                                            {emptyMessage}
                                        </Typography>
                                    </Box>
                                </TableCell>
                            </TableRow>
                        ) : (
                            paginatedRows.map((row) => (
                                <TableRow
                                    key={rowKey(row)}
                                    hover
                                    sx={{
                                        height: 64,
                                        '& td': { borderBottom: '1px solid', borderColor: 'divider' },
                                        '&:last-of-type td': { borderBottom: 'none' },
                                    }}
                                >
                                    {columns.map((col) => (
                                        <TableCell
                                            key={col.id}
                                            align={col.align || 'left'}
                                            sx={{
                                                py: 1.35,
                                                px: 2,
                                                verticalAlign: 'middle',
                                                minWidth: col.minWidth,
                                                width: col.width,
                                            }}
                                        >
                                            {col.render ? col.render(row) : row[col.id] ?? '-'}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {onPageChange && (
                <TablePagination
                    component="div"
                    count={count}
                    page={page}
                    onPageChange={(_, nextPage) => onPageChange(nextPage)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => onRowsPerPageChange?.(parseInt(e.target.value, 10))}
                    rowsPerPageOptions={[5, 10, 25]}
                />
            )}
        </Paper>
    );
}