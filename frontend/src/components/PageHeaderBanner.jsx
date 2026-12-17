import { Box, Typography } from '@mui/material';
import { tokens } from '../theme/theme';

/**
 * Clean enterprise page title bar (no heavy hero card/banner)
 * so maximum space and visual symmetry stay focused on filters and tables.
 */
export default function PageHeaderBanner({ eyebrow, title, subtitle, action }) {
    return (
        <Box
            sx={{
                mb: 2.25,
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: { xs: 'flex-start', sm: 'center' },
                gap: 1.5,
            }}
        >
            <Box>
                <Typography
                    component="h1"
                    sx={{
                        fontFamily: '"Cormorant Garamond", "Georgia", serif',
                        fontSize: { xs: 28, md: 32 },
                        fontWeight: 700,
                        lineHeight: 1.15,
                        letterSpacing: '-0.015em',
                        color: tokens.ink,
                    }}
                >
                    {title}
                </Typography>
                {subtitle && (
                    <Typography
                        sx={{
                            fontFamily: '"Poppins", sans-serif',
                            fontSize: 13,
                            color: tokens.inkSoft,
                            mt: 0.4,
                        }}
                    >
                        {subtitle}
                    </Typography>
                )}
            </Box>
            {action && <Box sx={{ flexShrink: 0 }}>{action}</Box>}
        </Box>
    );
}
