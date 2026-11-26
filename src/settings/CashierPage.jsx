import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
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
import DownloadIcon from '@mui/icons-material/Download';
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
import fetchOrThrow from '../common/util/fetchOrThrow';
import { formatTime } from '../common/util/formatter';
import { formatMoney, fromCents } from '../common/util/money';
import exportCsv, { csvMoney } from '../common/util/exportCsv';
import { niceTicks, seriesColors } from '../common/util/chart';
import { useAsyncTask } from '../reactHelper';
import { entryTypeKeys, paymentMethodKeys } from './components/RentalStatementView';
import PeriodSelector, {
  eachDay,
  fetchPeriodReports,
  usePeriod,
} from './components/PeriodSelector';
import StatTile, { StatGrid, percentChange } from './components/StatTile';
import {
  DataTable,
  MobileList,
  MobileRow,
  RentalLink,
  Section,
  rentalPath,
  useMobile,
} from './components/DashboardParts';

const chargeTypes = ['rent', 'extraDistance', 'fee'];

const chartColors = (mode) => {
  const palette = seriesColors[mode];
  return { ...palette, billed: palette.first, received: palette.second };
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
  eachDay(from, to).forEach((day) => {
    days[day.format('YYYY-MM-DD')] = { date: day, billed: 0, received: 0, deposit: 0 };
  });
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
  const colors = chartColors(theme.palette.mode);
  const muted = theme.palette.text.secondary;
  const mobile = useMobile();

  const data = series.map((point) => ({ ...point, label: point.date.format('DD/MM') }));
  const ticks = niceTicks(series.flatMap((point) => [point.billed, point.received]));

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 1, px: 1 }}>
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
      <Box sx={{ width: '100%', height: { xs: 220, sm: 260 } }}>
        <ResponsiveContainer>
          <BarChart
            data={data}
            barGap={2}
            barCategoryGap={mobile ? '15%' : '25%'}
            margin={{ top: 8, right: mobile ? 4 : 8 }}
          >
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
              tickFormatter={compactMoney}
              tick={{ fill: muted, fontSize: mobile ? 10 : 11 }}
              axisLine={false}
              tickLine={false}
              width={mobile ? 60 : 72}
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

const CashierPage = () => {
  const t = useTranslation();
  const mobile = useMobile();

  const devices = useSelector((state) => state.devices.items);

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
            'api/rentals/cashier',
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

  // The parts of a method total that moved, for the one line summary on phones.
  const methodParts = (method) =>
    [
      ['payments', 'rentalTotalPayments'],
      ['refunds', 'rentalTotalRefunds'],
      ['deposits', 'rentalDepositReceived'],
      ['depositRefunds', 'rentalDepositRefunded'],
    ]
      .filter(([key]) => method[key])
      .map(([key, label]) => `${t(label)} ${formatMoney(method[key])}`)
      .join(' · ') || t('rentalCashierNoMovement');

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

  // Every section of the screen in one file, for the period of the report on screen.
  const handleExport = () => {
    const day = (time) => dayjs(time).format('DD/MM/YYYY');
    const columns = (...keys) => keys.map((key) => t(key));
    const methodName = (method) => (method ? t(paymentMethodKeys[method]) : '');
    exportCsv(
      `fluxo-de-caixa_${reports.from.format('YYYY-MM-DD')}_${reports.to.format('YYYY-MM-DD')}.csv`,
      [
        {
          title: t('rentalCashier'),
          rows: [
            [t('rentalCashierPeriod'), `${day(reports.from)} – ${day(reports.to)}`],
            [t('rentalCashierBilled'), csvMoney(report.billed)],
            [t('rentalCashierReceived'), csvMoney(report.received)],
            [t('rentalCashierDepositNet'), csvMoney(report.depositNet)],
            [t('rentalCashierNet'), csvMoney(report.net)],
            [t('rentalCashierToReceive'), csvMoney(toReceive)],
          ],
        },
        {
          title: t('rentalCashierDailyTable'),
          columns: columns(
            'rentalCashierDate',
            'rentalCashierBilled',
            'rentalCashierReceived',
            'rentalCashierDepositNet',
          ),
          rows: series.map((point) => [
            day(point.date),
            csvMoney(point.billed),
            csvMoney(point.received),
            csvMoney(point.deposit),
          ]),
        },
        {
          title: t('rentalCashierByMethod'),
          columns: columns(
            'rentalPaymentMethod',
            'rentalTotalPayments',
            'rentalTotalRefunds',
            'rentalDepositReceived',
            'rentalDepositRefunded',
            'rentalCashierNet',
          ),
          rows: [
            ...report.methods.map((method) => [
              methodName(method.method),
              csvMoney(method.payments),
              csvMoney(method.refunds),
              csvMoney(method.deposits),
              csvMoney(method.depositRefunds),
              csvMoney(method.net),
            ]),
            [
              t('rentalCashierTotal'),
              csvMoney(total('payments')),
              csvMoney(total('refunds')),
              csvMoney(total('deposits')),
              csvMoney(total('depositRefunds')),
              csvMoney(report.net),
            ],
          ],
        },
        {
          title: t('rentalCashierEntries'),
          columns: columns(
            'rentalCashierDate',
            'rentalCashierTime',
            'rentalRental',
            'rentalCashierEntry',
            'rentalPaymentMethod',
            'rentalAmount',
          ),
          rows: report.entries.map((entry) => [
            day(entry.entryTime),
            dayjs(entry.entryTime).format('HH:mm'),
            entry.rentalId,
            entryLabel(entry),
            methodName(entry.paymentMethod),
            csvMoney(entry.amount),
          ]),
        },
        {
          title: t('rentalCashierOpen'),
          columns: columns(
            'rentalRental',
            'rentalVehicle',
            'rentalRenter',
            'rentalBalance',
            'rentalDepositHeld',
          ),
          rows: report.openItems.map((item) => [
            item.rentalId,
            devices[item.deviceId]?.name || item.deviceId,
            drivers[item.driverId]?.name || item.driverId,
            csvMoney(item.balance),
            csvMoney(item.depositHeld),
          ]),
        },
      ],
    );
  };

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'rentalCashier']}>
      <PeriodSelector period={period}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<DownloadIcon />}
          onClick={handleExport}
          disabled={!report || loading}
        >
          {t('rentalCashierExportCsv')}
        </Button>
      </PeriodSelector>

      {report && (
        <Box sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 150ms' }}>
          <StatGrid>
            <StatTile
              label={t('rentalCashierBilled')}
              hint={t('rentalCashierBilledHint')}
              value={formatMoney(report.billed)}
              change={percentChange(report.billed, previous?.billed)}
              compareLabel={period.compareLabel}
            />
            <StatTile
              label={t('rentalCashierReceived')}
              hint={t('rentalCashierReceivedHint')}
              value={formatMoney(report.received)}
              change={percentChange(report.received, previous?.received)}
              compareLabel={period.compareLabel}
            />
            <StatTile
              label={t('rentalCashierDepositNet')}
              hint={t('rentalCashierDepositNetHint')}
              value={formatMoney(report.depositNet)}
            />
            <StatTile
              label={t('rentalCashierNet')}
              hint={t('rentalCashierNetHint')}
              value={formatMoney(report.net)}
              change={percentChange(report.net, previous?.net)}
              compareLabel={period.compareLabel}
            />
            <StatTile
              label={t('rentalCashierToReceive')}
              hint={t('rentalCashierToReceiveHint')}
              value={formatMoney(toReceive)}
            />
          </StatGrid>

          {series.length > 1 && (
            <Section title={t('rentalCashierDaily')}>
              <Box sx={{ px: 1 }}>
                <DailyChart series={series} />
              </Box>
              <Accordion disableGutters sx={{ mx: { xs: 0, sm: 2 }, mt: 1 }}>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="body2">{t('rentalCashierDailyTable')}</Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ p: 0 }}>
                  <DataTable>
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
                  </DataTable>
                </AccordionDetails>
              </Accordion>
            </Section>
          )}

          <Section title={t('rentalCashierByMethod')}>
            {mobile ? (
              <MobileList>
                {report.methods.map((method) => (
                  <MobileRow
                    key={method.method}
                    primary={
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {t(paymentMethodKeys[method.method])}
                      </Typography>
                    }
                    secondary={methodParts(method)}
                    value={formatMoney(method.net)}
                  />
                ))}
                <MobileRow
                  primary={
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {t('rentalCashierTotal')}
                    </Typography>
                  }
                  secondary={methodParts({
                    payments: total('payments'),
                    refunds: total('refunds'),
                    deposits: total('deposits'),
                    depositRefunds: total('depositRefunds'),
                  })}
                  value={formatMoney(report.net)}
                />
              </MobileList>
            ) : (
              <DataTable>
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
              </DataTable>
            )}
          </Section>

          <Section title={t('rentalCashierEntries')}>
            {mobile ? (
              <MobileList empty={report.entries.length === 0 && t('rentalNoEntries')}>
                {report.entries.map((entry) => (
                  <MobileRow
                    key={entry.id}
                    to={rentalPath(entry.rentalId)}
                    primary={<Typography variant="body2">{entryLabel(entry)}</Typography>}
                    secondary={[
                      formatTime(entry.entryTime, 'minutes'),
                      `#${entry.rentalId}`,
                      entry.paymentMethod && t(paymentMethodKeys[entry.paymentMethod]),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    value={formatMoney(entry.amount)}
                  />
                ))}
              </MobileList>
            ) : (
              <Table size="small">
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
            )}
          </Section>

          <Section title={t('rentalCashierOpen')}>
            {mobile ? (
              <MobileList empty={report.openItems.length === 0 && t('rentalCashierNothingOpen')}>
                {report.openItems.map((item) => (
                  <MobileRow
                    key={item.rentalId}
                    to={rentalPath(item.rentalId)}
                    primary={
                      <Typography variant="body2">
                        {`#${item.rentalId} · ${devices[item.deviceId]?.name || item.deviceId}`}
                      </Typography>
                    }
                    secondary={drivers[item.driverId]?.name || item.driverId}
                    value={formatMoney(item.balance)}
                    valueSecondary={
                      item.depositHeld
                        ? `${t('rentalDepositHeld')}: ${formatMoney(item.depositHeld)}`
                        : null
                    }
                  />
                ))}
              </MobileList>
            ) : (
              <Table size="small">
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
            )}
          </Section>
        </Box>
      )}
    </PageLayout>
  );
};

export default CashierPage;
