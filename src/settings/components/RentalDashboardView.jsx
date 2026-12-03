import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Chip,
  LinearProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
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
import { niceTicks, seriesColors } from '../../common/util/chart';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { useAsyncTask } from '../../reactHelper';
import PeriodSelector, { eachDay, fetchPeriodReports, usePeriod } from './PeriodSelector';
import StatTile, { StatGrid, percentChange } from './StatTile';
import {
  DataTable,
  MobileList,
  MobileRow,
  RentalLink,
  Section,
  rentalPath,
  useMobile,
} from './DashboardParts';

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

// Pickups of scheduled contracts and returns of active ones, late ones first, up to a week ahead.
// An active contract without an end time has no return to schedule.
const agenda = (open, now) => {
  const limit = now.add(AGENDA_DAYS, 'day');
  return open
    .filter((rental) => rental.status === 'scheduled' || rental.endTime)
    .map((rental) => {
      const pickup = rental.status === 'scheduled';
      const time = dayjs(pickup ? rental.startTime : rental.endTime);
      return { rental, pickup, time, late: time.isBefore(now) };
    })
    .filter((event) => event.time.isBefore(limit))
    .sort((a, b) => a.time.valueOf() - b.time.valueOf());
};

// Rounded top only on the segment that ends the stack, and a 2px gap between the two segments.
const OccupiedShape = (props) => (
  <Rectangle {...props} radius={props.payload.booked > 0 ? 0 : [4, 4, 0, 0]} />
);

const BookedShape = (props) => {
  const gap = props.payload.occupied > 0 ? 2 : 0;
  return <Rectangle {...props} height={Math.max(0, props.height - gap)} radius={[4, 4, 0, 0]} />;
};

const LateChip = () => {
  const t = useTranslation();
  return <Chip size="small" color="error" icon={<WarningAmberIcon />} label={t('rentalOverdue')} />;
};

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
            <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: colors[key] }} />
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
      <Box sx={{ width: '100%', height: { xs: 220, sm: 260 } }}>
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

const RentalDashboardView = ({ devices }) => {
  const t = useTranslation();
  const mobile = useMobile();
  const distanceUnit = useAttributePreference('distanceUnit');

  const period = usePeriod();
  const { from, to, previousFrom, previousTo } = period;
  const [reports, setReports] = useState();
  const [loading, setLoading] = useState(false);
  const [drivers, setDrivers] = useState({});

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

  const series = useMemo(
    () => (reports ? dailyUse(reports.current, reports.from, reports.to) : []),
    [reports],
  );

  if (!report) {
    return <LinearProgress sx={{ m: 2 }} />;
  }

  const now = dayjs();
  const fleetIds = new Set(report.vehicles.map((vehicle) => vehicle.deviceId));
  const vehicleNames = Object.fromEntries(
    report.vehicles.map((vehicle) => [vehicle.deviceId, vehicle.name]),
  );
  const vehicleName = (deviceId) =>
    devices[deviceId]?.name || vehicleNames[deviceId] || `#${deviceId}`;
  const renterName = (driverId) => drivers[driverId]?.name || `#${driverId}`;

  const active = report.open.filter((rental) => rental.status === 'active');
  const scheduled = report.open.filter((rental) => rental.status === 'scheduled');
  const overdue = active.filter((rental) => rental.endTime && dayjs(rental.endTime).isBefore(now));
  const isToday = (time) => dayjs(time).isSame(now, 'day');
  const pickupsToday = scheduled.filter((rental) => isToday(rental.startTime)).length;
  const returnsToday = active.filter((rental) => rental.endTime && isToday(rental.endTime)).length;
  const rentedVehicles = new Set(
    active.map((rental) => rental.deviceId).filter((id) => fleetIds.has(id)),
  );
  const available = Math.max(0, report.fleet - rentedVehicles.size);
  const events = agenda(report.open, now);
  const eventLabel = (event) =>
    event.pickup ? t('rentalDashboardPickup') : t('rentalDashboardReturn');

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

  return (
    <Box>
      <Section title={t('rentalDashboardNow')}>
        <StatGrid>
          <StatTile
            label={t('rentalStatusActive')}
            value={active.length}
            hint={`${formatPercent(
              report.fleet ? rentedVehicles.size / report.fleet : null,
            )} ${t('rentalDashboardFleetShare')}`}
          />
          <StatTile
            label={t('rentalDashboardOverdue')}
            value={overdue.length}
            hint={t('rentalDashboardOverdueHint')}
            icon={overdue.length > 0 ? <WarningAmberIcon /> : null}
            tone={overdue.length > 0 ? 'error' : null}
          />
          <StatTile
            label={t('rentalDashboardPickupsToday')}
            value={pickupsToday}
            hint={t('rentalDashboardPickupsTodayHint')}
          />
          <StatTile
            label={t('rentalDashboardReturnsToday')}
            value={returnsToday}
            hint={t('rentalDashboardReturnsTodayHint')}
          />
          <StatTile
            label={t('rentalDashboardAvailable')}
            value={available}
            hint={`${t('rentalDashboardOf')} ${report.fleet} ${t('rentalDashboardVehicles')}`}
          />
        </StatGrid>
      </Section>

      <Section title={t('rentalDashboardAgenda')}>
        {mobile ? (
          <MobileList empty={events.length === 0 && t('rentalDashboardNothingAhead')}>
            {events.map((event) => (
              <MobileRow
                key={event.rental.id}
                to={rentalPath(event.rental.id)}
                primary={
                  <>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {eventLabel(event)}
                    </Typography>
                    <Typography variant="body2">{formatTime(event.time, 'minutes')}</Typography>
                    {event.late && <LateChip />}
                  </>
                }
                secondary={`${vehicleName(event.rental.deviceId)} · ${renterName(
                  event.rental.driverId,
                )}`}
                value={`#${event.rental.id}`}
              />
            ))}
          </MobileList>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t('rentalDashboardWhen')}</TableCell>
                <TableCell>{t('rentalDashboardEvent')}</TableCell>
                <TableCell>{t('rentalVehicle')}</TableCell>
                <TableCell>{t('rentalRenter')}</TableCell>
                <TableCell>{t('rentalRental')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {events.map((event) => (
                <TableRow key={event.rental.id}>
                  <TableCell>{formatTime(event.time, 'minutes')}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {eventLabel(event)}
                      {event.late && <LateChip />}
                    </Box>
                  </TableCell>
                  <TableCell>{vehicleName(event.rental.deviceId)}</TableCell>
                  <TableCell>{renterName(event.rental.driverId)}</TableCell>
                  <TableCell>
                    <RentalLink rentalId={event.rental.id} />
                  </TableCell>
                </TableRow>
              ))}
              {events.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>{t('rentalDashboardNothingAhead')}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </Section>

      <Section title={t('rentalDashboardPeriod')}>
        <Box sx={{ mt: -2 }}>
          <PeriodSelector period={period} />
        </Box>
      </Section>

      <Box sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 150ms' }}>
        <StatGrid>
          <StatTile
            label={t('rentalDashboardOccupancy')}
            value={formatPercent(report.occupancy)}
            hint={
              report.occupancy === null
                ? t('rentalDashboardNotStarted')
                : t('rentalDashboardOccupancyHint')
            }
            change={occupancyChange}
            changeUnit={` ${t('rentalDashboardPoints')}`}
            compareLabel={period.compareLabel}
          />
          {report.bookedOccupancy !== null && (
            <StatTile
              label={t('rentalDashboardBooked')}
              value={formatPercent(report.bookedOccupancy)}
              hint={t('rentalDashboardBookedHint')}
            />
          )}
          <StatTile
            label={t('rentalDashboardCheckouts')}
            value={report.checkouts}
            hint={t('rentalDashboardCheckoutsHint')}
            change={percentChange(report.checkouts, previous?.checkouts)}
            compareLabel={period.compareLabel}
          />
          <StatTile
            label={t('rentalDashboardReturns')}
            value={report.returns}
            hint={t('rentalDashboardReturnsHint')}
            change={percentChange(report.returns, previous?.returns)}
            compareLabel={period.compareLabel}
          />
          <StatTile
            label={t('rentalDistance')}
            value={distance(report.distance)}
            hint={t('rentalDashboardDistanceHint')}
            change={percentChange(report.distance, previous?.distance)}
            compareLabel={period.compareLabel}
          />
          <StatTile
            label={t('rentalDashboardDuration')}
            value={duration(report.averageDuration)}
            hint={t('rentalDashboardDurationHint')}
          />
        </StatGrid>

        {series.length > 1 && (
          <Section title={t('rentalDashboardDaily')}>
            <Box sx={{ px: 1 }}>
              <UseChart series={series} fleet={report.fleet} />
            </Box>
            <Accordion disableGutters sx={{ mx: { xs: 0, sm: 2 }, mt: 1 }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="body2">{t('rentalDashboardDailyTable')}</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ p: 0 }}>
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
              </AccordionDetails>
            </Accordion>
          </Section>
        )}

        <Section title={t('rentalDashboardByVehicle')}>
          {mobile ? (
            <MobileList last empty={vehicles.length === 0 && t('rentalDashboardNoVehicles')}>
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
            <DataTable last>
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
                    <TableCell align="right">{vehicle.rentals}</TableCell>
                    <TableCell align="right">
                      {formatPercent(vehicleShare(vehicle.occupiedTime, report.elapsedTime))}
                    </TableCell>
                    <TableCell align="right">
                      {formatPercent(vehicleShare(vehicle.bookedTime, report.remainingTime))}
                    </TableCell>
                    <TableCell align="right">{distance(vehicle.distance)}</TableCell>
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
    </Box>
  );
};

export default RentalDashboardView;
