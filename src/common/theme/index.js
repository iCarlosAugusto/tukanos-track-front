import { useMemo } from 'react';
import { createTheme } from '@mui/material/styles';
import palette from './palette';
import dimensions from './dimensions';
import components from './components';

// Tukanos: the fonts of www.tukanos.tech, loaded in index.html. Titles use the condensed face.
const bodyFont = 'Saira,Roboto,Segoe UI,Helvetica Neue,Arial,sans-serif';
const titleFont = '"Saira Condensed",Saira,Roboto,Arial,sans-serif';
const monoFont = '"Spline Sans Mono",ui-monospace,monospace';
const title = { fontFamily: titleFont, fontWeight: 700, letterSpacing: '0.01em' };

export default (server, darkMode, direction) =>
  useMemo(
    () =>
      createTheme({
        typography: {
          fontFamily: bodyFont,
          fontFamilyMono: monoFont,
          h1: title,
          h2: title,
          h3: title,
          h4: title,
          h5: title,
          h6: { ...title, fontWeight: 600 },
          button: { fontFamily: titleFont, fontWeight: 700, letterSpacing: '0.06em' },
        },
        shape: { borderRadius: 10 },
        palette: palette(server, darkMode),
        direction,
        dimensions,
        components,
      }),
    [server, darkMode, direction],
  );
