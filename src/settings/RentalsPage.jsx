import { useCan } from '../common/util/employee';
import { useCallback, useReducer, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Box,
  Chip,
  LinearProgress,
  List,
  ListItemButton,
  Tab,
  Tabs,
  Table,
  TableRow,
  TableCell,
  TableHead,
  TableBody,
  Tooltip,
  Typography,
} from '@mui/material';
import { useAsyncTask, useScrollToLoad, pageSize } from '../reactHelper';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import AddFab from './components/AddFab';
import CollectionActions from './components/CollectionActions';
import TableShimmer from '../common/components/TableShimmer';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { formatTime } from '../common/util/formatter';
import { formatMoney } from '../common/util/money';
import RentalDashboardView from './components/RentalDashboardView';
import { rentalPath, useMobile } from './components/DashboardParts';
import { fill, tabular } from './components/RentalStatementView';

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

// What the renter owes or has as credit, under the payment state.
const BalanceText = ({ payment }) => {
  const t = useTranslation();
  if (!payment || payment.balance === 0) {
    return null;
  }
  const owes = payment.balance > 0;
  return (
    <Typography
      variant="caption"
      component="p"
      sx={{ color: owes ? 'text.primary' : 'info.main', mt: 0.5, ...tabular }}
    >
      {fill(t(owes ? 'rentalCashierOwes' : 'rentalCashierCredit'), {
        amount: formatMoney(Math.abs(payment.balance)),
      })}
    </Typography>
  );
};

const periodText = (item, t) =>
  item.endTime
    ? fill(t('rentalListUntil'), { date: formatTime(item.endTime, 'minutes') })
    : t('rentalOpenEnded');

const RentalList = ({ devices }) => {
  const t = useTranslation();
  const finance = useCan('finance.view');
  const navigate = useNavigate();
  const mobile = useMobile();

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
      if (finance && data.length > 0) {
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
    [status, finance],
  );

  const sentinelRef = useScrollToLoad(() => loadItems(items.length));

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      setItems([]);
      setHasMore(true);
      await loadItems(0, signal);
    },
    [reloadKey, loadItems],
  );

  const vehicleName = (item) => devices[item.deviceId]?.name || `#${item.deviceId}`;
  const renterName = (item) => drivers[item.driverId]?.name || `#${item.driverId}`;
  const open = (item) => navigate(rentalPath(item.id));
  const empty = !hasMore && items.length === 0;
  const emptyText = t(status ? 'rentalListEmptyFilter' : 'rentalListEmpty');

  return (
    <Box sx={{ width: '100%', maxWidth: 1360, mx: 'auto', pb: 10 }}>
      <Box
        role="group"
        aria-label={t('rentalStatus')}
        sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, px: 2, pt: 2, pb: 1.5 }}
      >
        {['', ...rentalStatuses].map((value) => {
          const selected = status === value;
          return (
            <Chip
              key={value || 'all'}
              label={value ? t(statusKey(value)) : t('rentalFilterAll')}
              color={selected ? 'primary' : 'default'}
              variant={selected ? 'filled' : 'outlined'}
              onClick={() => setStatus(value)}
              aria-pressed={selected}
            />
          );
        })}
      </Box>
      {mobile ? (
        <List disablePadding sx={{ borderTop: 1, borderColor: 'divider' }}>
          {items.map((item) => (
            <ListItemButton
              key={item.id}
              component={RouterLink}
              to={rentalPath(item.id)}
              divider
              sx={{ px: 2, py: 1.25, gap: 2, alignItems: 'flex-start' }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                  {renterName(item)}
                </Typography>
                <Typography variant="caption" color="textSecondary" component="p" noWrap>
                  {vehicleName(item)}
                </Typography>
                <Typography variant="caption" color="textSecondary" component="p" noWrap>
                  {`${formatTime(item.startTime, 'minutes')} · ${periodText(item, t)}`}
                </Typography>
              </Box>
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                  gap: 0.5,
                  flexShrink: 0,
                }}
              >
                <RentalStatusChip rental={item} />
                {finance && <RentalPaymentChip rental={item} payment={payments[item.id]} />}
                {finance && <BalanceText payment={payments[item.id]} />}
              </Box>
            </ListItemButton>
          ))}
          {empty && (
            <Typography variant="body2" color="textSecondary" sx={{ px: 2, py: 2 }}>
              {emptyText}
            </Typography>
          )}
          {hasMore && (
            <Box ref={items.length > 0 ? sentinelRef : null} sx={{ px: 2, py: 2 }}>
              <LinearProgress />
            </Box>
          )}
        </List>
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>{t('rentalRenter')}</TableCell>
              <TableCell>{t('rentalVehicle')}</TableCell>
              <TableCell>{t('rentalListPeriod')}</TableCell>
              <TableCell>{t('rentalStatus')}</TableCell>
              {finance && <TableCell>{t('rentalPayment')}</TableCell>}
              <TableCell sx={{ width: '1%' }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((item) => (
              <TableRow
                key={item.id}
                hover
                tabIndex={0}
                onClick={() => open(item)}
                onKeyDown={(event) => event.key === 'Enter' && open(item)}
                sx={{
                  cursor: 'pointer',
                  '&:focus-visible': {
                    outline: 2,
                    outlineColor: 'primary.main',
                    outlineOffset: -2,
                  },
                }}
              >
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {renterName(item)}
                  </Typography>
                </TableCell>
                <TableCell>{vehicleName(item)}</TableCell>
                <TableCell>
                  <Typography variant="body2" sx={tabular}>
                    {formatTime(item.startTime, 'minutes')}
                  </Typography>
                  <Typography variant="caption" color="textSecondary" sx={tabular}>
                    {periodText(item, t)}
                  </Typography>
                </TableCell>
                <TableCell>
                  <RentalStatusChip rental={item} />
                </TableCell>
                {finance && (
                  <TableCell>
                    <RentalPaymentChip rental={item} payment={payments[item.id]} />
                    <BalanceText payment={payments[item.id]} />
                  </TableCell>
                )}
                {/* The menu and its dialogs must not open the rental too. */}
                <TableCell padding="none" onClick={(event) => event.stopPropagation()}>
                  <CollectionActions
                    itemId={item.id}
                    editPath="/settings/rental"
                    endpoint="rentals"
                    onReload={reload}
                  />
                </TableCell>
              </TableRow>
            ))}
            {empty && (
              <TableRow>
                <TableCell colSpan={6}>
                  <Typography variant="body2" color="textSecondary" sx={{ py: 1 }}>
                    {emptyText}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {hasMore && (
              <TableShimmer ref={items.length > 0 ? sentinelRef : null} columns={6} endAction />
            )}
          </TableBody>
        </Table>
      )}
    </Box>
  );
};

// The dashboard by default; the tab is kept in the address so that going back from a rental
// returns to the same tab.
const RentalsPage = () => {
  const create = useCan('rentals.create');
  const t = useTranslation();
  const devices = useSelector((state) => state.devices.items);
  const [searchParams, setSearchParams] = useSearchParams();
  const finance = useCan('finance.view');
  const tab = !finance || searchParams.get('tab') === 'list' ? 'list' : 'dashboard';

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'rentalTitle']}>
      <Tabs
        value={tab}
        onChange={(_, value) =>
          setSearchParams(value === 'list' ? { tab: value } : {}, { replace: true })
        }
        sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {finance && <Tab value="dashboard" label={t('rentalDashboard')} />}
        <Tab value="list" label={t('rentalList')} />
      </Tabs>
      {tab === 'dashboard' ? (
        <RentalDashboardView devices={devices} />
      ) : (
        <RentalList devices={devices} />
      )}
      {create && <AddFab editPath="/settings/rental" />}
    </PageLayout>
  );
};

export default RentalsPage;
