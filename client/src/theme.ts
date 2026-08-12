import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
    palette: {
        primary: { main: '#2354e6' },
        background: { default: '#f4f6fa' }
    },
    shape: { borderRadius: 10 },
    typography: {
        fontFamily: 'Roboto, system-ui, -apple-system, sans-serif',
        h1: { fontSize: '1.6rem', fontWeight: 600 }
    },
    components: {
        MuiButton: { defaultProps: { disableElevation: true } },
        MuiTextField: { defaultProps: { fullWidth: true } }
    }
});
