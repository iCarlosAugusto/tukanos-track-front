import { Box, Paper, Typography, useTheme } from '@mui/material';
import ArrowDropUpIcon from '@mui/icons-material/ArrowDropUp';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import { deltaColors } from '../../common/util/chart';

// Relative change in percent, or null when there is nothing to compare with.
export const percentChange = (value, previous) => {
  if (previous === undefined || previous === null || previous === 0) {
    return null;
  }
  return ((value - previous) / Math.abs(previous)) * 100;
};

// The change against the previous period: an arrow, the amount and what it compares with. Nothing
// when there is nothing to compare with, or when the change rounds to zero.
export const StatChange = ({ change, changeUnit = '%', compareLabel, upIsGood = true }) => {
  const theme = useTheme();
  const colors = deltaColors[theme.palette.mode];
  if (change === null || change === undefined || !Number.isFinite(change)) {
    return null;
  }
  if (Math.round(Math.abs(change)) === 0) {
    return null;
  }
  const up = change >= 0;
  const good = up === upIsGood;
  const Icon = up ? ArrowDropUpIcon : ArrowDropDownIcon;
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        color: good ? colors.up : colors.down,
      }}
    >
      <Icon fontSize="small" />
      <Typography variant="caption" sx={{ color: 'inherit', fontWeight: 600 }}>
        {`${Math.abs(change).toFixed(0)}${changeUnit}`}
      </Typography>
      <Typography variant="caption" color="textSecondary" sx={{ ml: 0.5 }}>
        {compareLabel}
      </Typography>
    </Box>
  );
};

// A headline number. With a change it shows an arrow and the comparison, otherwise the hint. An
// icon and a tone mark a value that needs attention.
const StatTile = ({
  label,
  value,
  hint,
  change = null,
  changeUnit = '%',
  compareLabel,
  upIsGood = true,
  icon,
  tone,
}) => {
  const delta = (
    <StatChange
      change={change}
      changeUnit={changeUnit}
      compareLabel={compareLabel}
      upIsGood={upIsGood}
    />
  );
  const hasDelta = change !== null && Number.isFinite(change) && Math.round(Math.abs(change)) !== 0;
  return (
    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, minWidth: 0 }}>
      <Typography variant="body2" color="textSecondary">
        {label}
      </Typography>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
          my: 0.5,
          color: tone ? `${tone}.main` : 'text.primary',
        }}
      >
        {icon}
        <Typography
          variant="h5"
          sx={{
            fontWeight: 600,
            color: 'inherit',
            fontSize: { xs: '1.25rem', sm: '1.5rem' },
            overflowWrap: 'anywhere',
          }}
        >
          {value}
        </Typography>
      </Box>
      {hasDelta ? (
        delta
      ) : (
        <Typography variant="caption" color="textSecondary">
          {hint}
        </Typography>
      )}
    </Paper>
  );
};

export const StatGrid = ({ children }) => (
  <Box
    sx={{
      display: 'grid',
      // Two tiles side by side on phones, as many as fit from tablets on.
      gridTemplateColumns: {
        xs: 'repeat(2, minmax(0, 1fr))',
        sm: 'repeat(auto-fit, minmax(180px, 1fr))',
      },
      gap: { xs: 1, sm: 1.5 },
      px: 2,
      pt: 2,
    }}
  >
    {children}
  </Box>
);

export default StatTile;
