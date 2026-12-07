import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Divider,
  Link,
  Paper,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DownloadIcon from '@mui/icons-material/Download';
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
import fetchOrThrow from '../common/util/fetchOrThrow';
import { formatTime } from '../common/util/formatter';
import { formatMoney, fromCents } from '../common/util/money';
import exportCsv, { csvMoney } from '../common/util/exportCsv';
import { deltaColors, niceTicks, seriesColors } from '../common/util/chart';
import { useAsyncTask } from '../reactHelper';
import { entryTypeKeys, paymentMethodKeys } from './components/RentalStatementView';
import PeriodSelector, {
  eachDay,
  fetchPeriodReports,
  usePeriod,
} from './components/PeriodSelector';
import { percentChange } from './components/StatTile';
import {
  DataTable,
  MobileList,
  MobileRow,
  RentalLink,
  Section,
  rentalPath,
  useMobile,
} from './components/DashboardParts';

// A translated text with its {name} placeholder filled in. A text not loaded yet shows as empty.
const fill = (text, name, value) => (text || '').replace(`{${name}}`, value);

// Entries that move money in (1) or out (-1) of the cash. The others change what the renter owes.
const cashDirection = { payment: 1, deposit: 1, refund: -1, depositRefund: -1 };
const billingTypes = ['rent', 'extraDistance', 'fee', 'discount'];

const tabular = { fontVariantNumeric: 'tabular-nums' };

const compactMoney = (cents) =>
  fromCents(cents).toLocaleString(undefined, {
    style: 'currency',
    currency: 'BRL',
    notation: 'compact',
    maximumFractionDigits: 1,
  });

// The entry an entry stands for: a reversal counts as its original, with the opposite sign.
const effectiveEntry = (entry, byId) => {
  if (entry.type === 'reversal') {
    const original = byId[entry.reversedEntryId];
    return original ? { type: original.type, sign: -1 } : null;
  }
  return { type: entry.type, sign: 1 };
};

// Per local day: what was billed (charges that fall due, less discounts), and the cash: payments net
// of refunds, and deposits net of deposits returned.
const dailySeries = (report, from, to) => {
  const byId = Object.fromEntries(
    [...report.entries, ...report.reversedEntries].map((entry) => [entry.id, entry]),
  );
  const days = {};
  eachDay(from, to).forEach((day) => {
    days[day.format('YYYY-MM-DD')] = { date: day, billed: 0, payments: 0, deposits: 0 };
  });
  (report.billedItems || []).forEach((item) => {
    const bucket = days[dayjs(item.time).format('YYYY-MM-DD')];
    if (bucket) {
      bucket.billed += item.amount;
    }
  });
  report.entries.forEach((entry) => {
    const effective = effectiveEntry(entry, byId);
    const bucket = days[dayjs(entry.entryTime).format('YYYY-MM-DD')];
    const direction = effective && cashDirection[effective.type];
    if (!bucket || !direction) {
      return;
    }
    const amount = effective.sign * direction * entry.amount;
    if (effective.type === 'payment' || effective.type === 'refund') {
      bucket.payments += amount;
    } else {
      bucket.deposits += amount;
    }
  });
  return Object.values(days).map((day) => ({ ...day, total: day.payments + day.deposits }));
};

const Change = ({ value, previous, compareLabel }) => {
  const theme = useTheme();
  const change = percentChange(value, previous);
  if (change === null || !Number.isFinite(change)) {
    return null;
  }
  const colors = deltaColors[theme.palette.mode];
  const up = change >= 0;
  const Icon = up ? ArrowDropUpIcon : ArrowDropDownIcon;
  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', alignItems: 'center', color: up ? colors.up : colors.down }}
    >
      <Icon fontSize="small" />
      <Typography variant="caption" sx={{ color: 'inherit', fontWeight: 600 }}>
        {`${Math.abs(change).toFixed(0)}%`}
      </Typography>
      <Typography variant="caption" color="textSecondary" sx={{ ml: 0.5 }}>
        {compareLabel}
      </Typography>
    </Box>
  );
};

// One line of the cash book: what moved and how much, with a minus for money that left.
const LedgerLine = ({ label, amount, out = false }) => (
  <Box
    sx={{
      display: 'flex',
      justifyContent: 'space-between',
      gap: 2,
      py: 0.5,
      color: amount ? 'text.primary' : 'text.disabled',
    }}
  >
    <Typography variant="body2" sx={{ color: 'inherit' }}>
      {label}
    </Typography>
    <Typography variant="body2" sx={{ color: 'inherit', ...tabular }}>
      {out && amount ? `− ${formatMoney(amount)}` : formatMoney(amount)}
    </Typography>
  </Box>
);

// The money of the period worked out line by line, so that the total explains itself.
const CashLedger = ({ totals, net, previousNet, compareLabel }) => {
  const t = useTranslation();
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
      <Typography variant="subtitle2" color="textSecondary" sx={{ mb: 1 }}>
        {t('rentalCashierLedger')}
      </Typography>
      <LedgerLine label={t('rentalCashierPaymentsIn')} amount={totals.payments} />
      <LedgerLine label={t('rentalCashierPaymentsOut')} amount={totals.refunds} out />
      <LedgerLine label={t('rentalDepositReceived')} amount={totals.deposits} />
      <LedgerLine label={t('rentalDepositRefunded')} amount={totals.depositRefunds} out />
      <Divider sx={{ my: 1.5, borderBottomWidth: 2 }} />
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          columnGap: 2,
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {t(net >= 0 ? 'rentalCashierCashIn' : 'rentalCashierCashOut')}
        </Typography>
        <Typography
          sx={{
            fontWeight: 700,
            fontSize: { xs: '1.75rem', sm: '2.125rem' },
            lineHeight: 1.2,
            letterSpacing: '-0.01em',
            ...tabular,
          }}
        >
          {formatMoney(Math.abs(net))}
        </Typography>
      </Box>
      <Box sx={{ textAlign: 'right', minHeight: 20 }}>
        <Change value={net} previous={previousNet} compareLabel={compareLabel} />
      </Box>
      {totals.deposits - totals.depositRefunds !== 0 && (
        <Typography variant="caption" color="textSecondary" component="p" sx={{ mt: 1 }}>
          {t('rentalCashierDepositNote')}
        </Typography>
      )}
    </Paper>
  );
};

const SideFigure = ({ label, amount, tone }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.25 }}>
    <Typography variant="body2">{label}</Typography>
    <Typography
      variant="body2"
      sx={{ fontWeight: 600, color: amount ? tone : 'text.disabled', ...tabular }}
    >
      {formatMoney(amount)}
    </Typography>
  </Box>
);

// What was billed, which is not money yet, and what is still to settle with renters.
const SidePanel = ({ billed, previousBilled, compareLabel, settlements }) => {
  const t = useTranslation();
  const count = settlements.items.length;
  return (
    <Paper
      variant="outlined"
      sx={{ p: { xs: 2, sm: 2.5 }, display: 'flex', flexDirection: 'column' }}
    >
      <Typography variant="subtitle2" color="textSecondary">
        {t('rentalCashierBilledTitle')}
      </Typography>
      <Typography sx={{ fontWeight: 600, fontSize: '1.5rem', lineHeight: 1.3, ...tabular }}>
        {formatMoney(billed)}
      </Typography>
      <Box sx={{ minHeight: 20 }}>
        <Change value={billed} previous={previousBilled} compareLabel={compareLabel} />
      </Box>
      <Typography variant="caption" color="textSecondary" component="p" sx={{ mt: 0.5 }}>
        {t('rentalCashierBilledExplain')}
      </Typography>

      <Divider sx={{ my: 2 }} />

      <Typography variant="subtitle2" color="textSecondary" sx={{ mb: 0.5 }}>
        {t('rentalCashierSettlements')}
      </Typography>
      {count ? (
        <>
          <SideFigure
            label={t('rentalCashierToCollect')}
            amount={settlements.toCollect}
            tone="warning.main"
          />
          <SideFigure
            label={t('rentalCashierToReturn')}
            amount={settlements.toReturn}
            tone="info.main"
          />
          <Link href="#settlements" variant="caption" sx={{ mt: 0.5, alignSelf: 'flex-start' }}>
            {fill(
              t(count === 1 ? 'rentalCashierSettlementOne' : 'rentalCashierSettlementMany'),
              'count',
              count,
            )}
          </Link>
        </>
      ) : (
        <Typography variant="body2" color="textSecondary">
          {t('rentalCashierNothingOpen')}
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
  return (
    <Paper sx={{ px: 1.5, py: 1 }} elevation={4}>
      <Typography variant="caption" color="textSecondary">
        {formatTime(point.date, 'date')}
      </Typography>
      {[
        ['billed', t('rentalCashierBilled'), point.billed],
        ['payments', t('rentalCashierReceived'), point.payments],
        ['deposits', t('rentalCashierDepositNet'), point.deposits],
      ].map(([key, name, value]) => (
        <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: colors[key] }} />
          <Typography variant="caption" color="textSecondary" sx={{ flex: 1 }}>
            {name}
          </Typography>
          <Typography variant="body2" sx={tabular}>
            {formatMoney(value)}
          </Typography>
        </Box>
      ))}
      <Divider sx={{ my: 0.5 }} />
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Typography variant="caption" color="textSecondary" sx={{ flex: 1 }}>
          {t('rentalCashierCashIn')}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 600, ...tabular }}>
          {formatMoney(point.total)}
        </Typography>
      </Box>
    </Paper>
  );
};

const DailyChart = ({ series }) => {
  const t = useTranslation();
  const theme = useTheme();
  const palette = seriesColors[theme.palette.mode];
  // Billed is not money yet, so it gets a neutral grey next to the colors of the cash.
  const colors = {
    ...palette,
    billed: theme.palette.mode === 'dark' ? '#757575' : '#9e9e9e',
    payments: palette.first,
    deposits: palette.second,
  };
  const muted = theme.palette.text.secondary;
  const mobile = useMobile();

  const data = series.map((point) => ({ ...point, label: point.date.format('DD/MM') }));
  const ticks = niceTicks(
    series.flatMap((point) => [point.billed, point.total, point.payments, point.deposits]),
  );

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 1, px: 1 }}>
        {[
          ['billed', t('rentalCashierBilled')],
          ['payments', t('rentalCashierReceived')],
          ['deposits', t('rentalCashierDepositNet')],
        ].map(([key, name]) => (
          <Box key={key} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: colors[key] }} />
            <Typography variant="caption" color="textSecondary">
              {name}
            </Typography>
          </Box>
        ))}
      </Box>
      <Box sx={{ width: '100%', height: { xs: 200, sm: 240 } }}>
        <ResponsiveContainer>
          <BarChart
            data={data}
            stackOffset="sign"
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
              stackId="billed"
              fill={colors.billed}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
            <Bar
              dataKey="payments"
              stackId="cash"
              fill={colors.payments}
              maxBarSize={24}
              isAnimationActive={false}
            />
            <Bar
              dataKey="deposits"
              stackId="cash"
              fill={colors.deposits}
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

// Where the money came from: one row per payment method that moved, with its share of the total.
const MethodShares = ({ methods }) => {
  const t = useTranslation();
  const theme = useTheme();
  const bar = seriesColors[theme.palette.mode].first;
  const moved = methods
    .filter((m) => m.payments || m.refunds || m.deposits || m.depositRefunds)
    .sort((a, b) => b.net - a.net);
  const largest = Math.max(0, ...moved.map((m) => m.net));
  const positiveTotal = moved.reduce((sum, m) => sum + Math.max(0, m.net), 0);

  if (!moved.length) {
    return (
      <Typography variant="body2" color="textSecondary" sx={{ px: 2 }}>
        {t('rentalCashierNoCash')}
      </Typography>
    );
  }

  const detail = (m) =>
    [
      m.payments && fill(t('rentalCashierMethodPayments'), 'amount', formatMoney(m.payments)),
      m.deposits && fill(t('rentalCashierMethodDeposits'), 'amount', formatMoney(m.deposits)),
      (m.refunds || m.depositRefunds) &&
        fill(t('rentalCashierMethodRefunds'), 'amount', formatMoney(m.refunds + m.depositRefunds)),
    ]
      .filter(Boolean)
      .join(', ');

  return (
    <Box sx={{ px: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {moved.map((m) => (
        <Box key={m.method}>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
              {t(paymentMethodKeys[m.method])}
            </Typography>
            {positiveTotal > 0 && m.net > 0 && (
              <Typography variant="caption" color="textSecondary" sx={tabular}>
                {`${Math.round((m.net / positiveTotal) * 100)}%`}
              </Typography>
            )}
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, minWidth: 96, textAlign: 'right', ...tabular }}
            >
              {formatMoney(m.net)}
            </Typography>
          </Box>
          <Box
            sx={{
              height: 6,
              borderRadius: 3,
              bgcolor: 'action.hover',
              overflow: 'hidden',
              my: 0.75,
            }}
          >
            <Box
              sx={{
                height: '100%',
                width: largest > 0 ? `${(Math.max(0, m.net) / largest) * 100}%` : 0,
                bgcolor: bar,
                borderRadius: 3,
              }}
            />
          </Box>
          <Typography variant="caption" color="textSecondary">
            {detail(m)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

// The amount of an entry as it touches the cash: green and plus for money in, red and minus for
// money out, plain for charges, which only change what the renter owes.
const EntryAmount = ({ amount, direction }) => {
  const theme = useTheme();
  const colors = deltaColors[theme.palette.mode];
  if (!direction) {
    return <span style={tabular}>{formatMoney(amount)}</span>;
  }
  return (
    <span style={{ ...tabular, color: direction > 0 ? colors.up : colors.down, fontWeight: 600 }}>
      {`${direction > 0 ? '+' : '−'} ${formatMoney(amount)}`}
    </span>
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
  const [entryFilter, setEntryFilter] = useState('all');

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
  const movedDays = series.filter((day) => day.billed || day.payments || day.deposits);
  const entriesById = useMemo(
    () =>
      Object.fromEntries(
        [...(report?.entries || []), ...(report?.reversedEntries || [])].map((e) => [e.id, e]),
      ),
    [report],
  );

  const totals = useMemo(() => {
    const sum = (key) => (report?.methods || []).reduce((total, m) => total + m[key], 0);
    return {
      payments: sum('payments'),
      refunds: sum('refunds'),
      deposits: sum('deposits'),
      depositRefunds: sum('depositRefunds'),
    };
  }, [report]);

  // A closed rental settles its balance against the deposit still held: what is left is either
  // collected from the renter or returned to them.
  const settlements = useMemo(() => {
    const items = (report?.openItems || []).map((item) => ({
      ...item,
      settle: item.balance - item.depositHeld,
    }));
    return {
      items,
      toCollect: items.reduce((sum, item) => sum + Math.max(0, item.settle), 0),
      toReturn: items.reduce((sum, item) => sum + Math.max(0, -item.settle), 0),
    };
  }, [report]);

  const entryInfo = (entry) => {
    const effective = effectiveEntry(entry, entriesById);
    const direction = effective && cashDirection[effective.type];
    let kind = 'other';
    if (direction) {
      kind = 'money';
    } else if (effective && billingTypes.includes(effective.type)) {
      kind = 'billing';
    }
    return { kind, direction: direction ? direction * effective.sign : 0 };
  };

  const entryLabel = (entry) => {
    let label = t(entryTypeKeys[entry.type]);
    if (entry.type === 'reversal') {
      const original = entriesById[entry.reversedEntryId];
      if (original) {
        label += `: ${t(entryTypeKeys[original.type])}`;
      }
    }
    return entry.description ? `${label} (${entry.description})` : label;
  };

  const shownEntries = (report?.entries || []).filter(
    (entry) => entryFilter === 'all' || entryInfo(entry).kind === entryFilter,
  );

  const vehicleName = (item) => devices[item.deviceId]?.name || item.deviceId;
  const renterName = (item) => drivers[item.driverId]?.name || item.driverId;

  const balanceText = (balance) => {
    if (balance > 0) return fill(t('rentalCashierOwes'), 'amount', formatMoney(balance));
    if (balance < 0) return fill(t('rentalCashierCredit'), 'amount', formatMoney(-balance));
    return formatMoney(0);
  };

  const settleText = (settle) => {
    if (settle === 0) {
      return t('rentalCashierUseDeposit');
    }
    return fill(
      t(settle > 0 ? 'rentalCashierCollect' : 'rentalCashierReturn'),
      'amount',
      formatMoney(Math.abs(settle)),
    );
  };

  const settleColor = (settle) => {
    if (settle > 0) return 'warning.main';
    return settle < 0 ? 'info.main' : 'text.primary';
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
            [t('rentalCashierPaymentsIn'), csvMoney(totals.payments)],
            [t('rentalCashierPaymentsOut'), csvMoney(totals.refunds)],
            [t('rentalDepositReceived'), csvMoney(totals.deposits)],
            [t('rentalDepositRefunded'), csvMoney(totals.depositRefunds)],
            [t('rentalCashierCashIn'), csvMoney(report.net)],
            [t('rentalCashierBilledTitle'), csvMoney(report.billed)],
            [t('rentalCashierToCollect'), csvMoney(settlements.toCollect)],
            [t('rentalCashierToReturn'), csvMoney(settlements.toReturn)],
          ],
        },
        {
          title: t('rentalCashierDailyTable'),
          columns: columns(
            'rentalCashierDate',
            'rentalCashierBilled',
            'rentalCashierReceived',
            'rentalCashierDepositNet',
            'rentalCashierCashIn',
          ),
          rows: series.map((point) => [
            day(point.date),
            csvMoney(point.billed),
            csvMoney(point.payments),
            csvMoney(point.deposits),
            csvMoney(point.total),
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
              csvMoney(totals.payments),
              csvMoney(totals.refunds),
              csvMoney(totals.deposits),
              csvMoney(totals.depositRefunds),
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
          title: t('rentalCashierSettlements'),
          columns: columns(
            'rentalRental',
            'rentalVehicle',
            'rentalRenter',
            'rentalBalance',
            'rentalCashierDepositInHand',
            'rentalCashierSettle',
          ),
          rows: settlements.items.map((item) => [
            item.rentalId,
            vehicleName(item),
            renterName(item),
            csvMoney(item.balance),
            csvMoney(item.depositHeld),
            settleText(item.settle),
          ]),
        },
      ],
    );
  };

  const entryFilterControl = (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={entryFilter}
      onChange={(_, value) => value && setEntryFilter(value)}
    >
      <ToggleButton value="all">{t('rentalCashierFilterAll')}</ToggleButton>
      <ToggleButton value="money">{t('rentalCashierFilterMoney')}</ToggleButton>
      <ToggleButton value="billing">{t('rentalCashierFilterBilling')}</ToggleButton>
    </ToggleButtonGroup>
  );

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
        <Box sx={{ opacity: loading ? 0.5 : 1, transition: 'opacity 150ms', pb: 4 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 3fr) minmax(0, 2fr)' },
              gap: 2,
              px: 2,
              pt: 2,
              maxWidth: 1100,
            }}
          >
            <CashLedger
              totals={totals}
              net={report.net}
              previousNet={previous?.net}
              compareLabel={period.compareLabel}
            />
            <SidePanel
              billed={report.billed}
              previousBilled={previous?.billed}
              compareLabel={period.compareLabel}
              settlements={settlements}
            />
          </Box>

          <Section title={t('rentalCashierDaily')}>
            {movedDays.length ? (
              <>
                {series.length > 1 && (
                  <Box sx={{ px: 1 }}>
                    <DailyChart series={series} />
                  </Box>
                )}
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
                          <TableCell align="right">{t('rentalCashierCashIn')}</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {movedDays.map((point) => (
                          <TableRow key={point.date.valueOf()}>
                            <TableCell>{formatTime(point.date, 'date')}</TableCell>
                            <TableCell align="right" sx={tabular}>
                              {formatMoney(point.billed)}
                            </TableCell>
                            <TableCell align="right" sx={tabular}>
                              {formatMoney(point.payments)}
                            </TableCell>
                            <TableCell align="right" sx={tabular}>
                              {formatMoney(point.deposits)}
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 600, ...tabular }}>
                              {formatMoney(point.total)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </DataTable>
                  </AccordionDetails>
                </Accordion>
              </>
            ) : (
              <Typography variant="body2" color="textSecondary" sx={{ px: 2 }}>
                {t('rentalCashierNothingDaily')}
              </Typography>
            )}
          </Section>

          <Section title={t('rentalCashierByMethod')}>
            <Box sx={{ maxWidth: 640 }}>
              <MethodShares methods={report.methods} />
            </Box>
          </Section>

          <Section
            title={t('rentalCashierEntries')}
            description={t('rentalCashierEntriesHint')}
            action={entryFilterControl}
          >
            {mobile ? (
              <MobileList empty={shownEntries.length === 0 && t('rentalCashierNoEntriesFilter')}>
                {shownEntries.map((entry) => {
                  const { direction } = entryInfo(entry);
                  return (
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
                        .join(', ')}
                      value={<EntryAmount amount={entry.amount} direction={direction} />}
                    />
                  );
                })}
              </MobileList>
            ) : (
              <DataTable>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('rentalCashierDate')}</TableCell>
                    <TableCell>{t('rentalRental')}</TableCell>
                    <TableCell>{t('rentalCashierEntry')}</TableCell>
                    <TableCell>{t('rentalPaymentMethod')}</TableCell>
                    <TableCell align="right">{t('rentalAmount')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shownEntries.map((entry) => (
                    <TableRow key={entry.id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap', ...tabular }}>
                        {formatTime(entry.entryTime, 'minutes')}
                      </TableCell>
                      <TableCell>
                        <RentalLink rentalId={entry.rentalId} />
                      </TableCell>
                      <TableCell>{entryLabel(entry)}</TableCell>
                      <TableCell>
                        {entry.paymentMethod ? t(paymentMethodKeys[entry.paymentMethod]) : ''}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <EntryAmount amount={entry.amount} direction={entryInfo(entry).direction} />
                      </TableCell>
                    </TableRow>
                  ))}
                  {shownEntries.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>{t('rentalCashierNoEntriesFilter')}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </DataTable>
            )}
          </Section>

          <Section
            id="settlements"
            title={t('rentalCashierSettlements')}
            description={t('rentalCashierSettlementsHint')}
          >
            {mobile ? (
              <MobileList empty={settlements.items.length === 0 && t('rentalCashierNothingOpen')}>
                {settlements.items.map((item) => (
                  <MobileRow
                    key={item.rentalId}
                    to={rentalPath(item.rentalId)}
                    primary={<Typography variant="body2">{vehicleName(item)}</Typography>}
                    secondary={
                      <>
                        {`#${item.rentalId}, ${renterName(item)}`}
                        <br />
                        {[
                          balanceText(item.balance),
                          item.depositHeld &&
                            `${t('rentalCashierDepositInHand')} ${formatMoney(item.depositHeld)}`,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </>
                    }
                    value={
                      <Box component="span" sx={{ color: settleColor(item.settle) }}>
                        {settleText(item.settle)}
                      </Box>
                    }
                  />
                ))}
              </MobileList>
            ) : (
              <DataTable>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('rentalRental')}</TableCell>
                    <TableCell>{t('rentalVehicle')}</TableCell>
                    <TableCell>{t('rentalRenter')}</TableCell>
                    <TableCell align="right">{t('rentalCashierBalanceCol')}</TableCell>
                    <TableCell align="right">{t('rentalCashierDepositInHand')}</TableCell>
                    <TableCell align="right">{t('rentalCashierSettle')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {settlements.items.map((item) => (
                    <TableRow key={item.rentalId} hover>
                      <TableCell>
                        <RentalLink rentalId={item.rentalId} />
                      </TableCell>
                      <TableCell>{vehicleName(item)}</TableCell>
                      <TableCell>{renterName(item)}</TableCell>
                      <TableCell align="right" sx={tabular}>
                        {balanceText(item.balance)}
                      </TableCell>
                      <TableCell align="right" sx={tabular}>
                        {formatMoney(item.depositHeld)}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          color: settleColor(item.settle),
                          ...tabular,
                        }}
                      >
                        {settleText(item.settle)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {settlements.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6}>{t('rentalCashierNothingOpen')}</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </DataTable>
            )}
          </Section>
        </Box>
      )}
    </PageLayout>
  );
};

export default CashierPage;
