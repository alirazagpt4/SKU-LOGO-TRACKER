import { Box, Stack, Typography } from '@mui/material';
import { tokens } from '../theme/theme';

export default function PageHeaderBanner({ title, action = null }) {
    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                mb: 1.75,
                minHeight: 36,
            }}
        >
            <Typography
                component="h1"
                sx={{
                    fontFamily: '"Cormorant Garamond", "Georgia", serif',
                    fontSize: { xs: 20, sm: 22 },
                    fontWeight: 700,
                    lineHeight: 1.2,
                    color: tokens.ink,
                    letterSpacing: '-0.01em',
                }}
            >
                {title}
            </Typography>

            {action && (
                <Stack direction="row" alignItems="center" spacing={1} sx={{ flexShrink: 0 }}>
                    {action}
                </Stack>
            )}
        </Box>
    );
}
