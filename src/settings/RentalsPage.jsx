import { useCallback, useReducer, useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Box,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Tab,
  Tabs,
  Table,
  TableRow,
  TableCell,
  TableHead,
  TableBody,
  Tooltip,
} from '@mui/material';
import { useAsyncTask, useScrollToLoad, pageSize } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import AddFab from './components/AddFab';
import CollectionActions from './components/CollectionActions';
import TableShimmer from '../common/components/TableShimmer';
import useSettingsStyles from './common/useSettingsStyles';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { formatTime } from '../common/util/formatter';
import { formatMoney } from '../common/util/money';
import RentalDashboardView from './components/RentalDashboardView';

export const rentalStatuses = ['scheduled', 'active', 'finished', 'cancelled'];

const statusColors = {
  scheduled: 'info',
  active: 'success',
  finished: 'default',
  cancelled: 'default',
};

export const statusKey = (status) =>
  `rentalStatus${status.charAt(0).toUpperCase()}${status.slice(1)}`;

export const isOverdue = (rental) =>
  rental.status === 'active' && Boolean(rental.endTime) && dayjs(rental.endTime).isBefore(dayjs());

const paymentColors = { overdue: 'error', due: 'warning', current: 'info', paid: 'success' };
const paymentKeys = {
  overdue: 'rentalPaymentOverdue',
  due: 'rentalPaymentDue',
  current: 'rentalPaymentCurrent',
  paid: 'rentalPaymentPaid',
};

// Nothing to show for a cancelled rental with no money left to settle. The next installment, when
// there is one, is in the tooltip.
export const RentalPaymentChip = ({ rental, payment }) => {
  const t = useTranslation();
  if (!payment || (rental.status === 'cancelled' && payment.balance === 0)) {
    return null;
  }
  const chip = (
    <Chip
      size="small"
      variant="outlined"
      color={paymentColors[payment.status]}
      label={t(paymentKeys[payment.status])}
    />
  );
  if (!payment.nextDueTime) {
    return chip;
  }
  const title = `${t('rentalNextDue')}: ${formatTime(payment.nextDueTime, 'date')} · ${formatMoney(payment.nextDueAmount)}`;
  return (
    <Tooltip title={title}>
      <span>{chip}</span>
    </Tooltip>
  );
};

export const RentalStatusChip = ({ rental }) => {
  const t = useTranslation();
  if (isOverdue(rental)) {
    return <Chip size="small" color="error" label={t('rentalOverdue')} />;
  }
  return (
    <Chip
      size="small"
      color={statusColors[rental.status] || 'default'}
      label={t(statusKey(rental.status))}
    />
  );
};

const RentalList = ({ devices }) => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const [reloadKey, reload] = useReducer((k) => k + 1, 0);
  const [items, setItems] = useState([]);
  const [drivers, setDrivers] = useState({});
  const [payments, setPayments] = useState({});
  const [status, setStatus] = useState('');
  const [hasMore, setHasMore] = useState(true);

  useAsyncTask(async ({ signal }) => {
    const response = await fetchOrThrow('api/drivers', { signal });
    const data = await response.json();
    setDrivers(Object.fromEntries(data.map((driver) => [driver.id, driver])));
  }, []);

  const loadItems = useCallback(
    async (offset, signal) => {
      const query = new URLSearchParams({ limit: pageSize, offset });
      if (status) {
        query.append('status', status);
      }
      const response = await fetchOrThrow(`api/rentals?${query.toString()}`, { signal });
      const data = await response.json();
      setItems((previous) => (offset ? [...previous, ...data] : data));
      setHasMore(data.length >= pageSize);
      if (data.length > 0) {
        const ids = new URLSearchParams(data.map((item) => ['id', item.id]));
        const paymentsResponse = await fetchOrThrow(`api/rentals/payments?${ids.toString()}`, {
          signal,
        });
        const loaded = await paymentsResponse.json();
        setPayments((previous) => ({
          ...(offset ? previous : {}),
          ...Object.fromEntries(loaded.map((payment) => [payment.rentalId, payment])),
        }));
      }
    },
    [status],
  );

  const sentinelRef = useScrollToLoad(() => loadItems(items.length));

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      setItems([]);
      await loadItems(0, signal);
    },
    [reloadKey, loadItems],
  );

  return (
    <>
      <Box sx={{ p: 2 }}>
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel>{t('rentalStatus')}</InputLabel>
          <Select
            label={t('rentalStatus')}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <MenuItem value="">&nbsp;</MenuItem>
            {rentalStatuses.map((value) => (
              <MenuItem key={value} value={value}>
                {t(statusKey(value))}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>
      <Table className={classes.table}>
        <TableHead>
          <TableRow>
            <TableCell>{t('rentalVehicle')}</TableCell>
            <TableCell>{t('rentalRenter')}</TableCell>
            <TableCell>{t('rentalStart')}</TableCell>
            <TableCell>{t('rentalEnd')}</TableCell>
            <TableCell>{t('rentalStatus')}</TableCell>
            <TableCell>{t('rentalPayment')}</TableCell>
            <TableCell className={classes.columnAction} />
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>{devices[item.deviceId]?.name || item.deviceId}</TableCell>
              <TableCell>{drivers[item.driverId]?.name || item.driverId}</TableCell>
              <TableCell>{formatTime(item.startTime, 'minutes')}</TableCell>
              <TableCell>
                {item.endTime ? formatTime(item.endTime, 'minutes') : t('rentalEndOpen')}
              </TableCell>
              <TableCell>
                <RentalStatusChip rental={item} />
              </TableCell>
              <TableCell>
                <RentalPaymentChip rental={item} payment={payments[item.id]} />
              </TableCell>
              <TableCell className={classes.columnAction} padding="none">
                <CollectionActions
                  itemId={item.id}
                  editPath="/settings/rental"
                  endpoint="rentals"
                  onReload={reload}
                />
              </TableCell>
            </TableRow>
          ))}
          {hasMore && (
            <TableShimmer ref={items.length > 0 ? sentinelRef : null} columns={7} endAction />
          )}
        </TableBody>
      </Table>
    </>
  );
};

// The dashboard by default; the tab is kept in the address so that going back from a rental
// returns to the same tab.
const RentalsPage = () => {
  const t = useTranslation();
  const devices = useSelector((state) => state.devices.items);
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'list' ? 'list' : 'dashboard';

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'rentalTitle']}>
      <Tabs
        value={tab}
        onChange={(_, value) =>
          setSearchParams(value === 'list' ? { tab: value } : {}, { replace: true })
        }
        sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="dashboard" label={t('rentalDashboard')} />
        <Tab value="list" label={t('rentalList')} />
      </Tabs>
      {tab === 'dashboard' ? (
        <RentalDashboardView devices={devices} />
      ) : (
        <RentalList devices={devices} />
      )}
      <AddFab editPath="/settings/rental" />
    </PageLayout>
  );
};

export default RentalsPage;
