import { Box, CircularProgress, Skeleton, TableCell, TableRow, Typography } from '@mui/material';

export function CenterLoader({ label = 'Loading...' }) {
    return (
        <Box
            sx={{
                py: 6,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1.5,
            }}
        >
            <CircularProgress color="primary" size={32} />
            <Typography variant="body2" color="text.secondary">
                {label}
            </Typography>
        </Box>
    );
}

export function TableSkeletonRows({ columns = 5, rows = 5 }) {
    return Array.from({ length: rows }).map((_, rIdx) => (
        <TableRow key={rIdx}>
            {Array.from({ length: columns }).map((__, cIdx) => (
                <TableCell key={cIdx}>
                    <Skeleton variant="text" height={24} />
                </TableCell>
            ))}
        </TableRow>
    ));
}