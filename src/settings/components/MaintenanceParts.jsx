import { Box, LinearProgress, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useTranslation } from '../../common/components/LocalizationProvider';
import usePositionAttributes from '../../common/attributes/usePositionAttributes';
import useAttributeUnits from '../../common/util/useAttributeUnits';
import { attributeUnitString, formatAttributeNumber } from '../../common/util/attributeUnits';
import { formatTime } from '../../common/util/formatter';
import {
  DAY,
  MONTH,
  formatNumber,
  measureOf,
  stateColor,
  toDisplay,
} from '../common/maintenanceCatalog';
import { fill, tabular } from './RentalStatementView';

// Formats raw maintenance values the way the person reads them: a point (an odometer reading, a
// date) or an amount (a distance, a number of days).
export const useMaintenanceFormat = () => {
  const t = useTranslation();
  const units = useAttributeUnits();
  const positionAttributes = usePositionAttributes(t);

  const point = (type, raw) => {
    if (raw == null) {
      return '';
    }
    switch (measureOf(type)) {
      case 'time':
        return formatTime(raw, 'date');
      case 'distance':
        return `${formatNumber(toDisplay(raw, 'distance', units))} ${attributeUnitString('distance', units, t)}`;
      case 'hours':
        return `${formatNumber(toDisplay(raw, 'hours', units))} h`;
      default: {
        const dataType = positionAttributes[type]?.dataType;
        const unit = attributeUnitString(dataType, units, t);
        const value = formatAttributeNumber(raw, dataType, units);
        return unit ? `${value} ${unit}` : `${value}`;
      }
    }
  };

  const amount = (type, raw) => {
    if (measureOf(type) !== 'time') {
      return point(type, Math.abs(raw));
    }
    const value = Math.abs(raw);
    if (value >= 2 * MONTH && value % MONTH === 0) {
      return fill(t('maintenanceMonths'), { count: value / MONTH });
    }
    const days = Math.max(1, Math.ceil(value / DAY));
    return fill(t(days === 1 ? 'maintenanceDay' : 'maintenanceDays'), { count: days });
  };

  return { point, amount };
};

// The icon of a service, given as a component.
export const ServiceGlyph = ({ icon: Icon, ...props }) => <Icon {...props} />;

// The windshield sticker of a service shop: the next due point, tinted by how close it is.
export const DueSticker = ({ type, status, size = 'medium' }) => {
  const t = useTranslation();
  const { point } = useMaintenanceFormat();
  const tone = stateColor[status?.state];
  const small = size === 'small';
  return (
    <Box
      sx={(theme) => {
        const color = tone ? theme.palette[tone].main : theme.palette.text.disabled;
        return {
          display: 'inline-flex',
          flexDirection: 'column',
          minWidth: small ? 104 : 132,
          px: small ? 1 : 1.5,
          py: small ? 0.5 : 0.75,
          borderRadius: '10px',
          bgcolor: alpha(color, theme.palette.mode === 'dark' ? 0.14 : 0.08),
          boxShadow: `inset 0 0 0 1px ${alpha(color, 0.55)}`,
          outline: `1px dashed ${alpha(color, 0.7)}`,
          outlineOffset: '-4px',
        };
      }}
    >
      <Typography variant="caption" color="textSecondary" sx={{ lineHeight: 1.3 }}>
        {t('maintenanceNext')}
      </Typography>
      <Typography
        component="span"
        sx={{
          fontWeight: 700,
          fontSize: small ? '0.95rem' : '1.1rem',
          letterSpacing: '-0.01em',
          lineHeight: 1.25,
          whiteSpace: 'nowrap',
          ...tabular,
        }}
      >
        {status?.next != null ? point(type, status.next) : '—'}
      </Typography>
    </Box>
  );
};

// How far the vehicle is in the current cycle, and the words for it.
export const DueMeter = ({ type, status }) => {
  const t = useTranslation();
  const { amount } = useMaintenanceFormat();
  if (!status || status.state === 'unknown') {
    return (
      <Typography variant="body2" color="textSecondary">
        {t('maintenanceNoReading')}
      </Typography>
    );
  }
  const overdue = status.state === 'overdue';
  const text = fill(t(overdue ? 'maintenanceOverdueBy' : 'maintenanceRemaining'), {
    amount: amount(type, status.remaining),
  });
  return (
    <Box sx={{ minWidth: 0 }}>
      <LinearProgress
        variant="determinate"
        value={status.progress * 100}
        color={stateColor[status.state]}
        aria-label={text}
        sx={{ height: 6, borderRadius: 3, maxWidth: 280 }}
      />
      <Typography
        variant="body2"
        sx={{
          mt: 0.5,
          color: overdue ? 'error.main' : 'text.secondary',
          fontWeight: overdue ? 600 : 400,
          ...tabular,
        }}
      >
        {text}
      </Typography>
    </Box>
  );
};
