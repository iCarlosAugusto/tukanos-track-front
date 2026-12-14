import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Box,
  Button,
  ButtonBase,
  Chip,
  LinearProgress,
  ListItemButton,
  Paper,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import AddIcon from '@mui/icons-material/Add';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Rectangle,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useAttributePreference } from '../../common/util/preferences';
import { distanceFromMeters, distanceUnitString } from '../../common/util/converter';
import { formatNumericHours, formatTime } from '../../common/util/formatter';
import { formatMoney } from '../../common/util/money';
import { niceTicks, seriesColors } from '../../common/util/chart';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { useAsyncTask } from '../../reactHelper';
import PeriodSelector, { eachDay, fetchPeriodReports, usePeriod } from './PeriodSelector';
import { StatChange, percentChange } from './StatTile';
import { DataTable, MobileList, MobileRow, Section, rentalPath, useMobile } from './DashboardParts';
import { fill, tabular } from './RentalStatementView';
import { devicesActions } from '../../store';
import { maintenanceStatus } from '../common/maintenanceCatalog';
import {
  AgendaFilter,
  CashierStrip,
  DayTotals,
  FleetMap,
  OpenMapButton,
  TodayHeader,
  WeekStrip,
  agendaFilters,
  monoFont,
  paymentTotal,
} from './TodayParts';

const DAY = 24 * 60 * 60 * 1000;
const AGENDA_DAYS = 7;

const chartColors = (mode) => {
  const palette = seriesColors[mode];
  return { ...palette, occupied: palette.first, booked: palette.second };
};

const formatPercent = (value) =>
  value === null || value === undefined
    ? '—'
    : value.toLocaleString(undefined, { style: 'percent', maximumFractionDigits: 0 });

const shortTime = (time) => dayjs(time).format('DD/MM HH:mm');

// Vehicles rented and booked on each local day. A vehicle counts once per day: rented wins over
// booked when it has both.
const dailyUse = (report, from, to) => {
  const intervals = report.intervals.map((interval) => ({
    ...interval,
    start: dayjs(interval.start).valueOf(),
    end: dayjs(interval.end).valueOf(),
  }));
  return eachDay(from, to).map((day) => {
    const start = day.valueOf();
    const end = day.add(1, 'day').valueOf();
    const occupied = new Set();
    const booked = new Set();
    intervals.forEach((interval) => {
      if (interval.start < end && interval.end > start) {
        (interval.booked ? booked : occupied).add(interval.deviceId);
      }
    });
    occupied.forEach((deviceId) => booked.delete(deviceId));
    return {
      date: day,
      occupied: occupied.size,
      booked: booked.size,
      free: Math.max(0, report.fleet - occupied.size - booked.size),
    };
  });
};

const stateOrder = { rented: 1, reserved: 2, free: 3 };

// Where each vehicle of the fleet stands now: out with a renter, booked for a pickup in the coming
// days, or free (maybe with a later booking). Late ones first.
const fleetStates = (report, now) => {
  const horizon = now.add(AGENDA_DAYS, 'day');
  const active = {};
  const scheduled = {};
  report.open.forEach((rental) => {
    if (rental.status === 'active') {
      active[rental.deviceId] = rental;
    } else if (rental.status === 'scheduled') {
      const current = scheduled[rental.deviceId];
      if (!current || dayjs(rental.startTime).isBefore(current.startTime)) {
        scheduled[rental.deviceId] = rental;
      }
    }
  });
  return report.vehicles
    .map((vehicle) => {
      const rental = active[vehicle.deviceId];
      if (rental) {
        const late = Boolean(rental.endTime) && dayjs(rental.endTime).isBefore(now);
        return { vehicle, state: 'rented', rental, late };
      }
      const next = scheduled[vehicle.deviceId];
      if (next && dayjs(next.startTime).isBefore(horizon)) {
        return {
          vehicle,
          state: 'reserved',
          rental: next,
          late: dayjs(next.startTime).isBefore(now),
        };
      }
      return { vehicle, state: 'free', next };
    })
    .sort(
      (a, b) =>
        Number(b.late || false) - Number(a.late || false) ||
        stateOrder[a.state] - stateOrder[b.state] ||
        a.vehicle.name.localeCompare(b.vehicle.name),
    );
};

// Pickups of scheduled contracts, returns of active ones and payments falling due, up to a week
// ahead, plus whatever is already late. An active contract without an end time has no return.
const agendaEvents = (open, payments, now) => {
  const limit = now.add(AGENDA_DAYS, 'day');
  const events = [];
  open.forEach((rental) => {
    if (rental.status === 'scheduled') {
      const time = dayjs(rental.startTime);
      events.push({ type: 'pickup', rental, time, late: time.isBefore(now) });
    } else if (rental.endTime) {
      const time = dayjs(rental.endTime);
      events.push({ type: 'return', rental, time, late: time.isBefore(now) });
    }
    const payment = payments[rental.id];
    if (payment?.nextDueTime && payment.balance > 0) {
      const late = payment.status === 'overdue';
      events.push({
        type: 'payment',
        rental,
        time: dayjs(payment.nextDueTime),
        late,
        amount: late ? payment.balance : payment.nextDueAmount,
      });
    }
  });
  return events
    .filter((event) => event.late || event.time.isBefore(limit))
    .sort((a, b) => a.time.valueOf() - b.time.valueOf());
};

// Late events together on top, then one group per day.
const groupEvents = (events, now, t) => {
  const groups = [];
  const byKey = {};
  events.forEach((event) => {
    let key = 'late';
    let label = t('rentalAgendaLate');
    if (!event.late) {
      const day = event.time.isBefore(now) ? now : event.time;
      key = day.format('YYYY-MM-DD');
      if (day.isSame(now, 'day')) {
        label = t('rentalAgendaToday');
      } else if (day.isSame(now.add(1, 'day'), 'day')) {
        label = t('rentalAgendaTomorrow');
      } else {
        const text = day.format('dddd, DD/MM');
        label = text.charAt(0).toUpperCase() + text.slice(1);
      }
    }
    if (!byKey[key]) {
      byKey[key] = { key, label, late: key === 'late', events: [] };
      groups.push(byKey[key]);
    }
    byKey[key].events.push(event);
  });
  return groups.sort((a, b) => Number(b.late) - Number(a.late));
};

// Rounded top only on the segment that ends the stack, and a 2px gap between the two segments.
const OccupiedShape = (props) => (
  <Rectangle {...props} radius={props.payload.booked > 0 ? 0 : [4, 4, 0, 0]} />
);

const BookedShape = (props) => {
  const gap = props.payload.occupied > 0 ? 2 : 0;
  return <Rectangle {...props} height={Math.max(0, props.height - gap)} radius={[4, 4, 0, 0]} />;
};

const Swatch = ({ color, outlined }) => (
  <Box
    sx={{
      width: 10,
      height: 10,
      borderRadius: '2px',
      flexShrink: 0,
      bgcolor: outlined ? 'transparent' : color,
      border: outlined ? 1.5 : 0,
      borderColor: color,
    }}
  />
);

const UseTooltip = ({ active, payload, colors, t }) => {
  if (!active || !payload?.length) {
    return null;
  }
  const point = payload[0].payload;
  const rows = [
    ['occupied', t('rentalDashboardInUse'), point.occupied],
    ['booked', t('rentalDashboardReserved'), point.booked],
    ['free', t('rentalDashboardFree'), point.free],
  ];
  return (
    <Paper sx={{ px: 1.5, py: 1 }} elevation={4}>
      <Typography variant="caption" color="textSecondary">
        {formatTime(point.date, 'date')}
      </Typography>
      {rows.map(([key, name, value]) => (
        <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box
            sx={{
              width: 12,
              height: 2,
              borderRadius: 1,
              bgcolor: colors[key] || 'text.disabled',
            }}
          />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {value}
          </Typography>
          <Typography variant="caption" color="textSecondary">
            {name}
          </Typography>
        </Box>
      ))}
    </Paper>
  );
};

const UseChart = ({ series, fleet }) => {
  const t = useTranslation();
  const theme = useTheme();
  const colors = chartColors(theme.palette.mode);
  const muted = theme.palette.text.secondary;
  const mobile = useMobile();

  const data = series.map((point) => ({ ...point, label: point.date.format('DD/MM') }));
  const ticks = niceTicks([fleet, ...series.map((point) => point.occupied + point.booked)], {
    integer: true,
    empty: 4,
  });

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 1, px: 1 }}>
        {[
          ['occupied', t('rentalDashboardInUse')],
          ['booked', t('rentalDashboardReserved')],
        ].map(([key, name]) => (
          <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Swatch color={colors[key]} />
            <Typography variant="caption" color="textSecondary">
              {name}
            </Typography>
          </Box>
        ))}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box sx={{ width: 14, borderTop: `2px dashed ${muted}` }} />
          <Typography variant="caption" color="textSecondary">
            {`${t('rentalDashboardFleet')} (${fleet})`}
          </Typography>
        </Box>
      </Box>
      <Box sx={{ width: '100%', height: { xs: 200, sm: 240 } }}>
        <ResponsiveContainer>
          <BarChart data={data} barCategoryGap="25%" margin={{ top: 8, right: mobile ? 4 : 8 }}>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis
              dataKey="label"
              tick={{ fill: muted, fontSize: mobile ? 10 : 11 }}
              axisLine={{ stroke: colors.axis }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis
              ticks={ticks}
              domain={[ticks[0], ticks[ticks.length - 1]]}
              allowDecimals={false}
              tick={{ fill: muted, fontSize: mobile ? 10 : 11 }}
              axisLine={false}
              tickLine={false}
              width={mobile ? 28 : 40}
            />
            <ChartTooltip
              content={<UseTooltip colors={colors} t={t} />}
              cursor={{ fill: theme.palette.action.hover }}
            />
            <ReferenceLine y={fleet} stroke={muted} strokeDasharray="4 4" />
            <Bar
              dataKey="occupied"
              stackId="use"
              fill={colors.occupied}
              shape={OccupiedShape}
              maxBarSize={24}
              isAnimationActive={false}
            />
            <Bar
              dataKey="booked"
              stackId="use"
              fill={colors.booked}
              shape={BookedShape}
              maxBarSize={24}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Box>
  );
};

// One bay of the garage: a vehicle, colored by where it stands. A vehicle with a rental opens it;
// a free one starts a new rental for it, when it is one the user can pick in the rental form.
const Bay = ({ item, color, renterName, canRent }) => {
  const t = useTranslation();
  const { vehicle, state, rental, late, next } = item;

  let who = t('rentalBoardFree');
  let when = null;
  if (state === 'rented') {
    who = renterName(rental.driverId);
    if (late) {
      when = fill(t('rentalBoardReturnLate'), { date: shortTime(rental.endTime) });
    } else {
      when = rental.endTime
        ? fill(t('rentalBoardBackOn'), { date: shortTime(rental.endTime) })
        : t('rentalOpenEnded');
    }
  } else if (state === 'reserved') {
    who = renterName(rental.driverId);
    when = fill(t(late ? 'rentalBoardPickupLate' : 'rentalBoardPickupOn'), {
      date: shortTime(rental.startTime),
    });
  } else if (next) {
    when = fill(t('rentalBoardBookedFrom'), { date: shortTime(next.startTime) });
  }

  let link = null;
  if (rental) {
    link = { component: RouterLink, to: rentalPath(rental.id), focusRipple: true };
  } else if (canRent) {
    const query = new URLSearchParams({ deviceId: vehicle.deviceId });
    link = { component: RouterLink, to: `/settings/rental?${query.toString()}`, focusRipple: true };
  }
  const offerNew = state === 'free' && !next && Boolean(link);
  const Root = link ? ButtonBase : Box;

  return (
    <Root
      {...link}
      sx={{
        display: 'block',
        textAlign: 'left',
        width: '100%',
        minWidth: 0,
        p: 1.25,
        pl: 1.5,
        borderRadius: 1,
        border: 1,
        borderColor: late ? 'error.main' : 'divider',
        borderLeftWidth: 4,
        borderLeftColor: late ? 'error.main' : color,
        bgcolor: state === 'free' ? 'transparent' : 'action.hover',
        '&:hover': link ? { bgcolor: 'action.selected' } : null,
        '&.Mui-focusVisible': { outline: 2, outlineColor: 'primary.main', outlineOffset: 2 },
      }}
    >
      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
        {vehicle.name}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
        {offerNew && <AddIcon sx={{ fontSize: 14, color: 'text.secondary' }} aria-hidden />}
        <Typography variant="caption" color="textSecondary" noWrap>
          {offerNew ? t('rentalBoardNewRental') : who}
        </Typography>
      </Box>
      {when && (
        <Typography
          variant="caption"
          component="p"
          sx={{ color: late ? 'error.main' : 'text.secondary', fontWeight: late ? 600 : 400 }}
        >
          {when}
        </Typography>
      )}
    </Root>
  );
};

const FleetBoard = ({ items, renterName, canRent }) => {
  const t = useTranslation();
  const theme = useTheme();
  const colors = chartColors(theme.palette.mode);
  const stateColors = {
    rented: colors.occupied,
    reserved: colors.booked,
    free: theme.palette.text.disabled,
  };
  const count = (state) => items.filter((item) => item.state === state).length;
  const legend = [
    ['rented', t('rentalDashboardInUse')],
    ['reserved', t('rentalDashboardReserved')],
    ['free', t('rentalDashboardFree')],
  ];

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2.5, rowGap: 0.5, mb: 1.5 }}>
        {legend.map(([state, label]) => (
          <Box key={state} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Swatch color={stateColors[state]} outlined={state === 'free'} />
            <Typography variant="body2" sx={{ fontWeight: 600, ...tabular }}>
              {count(state)}
            </Typography>
            <Typography variant="body2" color="textSecondary">
              {label}
            </Typography>
          </Box>
        ))}
      </Box>
      {items.length ? (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: 1,
          }}
        >
          {items.map((item) => (
            <Bay
              key={item.vehicle.deviceId}
              item={item}
              color={stateColors[item.state]}
              renterName={renterName}
              canRent={canRent(item.vehicle.deviceId)}
            />
          ))}
        </Box>
      ) : (
        <Typography variant="body2" color="textSecondary">
          {t('rentalDashboardNoVehicles')}
        </Typography>
      )}
    </Paper>
  );
};

const eventKeys = {
  pickup: 'rentalDashboardPickup',
  return: 'rentalDashboardReturn',
  payment: 'rentalAgendaPayment',
  offline: 'rentalTodayOfflineEvent',
};

const Agenda = ({ groups, vehicleName, renterName }) => {
  const t = useTranslation();
  if (!groups.length) {
    return (
      <Paper variant="outlined" sx={{ px: 2, py: 3 }}>
        <Typography variant="body2" color="textSecondary">
          {t('rentalDashboardNothingAhead')}
        </Typography>
      </Paper>
    );
  }
  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      {groups.map((group, index) => (
        <Box key={group.key} component="section">
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 2,
              py: 0.75,
              bgcolor: 'action.hover',
              borderTop: index ? 1 : 0,
              borderColor: 'divider',
            }}
          >
            {group.late && <WarningAmberIcon sx={{ fontSize: 16, color: 'error.main' }} />}
            <Typography
              variant="caption"
              component="h3"
              sx={{ fontWeight: 600, color: group.late ? 'error.main' : 'text.primary' }}
            >
              {group.label}
            </Typography>
            <Typography variant="caption" color="textSecondary" sx={tabular}>
              {group.events.length}
            </Typography>
          </Box>
          {group.events.map((event) => (
            <ListItemButton
              key={event.key || `${event.type}-${event.rental.id}`}
              component={RouterLink}
              to={event.to || rentalPath(event.rental.id)}
              onClick={event.onClick}
              sx={{
                px: 2,
                py: 1,
                gap: 2,
                alignItems: 'flex-start',
                borderTop: 1,
                borderColor: 'divider',
              }}
            >
              <Typography
                variant="body2"
                sx={{
                  width: { xs: 48, sm: 56 },
                  flexShrink: 0,
                  color: 'text.secondary',
                  ...tabular,
                }}
              >
                {group.late ? event.time.format('DD/MM') : event.time.format('HH:mm')}
              </Typography>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2">
                  <Box component="span" sx={{ fontWeight: 600 }}>
                    {t(event.labelKey || eventKeys[event.type])}
                  </Box>
                  {` · ${event.who || renterName(event.rental.driverId)}`}
                </Typography>
                <Typography variant="caption" color="textSecondary" component="p" noWrap>
                  {event.detail || vehicleName(event.rental.deviceId)}
                </Typography>
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                {event.amount !== undefined && (
                  <Typography variant="body2" sx={{ fontWeight: 600, ...tabular }}>
                    {formatMoney(event.amount)}
                  </Typography>
                )}
                {event.late && (
                  <Chip
                    size="small"
                    color="error"
                    variant="outlined"
                    label={t(event.type === 'payment' ? 'rentalPaymentOverdue' : 'rentalOverdue')}
                    sx={{ height: 22, mt: event.amount !== undefined ? 0.25 : 0 }}
                  />
                )}
              </Box>
            </ListItemButton>
          ))}
        </Box>
      ))}
    </Paper>
  );
};

// The numbers of the period in one panel, split by hairlines, each with its change or a hint.
const PeriodFigures = ({ figures, compareLabel }) => (
  <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'repeat(2, minmax(0, 1fr))',
          sm: 'repeat(3, minmax(0, 1fr))',
          lg: `repeat(${figures.length}, minmax(0, 1fr))`,
        },
        gap: '1px',
        bgcolor: 'divider',
      }}
    >
      {figures.map((figure) => (
        <Box key={figure.key} sx={{ bgcolor: 'background.paper', p: { xs: 1.5, sm: 2 } }}>
          <Typography variant="body2" color="textSecondary">
            {figure.label}
          </Typography>
          <Typography
            sx={{
              fontWeight: 600,
              fontSize: { xs: '1.25rem', sm: '1.5rem' },
              lineHeight: 1.4,
              ...tabular,
            }}
          >
            {figure.value}
          </Typography>
          <Box sx={{ minHeight: 20 }}>
            <StatChange
              change={figure.change}
              changeUnit={figure.changeUnit}
              compareLabel={compareLabel}
            />
            {(figure.change === null ||
              figure.change === undefined ||
              Math.round(Math.abs(figure.change)) === 0) && (
              <Typography variant="caption" color="textSecondary">
                {figure.hint}
              </Typography>
            )}
          </Box>
        </Box>
      ))}
    </Box>
  </Paper>
);

const ShareBar = ({ value, color }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
    <Box
      sx={{
        width: 72,
        height: 6,
        borderRadius: 3,
        bgcolor: 'action.hover',
        overflow: 'hidden',
        display: { xs: 'none', sm: 'block' },
      }}
    >
      <Box
        sx={{
          width: `${Math.min(100, Math.max(0, (value || 0) * 100))}%`,
          height: '100%',
          bgcolor: color,
        }}
      />
    </Box>
    <Box component="span" sx={{ minWidth: 36, ...tabular }}>
      {formatPercent(value)}
    </Box>
  </Box>
);

const RentalDashboardView = ({ devices }) => {
  const t = useTranslation();
  const theme = useTheme();
  const colors = chartColors(theme.palette.mode);
  const mobile = useMobile();
  const distanceUnit = useAttributePreference('distanceUnit');

  const period = usePeriod();
  const { from, to, previousFrom, previousTo } = period;
  const [reports, setReports] = useState();
  const [loading, setLoading] = useState(false);
  const [drivers, setDrivers] = useState({});
  const [payments, setPayments] = useState({});
  const [tableOpen, setTableOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [cashier, setCashier] = useState();
  const [maintenances, setMaintenances] = useState([]);
  const dispatch = useDispatch();
  const positionsByDevice = useSelector((state) => state.session.positions);

  // What came in this month, for the totals of the day and the cash strip.
  useAsyncTask(async ({ signal }) => {
    const query = new URLSearchParams({
      from: dayjs().startOf('month').toISOString(),
      to: dayjs().toISOString(),
    });
    const response = await fetchOrThrow(`api/rentals/cashier?${query.toString()}`, { signal });
    setCashier(await response.json());
  }, []);

  useAsyncTask(async ({ signal }) => {
    const response = await fetchOrThrow('api/drivers', { signal });
    const data = await response.json();
    setDrivers(Object.fromEntries(data.map((driver) => [driver.id, driver])));
  }, []);

  useAsyncTask(
    async ({ signal }) => {
      if (!from) {
        return;
      }
      setLoading(true);
      try {
        setReports(
          await fetchPeriodReports(
            'api/rentals/dashboard',
            { from, to, previousFrom, previousTo },
            signal,
          ),
        );
      } finally {
        setLoading(false);
      }
    },
    [from, to, previousFrom, previousTo],
  );

  const report = reports?.current;
  const previous = reports?.previous;
  const openIds = (report?.open || []).map((rental) => rental.id).join(',');
  const vehicleIds = (report?.vehicles || []).map((vehicle) => vehicle.deviceId).join(',');

  // Maintenance plans of each vehicle of the fleet, for the alerts of the agenda.
  useAsyncTask(
    async ({ signal }) => {
      const loaded = await Promise.all(
        vehicleIds
          .split(',')
          .filter(Boolean)
          .map(async (deviceId) => {
            const response = await fetchOrThrow(`api/maintenance?deviceId=${deviceId}`, {
              signal,
            });
            const items = await response.json();
            return items.map((maintenance) => ({ deviceId: Number(deviceId), maintenance }));
          }),
      );
      setMaintenances(loaded.flat());
    },
    [vehicleIds],
  );

  // What each open rental owes and when the next installment falls due, for the agenda.
  useAsyncTask(
    async ({ signal }) => {
      if (!openIds) {
        setPayments({});
        return;
      }
      const query = new URLSearchParams(openIds.split(',').map((id) => ['id', id]));
      const response = await fetchOrThrow(`api/rentals/payments?${query.toString()}`, { signal });
      const loaded = await response.json();
      setPayments(Object.fromEntries(loaded.map((payment) => [payment.rentalId, payment])));
    },
    [openIds],
  );

  const series = useMemo(
    () => (reports ? dailyUse(reports.current, reports.from, reports.to) : []),
    [reports],
  );

  if (!report) {
    return <LinearProgress sx={{ m: 2 }} />;
  }

  const now = dayjs();
  const vehicleNames = Object.fromEntries(
    report.vehicles.map((vehicle) => [vehicle.deviceId, vehicle.name]),
  );
  const vehicleName = (deviceId) =>
    devices[deviceId]?.name || vehicleNames[deviceId] || `#${deviceId}`;
  const renterName = (driverId) => drivers[driverId]?.name || `#${driverId}`;

  const fleet = fleetStates(
    {
      ...report,
      vehicles: report.vehicles.map((vehicle) => ({
        ...vehicle,
        name: vehicleName(vehicle.deviceId),
      })),
    },
    now,
  );
  // Fleet alerts next to the contract events: a rented vehicle that stopped reporting, and a
  // maintenance that is due or close to it.
  const alerts = [];
  report.open
    .filter((rental) => rental.status === 'active')
    .forEach((rental) => {
      const device = devices[rental.deviceId];
      if (device && device.status !== 'online') {
        alerts.push({
          type: 'offline',
          key: `offline-${rental.deviceId}`,
          rental,
          time: now,
          late: false,
          detail: device.lastUpdate
            ? `${vehicleName(rental.deviceId)} · ${fill(t('rentalTodayOfflineSince'), {
                date: shortTime(device.lastUpdate),
              })}`
            : vehicleName(rental.deviceId),
          to: '/',
          onClick: () => dispatch(devicesActions.selectId(rental.deviceId)),
        });
      }
    });
  maintenances.forEach(({ deviceId, maintenance }) => {
    const status = maintenanceStatus(maintenance, positionsByDevice[deviceId]);
    if (status.state === 'overdue' || status.state === 'soon') {
      alerts.push({
        type: 'maintenance',
        key: `maintenance-${maintenance.id}-${deviceId}`,
        time: now,
        late: status.state === 'overdue',
        labelKey:
          status.state === 'overdue' ? 'rentalTodayMaintenanceDue' : 'rentalTodayMaintenanceSoon',
        who: maintenance.name,
        detail: vehicleName(deviceId),
        to: '/settings/maintenances',
      });
    }
  });
  const events = [...agendaEvents(report.open, payments, now), ...alerts];
  const test = (agendaFilters.find(([key]) => key === filter) || agendaFilters[0])[2];
  const groups = groupEvents(events.filter(test), now, t);

  const lateCount = events.filter((event) => event.late).length;
  const todayCount = events.filter((event) => !event.late && event.time.isSame(now, 'day')).length;
  const offlineCount = alerts.filter((event) => event.type === 'offline').length;
  const summary = [
    lateCount || todayCount
      ? fill(t('rentalTodaySummary'), { late: lateCount, today: todayCount })
      : t('rentalTodayAllClear'),
    offlineCount ? fill(t('rentalTodayOffline'), { count: offlineCount }) : null,
  ]
    .filter(Boolean)
    .join(' ');
  const fleetPositions = report.vehicles
    .map((vehicle) => positionsByDevice[vehicle.deviceId])
    .filter(Boolean);

  const distance = (meters) =>
    `${Math.round(distanceFromMeters(meters, distanceUnit)).toLocaleString()} ${distanceUnitString(
      distanceUnit,
      t,
    )}`;
  const duration = (millis) => {
    if (!millis) {
      return '—';
    }
    if (millis < DAY) {
      return formatNumericHours(millis, t);
    }
    const days = (millis / DAY).toLocaleString(undefined, { maximumFractionDigits: 1 });
    return `${days} ${t('rentalDashboardDaysUnit')}`;
  };
  const occupancyChange =
    report.occupancy !== null && previous?.occupancy !== null && previous?.occupancy !== undefined
      ? (report.occupancy - previous.occupancy) * 100
      : null;
  const vehicleShare = (time, periodTime) => (periodTime > 0 ? time / periodTime : null);
  const vehicles = [...report.vehicles].sort(
    (a, b) => b.occupiedTime - a.occupiedTime || b.bookedTime - a.bookedTime,
  );

  const figures = [
    {
      key: 'occupancy',
      label: t('rentalDashboardOccupancy'),
      value: formatPercent(report.occupancy),
      hint:
        report.occupancy === null
          ? t('rentalDashboardNotStarted')
          : t('rentalDashboardOccupancyHint'),
      change: occupancyChange,
      changeUnit: ` ${t('rentalDashboardPoints')}`,
    },
    report.bookedOccupancy !== null && {
      key: 'booked',
      label: t('rentalDashboardBooked'),
      value: formatPercent(report.bookedOccupancy),
      hint: t('rentalDashboardBookedHint'),
    },
    {
      key: 'checkouts',
      label: t('rentalDashboardCheckouts'),
      value: report.checkouts,
      hint: t('rentalDashboardCheckoutsHint'),
      change: percentChange(report.checkouts, previous?.checkouts),
    },
    {
      key: 'returns',
      label: t('rentalDashboardReturns'),
      value: report.returns,
      hint: t('rentalDashboardReturnsHint'),
      change: percentChange(report.returns, previous?.returns),
    },
    {
      key: 'distance',
      label: t('rentalDistance'),
      value: distance(report.distance),
      hint: t('rentalDashboardDistanceHint'),
      change: percentChange(report.distance, previous?.distance),
    },
    {
      key: 'duration',
      label: t('rentalDashboardDuration'),
      value: duration(report.averageDuration),
      hint: t('rentalDashboardDurationHint'),
    },
  ].filter(Boolean);

  return (
    <Box sx={{ width: '100%', maxWidth: 1360, mx: 'auto', pb: 10 }}>
      <TodayHeader summary={summary} />

      <Section
        title={t('rentalTodayWeek')}
        action={
          <Typography color="textSecondary" sx={{ fontFamily: monoFont, fontSize: 13 }}>
            {fill(t('rentalTodayWeekTotal'), { amount: formatMoney(paymentTotal(events)) })}
          </Typography>
        }
      >
        <Box sx={{ px: 2 }}>
          <WeekStrip events={events} now={now} onSelect={() => setFilter('payments')} />
        </Box>
      </Section>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 6fr) minmax(0, 5fr)' },
          alignItems: 'start',
        }}
      >
        <Section
          title={t('rentalDashboardAgenda')}
          description={t('rentalTodayAgendaHint')}
          action={<AgendaFilter events={events} value={filter} onChange={setFilter} />}
        >
          <Box sx={{ px: 2 }}>
            <Agenda groups={groups} vehicleName={vehicleName} renterName={renterName} />
          </Box>
        </Section>
        <Section title={t('rentalTodayTotals')}>
          <Box sx={{ px: 2 }}>
            <DayTotals events={events} now={now} cashier={cashier} fleet={fleet} />
          </Box>
        </Section>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 6fr) minmax(0, 5fr)' },
          alignItems: 'start',
        }}
      >
        <Section title={t('rentalTodayMap')} action={<OpenMapButton />}>
          <Box sx={{ px: 2 }}>
            <FleetMap positions={fleetPositions} />
          </Box>
        </Section>
        <Section title={t('rentalBoardTitle')} description={t('rentalBoardHint')}>
          <Box sx={{ px: 2 }}>
            <FleetBoard
              items={fleet}
              renterName={renterName}
              canRent={(deviceId) => Boolean(devices[deviceId])}
            />
          </Box>
        </Section>
      </Box>

      <Section title={t('rentalDashboardPeriod')}>
        <Box sx={{ mt: -1.5 }}>
          <PeriodSelector period={period} />
        </Box>
      </Section>

      <Box sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 150ms' }}>
        <Box sx={{ px: 2, pt: 2 }}>
          <PeriodFigures figures={figures} compareLabel={period.compareLabel} />
        </Box>

        {series.length > 1 && (
          <Section
            title={t('rentalDashboardDaily')}
            action={
              <Button size="small" onClick={() => setTableOpen(!tableOpen)}>
                {t(tableOpen ? 'rentalDashboardHideTable' : 'rentalDashboardShowTable')}
              </Button>
            }
          >
            <Box sx={{ px: 1 }}>
              <UseChart series={series} fleet={report.fleet} />
            </Box>
            {tableOpen && (
              <Box sx={{ mt: 1 }}>
                <DataTable>
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('rentalCashierDate')}</TableCell>
                      <TableCell align="right">{t('rentalDashboardInUse')}</TableCell>
                      <TableCell align="right">{t('rentalDashboardReserved')}</TableCell>
                      <TableCell align="right">{t('rentalDashboardFree')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {series.map((point) => (
                      <TableRow key={point.date.valueOf()}>
                        <TableCell>{formatTime(point.date, 'date')}</TableCell>
                        <TableCell align="right">{point.occupied}</TableCell>
                        <TableCell align="right">{point.booked}</TableCell>
                        <TableCell align="right">{point.free}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </DataTable>
              </Box>
            )}
          </Section>
        )}

        <Section title={t('rentalDashboardByVehicle')}>
          {mobile ? (
            <MobileList empty={vehicles.length === 0 && t('rentalDashboardNoVehicles')}>
              {vehicles.map((vehicle) => (
                <MobileRow
                  key={vehicle.deviceId}
                  primary={
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {vehicleName(vehicle.deviceId)}
                    </Typography>
                  }
                  secondary={[
                    `${t('rentalTitle')}: ${vehicle.rentals}`,
                    distance(vehicle.distance),
                    `${t('rentalDashboardBooked')} ${formatPercent(
                      vehicleShare(vehicle.bookedTime, report.remainingTime),
                    )}`,
                  ].join(' · ')}
                  value={formatPercent(vehicleShare(vehicle.occupiedTime, report.elapsedTime))}
                  valueSecondary={t('rentalDashboardVehicleOccupancy')}
                />
              ))}
            </MobileList>
          ) : (
            <DataTable>
              <TableHead>
                <TableRow>
                  <TableCell>{t('rentalVehicle')}</TableCell>
                  <TableCell align="right">{t('rentalTitle')}</TableCell>
                  <TableCell align="right">{t('rentalDashboardVehicleOccupancy')}</TableCell>
                  <TableCell align="right">{t('rentalDashboardBooked')}</TableCell>
                  <TableCell align="right">{t('rentalDistance')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {vehicles.map((vehicle) => (
                  <TableRow key={vehicle.deviceId}>
                    <TableCell>{vehicleName(vehicle.deviceId)}</TableCell>
                    <TableCell align="right" sx={tabular}>
                      {vehicle.rentals}
                    </TableCell>
                    <TableCell align="right">
                      <ShareBar
                        value={vehicleShare(vehicle.occupiedTime, report.elapsedTime)}
                        color={colors.occupied}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <ShareBar
                        value={vehicleShare(vehicle.bookedTime, report.remainingTime)}
                        color={colors.booked}
                      />
                    </TableCell>
                    <TableCell align="right" sx={tabular}>
                      {distance(vehicle.distance)}
                    </TableCell>
                  </TableRow>
                ))}
                {vehicles.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5}>{t('rentalDashboardNoVehicles')}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </DataTable>
          )}
        </Section>
      </Box>

      <Section title={t('rentalTodayCashier')}>
        <Box sx={{ px: 2 }}>
          <CashierStrip cashier={cashier} />
        </Box>
      </Section>
    </Box>
  );
};

export default RentalDashboardView;
