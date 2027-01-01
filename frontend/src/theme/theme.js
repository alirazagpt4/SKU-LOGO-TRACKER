// src/theme/theme.js
import { createTheme, keyframes } from '@mui/material/styles';

const APP_FONT_FAMILY =
    '"Calibri", "Carlito", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';

// 60-30-10 palette:
// 60% Off-white surfaces (#F6F6F4 / #FAFAFA)
// 30% Grey shades for secondary UI, borders, tints, and muted text
// 10% Soft charcoal (#4E5358 / #232629) for primary actions and high-contrast focus
export const tokens = {
    accent: '#4E5358',
    accentHover: '#3A3E42',
    charcoal: '#2B2E32',
    slate: '#4E5358',
    coral: '#B83A2D',
    coralText: '#9E2F23',
    mint: '#2E6F5E',
    mintText: '#1F5648',

    ink: '#232629',
    inkSoft: '#5C6166',
    inkFaint: '#8A8F94',

    bg: '#F6F6F4',
    paper: '#FAFAFA',
    surfaceMuted: '#EFEFEA',
    line: '#E2E2DE',
    lineStrong: '#CFCFC9',

    accentTint: '#EAEAE6',
    neutralTint: '#F1F1EE',
    coralTint: '#F9EAE8',
    mintTint: '#E9F2EF',

    gradient: 'linear-gradient(135deg, #5C6166, #4E5358)',
};

export const frostedButtonSx = {
    bgcolor: '#FAFAFA',
    color: tokens.ink,
    fontWeight: 600,
    border: `1px solid ${tokens.lineStrong}`,
    '&:hover': {
        bgcolor: tokens.surfaceMuted,
    },
};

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
        fontFamily: APP_FONT_FAMILY,
        headingFontFamily: APP_FONT_FAMILY,
        fontSize: 14,
        h1: { fontFamily: 'inherit', fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.015em', lineHeight: 1.2 }, // 28px
        h2: { fontFamily: 'inherit', fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.25 },   // 24px
        h3: { fontFamily: 'inherit', fontSize: '1.25rem', fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.3 },  // 20px
        h4: { fontFamily: 'inherit', fontSize: '1rem', fontWeight: 600, lineHeight: 1.35 },                               // 16px
        h5: { fontFamily: 'inherit', fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.35 },                         // 15px
        body1: { fontFamily: 'inherit', fontSize: '0.875rem', lineHeight: 1.45 },                                         // 14px
        body2: { fontFamily: 'inherit', fontSize: '0.875rem', lineHeight: 1.4 },                                          // 14px
        caption: { fontFamily: 'inherit', fontSize: '0.75rem', lineHeight: 1.35 },                                        // 12px
        button: { fontFamily: 'inherit', fontSize: '0.875rem', textTransform: 'none', fontWeight: 500 },                 // 14px
    },
    shape: {
        borderRadius: 10,
    },
    components: {
        MuiCssBaseline: {
            styleOverrides: {
                html: {
                    fontSize: 16,
                },
                body: {
                    fontFamily: APP_FONT_FAMILY,
                    fontSize: '0.875rem', // 14px
                    lineHeight: 1.45,
                    backgroundColor: tokens.bg,
                    color: tokens.ink,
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
        MuiDialogTitle: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '1.125rem', // 18px
                    fontWeight: 600,
                },
            },
        },
        MuiOutlinedInput: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '0.875rem', // 14px
                    backgroundColor: tokens.paper,
                    '& .MuiOutlinedInput-input': {
                        paddingTop: 9,
                        paddingBottom: 9,
                    },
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
        MuiInputLabel: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '0.875rem', // 14px
                },
            },
        },
        MuiFormHelperText: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '0.75rem', // 12px
                },
            },
        },
        MuiInputBase: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '0.875rem', // 14px
                },
            },
        },
        MuiTableCell: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '0.875rem', // 14px
                    paddingTop: 10,
                    paddingBottom: 10,
                },
                head: {
                    fontSize: '0.75rem', // 12px
                    fontWeight: 600,
                    letterSpacing: '0.01em',
                },
            },
        },
        MuiChip: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '0.75rem', // 12px
                    height: 24,
                },
            },
        },
        MuiButton: {
            styleOverrides: {
                root: {
                    fontFamily: 'inherit',
                    fontSize: '0.875rem', // 14px
                    borderRadius: 8,
                    padding: '6px 14px',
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
