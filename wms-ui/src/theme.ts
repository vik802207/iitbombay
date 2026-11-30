import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#0f2942",
      light: "#1e4b75",
      dark: "#091929",
    },
    secondary: {
      main: "#0284c7",
    },
    success: {
      main: "#15803d",
      light: "#dcfce7",
      dark: "#14532d",
    },
    error: {
      main: "#b91c1c",
      light: "#fee2e2",
      dark: "#7f1d1d",
    },
    warning: {
      main: "#b45309",
      light: "#fef3c7",
    },
    background: {
      default: "#f1f5f9",
      paper: "#ffffff",
    },
  },
  shape: {
    borderRadius: 10,
  },
  typography: {
    fontFamily:
      '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    h5: {
      fontWeight: 700,
      letterSpacing: "-0.01em",
    },
    h6: {
      fontWeight: 600,
    },
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          border: "1px solid #e2e8f0",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.06)",
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 600,
        },
      },
    },
  },
});
