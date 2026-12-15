import { useCan, useEmployee } from '../common/util/employee';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputAdornment,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TwoWheelerIcon from '@mui/icons-material/TwoWheeler';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
import EditItemView from './components/EditItemView';
import SettingsMenu from './components/SettingsMenu';
import MoneyField from './components/MoneyField';
import SelectField from '../common/components/SelectField';
import EngineLockControl from '../common/components/EngineLockControl';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useAttributePreference } from '../common/util/preferences';
import { distanceFromMeters, distanceToMeters, distanceUnitString } from '../common/util/converter';
import { formatTime } from '../common/util/formatter';
import { formatMoney, fromCents, toCents } from '../common/util/money';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useAsyncTask, useCatch } from '../reactHelper';
import { RentalStatusChip } from './RentalsPage';
import RentalStatementView, { fill, tabular } from './components/RentalStatementView';

const allowanceTypes = {
  unlimited: 'rentalAllowanceUnlimited',
  daily: 'rentalAllowanceDaily',
  total: 'rentalAllowanceTotal',
};

// How the rent is charged. A weekly or monthly rent is paid in installments, one per period.
const billingPeriods = {
  daily: {
    label: 'rentalBillingDaily',
    unit: 'day',
    priceField: 'dailyPrice',
    priceLabel: 'rentalDailyPrice',
    perPeriod: 'rentalTermsPerDay',
    one: 'rentalTermsDay',
    many: 'rentalTermsDays',
  },
  weekly: {
    label: 'rentalBillingWeekly',
    unit: 'week',
    days: 7,
    priceField: 'weeklyPrice',
    priceLabel: 'rentalWeeklyPrice',
    priceHelp: 'rentalWeeklyPriceHelp',
    openEndedHelp: 'rentalOpenEndedHelpWeekly',
    renews: 'rentalRenewsWeekly',
    perPeriod: 'rentalTermsPerWeek',
    one: 'rentalTermsWeek',
    many: 'rentalTermsWeeks',
    periodic: true,
  },
  monthly: {
    label: 'rentalBillingMonthly',
    unit: 'month',
    days: 30,
    priceField: 'monthlyPrice',
    priceLabel: 'rentalMonthlyPrice',
    priceHelp: 'rentalMonthlyPriceHelp',
    openEndedHelp: 'rentalOpenEndedHelp',
    renews: 'rentalRenewsMonthly',
    perPeriod: 'rentalTermsPerMonth',
    one: 'rentalTermsMonth',
    many: 'rentalTermsMonths',
    periodic: true,
  },
};

const billingOf = (item) => billingPeriods[item.billingPeriod] || billingPeriods.daily;

const toInput = (value) => (value ? dayjs(value).locale('en').format('YYYY-MM-DDTHH:mm') : '');
const fromInput = (value) => (value ? dayjs(value).toISOString() : null);

const isOpen = (item) => !item.id || item.status === 'scheduled' || item.status === 'active';

// Only a weekly or monthly contract may have no end time: it renews period by period until the
// return.
const isOpenEnded = (item) => Boolean(billingOf(item).periodic) && !item.endTime;

// End time put back when a contract stops being open-ended: one period after the start.
const defaultEnd = (item) =>
  dayjs(item.startTime || undefined)
    .add(1, billingOf(item).unit)
    .toISOString();

const DAY = 24 * 60 * 60 * 1000;

// Started 24 hour periods, at least one, as the server counts them.
const startedDays = (start, end) => Math.max(1, Math.ceil((end - start) / DAY));

// Start of the period `index` of a periodic contract. Months are added in UTC and keep the day of
// the start, or the last day of a shorter month, as the server does.
const periodStart = (start, unit, index) => {
  if (unit === 'week') {
    return new Date(start.getTime() + index * 7 * DAY);
  }
  const month = start.getUTCMonth() + index;
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), month + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      start.getUTCFullYear(),
      month,
      Math.min(start.getUTCDate(), lastDay),
      start.getUTCHours(),
      start.getUTCMinutes(),
      start.getUTCSeconds(),
    ),
  );
};

// The rent the contract adds up to: whole periods, and the started days of a last short period at
// a share of its price. Null while the dates do not make a period; open for a contract that renews
// until the return.
const rentEstimate = (item) => {
  const billing = billingOf(item);
  const price = item[billing.priceField] || 0;
  if (!item.startTime) {
    return null;
  }
  if (billing.periodic && !item.endTime) {
    return { open: true, price };
  }
  const start = new Date(item.startTime);
  const end = item.endTime && new Date(item.endTime);
  if (!end || end <= start) {
    return null;
  }
  if (!billing.periodic) {
    const days = startedDays(start, end);
    return { count: days, price, partialDays: 0, total: days * price };
  }
  let count = 0;
  let partialDays = 0;
  let partial = 0;
  for (let i = 0; i < 1000; i += 1) {
    const from = periodStart(start, billing.unit, i);
    if (from >= end) {
      break;
    }
    if (periodStart(start, billing.unit, i + 1) > end) {
      partialDays = startedDays(from, end);
      partial = Math.min(Math.round((price * partialDays) / billing.days), price);
    } else {
      count += 1;
    }
  }
  return { count, price, partialDays, total: count * price + partial };
};

const useTermTexts = () => {
  const t = useTranslation();
  const distanceUnit = useAttributePreference('distanceUnit');
  const distance = (meters) =>
    `${distanceFromMeters(meters || 0, distanceUnit)} ${distanceUnitString(distanceUnit, t)}`;

  const perPeriod = (item) =>
    fill(t(billingOf(item).perPeriod), {
      price: formatMoney(item[billingOf(item).priceField]),
    });

  const deposit = (item) =>
    item.depositAmount
      ? `${t('rentalDepositAmount')} ${formatMoney(item.depositAmount)}`
      : t('rentalNoDeposit');

  const allowance = (item) => {
    if (!item.allowanceType || item.allowanceType === 'unlimited') {
      return t('rentalAllowanceUnlimited');
    }
    return fill(t(item.allowanceType === 'daily' ? 'rentalTermsKmDaily' : 'rentalTermsKmTotal'), {
      distance: distance(item.distanceAllowance),
    });
  };

  const extra = (item) =>
    item.allowanceType && item.allowanceType !== 'unlimited'
      ? fill(t('rentalTermsExtra'), { price: formatMoney(item.extraDistancePrice) })
      : null;

  return { t, distance, perPeriod, deposit, allowance, extra };
};

// One end of the rental on the track at the top: done once recorded, planned until then.
const TimePoint = ({ label, time, done, note, late }) => (
  <Box sx={{ borderTop: 3, borderColor: done ? 'primary.main' : 'divider', pt: 1, minWidth: 0 }}>
    <Typography variant="caption" color="textSecondary" component="p">
      {label}
    </Typography>
    <Typography variant="body1" sx={{ fontWeight: 600, lineHeight: 1.35, ...tabular }}>
      {time}
    </Typography>
    <Typography
      variant="caption"
      component="p"
      sx={{ color: late ? 'warning.main' : 'text.secondary' }}
    >
      {note}
    </Typography>
  </Box>
);

const Figure = ({ label, value, note, noteTone = 'text.secondary' }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" color="textSecondary" component="p">
      {label}
    </Typography>
    <Typography variant="body1" sx={{ fontWeight: 600, ...tabular }}>
      {value}
    </Typography>
    {note && (
      <Typography variant="caption" component="p" sx={{ color: noteTone }}>
        {note}
      </Typography>
    )}
  </Box>
);

// Days, distance and allowance while and after the vehicle is out.
const RentalUsage = ({ rental, reloadKey }) => {
  const { t, distance } = useTermTexts();
  const [summary, setSummary] = useState();

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      const response = await fetchOrThrow(`api/rentals/${rental.id}/summary`, { signal });
      setSummary(await response.json());
    },
    [rental.id, reloadKey],
  );

  if (!summary) {
    return null;
  }

  // Without positions the reason is a sentence, too long for its column: it goes below.
  let pendingNote = null;
  if (summary.startPending) {
    pendingNote = summary.status === 'active' ? t('rentalStartPending') : t('rentalNoPositions');
  }

  let allowanceNote = null;
  if (!summary.unlimited && summary.extraDistance > 0) {
    allowanceNote = fill(t('rentalUsageExtra'), {
      distance: distance(summary.extraDistance),
      amount: formatMoney(summary.extraCost),
    });
  }

  return (
    <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 2 }}>
        <Figure
          label={t(billingOf(rental).periodic ? 'rentalUsageDays' : 'rentalDays')}
          value={summary.days}
        />
        <Figure
          label={t('rentalDistance')}
          value={summary.startPending ? '—' : distance(summary.distance)}
          note={summary.live && t('rentalLive')}
        />
        <Figure
          label={t('rentalAllowance')}
          value={summary.unlimited ? t('rentalAllowanceUnlimited') : distance(summary.allowance)}
          note={allowanceNote}
          noteTone="warning.main"
        />
      </Box>
      {pendingNote && (
        <Typography variant="caption" color="textSecondary" component="p" sx={{ mt: 1 }}>
          {pendingNote}
        </Typography>
      )}
    </Box>
  );
};

// Who has which vehicle, when it leaves and comes back, and what to do next.
const RentalHeader = ({ item, reloadKey, onAction }) => {
  const t = useTranslation();
  const device = useSelector((state) => state.devices.items[item.deviceId]);
  const position = useSelector((state) => state.session.positions[item.deviceId]);
  const driver = useSelector((state) =>
    Object.values(state.drivers.items).find((it) => it.id === item.driverId),
  );
  const billing = billingOf(item);
  const now = dayjs();

  const pickup = item.checkoutTime
    ? { time: item.checkoutTime, done: true, note: t('rentalRecorded') }
    : {
        time: item.startTime,
        note: t('rentalPlanned'),
        late: item.status === 'scheduled' && dayjs(item.startTime).isBefore(now),
      };

  let back;
  if (item.returnTime) {
    back = { time: formatTime(item.returnTime, 'minutes'), done: true, note: t('rentalRecorded') };
  } else if (item.endTime) {
    back = {
      time: formatTime(item.endTime, 'minutes'),
      note: t('rentalPlanned'),
      late: item.status === 'active' && dayjs(item.endTime).isBefore(now),
    };
  } else {
    back = { time: t('rentalOpenEnded'), note: billing.renews && t(billing.renews) };
  }

  const canEdit = useCan('rentals.edit');
  const finance = useCan('finance.view');
  const employee = useEmployee();
  const routeLink =
    !employee && item.checkoutTime
      ? `/replay?${new URLSearchParams({
          deviceId: item.deviceId,
          from: item.checkoutTime,
          to: item.returnTime || now.toISOString(),
        }).toString()}`
      : null;

  const route = routeLink && (
    <Button component={RouterLink} to={routeLink} startIcon={<RouteOutlinedIcon />}>
      {t('rentalShowRoute')}
    </Button>
  );

  let actions = route;
  if (item.status === 'scheduled') {
    actions = (
      <>
        <Button variant="contained" onClick={() => onAction('checkout')}>
          {t('rentalCheckout')}
        </Button>
        <Button color="error" onClick={() => onAction('cancel')}>
          {t('rentalCancel')}
        </Button>
      </>
    );
  } else if (item.status === 'active') {
    actions = (
      <>
        <Button variant="contained" onClick={() => onAction('return')}>
          {t('rentalReturn')}
        </Button>
        {route}
      </>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }} component="header">
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 600, lineHeight: 1.3 }} noWrap>
            {driver?.name || t('rentalRenter')}
          </Typography>
          <Typography
            variant="body2"
            color="textSecondary"
            sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mt: 0.25 }}
          >
            <TwoWheelerIcon sx={{ fontSize: 18 }} />
            <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {device?.name || t('rentalVehicle')}
            </Box>
          </Typography>
        </Box>
        <RentalStatusChip rental={item} />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mt: 2.5 }}>
        <TimePoint
          label={t('rentalCheckoutTime')}
          time={formatTime(pickup.time, 'minutes')}
          done={pickup.done}
          note={pickup.note}
          late={pickup.late}
        />
        <TimePoint
          label={t('rentalReturnTime')}
          time={back.time}
          done={back.done}
          note={back.note}
          late={back.late}
        />
      </Box>

      {finance && item.checkoutTime && <RentalUsage rental={item} reloadKey={reloadKey} />}

      {canEdit && actions && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2.5 }}>{actions}</Box>
      )}

      {!employee && item.status === 'active' && (
        <>
          <Divider sx={{ my: 2 }} />
          <EngineLockControl deviceId={item.deviceId} position={position} />
        </>
      )}
    </Paper>
  );
};

const FieldGroup = ({ title, children }) => (
  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 600 }}>
      {title}
    </Typography>
    {children}
  </Box>
);

// What the contract adds up to, in words, so that a typo in a price or a date shows before saving.
const ContractTerms = ({ item }) => {
  const { t, perPeriod, allowance, extra } = useTermTexts();
  const billing = billingOf(item);
  const estimate = rentEstimate(item);

  let rent = '—';
  let rentNote = null;
  if (estimate?.open) {
    rent = perPeriod(item);
    rentNote = t('rentalTermsUntilReturn');
  } else if (estimate) {
    rent = formatMoney(estimate.total);
    const parts = [];
    if (estimate.count) {
      parts.push(
        fill(t(estimate.count === 1 ? billing.one : billing.many), {
          count: estimate.count,
          price: formatMoney(estimate.price),
        }),
      );
    }
    if (estimate.partialDays) {
      parts.push(
        fill(t(estimate.partialDays === 1 ? 'rentalTermsProRataOne' : 'rentalTermsProRata'), {
          count: estimate.partialDays,
        }),
      );
    }
    rentNote = parts.join(' + ');
  }

  const rows = [
    ['rent', t('rentalTermsRent'), rent, rentNote],
    [
      'deposit',
      t('rentalDepositAmount'),
      item.depositAmount ? formatMoney(item.depositAmount) : t('rentalNoDeposit'),
    ],
    ['allowance', t('rentalAllowance'), allowance(item), extra(item)],
  ];

  return (
    <Paper variant="outlined" sx={{ p: 2, bgcolor: 'action.hover', borderStyle: 'dashed' }}>
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 600, mb: 1 }}>
        {t('rentalTermsTitle')}
      </Typography>
      {rows.map(([key, label, value, note]) => (
        <Box key={key} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5 }}>
          <Typography variant="body2" color="textSecondary">
            {label}
          </Typography>
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="body2" sx={{ fontWeight: 600, ...tabular }}>
              {value}
            </Typography>
            {note && (
              <Typography variant="caption" color="textSecondary">
                {note}
              </Typography>
            )}
          </Box>
        </Box>
      ))}
    </Paper>
  );
};

// The contract, grouped the way it is agreed at the counter. A closed rental shows it read only,
// and a rental under way keeps its vehicle and renter.
const ContractFields = ({ item, setItem }) => {
  const t = useTranslation();
  const distanceUnit = useAttributePreference('distanceUnit');
  const device = useSelector((state) => state.devices.items[item.deviceId]);
  const driver = useSelector((state) =>
    Object.values(state.drivers.items).find((it) => it.id === item.driverId),
  );

  const canEdit = useCan('rentals.edit');
  const canCreateDevice = useCan('devices.create');
  const editable = isOpen(item) && (!item.id || canEdit);
  const targetsLocked = !editable || item.status === 'active';
  const billing = billingOf(item);
  const limited = item.allowanceType && item.allowanceType !== 'unlimited';
  const endBeforeStart =
    item.endTime && item.startTime && !dayjs(item.endTime).isAfter(dayjs(item.startTime));

  const setBillingPeriod = (billingPeriod) => {
    const next = { ...item, billingPeriod };
    if (!billingOf(next).periodic && !next.endTime) {
      next.endTime = defaultEnd(next);
    }
    setItem(next);
  };

  const twoColumns = { display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <FieldGroup title={t('rentalGroupWho')}>
        {targetsLocked ? (
          <>
            <TextField label={t('rentalVehicle')} value={device?.name || ''} disabled />
            <TextField label={t('rentalRenter')} value={driver?.name || ''} disabled />
          </>
        ) : (
          <>
            <SelectField
              value={item.deviceId}
              onChange={(event) => setItem({ ...item, deviceId: Number(event.target.value) })}
              endpoint="api/devices"
              label={t('rentalVehicle')}
              createPath={canCreateDevice ? '/settings/device' : undefined}
              createTitle={t('selectAddVehicle')}
              noItemsText={t('selectNoVehicles')}
            />
            <SelectField
              value={item.driverId}
              onChange={(event) => setItem({ ...item, driverId: Number(event.target.value) })}
              endpoint="api/drivers"
              label={t('rentalRenter')}
              createPath="/settings/driver"
              createTitle={t('selectAddDriver')}
              noItemsText={t('selectNoDrivers')}
            />
          </>
        )}
      </FieldGroup>

      <FieldGroup title={t('rentalGroupPeriod')}>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          color="primary"
          disabled={!editable}
          value={item.billingPeriod || 'daily'}
          onChange={(_, value) => value && setBillingPeriod(value)}
          aria-label={t('rentalBillingPeriod')}
        >
          {Object.entries(billingPeriods).map(([value, period]) => (
            <ToggleButton key={value} value={value}>
              {t(period.label)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Box sx={twoColumns}>
          <TextField
            type="datetime-local"
            value={toInput(item.startTime)}
            onChange={(event) => setItem({ ...item, startTime: fromInput(event.target.value) })}
            label={t('rentalStart')}
            disabled={!editable}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={isOpenEnded(item) ? { gridColumn: '1 / -1' } : null}
          />
          {!isOpenEnded(item) && (
            <TextField
              type="datetime-local"
              value={toInput(item.endTime)}
              onChange={(event) => setItem({ ...item, endTime: fromInput(event.target.value) })}
              label={t('rentalEnd')}
              disabled={!editable}
              error={Boolean(endBeforeStart)}
              helperText={endBeforeStart && t('rentalErrorEndBeforeStart')}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          )}
        </Box>
        {billing.periodic && (
          <FormControl disabled={!editable}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={isOpenEnded(item)}
                  onChange={(event) =>
                    setItem({
                      ...item,
                      endTime: event.target.checked ? null : defaultEnd(item),
                    })
                  }
                />
              }
              label={t('rentalOpenEnded')}
            />
            <FormHelperText sx={{ mt: -0.5 }}>{t(billing.openEndedHelp)}</FormHelperText>
          </FormControl>
        )}
      </FieldGroup>

      <FieldGroup title={t('rentalGroupPrice')}>
        <Box sx={twoColumns}>
          <MoneyField
            value={fromCents(item[billing.priceField])}
            onChange={(event) =>
              setItem({ ...item, [billing.priceField]: toCents(event.target.value) })
            }
            label={t(billing.priceLabel)}
            helperText={billing.priceHelp && t(billing.priceHelp)}
            disabled={!editable}
          />
          <MoneyField
            value={fromCents(item.depositAmount)}
            onChange={(event) => setItem({ ...item, depositAmount: toCents(event.target.value) })}
            label={t('rentalDepositAmount')}
            disabled={!editable}
          />
        </Box>
      </FieldGroup>

      <FieldGroup title={t('rentalAllowanceType')}>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          color="primary"
          disabled={!editable}
          value={item.allowanceType || 'unlimited'}
          onChange={(_, value) => value && setItem({ ...item, allowanceType: value })}
          aria-label={t('rentalAllowanceType')}
        >
          {Object.entries(allowanceTypes).map(([value, key]) => (
            <ToggleButton key={value} value={value}>
              {t(key)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {limited && (
          <Box sx={twoColumns}>
            <TextField
              type="number"
              value={distanceFromMeters(item.distanceAllowance || 0, distanceUnit) || ''}
              onChange={(event) =>
                setItem({
                  ...item,
                  distanceAllowance: distanceToMeters(Number(event.target.value), distanceUnit),
                })
              }
              label={t(
                item.allowanceType === 'daily' ? 'rentalAllowancePerDay' : 'rentalAllowance',
              )}
              disabled={!editable}
              slotProps={{
                htmlInput: { min: 0, inputMode: 'numeric' },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      {distanceUnitString(distanceUnit, t)}
                    </InputAdornment>
                  ),
                },
              }}
            />
            <MoneyField
              value={fromCents(item.extraDistancePrice)}
              onChange={(event) =>
                setItem({
                  ...item,
                  extraDistancePrice: Math.round(Number(event.target.value) * 10000) / 100,
                })
              }
              label={t('rentalExtraDistancePrice')}
              suffix={`/${distanceUnitString(distanceUnit, t)}`}
              disabled={!editable}
            />
          </Box>
        )}
      </FieldGroup>
    </Box>
  );
};

const actionKeys = {
  checkout: { label: 'rentalCheckout', confirm: 'rentalCheckoutConfirm' },
  return: { label: 'rentalReturn', confirm: 'rentalReturnConfirm' },
  cancel: { label: 'rentalCancel', confirm: 'rentalCancelConfirm' },
};

const RentalPage = () => {
  const finance = useCan('finance.view');
  const canEdit = useCan('rentals.edit');
  const { t, perPeriod, deposit, allowance } = useTermTexts();

  const [item, setItem] = useState();
  const [pendingAction, setPendingAction] = useState();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [summaryKey, setSummaryKey] = useState(0);

  // A new rental can come with its vehicle, from a free vehicle of the dashboard.
  const [searchParams] = useSearchParams();
  const presetDeviceId = Number(searchParams.get('deviceId')) || undefined;

  const defaultItem = useMemo(() => {
    const start = dayjs().add(1, 'hour').startOf('hour');
    return {
      deviceId: presetDeviceId,
      startTime: start.toISOString(),
      endTime: start.add(1, 'day').toISOString(),
      allowanceType: 'unlimited',
      distanceAllowance: 0,
      extraDistancePrice: 0,
      billingPeriod: 'daily',
      dailyPrice: 0,
      weeklyPrice: 0,
      monthlyPrice: 0,
      depositAmount: 0,
    };
  }, [presetDeviceId]);

  const validate = () =>
    item &&
    (!item.id || canEdit) &&
    isOpen(item) &&
    item.deviceId &&
    item.driverId &&
    item.startTime &&
    (isOpenEnded(item) || (item.endTime && dayjs(item.endTime).isAfter(dayjs(item.startTime))));

  const askAction = (action) => {
    setPendingAction(action);
    setDialogOpen(true);
  };

  const runAction = useCatch(async () => {
    setDialogOpen(false);
    const response = await fetchOrThrow(`api/rentals/${item.id}/${pendingAction}`, {
      method: 'POST',
    });
    setItem(await response.json());
    setSummaryKey((key) => key + 1);
  });

  let contractNote = t('rentalContractScheduled');
  if (!isOpen(item || {})) {
    contractNote = t('rentalClosed');
  } else if (item?.status === 'active') {
    contractNote = t('rentalContractActive');
  }

  return (
    <EditItemView
      endpoint="rentals"
      item={item}
      setItem={setItem}
      defaultItem={defaultItem}
      validate={validate}
      menu={<SettingsMenu />}
      breadcrumbs={['settingsTitle', 'rentalRental']}
      maxWidth="sm"
    >
      {item && !item.id && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
            <ContractFields item={item} setItem={setItem} />
          </Paper>
          <ContractTerms item={item} />
        </Box>
      )}
      {item?.id && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <RentalHeader item={item} reloadKey={summaryKey} onAction={askAction} />
          {finance && (
            <RentalStatementView
              rental={item}
              reloadKey={summaryKey}
              onChanged={() => setSummaryKey((key) => key + 1)}
            />
          )}
          <Accordion
            variant="outlined"
            disableGutters
            sx={{ '&::before': { display: 'none' }, borderRadius: 1 }}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
                  {t('rentalContract')}
                </Typography>
                <Typography variant="body2" color="textSecondary">
                  {[perPeriod(item), deposit(item), allowance(item)].join(' · ')}
                </Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 3, pb: 3 }}>
              <Typography variant="body2" color="textSecondary" sx={{ mt: -1 }}>
                {contractNote}
              </Typography>
              <ContractFields item={item} setItem={setItem} />
            </AccordionDetails>
          </Accordion>
        </Box>
      )}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{pendingAction && t(actionKeys[pendingAction].label)}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {pendingAction && t(actionKeys[pendingAction].confirm)}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>{t('rentalGoBack')}</Button>
          <Button
            variant="contained"
            color={pendingAction === 'cancel' ? 'error' : 'primary'}
            onClick={runAction}
          >
            {pendingAction && t(actionKeys[pendingAction].label)}
          </Button>
        </DialogActions>
      </Dialog>
    </EditItemView>
  );
};

export default RentalPage;
