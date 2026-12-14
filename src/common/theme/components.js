import { alpha } from '@mui/material/styles';

// Tukanos: the look of the screen kit (tukanos-docs/produto/telas, kit de telas).
const monoFont = '"Spline Sans Mono",ui-monospace,monospace';

export default {
  MuiCssBaseline: {
    defaultProps: {
      enableColorScheme: true,
    },
  },
  MuiUseMediaQuery: {
    defaultProps: {
      noSsr: true,
    },
  },
  MuiOutlinedInput: {
    styleOverrides: {
      root: ({ theme }) => ({
        backgroundColor: theme.palette.background.default,
      }),
    },
  },
  MuiButton: {
    styleOverrides: {
      root: {
        borderRadius: 999,
      },
      sizeMedium: {
        height: '40px',
      },
    },
  },
  MuiFab: {
    styleOverrides: {
      root: ({ theme }) => ({
        color: theme.palette.primary.contrastText,
      }),
    },
  },
  MuiPaper: {
    styleOverrides: {
      root: {
        backgroundImage: 'none',
      },
    },
  },
  MuiChip: {
    styleOverrides: {
      root: {
        fontWeight: 500,
      },
    },
  },
  MuiFormControl: {
    defaultProps: {
      size: 'small',
    },
  },
  MuiSnackbar: {
    defaultProps: {
      anchorOrigin: {
        vertical: 'bottom',
        horizontal: 'center',
      },
    },
  },
  MuiTooltip: {
    defaultProps: {
      enterDelay: 500,
      enterNextDelay: 500,
    },
  },
  MuiTableCell: {
    styleOverrides: {
      root: ({ theme }) => ({
        borderBottomColor: alpha(theme.palette.divider, 0.7),
        '@media print': {
          color: theme.palette.alwaysDark.main,
        },
      }),
      head: ({ theme }) => ({
        fontFamily: monoFont,
        fontSize: 11,
        fontWeight: 500,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: theme.palette.text.secondary,
        borderBottomColor: theme.palette.divider,
      }),
    },
  },
  MuiAccordion: {
    defaultProps: {
      disableGutters: true,
    },
    styleOverrides: {
      root: ({ theme }) => ({
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: 16,
        marginBottom: theme.spacing(2),
        overflow: 'hidden',
        '&:before': {
          display: 'none',
        },
        '&:first-of-type, &:last-of-type': {
          borderRadius: 16,
        },
      }),
    },
  },
  MuiAccordionSummary: {
    styleOverrides: {
      root: ({ theme }) => ({
        minHeight: 56,
        padding: theme.spacing(0, 2.5),
        '& .MuiTypography-subtitle1': {
          fontFamily: theme.typography.h6.fontFamily,
          fontWeight: 700,
          fontSize: 18,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
        },
      }),
    },
  },
  MuiAccordionDetails: {
    styleOverrides: {
      root: ({ theme }) => ({
        padding: theme.spacing(1, 2.5, 2.5),
      }),
    },
  },
  MuiListItemButton: {
    styleOverrides: {
      root: ({ theme }) => ({
        borderRadius: 10,
        margin: theme.spacing(0.25, 1),
        color: theme.palette.text.primary,
        '&.Mui-selected, &.Mui-selected:hover': {
          backgroundColor: alpha(theme.palette.primary.main, 0.12),
          color: theme.palette.primary.main,
          boxShadow: `inset 0 0 0 1px ${alpha(theme.palette.primary.main, 0.35)}`,
        },
      }),
    },
  },
  MuiListItemIcon: {
    styleOverrides: {
      root: {
        minWidth: 40,
        color: 'inherit',
      },
    },
  },
  MuiListSubheader: {
    styleOverrides: {
      root: ({ theme }) => ({
        fontFamily: monoFont,
        fontSize: 10,
        fontWeight: 500,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        lineHeight: '32px',
        color: theme.palette.text.secondary,
        backgroundColor: 'transparent',
        position: 'static',
        paddingLeft: theme.spacing(3),
      }),
    },
  },
};
