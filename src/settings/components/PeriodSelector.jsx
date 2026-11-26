import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  Box,
  IconButton,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { formatTime } from '../../common/util/formatter';
import fetchOrThrow from '../../common/util/fetchOrThrow';

const periodRange = (type, anchor, rangeFrom, rangeTo) => {
  if (type === 'range') {
    return [dayjs(rangeFrom).startOf('day'), dayjs(rangeTo).endOf('day')];
  }
  return [dayjs(anchor).startOf(type), dayjs(anchor).endOf(type)];
};

export const periodDays = (from, to) => to.startOf('day').diff(from.startOf('day'), 'day') + 1;

const previousRange = (type, from, to) => {
  if (type === 'range') {
    const days = periodDays(from, to);
    return [from.subtract(days, 'day'), to.subtract(days, 'day')];
  }
  const previous = from.subtract(1, type);
  return [previous.startOf(type), previous.endOf(type)];
};

// Local days of the period, as dayjs objects at the start of each day.
export const eachDay = (from, to) => {
  const days = [];
  for (let day = from.startOf('day'); !day.isAfter(to); day = day.add(1, 'day')) {
    days.push(day);
  }
  return days;
};

// Report of the period and of the previous one of the same size, from an endpoint that takes from
// and to.
export const fetchPeriodReports = async (endpoint, period, signal) => {
  const fetchReport = async (from, to) => {
    const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
    const response = await fetchOrThrow(`${endpoint}?${query.toString()}`, { signal });
    return response.json();
  };
  const [current, previous] = await Promise.all([
    fetchReport(period.from, period.to),
    fetchReport(period.previousFrom, period.previousTo),
  ]);
  return { current, previous, from: period.from, to: period.to };
};

// Day, week, month (the default) or a range of days, with the previous period for comparison.
export const usePeriod = () => {
  const t = useTranslation();

  const [type, setType] = useState('month');
  const [anchor, setAnchor] = useState(() => dayjs().format('YYYY-MM-DD'));
  const [rangeFrom, setRangeFrom] = useState(() => dayjs().startOf('month').format('YYYY-MM-DD'));
  const [rangeTo, setRangeTo] = useState(() => dayjs().format('YYYY-MM-DD'));

  const validRange = type !== 'range' || (rangeFrom && rangeTo && rangeFrom <= rangeTo);

  // Kept stable between renders, so that it can be an effect dependency.
  const [from, to, previousFrom, previousTo] = useMemo(() => {
    if (!validRange) {
      return [null, null, null, null];
    }
    const range = periodRange(type, anchor, rangeFrom, rangeTo);
    return [...range, ...previousRange(type, ...range)];
  }, [type, anchor, rangeFrom, rangeTo, validRange]);

  const shift = (direction) => {
    if (type === 'range') {
      const days = periodDays(from, to) * direction;
      setRangeFrom(from.add(days, 'day').format('YYYY-MM-DD'));
      setRangeTo(to.add(days, 'day').format('YYYY-MM-DD'));
    } else {
      setAnchor(dayjs(anchor).add(direction, type).format('YYYY-MM-DD'));
    }
  };

  let label = '';
  if (from && type === 'day') {
    label = formatTime(from, 'date');
  } else if (from && type === 'month') {
    const month = from.toDate().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    label = month.charAt(0).toUpperCase() + month.slice(1);
  } else if (from) {
    label = `${formatTime(from, 'date')} – ${formatTime(to, 'date')}`;
  }

  const compareLabel = {
    day: t('rentalCashierVsDay'),
    week: t('rentalCashierVsWeek'),
    month: t('rentalCashierVsMonth'),
    range: t('rentalCashierVsRange'),
  }[type];

  return {
    type,
    setType,
    anchor,
    setAnchor,
    rangeFrom,
    setRangeFrom,
    rangeTo,
    setRangeTo,
    validRange,
    from,
    to,
    previousFrom,
    previousTo,
    shift,
    label,
    compareLabel,
  };
};

// Date fields share the row on phones.
const fieldSx = { flex: { xs: '1 1 0', sm: 'none' }, minWidth: 0 };

// Children, such as an export button, go at the end of the row.
const PeriodSelector = ({ period, children }) => {
  const t = useTranslation();
  const { type, anchor, rangeFrom, rangeTo, validRange, from } = period;

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: { xs: 1, sm: 1.5 },
        px: 2,
        pt: 2,
      }}
    >
      <ToggleButtonGroup
        size="small"
        exclusive
        value={type}
        sx={{
          width: { xs: '100%', sm: 'auto' },
          '& .MuiToggleButton-root': { flex: { xs: 1, sm: 'none' } },
        }}
        onChange={(_, value) => value && period.setType(value)}
      >
        <ToggleButton value="day">{t('rentalPeriodDay')}</ToggleButton>
        <ToggleButton value="week">{t('rentalPeriodWeek')}</ToggleButton>
        <ToggleButton value="month">{t('rentalPeriodMonth')}</ToggleButton>
        <ToggleButton value="range">{t('rentalPeriodRange')}</ToggleButton>
      </ToggleButtonGroup>
      {type === 'month' && (
        <TextField
          type="month"
          size="small"
          value={dayjs(anchor).format('YYYY-MM')}
          onChange={(event) => event.target.value && period.setAnchor(`${event.target.value}-01`)}
          label={t('rentalPeriodMonth')}
          slotProps={{ inputLabel: { shrink: true } }}
          sx={fieldSx}
        />
      )}
      {(type === 'day' || type === 'week') && (
        <TextField
          type="date"
          size="small"
          value={anchor}
          onChange={(event) => event.target.value && period.setAnchor(event.target.value)}
          label={t('rentalCashierDay')}
          slotProps={{ inputLabel: { shrink: true } }}
          sx={fieldSx}
        />
      )}
      {type === 'range' && (
        <>
          <TextField
            type="date"
            size="small"
            value={rangeFrom}
            onChange={(event) => period.setRangeFrom(event.target.value)}
            label={t('rentalPeriodFrom')}
            error={!validRange}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={fieldSx}
          />
          <TextField
            type="date"
            size="small"
            value={rangeTo}
            onChange={(event) => period.setRangeTo(event.target.value)}
            label={t('rentalPeriodTo')}
            error={!validRange}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={fieldSx}
          />
        </>
      )}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: { xs: '100%', sm: 'auto' },
        }}
      >
        <Tooltip title={t('rentalPeriodPrevious')}>
          <span>
            <IconButton size="small" onClick={() => period.shift(-1)} disabled={!from}>
              <ChevronLeftIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Typography variant="subtitle2" sx={{ mx: 1 }}>
          {period.label}
        </Typography>
        <Tooltip title={t('rentalPeriodNext')}>
          <span>
            <IconButton size="small" onClick={() => period.shift(1)} disabled={!from}>
              <ChevronRightIcon />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
      {children && <Box sx={{ ml: 'auto' }}>{children}</Box>}
    </Box>
  );
};

export default PeriodSelector;
