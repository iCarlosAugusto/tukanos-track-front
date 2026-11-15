import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  IconButton,
  Link,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ArrowDropUpIcon from '@mui/icons-material/ArrowDropUp';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import useSettingsStyles from './common/useSettingsStyles';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { formatTime } from '../common/util/formatter';
import { formatMoney, fromCents } from '../common/util/money';
import { useAsyncTask } from '../reactHelper';
import { entryTypeKeys, paymentMethodKeys } from './components/RentalStatementView';

// Categorical slots 1 and 2 of the reference data-viz palette, validated against the page
// background of each theme (#fafafa light, #212121 dark).
const seriesColors = {
  light: { billed: '#2a78d6', received: '#eb6834', grid: '#e1e0d9', axis: '#c3c2b7' },
  dark: { billed: '#3987e5', received: '#d95926', grid: '#2c2c2a', axis: '#383835' },
};
const deltaColors = {
  light: { up: '#006300', down: '#d03b3b' },
  dark: { up: '#0ca30c', down: '#e66767' },
};

const chargeTypes = ['rent', 'extraDistance', 'fee'];

const periodRange = (type, anchor, rangeFrom, rangeTo) => {
  if (type === 'range') {
    return [dayjs(rangeFrom).startOf('day'), dayjs(rangeTo).endOf('day')];
  }
  const unit = { day: 'day', week: 'week', month: 'month' }[type];
  return [dayjs(anchor).startOf(unit), dayjs(anchor).endOf(unit)];
};

const periodDays = (from, to) => to.startOf('day').diff(from.startOf('day'), 'day') + 1;

const previousRange = (type, from, to) => {
  if (type === 'range') {
    const days = periodDays(from, to);
    return [from.subtract(days, 'day'), to.subtract(days, 'day')];
  }
  const previous = from.subtract(1, type);
  return [previous.startOf(type), previous.endOf(type)];
};

const fetchReport = async (from, to, signal) => {
  const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  const response = await fetchOrThrow(`api/rentals/cashier?${query.toString()}`, { signal });
  return response.json();
};

// Round axis ticks (1, 2, 2.5 or 5 times a power of ten), about four steps, zero included.
const niceTicks = (values) => {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const raw = (max - min || 10000) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((value) => value >= raw);
  const start = Math.floor(min / step) * step;
  const end = Math.max(Math.ceil(max / step) * step, start + step);
  const ticks = [];
  for (let index = 0; start + index * step <= end; index += 1) {
    ticks.push(start + index * step);
  }
  return ticks;
};

const compactMoney = (cents) =>
  fromCents(cents).toLocaleString(undefined, {
    style: 'currency',
    currency: 'BRL',
    notation: 'compact',
    maximumFractionDigits: 1,
  });

// Billed (charges - discounts) and received (payments - refunds) per local day. A reversal counts
// with the type of the entry it undoes.
const dailySeries = (report, from, to) => {
  const byId = Object.fromEntries(
    [...report.entries, ...report.reversedEntries].map((entry) => [entry.id, entry]),
  );
  const days = {};
  for (let day = from.startOf('day'); !day.isAfter(to); day = day.add(1, 'day')) {
    days[day.format('YYYY-MM-DD')] = { date: day, billed: 0, received: 0, deposit: 0 };
  }
  report.entries.forEach((entry) => {
    let effective = entry;
    let sign = 1;
    if (entry.type === 'reversal') {
      effective = byId[entry.reversedEntryId];
      sign = -1;
    }
    const bucket = days[dayjs(entry.entryTime).format('YYYY-MM-DD')];
    if (!effective || !bucket) {
      return;
    }
    const amount = sign * effective.amount;
    if (chargeTypes.includes(effective.type)) {
      bucket.billed += amount;
    } else if (effective.type === 'discount') {
      bucket.billed -= amount;
    } else if (effective.type === 'payment') {
      bucket.received += amount;
    } else if (effective.type === 'refund') {
      bucket.received -= amount;
    } else if (effective.type === 'deposit') {
      bucket.deposit += amount;
    } else if (effective.type === 'depositRefund') {
      bucket.deposit -= amount;
    }
  });
  return Object.values(days);
};

const StatTile = ({ label, hint, value, previous, compareLabel, upIsGood = true }) => {
  const theme = useTheme();
  const colors = deltaColors[theme.palette.mode];
  let delta = null;
  if (previous !== undefined && previous !== null && previous !== 0) {
    const change = ((value - previous) / Math.abs(previous)) * 100;
    const up = change >= 0;
    const good = up === upIsGood;
    const Icon = up ? ArrowDropUpIcon : ArrowDropDownIcon;
    delta = (
      <Box sx={{ display: 'flex', alignItems: 'center', color: good ? colors.up : colors.down }}>
        <Icon fontSize="small" />
        <Typography variant="caption" sx={{ color: 'inherit', fontWeight: 600 }}>
          {`${Math.abs(change).toFixed(0)}%`}
        </Typography>
        <Typography variant="caption" color="textSecondary" sx={{ ml: 0.5 }}>
          {compareLabel}
        </Typography>
      </Box>
    );
  }
  return (
    <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
      <Typography variant="body2" color="textSecondary">
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontWeight: 600, my: 0.5 }}>
        {formatMoney(value)}
      </Typography>
      {delta || (
        <Typography variant="caption" color="textSecondary">
          {hint}
        </Typography>
      )}
    </Paper>
  );
};

const DailyTooltip = ({ active, payload, colors, t }) => {
  if (!active || !payload?.length) {
    return null;
  }
  const point = payload[0].payload;
  const rows = [
    ['billed', t('rentalCashierBilled'), point.billed],
    ['received', t('rentalCashierReceived'), point.received],
  ];
  return (
    <Paper sx={{ px: 1.5, py: 1 }} elevation={4}>
      <Typography variant="caption" color="textSecondary">
        {formatTime(point.date, 'date')}
      </Typography>
      {rows.map(([key, name, value]) => (
        <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 12, height: 2, borderRadius: 1, bgcolor: colors[key] }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {formatMoney(value)}
          </Typography>
          <Typography variant="caption" color="textSecondary">
            {name}
          </Typography>
        </Box>
      ))}
    </Paper>
  );
};

const DailyChart = ({ series }) => {
  const t = useTranslation();
  const theme = useTheme();
  const colors = seriesColors[theme.palette.mode];
  const muted = theme.palette.text.secondary;

  const data = series.map((point) => ({ ...point, label: point.date.format('DD/MM') }));
  const ticks = niceTicks(series.flatMap((point) => [point.billed, point.received]));

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 1, px: 1 }}>
        {[
          ['billed', t('rentalCashierBilled')],
          ['received', t('rentalCashierReceived')],
        ].map(([key, name]) => (
          <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: colors[key] }} />
            <Typography variant="caption" color="textSecondary">
              {name}
            </Typography>
          </Box>
        ))}
      </Box>
      <Box sx={{ width: '100%', height: 260 }}>
        <ResponsiveContainer>
          <BarChart data={data} barGap={2} barCategoryGap="25%" margin={{ top: 8, right: 8 }}>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis
              dataKey="label"
              tick={{ fill: muted, fontSize: 11 }}
              axisLine={{ stroke: colors.axis }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis
              ticks={ticks}
              domain={[ticks[0], ticks[ticks.length - 1]]}
              tickFormatter={compactMoney}
              tick={{ fill: muted, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={72}
            />
            <ChartTooltip
              content={<DailyTooltip colors={colors} t={t} />}
              cursor={{ fill: theme.palette.action.hover }}
            />
            <Bar
              dataKey="billed"
              name={t('rentalCashierBilled')}
              fill={colors.billed}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
            <Bar
              dataKey="received"
              name={t('rentalCashierReceived')}
              fill={colors.received}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Box>
  );
};

const Section = ({ title, children }) => (
  <Box sx={{ mt: 3 }}>
    <Typography variant="subtitle1" sx={{ px: 2, mb: 1 }}>
      {title}
    </Typography>
    {children}
  </Box>
);

const RentalLink = ({ rentalId }) => (
  <Link component={RouterLink} to={`/settings/rental/${rentalId}`}>
    {`#${rentalId}`}
  </Link>
);

const CashierPage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const devices = useSelector((state) => state.devices.items);

  const [periodType, setPeriodType] = useState('month');
  const [anchor, setAnchor] = useState(() => dayjs().format('YYYY-MM-DD'));
  const [rangeFrom, setRangeFrom] = useState(() => dayjs().startOf('month').format('YYYY-MM-DD'));
  const [rangeTo, setRangeTo] = useState(() => dayjs().format('YYYY-MM-DD'));
  const [reports, setReports] = useState();
  const [loading, setLoading] = useState(false);
  const [drivers, setDrivers] = useState({});

  const validRange = periodType !== 'range' || (rangeFrom && rangeTo && rangeFrom <= rangeTo);
  const [from, to] = useMemo(
    () => (validRange ? periodRange(periodType, anchor, rangeFrom, rangeTo) : [null, null]),
    [validRange, periodType, anchor, rangeFrom, rangeTo],
  );

  useAsyncTask(async ({ signal }) => {
    const response = await fetchOrThrow('api/drivers', { signal });
    const data = await response.json();
    setDrivers(Object.fromEntries(data.map((driver) => [driver.id, driver])));
  }, []);

  useAsyncTask(
    async ({ signal }) => {
      if (!from || !to) {
        return;
      }
      setLoading(true);
      try {
        const [previousFrom, previousTo] = previousRange(periodType, from, to);
        const [current, previous] = await Promise.all([
          fetchReport(from, to, signal),
          fetchReport(previousFrom, previousTo, signal),
        ]);
        setReports({ current, previous, from, to });
      } finally {
        setLoading(false);
      }
    },
    [from, to, periodType],
  );

  const shift = (direction) => {
    if (periodType === 'range') {
      const days = periodDays(from, to) * direction;
      setRangeFrom(from.add(days, 'day').format('YYYY-MM-DD'));
      setRangeTo(to.add(days, 'day').format('YYYY-MM-DD'));
    } else {
      setAnchor(dayjs(anchor).add(direction, periodType).format('YYYY-MM-DD'));
    }
  };

  const periodLabel = () => {
    if (!from) {
      return '';
    }
    if (periodType === 'day') {
      return formatTime(from, 'date');
    }
    if (periodType === 'month') {
      const month = from.toDate().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      return month.charAt(0).toUpperCase() + month.slice(1);
    }
    return `${formatTime(from, 'date')} – ${formatTime(to, 'date')}`;
  };

  const compareLabel = {
    day: t('rentalCashierVsDay'),
    week: t('rentalCashierVsWeek'),
    month: t('rentalCashierVsMonth'),
    range: t('rentalCashierVsRange'),
  }[periodType];

  const report = reports?.current;
  const previous = reports?.previous;
  const series = useMemo(
    () => (reports ? dailySeries(reports.current, reports.from, reports.to) : []),
    [reports],
  );
  const reversedById = useMemo(
    () => Object.fromEntries((report?.reversedEntries || []).map((e) => [e.id, e])),
    [report],
  );
  const toReceive = (report?.openItems || [])
    .filter((item) => item.balance > 0)
    .reduce((sum, item) => sum + item.balance, 0);
  const total = (key) => report.methods.reduce((sum, method) => sum + method[key], 0);

  const entryLabel = (entry) => {
    let label = t(entryTypeKeys[entry.type]);
    if (entry.type === 'reversal') {
      const original = reversedById[entry.reversedEntryId];
      if (original) {
        label += ` · ${t(entryTypeKeys[original.type])}`;
      }
    }
    return entry.description ? `${label} · ${entry.description}` : label;
  };

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'rentalCashier']}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, px: 2, pt: 2 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={periodType}
          onChange={(_, value) => value && setPeriodType(value)}
        >
          <ToggleButton value="day">{t('rentalPeriodDay')}</ToggleButton>
          <ToggleButton value="week">{t('rentalPeriodWeek')}</ToggleButton>
          <ToggleButton value="month">{t('rentalPeriodMonth')}</ToggleButton>
          <ToggleButton value="range">{t('rentalPeriodRange')}</ToggleButton>
        </ToggleButtonGroup>
        {periodType === 'month' && (
          <TextField
            type="month"
            size="small"
            value={dayjs(anchor).format('YYYY-MM')}
            onChange={(event) => event.target.value && setAnchor(`${event.target.value}-01`)}
            label={t('rentalPeriodMonth')}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        )}
        {(periodType === 'day' || periodType === 'week') && (
          <TextField
            type="date"
            size="small"
            value={anchor}
            onChange={(event) => event.target.value && setAnchor(event.target.value)}
            label={t('rentalCashierDay')}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        )}
        {periodType === 'range' && (
          <>
            <TextField
              type="date"
              size="small"
              value={rangeFrom}
              onChange={(event) => setRangeFrom(event.target.value)}
              label={t('rentalPeriodFrom')}
              error={!validRange}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              type="date"
              size="small"
              value={rangeTo}
              onChange={(event) => setRangeTo(event.target.value)}
              label={t('rentalPeriodTo')}
              error={!validRange}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </>
        )}
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <Tooltip title={t('rentalPeriodPrevious')}>
            <span>
              <IconButton size="small" onClick={() => shift(-1)} disabled={!from}>
                <ChevronLeftIcon />
              </IconButton>
            </span>
          </Tooltip>
          <Typography variant="subtitle2" sx={{ mx: 1 }}>
            {periodLabel()}
          </Typography>
          <Tooltip title={t('rentalPeriodNext')}>
            <span>
              <IconButton size="small" onClick={() => shift(1)} disabled={!from}>
                <ChevronRightIcon />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
      </Box>

      {report && (
        <Box sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 150ms' }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 1.5,
              px: 2,
              pt: 2,
            }}
          >
            <StatTile
              label={t('rentalCashierBilled')}
              hint={t('rentalCashierBilledHint')}
              value={report.billed}
              previous={previous?.billed}
              compareLabel={compareLabel}
            />
            <StatTile
              label={t('rentalCashierReceived')}
              hint={t('rentalCashierReceivedHint')}
              value={report.received}
              previous={previous?.received}
              compareLabel={compareLabel}
            />
            <StatTile
              label={t('rentalCashierDepositNet')}
              hint={t('rentalCashierDepositNetHint')}
              value={report.depositNet}
            />
            <StatTile
              label={t('rentalCashierNet')}
              hint={t('rentalCashierNetHint')}
              value={report.net}
              previous={previous?.net}
              compareLabel={compareLabel}
            />
            <StatTile
              label={t('rentalCashierToReceive')}
              hint={t('rentalCashierToReceiveHint')}
              value={toReceive}
            />
          </Box>

          {series.length > 1 && (
            <Section title={t('rentalCashierDaily')}>
              <Box sx={{ px: 1 }}>
                <DailyChart series={series} />
              </Box>
              <Accordion disableGutters sx={{ mx: 2, mt: 1 }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="body2">{t('rentalCashierDailyTable')}</Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ p: 0 }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>{t('rentalCashierDate')}</TableCell>
                        <TableCell align="right">{t('rentalCashierBilled')}</TableCell>
                        <TableCell align="right">{t('rentalCashierReceived')}</TableCell>
                        <TableCell align="right">{t('rentalCashierDepositNet')}</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {series.map((point) => (
                        <TableRow key={point.date.valueOf()}>
                          <TableCell>{formatTime(point.date, 'date')}</TableCell>
                          <TableCell align="right">{formatMoney(point.billed)}</TableCell>
                          <TableCell align="right">{formatMoney(point.received)}</TableCell>
                          <TableCell align="right">{formatMoney(point.deposit)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </AccordionDetails>
              </Accordion>
            </Section>
          )}

          <Section title={t('rentalCashierByMethod')}>
            <Table className={classes.table} size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{t('rentalPaymentMethod')}</TableCell>
                  <TableCell align="right">{t('rentalTotalPayments')}</TableCell>
                  <TableCell align="right">{t('rentalTotalRefunds')}</TableCell>
                  <TableCell align="right">{t('rentalDepositReceived')}</TableCell>
                  <TableCell align="right">{t('rentalDepositRefunded')}</TableCell>
                  <TableCell align="right">{t('rentalCashierNet')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {report.methods.map((method) => (
                  <TableRow key={method.method}>
                    <TableCell>{t(paymentMethodKeys[method.method])}</TableCell>
                    <TableCell align="right">{formatMoney(method.payments)}</TableCell>
                    <TableCell align="right">{formatMoney(method.refunds)}</TableCell>
                    <TableCell align="right">{formatMoney(method.deposits)}</TableCell>
                    <TableCell align="right">{formatMoney(method.depositRefunds)}</TableCell>
                    <TableCell align="right">{formatMoney(method.net)}</TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell>
                    <strong>{t('rentalCashierTotal')}</strong>
                  </TableCell>
                  <TableCell align="right">
                    <strong>{formatMoney(total('payments'))}</strong>
                  </TableCell>
                  <TableCell align="right">
                    <strong>{formatMoney(total('refunds'))}</strong>
                  </TableCell>
                  <TableCell align="right">
                    <strong>{formatMoney(total('deposits'))}</strong>
                  </TableCell>
                  <TableCell align="right">
                    <strong>{formatMoney(total('depositRefunds'))}</strong>
                  </TableCell>
                  <TableCell align="right">
                    <strong>{formatMoney(report.net)}</strong>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Section>

          <Section title={t('rentalCashierEntries')}>
            <Table className={classes.table} size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{t('rentalCashierTime')}</TableCell>
                  <TableCell>{t('rentalRental')}</TableCell>
                  <TableCell>{t('rentalCashierEntry')}</TableCell>
                  <TableCell>{t('rentalPaymentMethod')}</TableCell>
                  <TableCell align="right">{t('rentalAmount')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {report.entries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>{formatTime(entry.entryTime, 'minutes')}</TableCell>
                    <TableCell>
                      <RentalLink rentalId={entry.rentalId} />
                    </TableCell>
                    <TableCell>{entryLabel(entry)}</TableCell>
                    <TableCell>
                      {entry.paymentMethod ? t(paymentMethodKeys[entry.paymentMethod]) : ''}
                    </TableCell>
                    <TableCell align="right">{formatMoney(entry.amount)}</TableCell>
                  </TableRow>
                ))}
                {report.entries.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5}>{t('rentalNoEntries')}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Section>

          <Section title={t('rentalCashierOpen')}>
            <Table className={classes.table} size="small">
              <TableHead>
                <TableRow>
                  <TableCell>{t('rentalRental')}</TableCell>
                  <TableCell>{t('rentalVehicle')}</TableCell>
                  <TableCell>{t('rentalRenter')}</TableCell>
                  <TableCell align="right">{t('rentalBalance')}</TableCell>
                  <TableCell align="right">{t('rentalDepositHeld')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {report.openItems.map((item) => (
                  <TableRow key={item.rentalId}>
                    <TableCell>
                      <RentalLink rentalId={item.rentalId} />
                    </TableCell>
                    <TableCell>{devices[item.deviceId]?.name || item.deviceId}</TableCell>
                    <TableCell>{drivers[item.driverId]?.name || item.driverId}</TableCell>
                    <TableCell align="right">{formatMoney(item.balance)}</TableCell>
                    <TableCell align="right">{formatMoney(item.depositHeld)}</TableCell>
                  </TableRow>
                ))}
                {report.openItems.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5}>{t('rentalCashierNothingOpen')}</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Section>
        </Box>
      )}
    </PageLayout>
  );
};

export default CashierPage;
