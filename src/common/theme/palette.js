import { grey } from '@mui/material/colors';

const validatedColor = (color) => (/^#([0-9A-Fa-f]{3}){1,2}$/.test(color) ? color : null);

// Tukanos: brand colors of www.tukanos.tech. Mint is kept for the dark mode; on white it is too
// light for text, so the light mode uses a deeper green.
const brand = {
  dark: {
    background: '#0B0F13',
    paper: '#131B22',
    divider: '#24313A',
    primary: '#2FE6A0',
    secondary: '#FFB525',
    text: '#EDF4F1',
    textSecondary: '#90A5A8',
  },
  light: {
    background: '#F4F6F5',
    paper: '#FFFFFF',
    divider: '#DCE3E1',
    primary: '#0B6B58',
    secondary: '#B45309',
    text: '#0F1A17',
    textSecondary: '#4B5B58',
  },
};

export default (server, darkMode) => {
  const colors = brand[darkMode ? 'dark' : 'light'];
  return {
    mode: darkMode ? 'dark' : 'light',
    background: {
      default: colors.background,
      paper: colors.paper,
    },
    divider: colors.divider,
    text: {
      primary: colors.text,
      secondary: colors.textSecondary,
    },
    primary: {
      main: validatedColor(server?.attributes?.colorPrimary) || colors.primary,
    },
    secondary: {
      main: validatedColor(server?.attributes?.colorSecondary) || colors.secondary,
    },
    neutral: {
      main: grey[500],
    },
    geometry: {
      main: '#3bb2d0',
    },
    alwaysDark: {
      main: grey[900],
    },
  };
};
