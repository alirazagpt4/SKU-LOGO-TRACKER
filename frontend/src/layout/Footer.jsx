// src/layout/Footer.jsx
import { Box, Typography } from '@mui/material';

export default function Footer() {
    return (
        <Box
            component="footer"
            sx={{
                py: 1.5,
                px: 3,
                borderTop: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
            }}
        >
            <Typography variant="caption" color="text.secondary">
                SKU Lifecycle Portal
            </Typography>
            <Typography variant="caption" color="text.secondary">
                v1.0.0
            </Typography>
        </Box>
    );
}