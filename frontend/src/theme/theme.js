// src/theme/theme.js
import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
    palette: {
        mode: 'light',
        primary: {
            main: '#527C99',
            dark: '#466b86',
            contrastText: '#ffffff',
        },
        secondary: {
            main: '#176B48',
        },
        text: {
            primary: '#292522',
            secondary: '#8C8170',
        },
        divider: '#EAE3D8',
        background: {
            default: '#FAF8F4',
            paper: '#ffffff',
        },
    },
    typography: {
        fontFamily: '"Poppins", "Roboto", "Helvetica", "Arial", sans-serif',
        headingFontFamily: 'Georgia, "Times New Roman", serif',
    },
    shape: {
        borderRadius: 12,
    },
    components: {
        MuiDrawer: {
            styleOverrides: {
                paper: {
                    backgroundColor: '#ffffff',
                },
            },
        },
        MuiAppBar: {
            styleOverrides: {
                root: {
                    backgroundColor: '#ffffff',
                    color: '#292522',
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
    },
});