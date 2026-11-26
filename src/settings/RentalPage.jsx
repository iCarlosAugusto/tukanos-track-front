import { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import EditItemView from './components/EditItemView';
import EditAttributesAccordion from './components/EditAttributesAccordion';
import SettingsMenu from './components/SettingsMenu';
import SelectField from '../common/components/SelectField';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useAttributePreference } from '../common/util/preferences';
import { distanceFromMeters, distanceToMeters, distanceUnitString } from '../common/util/converter';
import { formatTime } from '../common/util/formatter';
import { formatMoney, fromCents, toCents } from '../common/util/money';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useAsyncTask, useCatch } from '../reactHelper';
import useSettingsStyles from './common/useSettingsStyles';
import { RentalStatusChip } from './RentalsPage';
import RentalStatementView from './components/RentalStatementView';

const allowanceTypes = {
  unlimited: 'rentalAllowanceUnlimited',
  daily: 'rentalAllowanceDaily',
  total: 'rentalAllowanceTotal',
};

const billingPeriods = {
  daily: 'rentalBillingDaily',
  monthly: 'rentalBillingMonthly',
};

const toInput = (value) => (value ? dayjs(value).locale('en').format('YYYY-MM-DDTHH:mm') : '');
const fromInput = (value) => (value ? dayjs(value).toISOString() : null);

const isOpen = (item) => !item.id || item.status === 'scheduled' || item.status === 'active';

const RentalSummaryTable = ({ rental, reloadKey }) => {
  const t = useTranslation();
  const distanceUnit = useAttributePreference('distanceUnit');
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

  const distance = (value) =>
    `${distanceFromMeters(value, distanceUnit)} ${distanceUnitString(distanceUnit, t)}`;

  let distanceText;
  if (summary.startPending) {
    distanceText = summary.status === 'active' ? t('rentalStartPending') : t('rentalNoPositions');
  } else if (summary.live) {
    distanceText = `${distance(summary.distance)} (${t('rentalLive')})`;
  } else {
    distanceText = distance(summary.distance);
  }

  const rows = [
    [t('rentalDays'), summary.days],
    [t('rentalDistance'), distanceText],
    [
      t('rentalAllowance'),
      summary.unlimited ? t('rentalAllowanceUnlimited') : distance(summary.allowance),
    ],
  ];
  if (!summary.unlimited) {
    rows.push([t('rentalExtraDistance'), distance(summary.extraDistance)]);
    rows.push([t('rentalExtraCost'), formatMoney(summary.extraCost)]);
  }

  return (
    <Table size="small">
      <TableBody>
        {rows.map(([label, value]) => (
          <TableRow key={label}>
            <TableCell>{label}</TableCell>
            <TableCell align="right">{value}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

const RentalPage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();
  const distanceUnit = useAttributePreference('distanceUnit');

  const [item, setItem] = useState();
  const [pendingAction, setPendingAction] = useState();
  const [summaryKey, setSummaryKey] = useState(0);

  const defaultItem = useMemo(() => {
    const start = dayjs().add(1, 'hour').startOf('hour');
    return {
      startTime: start.toISOString(),
      endTime: start.add(1, 'day').toISOString(),
      allowanceType: 'unlimited',
      distanceAllowance: 0,
      extraDistancePrice: 0,
      billingPeriod: 'daily',
      dailyPrice: 0,
      monthlyPrice: 0,
      depositAmount: 0,
    };
  }, []);

  const validate = () =>
    item &&
    isOpen(item) &&
    item.deviceId &&
    item.driverId &&
    item.startTime &&
    item.endTime &&
    dayjs(item.endTime).isAfter(dayjs(item.startTime));

  const runAction = useCatch(async () => {
    const action = pendingAction;
    setPendingAction(null);
    const response = await fetchOrThrow(`api/rentals/${item.id}/${action}`, { method: 'POST' });
    setItem(await response.json());
    setSummaryKey((key) => key + 1);
  });

  const confirmKeys = {
    checkout: 'rentalCheckoutConfirm',
    return: 'rentalReturnConfirm',
    cancel: 'rentalCancelConfirm',
  };

  const routeLink = item?.checkoutTime
    ? `/replay?${new URLSearchParams({
        deviceId: item.deviceId,
        from: item.checkoutTime,
        to: item.returnTime || dayjs().toISOString(),
      }).toString()}`
    : null;

  return (
    <EditItemView
      endpoint="rentals"
      item={item}
      setItem={setItem}
      defaultItem={defaultItem}
      validate={validate}
      menu={<SettingsMenu />}
      breadcrumbs={['settingsTitle', 'rentalRental']}
    >
      {item && (
        <>
          {item.id && (
            <Accordion defaultExpanded>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle1">{t('rentalSummary')}</Typography>
              </AccordionSummary>
              <AccordionDetails className={classes.details}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="body2">{t('rentalStatus')}:</Typography>
                  <RentalStatusChip rental={item} />
                </Box>
                {item.checkoutTime && (
                  <Typography variant="body2">
                    {`${t('rentalCheckoutTime')}: ${formatTime(item.checkoutTime, 'minutes')}`}
                  </Typography>
                )}
                {item.returnTime && (
                  <Typography variant="body2">
                    {`${t('rentalReturnTime')}: ${formatTime(item.returnTime, 'minutes')}`}
                  </Typography>
                )}
                <RentalSummaryTable rental={item} reloadKey={summaryKey} />
                {!isOpen(item) && <Alert severity="info">{t('rentalClosed')}</Alert>}
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {item.status === 'scheduled' && (
                    <>
                      <Button variant="contained" onClick={() => setPendingAction('checkout')}>
                        {t('rentalCheckout')}
                      </Button>
                      <Button color="error" onClick={() => setPendingAction('cancel')}>
                        {t('rentalCancel')}
                      </Button>
                    </>
                  )}
                  {item.status === 'active' && (
                    <Button variant="contained" onClick={() => setPendingAction('return')}>
                      {t('rentalReturn')}
                    </Button>
                  )}
                  {routeLink && (
                    <Button component={RouterLink} to={routeLink}>
                      {t('rentalShowRoute')}
                    </Button>
                  )}
                </Box>
              </AccordionDetails>
            </Accordion>
          )}
          {item.id && (
            <RentalStatementView
              rental={item}
              reloadKey={summaryKey}
              onChanged={() => setSummaryKey((key) => key + 1)}
            />
          )}
          <Accordion defaultExpanded={!item.id}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('sharedRequired')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <SelectField
                value={item.deviceId}
                onChange={(event) => setItem({ ...item, deviceId: Number(event.target.value) })}
                endpoint="api/devices"
                label={t('rentalVehicle')}
              />
              <SelectField
                value={item.driverId}
                onChange={(event) => setItem({ ...item, driverId: Number(event.target.value) })}
                endpoint="api/drivers"
                label={t('rentalRenter')}
              />
              <TextField
                type="datetime-local"
                value={toInput(item.startTime)}
                onChange={(event) => setItem({ ...item, startTime: fromInput(event.target.value) })}
                label={t('rentalStart')}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <TextField
                type="datetime-local"
                value={toInput(item.endTime)}
                onChange={(event) => setItem({ ...item, endTime: fromInput(event.target.value) })}
                label={t('rentalEnd')}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </AccordionDetails>
          </Accordion>
          <Accordion defaultExpanded={!item.id}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('rentalValues')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <FormControl>
                <InputLabel>{t('rentalBillingPeriod')}</InputLabel>
                <Select
                  label={t('rentalBillingPeriod')}
                  value={item.billingPeriod || 'daily'}
                  onChange={(event) => setItem({ ...item, billingPeriod: event.target.value })}
                >
                  {Object.entries(billingPeriods).map(([value, key]) => (
                    <MenuItem key={value} value={value}>
                      {t(key)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {item.billingPeriod === 'monthly' ? (
                <TextField
                  type="number"
                  value={fromCents(item.monthlyPrice)}
                  onChange={(event) =>
                    setItem({ ...item, monthlyPrice: toCents(event.target.value) })
                  }
                  label={t('rentalMonthlyPrice')}
                  helperText={t('rentalMonthlyPriceHelp')}
                  slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                />
              ) : (
                <TextField
                  type="number"
                  value={fromCents(item.dailyPrice)}
                  onChange={(event) =>
                    setItem({ ...item, dailyPrice: toCents(event.target.value) })
                  }
                  label={t('rentalDailyPrice')}
                  slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                />
              )}
              <TextField
                type="number"
                value={fromCents(item.depositAmount)}
                onChange={(event) =>
                  setItem({ ...item, depositAmount: toCents(event.target.value) })
                }
                label={t('rentalDepositAmount')}
                slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
              />
              <FormControl>
                <InputLabel>{t('rentalAllowanceType')}</InputLabel>
                <Select
                  label={t('rentalAllowanceType')}
                  value={item.allowanceType || 'unlimited'}
                  onChange={(event) => setItem({ ...item, allowanceType: event.target.value })}
                >
                  {Object.entries(allowanceTypes).map(([value, key]) => (
                    <MenuItem key={value} value={value}>
                      {t(key)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {item.allowanceType && item.allowanceType !== 'unlimited' && (
                <>
                  <TextField
                    type="number"
                    value={distanceFromMeters(item.distanceAllowance || 0, distanceUnit)}
                    onChange={(event) =>
                      setItem({
                        ...item,
                        distanceAllowance: distanceToMeters(
                          Number(event.target.value),
                          distanceUnit,
                        ),
                      })
                    }
                    label={`${t('rentalAllowance')} (${distanceUnitString(distanceUnit, t)})`}
                  />
                  <TextField
                    type="number"
                    value={fromCents(item.extraDistancePrice)}
                    onChange={(event) =>
                      setItem({
                        ...item,
                        extraDistancePrice: Math.round(Number(event.target.value) * 10000) / 100,
                      })
                    }
                    label={t('rentalExtraDistancePrice')}
                    slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                  />
                </>
              )}
            </AccordionDetails>
          </Accordion>
          <EditAttributesAccordion
            attributes={item.attributes}
            setAttributes={(attributes) => setItem({ ...item, attributes })}
            definitions={{}}
          />
          <Dialog open={Boolean(pendingAction)} onClose={() => setPendingAction(null)}>
            <DialogContent>
              <DialogContentText>
                {pendingAction && t(confirmKeys[pendingAction])}
              </DialogContentText>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setPendingAction(null)}>{t('sharedCancel')}</Button>
              <Button variant="contained" onClick={runAction}>
                {t('sharedAccept')}
              </Button>
            </DialogActions>
          </Dialog>
        </>
      )}
    </EditItemView>
  );
};

export default RentalPage;
