import { Link as RouterLink } from 'react-router-dom';
import dayjs from 'dayjs';
import { Box, Button, ButtonBase, Paper, Typography, useTheme } from '@mui/material';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { formatMoney } from '../../common/util/money';
import MapView from '../../map/core/MapView';
import MapCamera from '../../map/MapCamera';
import MapPositionMarkers from '../../map/MapPositionMarkers';
import { fill, tabular } from './RentalStatementView';

// Tukanos: the blocks of the Today page of a rental company that are not in the dashboard.

const DAY_COUNT = 7;

export const monoFont = '"Spline Sans Mono",ui-monospace,monospace';

const kicker = {
  fontFamily: monoFont,
  fontSize: 12,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
};

export const TodayHeader = ({ summary }) => {
  const t = useTranslation();
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 1.5,
        px: 2,
        pt: 3,
      }}
    >
      <Box>
        <Typography sx={{ ...kicker, color: 'primary.main' }}>
          {dayjs().format('dddd · DD MMM')}
        </Typography>
        <Typography
          variant="h4"
          component="h1"
          sx={{ textTransform: 'uppercase', lineHeight: 1, mt: 0.5 }}
        >
          {t('rentalTodayTitle')}
        </Typography>
      </Box>
      <Typography color="textSecondary" sx={{ maxWidth: 460 }}>
        {summary}
      </Typography>
    </Box>
  );
};

// Payments late and falling due in the next days, one column per day.
const sumAmounts = (items) => items.reduce((total, event) => total + (event.amount || 0), 0);

export const paymentTotal = (events) =>
  sumAmounts(events.filter((event) => event.type === 'payment'));

export const WeekStrip = ({ events, now, onSelect }) => {
  const t = useTranslation();
  const theme = useTheme();
  const payments = events.filter((event) => event.type === 'payment');
  const late = payments.filter((event) => event.late);
  const sum = sumAmounts;
  const days = [...Array(DAY_COUNT).keys()].map((index) => now.add(index, 'day'));
  const columns = [
    { key: 'late', label: t('rentalTodayLateDay'), items: late, color: theme.palette.error.main },
    ...days.map((day, index) => ({
      key: day.format('YYYY-MM-DD'),
      label: day.format('ddd DD'),
      items: payments.filter((event) => !event.late && event.time.isSame(day, 'day')),
      color: index === 0 ? theme.palette.warning.main : theme.palette.text.secondary,
    })),
  ];
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Box sx={{ overflowX: 'auto' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
            minWidth: 640,
          }}
        >
          {columns.map((column) => {
            const total = sum(column.items);
            const empty = column.items.length === 0;
            return (
              <ButtonBase
                key={column.key}
                onClick={onSelect}
                disabled={empty}
                focusRipple
                sx={{
                  flexDirection: 'column',
                  gap: 0.75,
                  py: 0.5,
                  borderRadius: 1,
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <Typography
                  sx={{ ...kicker, fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}
                >
                  {column.label}
                </Typography>
                <Box sx={{ width: '100%', display: 'flex', alignItems: 'center' }}>
                  <Box sx={{ flex: 1, height: 2, bgcolor: 'divider' }} />
                  <Box
                    sx={{
                      width: 12,
                      height: 12,
                      borderRadius: '50%',
                      bgcolor: empty ? 'divider' : column.color,
                    }}
                  />
                  <Box sx={{ flex: 1, height: 2, bgcolor: 'divider' }} />
                </Box>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 12,
                    color: empty ? 'text.secondary' : 'text.primary',
                    ...tabular,
                  }}
                >
                  {empty ? '—' : formatMoney(total)}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {empty
                    ? t('rentalTodayNoDue')
                    : fill(t('rentalTodayDueCount'), { count: column.items.length })}
                </Typography>
              </ButtonBase>
            );
          })}
        </Box>
      </Box>
    </Paper>
  );
};

const Figure = ({ label, value, color }) => (
  <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5, minWidth: 0 }}>
    <Typography sx={{ ...kicker, fontSize: 11, color: 'text.secondary' }} noWrap>
      {label}
    </Typography>
    <Typography
      variant="h5"
      component="p"
      sx={{ mt: 0.5, color: color || 'text.primary', ...tabular }}
      noWrap
    >
      {value}
    </Typography>
  </Box>
);

// Half-circle gauge of the share of the fleet that is out with renters now.
const Gauge = ({ value }) => {
  const theme = useTheme();
  const length = Math.PI * 50;
  return (
    <svg width="120" height="70" viewBox="0 0 120 70" aria-hidden="true">
      <path
        d="M10 62 A50 50 0 0 1 110 62"
        fill="none"
        stroke={theme.palette.divider}
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M10 62 A50 50 0 0 1 110 62"
        fill="none"
        stroke={theme.palette.primary.main}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${Math.round(length * value)} ${Math.ceil(length)}`}
      />
      <text
        x="60"
        y="60"
        textAnchor="middle"
        fontFamily={theme.typography.h5.fontFamily}
        fontWeight="700"
        fontSize="24"
        fill={theme.palette.text.primary}
      >
        {`${Math.round(value * 100)}%`}
      </text>
    </svg>
  );
};

export const DayTotals = ({ events, now, cashier, fleet }) => {
  const t = useTranslation();
  const payments = events.filter((event) => event.type === 'payment');
  const sum = sumAmounts;
  const dueToday = sum(payments.filter((event) => !event.late && event.time.isSame(now, 'day')));
  const overdue = sum(payments.filter((event) => event.late));
  const count = (state) => fleet.filter((item) => item.state === state).length;
  const rented = count('rented');
  const share = fleet.length ? rented / fleet.length : 0;
  return (
    <Paper variant="outlined" sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
        <Figure label={t('rentalTodayDueToday')} value={formatMoney(dueToday)} />
        <Figure
          label={t('rentalTodayOverdue')}
          value={formatMoney(overdue)}
          color={overdue ? 'error.main' : undefined}
        />
        <Figure
          label={t('rentalTodayReceivedMonth')}
          value={cashier ? formatMoney(cashier.received) : '—'}
          color="primary.main"
        />
        <Figure
          label={t('rentalTodayDeposits')}
          value={cashier ? formatMoney(cashier.depositNet) : '—'}
        />
      </Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          borderTop: 1,
          borderColor: 'divider',
          pt: 2,
        }}
      >
        <Gauge value={share} />
        <Box>
          <Typography sx={{ fontWeight: 600 }}>{t('rentalTodayOccupancyNow')}</Typography>
          <Typography variant="body2" color="textSecondary">
            {fill(t('rentalTodayOccupancyHint'), {
              rented,
              total: fleet.length,
              reserved: count('reserved'),
              free: count('free'),
            })}
          </Typography>
        </Box>
      </Box>
    </Paper>
  );
};

export const agendaFilters = [
  ['all', 'rentalTodayFilterAll', () => true],
  ['payments', 'rentalTodayFilterPayments', (event) => event.type === 'payment'],
  ['rentals', 'rentalTodayFilterRentals', (event) => ['pickup', 'return'].includes(event.type)],
  ['fleet', 'rentalTodayFilterFleet', (event) => ['offline', 'maintenance'].includes(event.type)],
];

export const AgendaFilter = ({ events, value, onChange }) => {
  const t = useTranslation();
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }} role="group">
      {agendaFilters.map(([key, label, test]) => {
        const selected = value === key;
        return (
          <Button
            key={key}
            size="small"
            variant={selected ? 'contained' : 'outlined'}
            color={selected ? 'primary' : 'inherit'}
            aria-pressed={selected}
            onClick={() => onChange(key)}
            sx={{
              textTransform: 'none',
              fontFamily: 'inherit',
              letterSpacing: 0,
              fontWeight: 500,
              borderColor: 'divider',
            }}
          >
            {`${t(label)} ${events.filter(test).length}`}
          </Button>
        );
      })}
    </Box>
  );
};

export const OpenMapButton = () => {
  const t = useTranslation();
  return (
    <Button size="small" variant="outlined" component={RouterLink} to="/">
      {t('rentalTodayOpenMap')}
    </Button>
  );
};

export const FleetMap = ({ positions }) => {
  const t = useTranslation();
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      <Box sx={{ position: 'relative', height: { xs: 260, md: 340 } }}>
        {positions.length ? (
          <MapView>
            <MapCamera positions={positions} />
            <MapPositionMarkers positions={positions} showStatus />
          </MapView>
        ) : (
          <Typography color="textSecondary" sx={{ p: 2 }}>
            {t('rentalTodayNoPosition')}
          </Typography>
        )}
      </Box>
    </Paper>
  );
};

export const CashierStrip = ({ cashier }) => {
  const t = useTranslation();
  const items = [
    ['rentalTodayReceivedMonth', cashier?.received, 'primary.main'],
    ['rentalTodayDeposits', cashier?.depositNet],
    ['rentalTodayBilledMonth', cashier?.billed],
  ];
  return (
    <Paper
      variant="outlined"
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        alignItems: 'center',
      }}
    >
      {items.map(([label, value, color]) => (
        <Box key={label} sx={{ px: 2, py: 1.5 }}>
          <Typography sx={{ ...kicker, fontSize: 11, color: 'text.secondary' }}>
            {t(label)}
          </Typography>
          <Typography
            variant="h5"
            component="p"
            sx={{ color: color || 'text.primary', ...tabular }}
          >
            {value === undefined ? '—' : formatMoney(value)}
          </Typography>
        </Box>
      ))}
      <Box sx={{ px: 2, py: 1.5 }}>
        <Button variant="outlined" component={RouterLink} to="/settings/cashier">
          {t('rentalTodayOpenCashier')}
        </Button>
      </Box>
    </Paper>
  );
};
