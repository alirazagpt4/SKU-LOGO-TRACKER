// src/theme/theme.js
import { createTheme, keyframes } from '@mui/material/styles';

// 60-30-10 palette:
// 60% Off-white surfaces (#F6F6F4 / #FAFAFA)
// 30% Grey shades for secondary UI, borders, tints, and muted text
// 10% Soft charcoal (#232629) for primary actions and high-contrast focus
export const tokens = {
    // 10% primary accent (soft charcoal) & controlled semantic shades
    accent: '#4E5358',        // pehle '#232629' tha (already matches your tokens.slate)
    accentHover: '#3A3E42',   // pehle '#34383D' tha
    charcoal: '#2B2E32',
    slate: '#4E5358',
    coral: '#B83A2D',
    coralText: '#9E2F23',
    mint: '#2E6F5E',
    mintText: '#1F5648',

    // Text hierarchy
    ink: '#232629',
    inkSoft: '#5C6166',
    inkFaint: '#8A8F94',

    // 60% & 30% surfaces and borders
    bg: '#F6F6F4',
    paper: '#FAFAFA',
    surfaceMuted: '#EFEFEA',
    line: '#E2E2DE',
    lineStrong: '#CFCFC9',

    // Soft tints (grey-first + subtle status tints)
    accentTint: '#EAEAE6',
    neutralTint: '#F1F1EE',
    coralTint: '#F9EAE8',
    mintTint: '#E9F2EF',

    // Kept for backward compatibility where a gradient string is referenced
    gradient: 'linear-gradient(135deg, #5C6166, #4E5358)',
};

// Button placed over dark/photo/banner headers
export const frostedButtonSx = {
    bgcolor: '#FAFAFA',
    color: tokens.ink,
    fontWeight: 600,
    border: `1px solid ${tokens.lineStrong}`,
    '&:hover': {
        bgcolor: tokens.surfaceMuted,
    },
};

// Calm, non-distracting attention indicator for items awaiting review/QA
export const qaPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(35, 38, 41, 0.2); }
  50% { box-shadow: 0 0 0 5px rgba(35, 38, 41, 0); }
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
        primary: {
            main: tokens.accent,
            dark: tokens.accentHover,
            light: '#3E4348',
            contrastText: '#FAFAFA',
        },
        secondary: {
            main: tokens.slate,
            dark: tokens.charcoal,
            light: '#747A80',
            contrastText: '#FAFAFA',
        },
        info: {
            main: tokens.slate,
        },
        success: {
            main: tokens.mint,
        },
        warning: {
            main: tokens.coral,
            dark: tokens.coralText,
        },
        text: {
            primary: tokens.ink,
            secondary: tokens.inkSoft,
        },
        divider: tokens.line,
        background: {
            default: tokens.bg,
            paper: tokens.paper,
        },
    },
    custom: {
        ...tokens,
    },
    typography: {
        fontFamily: '"Poppins", "Inter", "Roboto", "Helvetica", "Arial", sans-serif',
        headingFontFamily: '"Cormorant Garamond", "Georgia", serif',
        h1: { fontFamily: '"Cormorant Garamond", "Georgia", serif', fontWeight: 700, letterSpacing: '-0.015em' },
        h2: { fontFamily: '"Cormorant Garamond", "Georgia", serif', fontWeight: 700, letterSpacing: '-0.01em' },
        h3: { fontFamily: '"Cormorant Garamond", "Georgia", serif', fontWeight: 600, letterSpacing: '-0.01em' },
        h4: { fontFamily: '"Cormorant Garamond", "Georgia", serif', fontWeight: 600 },
        button: { fontFamily: '"Poppins", sans-serif', textTransform: 'none', fontWeight: 500 },
    },

    shape: {
        borderRadius: 10,
    },
    components: {
        MuiCssBaseline: {
            styleOverrides: {
                body: {
                    backgroundColor: tokens.bg,
                    color: tokens.ink,
                    fontVariantNumeric: 'tabular-nums',
                },
            },
        },
        MuiDrawer: {
            styleOverrides: {
                paper: {
                    backgroundColor: tokens.paper,
                    borderColor: tokens.line,
                },
            },
        },
        MuiAppBar: {
            styleOverrides: {
                root: {
                    backgroundColor: tokens.paper,
                    color: tokens.ink,
                    borderBottom: `1px solid ${tokens.line}`,
                },
            },
        },
        MuiPaper: {
            styleOverrides: {
                root: {
                    backgroundImage: 'none',
                    borderColor: tokens.line,
                },
            },
        },
        MuiDialog: {
            styleOverrides: {
                paper: {
                    backgroundColor: tokens.paper,
                    borderRadius: 14,
                    border: `1px solid ${tokens.line}`,
                },
            },
        },
        MuiOutlinedInput: {
            styleOverrides: {
                root: {
                    backgroundColor: tokens.paper,
                    '& .MuiOutlinedInput-notchedOutline': {
                        borderColor: tokens.lineStrong,
                    },
                    '&:hover .MuiOutlinedInput-notchedOutline': {
                        borderColor: tokens.inkSoft,
                    },
                    '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                        borderColor: tokens.ink,
                        borderWidth: 1.5,
                    },
                },
            },
        },
        MuiButton: {
            styleOverrides: {
                root: {
                    borderRadius: 10,
                    boxShadow: 'none',
                    transition: 'background-color 150ms ease, border-color 150ms ease, color 150ms ease',
                    '&:active': {
                        transform: 'scale(0.99)',
                    },
                },
                containedPrimary: {
                    backgroundColor: tokens.accent,
                    color: '#FAFAFA',
                    '&:hover': {
                        backgroundColor: tokens.accentHover,
                        boxShadow: 'none',
                    },
                },
                outlined: {
                    borderColor: tokens.lineStrong,
                    color: tokens.ink,
                    backgroundColor: tokens.paper,
                    '&:hover': {
                        borderColor: tokens.ink,
                        backgroundColor: tokens.surfaceMuted,
                    },
                },
            },
        },
        MuiIconButton: {
            styleOverrides: {
                root: {
                    color: tokens.inkSoft,
                    transition: 'background-color 150ms ease, color 150ms ease',
                    '&:hover': {
                        color: tokens.ink,
                        backgroundColor: tokens.surfaceMuted,
                    },
                },
            },
        },
    },
});
