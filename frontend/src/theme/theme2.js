// src/theme/theme.js
import { createTheme, keyframes } from '@mui/material/styles';

export const tokens = {
    accent: '#1976D2',
    accentHover: '#1565C0',
    charcoal: '#212121',
    slate: '#1976D2',
    coral: '#D32F2F',
    coralText: '#C62828',
    mint: '#2E7D32',
    mintText: '#1B5E20',

    ink: 'rgba(0, 0, 0, 0.87)',
    inkSoft: 'rgba(0, 0, 0, 0.6)',
    inkFaint: 'rgba(0, 0, 0, 0.38)',

    bg: '#FFFFFF',
    paper: '#FFFFFF',
    surfaceMuted: '#F5F5F5',
    line: 'rgba(0, 0, 0, 0.12)',
    lineStrong: 'rgba(0, 0, 0, 0.23)',

    accentTint: 'rgba(25, 118, 210, 0.08)',
    neutralTint: '#F5F5F5',
    coralTint: '#FDECEC',
    mintTint: '#EAF6EE',

    gradient: 'linear-gradient(135deg, #1976D2, #1565C0)',
};

export const frostedButtonSx = {
    bgcolor: '#FFFFFF',
    color: 'rgba(0, 0, 0, 0.87)',
    fontWeight: 600,
    border: '1px solid rgba(0, 0, 0, 0.23)',
    '&:hover': {
        bgcolor: '#F5F5F5',
    },
};

export const qaPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(25, 118, 210, 0.25); }
  50% { box-shadow: 0 0 0 5px rgba(25, 118, 210, 0); }
`;

export const qaWiggle = keyframes`
  0%, 100% { transform: none; }
`;

export const qaAttentionSx = {
    animation: `${qaPulse} 2.4s ease-in-out infinite`,
};

export const theme = createTheme({
    palette: {
        mode: 'light',
    },
    custom: {
        ...tokens,
    },
    typography: {
        fontFamily: '"Calibri", "Carlito", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif',
        headingFontFamily: '"Calibri", "Carlito", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif',
        button: { textTransform: 'none' },
    },
    components: {
        MuiCssBaseline: {
            styleOverrides: {
                body: {
                    fontVariantNumeric: 'tabular-nums',
                },
            },
        },
    },
});
