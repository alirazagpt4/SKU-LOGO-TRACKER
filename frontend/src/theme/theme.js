// src/theme/theme.js
import { createTheme, keyframes } from '@mui/material/styles';

// Tokens locked in design-system.md / designs/final/tokens.css (Round 4, Articles UI phase).
export const tokens = {
    violet: '#7357F6',
    blue: '#3985F7',
    coral: '#FF806B',
    coralText: '#C2491F',
    mint: '#32BFA1',
    ink: '#202338',
    inkSoft: '#5B5F7A',
    inkFaint: '#9699B3',
    bg: '#F7F8FC',
    paper: '#FFFFFF',
    line: '#E8EAF1',
    lineStrong: '#D6D9EA',
    violetTint: '#EFEAFE',
    blueTint: '#E9F1FE',
    coralTint: '#FFEBE7',
    mintTint: '#E4F8F1',
    mintText: '#0F7A5F',
    gradient: 'linear-gradient(135deg, #7357F6, #3985F7)',
};

// Shared style for a Button placed on a gradient background (e.g. a
// PageHeaderBanner action slot) — a gradient button on a gradient
// background would have no contrast, so these are frosted/white instead.
export const frostedButtonSx = {
    bgcolor: 'rgba(255,255,255,.95)',
    color: tokens.violet,
    fontWeight: 700,
    '&:hover': { bgcolor: '#fff' },
};

// Attention-grabbing animation for anything awaiting QA/review action — a
// continuous glow pulse plus a periodic wiggle burst every few seconds, so
// it reads as "look here" without shaking constantly. Used wherever a QA
// status needs the user's attention (Social Media Tracker's "Needs QA"
// badge, Work Orders' "Pending review" chip).
export const qaPulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(57,133,247,.55); }
  50% { box-shadow: 0 0 0 7px rgba(57,133,247,0); }
`;

export const qaWiggle = keyframes`
  0%, 88%, 100% { transform: rotate(0deg); }
  91% { transform: rotate(-9deg); }
  94% { transform: rotate(9deg); }
  97% { transform: rotate(-5deg); }
`;

export const qaAttentionSx = {
    animation: `${qaPulse} 1.8s ease-out infinite, ${qaWiggle} 4s ease-in-out infinite`,
};

export const theme = createTheme({
    palette: {
        mode: 'light',
        primary: {
            main: tokens.violet,
            dark: '#5F42E0',
            contrastText: '#ffffff',
        },
        secondary: {
            main: tokens.blue,
            contrastText: '#ffffff',
        },
        info: {
            main: tokens.blue,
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
        fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
        headingFontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    },
    shape: {
        borderRadius: 10,
    },
    components: {
        MuiDrawer: {
            styleOverrides: {
                paper: {
                    backgroundColor: tokens.paper,
                },
            },
        },
        MuiAppBar: {
            styleOverrides: {
                root: {
                    backgroundColor: tokens.paper,
                    color: tokens.ink,
                },
            },
        },
        MuiPaper: {
            styleOverrides: {
                root: {
                    backgroundImage: 'none',
                },
            },
        },
        MuiDialog: {
            styleOverrides: {
                paper: {
                    borderRadius: 16,
                },
            },
        },
        MuiButton: {
            styleOverrides: {
                root: {
                    transition: 'transform 180ms cubic-bezier(.34,1.56,.64,1), box-shadow 150ms ease-out',
                    '& .MuiButton-startIcon svg, & .MuiButton-endIcon svg': {
                        transition: 'transform 220ms cubic-bezier(.34,1.56,.64,1)',
                    },
                    '&:hover .MuiButton-startIcon svg, &:hover .MuiButton-endIcon svg': {
                        transform: 'rotate(18deg) scale(1.2)',
                    },
                    '&:active': {
                        transform: 'scale(0.96)',
                    },
                },
                containedPrimary: {
                    position: 'relative',
                    overflow: 'hidden',
                    backgroundImage: tokens.gradient,
                    boxShadow: `0 8px 20px ${tokens.violet}4D`,
                    '&::after': {
                        content: '""',
                        position: 'absolute',
                        top: 0,
                        left: '-60%',
                        width: '45%',
                        height: '100%',
                        background: 'linear-gradient(100deg, transparent, rgba(255,255,255,.45), transparent)',
                        transform: 'skewX(-20deg)',
                        animation: 'skuBtnShimmer 3s ease-in-out infinite',
                        pointerEvents: 'none',
                    },
                    '&:hover': {
                        backgroundImage: tokens.gradient,
                        boxShadow: `0 14px 30px ${tokens.violet}80`,
                        transform: 'translateY(-2px) scale(1.015)',
                        filter: 'brightness(0.98)',
                    },
                    '@keyframes skuBtnShimmer': {
                        '0%': { left: '-60%' },
                        '100%': { left: '160%' },
                    },
                },
            },
        },
        MuiIconButton: {
            styleOverrides: {
                root: {
                    transition: 'transform 220ms cubic-bezier(.34,1.56,.64,1), background-color 150ms ease-out',
                    '&:hover': {
                        transform: 'scale(1.18) rotate(8deg)',
                    },
                    '&:active': {
                        transform: 'scale(0.88) rotate(-4deg)',
                    },
                },
            },
        },
    },
});
