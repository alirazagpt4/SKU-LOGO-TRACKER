import { Box, Typography } from '@mui/material';
import { tokens } from '../theme/theme';

/**
 * Gradient hero banner used at the top of every main page — the same visual
 * language as the Login screen (gradient, bold type, premium card feel),
 * without Login's continuous motion: these screens are scanned many times a
 * day, so the banner itself is static.
 */
export default function PageHeaderBanner({ eyebrow, title, subtitle, action }) {
    return (
        <Box
            sx={{
                backgroundImage: tokens.gradient,
                borderRadius: '18px',
                color: '#fff',
                px: { xs: 3, md: 4 },
                py: { xs: 3, md: 3.5 },
                mb: 3,
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: { xs: 'flex-start', sm: 'center' },
                gap: 2,
                boxShadow: `0 20px 48px ${tokens.violet}33`,
            }}
        >
            <Box>
                {eyebrow && (
                    <Typography
                        sx={{
                            fontSize: 11,
                            fontWeight: 700,
                            letterSpacing: '.14em',
                            textTransform: 'uppercase',
                            opacity: 0.85,
                            mb: 0.75,
                        }}
                    >
                        {eyebrow}
                    </Typography>
                )}
                <Typography sx={{ fontSize: { xs: 26, md: 32 }, fontWeight: 800, letterSpacing: '-.4px' }}>
                    {title}
                </Typography>
                {subtitle && (
                    <Typography sx={{ fontSize: 13.5, opacity: 0.85, mt: 0.5 }}>{subtitle}</Typography>
                )}
            </Box>
            {action && <Box sx={{ flexShrink: 0 }}>{action}</Box>}
        </Box>
    );
}
