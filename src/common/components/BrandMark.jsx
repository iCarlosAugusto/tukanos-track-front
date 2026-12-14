import { Box } from '@mui/material';

// Tukanos: the brand mark of the screen kit, drawn inline so it follows the theme color.
const BrandMark = ({ size = 26 }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: 'text.primary' }}>
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="12" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path d="M14 14 L8 19" strokeWidth="2.6" strokeLinecap="round" stroke="currentColor" />
      <circle cx="14" cy="14" r="2.4" fill="currentColor" />
    </svg>
    <Box
      component="span"
      sx={{
        fontFamily: (theme) => theme.typography.h6.fontFamily,
        fontWeight: 700,
        fontSize: size * 0.8,
        letterSpacing: '0.02em',
        whiteSpace: 'nowrap',
      }}
    >
      TUKANOS
      <Box component="span" sx={{ color: 'primary.main' }}>
        TRACK
      </Box>
    </Box>
  </Box>
);

export default BrandMark;
