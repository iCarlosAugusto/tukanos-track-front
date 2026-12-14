import { useCallback, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Link,
  Paper,
  Snackbar,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import SortIcon from '@mui/icons-material/Sort';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useCan } from '../common/util/employee';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { formatMoney } from '../common/util/money';
import { useAsyncTask } from '../reactHelper';
import {
  DataTable,
  MobileList,
  MobileRow,
  rentalPath,
  useMobile,
} from './components/DashboardParts';
import { monoFont } from './components/TodayParts';

const RENTAL_LIMIT = 200;

const digitsOnly = (value) => (value ? String(value).replace(/\D/g, '') : '');

const whatsappUrl = (phone, message) => {
  const digits = digitsOnly(phone);
  if (!digits) {
    return null;
  }
  const normalized = digits.length <= 11 && !digits.startsWith('55') ? `55${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
};

const classifyInstallment = (payment, now) => {
  if (!payment) {
    return { key: 'upcoming', color: 'default', sortOrder: 9999 };
  }
  if (payment.pendingCharge && payment.pendingCharge.status === 'pending') {
    return { key: 'sent', color: 'info', sortOrder: -1 };
  }
  if (payment.status === 'paid') {
    return { key: 'paid', color: 'success', sortOrder: 10000 };
  }
  const due = payment.nextDueTime ? dayjs(payment.nextDueTime) : null;
  if (payment.status === 'overdue' && due) {
    const days = Math.max(1, now.startOf('day').diff(due.startOf('day'), 'day'));
    return { key: 'overdue', days, color: 'error', sortOrder: -days };
  }
  if (payment.status === 'due' || (due && due.isSame(now, 'day'))) {
    return { key: 'today', color: 'warning', sortOrder: 0 };
  }
  if (due && due.isSame(now.add(1, 'day'), 'day')) {
    return { key: 'tomorrow', color: 'default', sortOrder: 1 };
  }
  const diff = due ? due.startOf('day').diff(now.startOf('day'), 'day') : 999;
  return { key: 'upcoming', color: 'default', sortOrder: diff };
};

const InstallmentsPage = () => {
  const t = useTranslation();
  const isMobile = useMobile();
  const financeView = useCan('finance.view');
  const financeCreate = useCan('finance.create');
  const devices = useSelector((state) => state.devices.items);

  const [rentals, setRentals] = useState([]);
  const [drivers, setDrivers] = useState({});
  const [payments, setPayments] = useState({});
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('due');

  const [activeDialog, setActiveDialog] = useState(null);
  const [chargeLoadingId, setChargeLoadingId] = useState(null);
  const [checkingCharge, setCheckingCharge] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      if (!financeView) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [rentalsRes, driversRes] = await Promise.all([
          fetchOrThrow(`api/rentals?limit=${RENTAL_LIMIT}`, { signal }),
          fetchOrThrow('api/drivers', { signal }),
        ]);
        const [rentalsData, driversData] = await Promise.all([
          rentalsRes.json(),
          driversRes.json(),
        ]);
        const visibleRentals = rentalsData.filter((item) => item.status !== 'cancelled');
        setRentals(visibleRentals);
        setDrivers(Object.fromEntries(driversData.map((driver) => [driver.id, driver])));

        if (visibleRentals.length > 0) {
          const ids = new URLSearchParams(visibleRentals.map((item) => ['id', item.id]));
          const paymentsRes = await fetchOrThrow(`api/rentals/payments?${ids.toString()}`, {
            signal,
          });
          const paymentsData = await paymentsRes.json();
          setPayments(
            Object.fromEntries(paymentsData.map((payment) => [payment.rentalId, payment])),
          );
        } else {
          setPayments({});
        }
      } finally {
        setLoading(false);
      }
    },
    [financeView, reloadKey],
  );

  const now = dayjs();

  const rows = useMemo(
    () =>
      rentals
        .map((rental) => {
          const payment = payments[rental.id];
          if (!payment) {
            return null;
          }
          const driver = drivers[rental.driverId];
          const device = devices[rental.deviceId];
          const state = classifyInstallment(payment, now);
          const isPaid = state.key === 'paid';
          const amount = isPaid
            ? payment.lastPaidAmount || 0
            : payment.nextDueAmount > 0
              ? payment.nextDueAmount
              : Math.max(0, payment.balance || 0);
          const dateValue = isPaid ? payment.lastPaidTime : payment.nextDueTime;
          return {
            rental,
            payment,
            driver,
            device,
            driverName: driver?.name || `#${rental.driverId}`,
            driverPhone: driver?.phone || '',
            vehicleName: device?.name || `#${rental.deviceId}`,
            dueDate: dateValue ? dayjs(dateValue).format('DD/MM') : '—',
            amount,
            state,
          };
        })
        .filter(Boolean)
        .filter((row) => row.amount > 0 || row.state.key === 'paid'),
    [rentals, payments, drivers, devices, now],
  );

  const summary = useMemo(() => {
    const open = rows.filter((r) => r.state.key !== 'paid');
    const overdue = rows.filter((r) => r.state.key === 'overdue');
    const today = rows.filter((r) => r.state.key === 'today');
    const sent = rows.filter((r) => r.state.key === 'sent');
    const sum = (list) => list.reduce((acc, item) => acc + item.amount, 0);
    return {
      openAmount: sum(open),
      openCount: open.length,
      overdueAmount: sum(overdue),
      overdueCount: overdue.length,
      todayAmount: sum(today),
      todayCount: today.length,
      sentCount: sent.length,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (filter === 'overdue' && row.state.key !== 'overdue') return false;
        if (filter === 'today' && row.state.key !== 'today') return false;
        if (filter === 'upcoming' && !['tomorrow', 'upcoming'].includes(row.state.key))
          return false;
        if (filter === 'sent' && row.state.key !== 'sent') return false;
        if (filter === 'paid' && row.state.key !== 'paid') return false;
        if (q) {
          const text = `${row.driverName} ${row.vehicleName}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'amount') {
          return b.amount - a.amount;
        }
        return a.state.sortOrder - b.state.sortOrder;
      });
  }, [rows, filter, search, sortBy]);

  const statusLabel = useCallback(
    (state) => {
      switch (state.key) {
        case 'overdue':
          return t('rentalInstallmentsOverdueDays').replace('{days}', state.days);
        case 'today':
          return t('rentalInstallmentsDueToday');
        case 'tomorrow':
          return t('rentalInstallmentsDueTomorrow');
        case 'upcoming':
          return t('rentalInstallmentsUpcoming');
        case 'sent':
          return t('rentalInstallmentsPixSent');
        case 'paid':
          return t('rentalInstallmentsPaid');
        default:
          return '';
      }
    },
    [t],
  );

  const handleOpenPix = async (row) => {
    setErrorMessage('');
    if (row.payment.pendingCharge && row.payment.pendingCharge.status === 'pending') {
      setActiveDialog({ row, charge: row.payment.pendingCharge });
      return;
    }
    setChargeLoadingId(row.rental.id);
    try {
      const response = await fetchOrThrow(`api/rentals/${row.rental.id}/pix`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          installment: row.payment.nextDueInstallment || 0,
        }),
      });
      const charge = await response.json();
      setActiveDialog({ row, charge });
      setReloadKey((k) => k + 1);
    } catch (error) {
      setErrorMessage(error.message || t('rentalInstallmentsPixError'));
    } finally {
      setChargeLoadingId(null);
    }
  };

  const handleCheckCharge = async () => {
    if (!activeDialog?.charge) return;
    setCheckingCharge(true);
    try {
      const response = await fetchOrThrow(`api/rentals/charges/${activeDialog.charge.id}`);
      const updated = await response.json();
      setActiveDialog((prev) => (prev ? { ...prev, charge: updated } : null));
      if (updated.status === 'paid') {
        const { row } = activeDialog;
        setActiveDialog(null);
        setReloadKey((k) => k + 1);
        setToastMessage(
          t('rentalInstallmentsPaidToast')
            .replace('{name}', row.driverName)
            .replace('{amount}', formatMoney(updated.amount)),
        );
      } else {
        setToastMessage(t('rentalInstallmentsStillPending'));
      }
    } catch (error) {
      setErrorMessage(error.message || t('rentalInstallmentsPixError'));
    } finally {
      setCheckingCharge(false);
    }
  };

  const handleCopyPix = async (code) => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    setToastMessage(t('rentalInstallmentsPixCopied'));
  };

  const buildWhatsappMessage = (row, charge) =>
    t('rentalInstallmentsWhatsappTemplate')
      .replace('{name}', row.driverName.split(' ')[0])
      .replace('{vehicle}', row.vehicleName)
      .replace('{due}', row.dueDate)
      .replace('{amount}', formatMoney(charge?.amount || row.amount))
      .replace('{code}', charge?.paymentCode || '');

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['rentalInstallments']}>
      <Box sx={{ width: '100%', maxWidth: 1360, mx: 'auto', px: { xs: 1.5, sm: 3 }, py: 3 }}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 2,
            mb: 3,
          }}
        >
          <Box>
            <Typography
              sx={{
                fontFamily: monoFont,
                fontSize: 12,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: 'primary.main',
              }}
            >
              {`— ${t('rentalInstallmentsEyebrow')}`}
            </Typography>
            <Typography variant="h4" component="h1" sx={{ textTransform: 'uppercase', mt: 0.5 }}>
              {t('rentalInstallments')}
            </Typography>
            <Typography variant="body2" color="textSecondary" sx={{ mt: 0.5 }}>
              {t('rentalInstallmentsSubtitle')}
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={loading}
          >
            {t('sharedRefresh')}
          </Button>
        </Box>

        {!financeView && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {t('rentalInstallmentsNoPermission')}
          </Alert>
        )}

        {errorMessage && (
          <Alert
            severity="error"
            sx={{ mb: 2 }}
            onClose={() => setErrorMessage('')}
            action={
              <Button color="inherit" size="small" component={RouterLink} to="/settings/payment">
                {t('paymentAccount')}
              </Button>
            }
          >
            {errorMessage}
          </Alert>
        )}

        {financeView && (
          <>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
                gap: 1.5,
                mb: 3,
              }}
            >
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 11,
                    color: 'text.secondary',
                    textTransform: 'uppercase',
                  }}
                >
                  {t('rentalInstallmentsKpiOpen')}
                </Typography>
                <Typography sx={{ fontFamily: monoFont, fontSize: 22, fontWeight: 600, mt: 0.5 }}>
                  {formatMoney(summary.openAmount)}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {t('rentalTodayDueCount').replace('{count}', summary.openCount)}
                </Typography>
              </Paper>

              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 11,
                    color: 'text.secondary',
                    textTransform: 'uppercase',
                  }}
                >
                  {t('rentalTodayOverdue')}
                </Typography>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 22,
                    fontWeight: 600,
                    color: 'error.main',
                    mt: 0.5,
                  }}
                >
                  {formatMoney(summary.overdueAmount)}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {t('rentalTodayDueCount').replace('{count}', summary.overdueCount)}
                </Typography>
              </Paper>

              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 11,
                    color: 'text.secondary',
                    textTransform: 'uppercase',
                  }}
                >
                  {t('rentalTodayDueToday')}
                </Typography>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 22,
                    fontWeight: 600,
                    color: 'warning.main',
                    mt: 0.5,
                  }}
                >
                  {formatMoney(summary.todayAmount)}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {t('rentalTodayDueCount').replace('{count}', summary.todayCount)}
                </Typography>
              </Paper>

              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 11,
                    color: 'text.secondary',
                    textTransform: 'uppercase',
                  }}
                >
                  {t('rentalInstallmentsPixSent')}
                </Typography>
                <Typography
                  sx={{
                    fontFamily: monoFont,
                    fontSize: 22,
                    fontWeight: 600,
                    color: 'info.main',
                    mt: 0.5,
                  }}
                >
                  {summary.sentCount}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {t('rentalInstallmentsAwaitingPayment')}
                </Typography>
              </Paper>
            </Box>

            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
                mb: 2,
              }}
            >
              <ToggleButtonGroup
                size="small"
                exclusive
                value={filter}
                onChange={(_, value) => value && setFilter(value)}
                sx={{ flexWrap: 'wrap' }}
              >
                <ToggleButton value="all">{t('rentalCashierFilterAll')}</ToggleButton>
                <ToggleButton value="overdue">{t('rentalInstallmentsFilterOverdue')}</ToggleButton>
                <ToggleButton value="today">{t('rentalInstallmentsDueToday')}</ToggleButton>
                <ToggleButton value="upcoming">{t('rentalInstallmentsUpcoming')}</ToggleButton>
                <ToggleButton value="sent">{t('rentalInstallmentsPixSent')}</ToggleButton>
                <ToggleButton value="paid">{t('rentalInstallmentsFilterPaid')}</ToggleButton>
              </ToggleButtonGroup>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <TextField
                  size="small"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('rentalInstallmentsSearch')}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<SortIcon />}
                  onClick={() => setSortBy((prev) => (prev === 'due' ? 'amount' : 'due'))}
                >
                  {sortBy === 'due'
                    ? t('rentalInstallmentsSortDue')
                    : t('rentalInstallmentsSortAmount')}
                </Button>
              </Box>
            </Box>

            {filteredRows.length === 0 ? (
              <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
                <Typography color="textSecondary">
                  {loading ? t('sharedLoading') : t('rentalInstallmentsEmpty')}
                </Typography>
              </Paper>
            ) : isMobile ? (
              <MobileList>
                {filteredRows.map((row) => (
                  <MobileRow
                    key={row.rental.id}
                    primary={row.driverName}
                    secondary={`${row.vehicleName} · ${row.dueDate}`}
                    trailing={
                      <Box sx={{ textAlign: 'right' }}>
                        <Typography sx={{ fontFamily: monoFont, fontWeight: 600 }}>
                          {formatMoney(row.amount)}
                        </Typography>
                        <Chip
                          size="small"
                          color={row.state.color}
                          label={statusLabel(row.state)}
                          sx={{ mt: 0.5 }}
                        />
                      </Box>
                    }
                    action={
                      financeCreate && row.state.key !== 'paid' ? (
                        <Button
                          size="small"
                          variant={row.state.key === 'sent' ? 'outlined' : 'contained'}
                          onClick={() => handleOpenPix(row)}
                          disabled={chargeLoadingId === row.rental.id}
                        >
                          {row.state.key === 'sent'
                            ? t('rentalInstallmentsViewPix')
                            : t('rentalInstallmentsChargePix')}
                        </Button>
                      ) : null
                    }
                  />
                ))}
              </MobileList>
            ) : (
              <Paper variant="outlined">
                <DataTable last>
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('rentalDriver')}</TableCell>
                      <TableCell>{t('sharedDevice')}</TableCell>
                      <TableCell>{t('rentalInstallmentsDueDate')}</TableCell>
                      <TableCell>{t('rentalAmount')}</TableCell>
                      <TableCell>{t('sharedStatus')}</TableCell>
                      <TableCell align="right">{t('sharedAction')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredRows.map((row) => (
                      <TableRow key={row.rental.id} hover>
                        <TableCell>
                          <Link
                            component={RouterLink}
                            to={rentalPath(row.rental.id)}
                            underline="hover"
                          >
                            {row.driverName}
                          </Link>
                          {row.driverPhone && (
                            <Typography variant="caption" color="textSecondary" display="block">
                              {row.driverPhone}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>{row.vehicleName}</TableCell>
                        <TableCell sx={{ fontFamily: monoFont }}>{row.dueDate}</TableCell>
                        <TableCell sx={{ fontFamily: monoFont, fontWeight: 600 }}>
                          {formatMoney(row.amount)}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            color={row.state.color}
                            label={statusLabel(row.state)}
                          />
                        </TableCell>
                        <TableCell align="right">
                          {row.state.key === 'paid' ? (
                            <Typography
                              variant="caption"
                              color="textSecondary"
                              sx={{ fontFamily: monoFont }}
                            >
                              {t('rentalInstallmentsAutoSettled')}
                            </Typography>
                          ) : financeCreate ? (
                            <Button
                              size="small"
                              variant={row.state.key === 'sent' ? 'outlined' : 'contained'}
                              startIcon={<WhatsAppIcon />}
                              onClick={() => handleOpenPix(row)}
                              disabled={chargeLoadingId === row.rental.id}
                            >
                              {row.state.key === 'sent'
                                ? t('rentalInstallmentsViewPix')
                                : t('rentalInstallmentsChargePix')}
                            </Button>
                          ) : (
                            <Link component={RouterLink} to={rentalPath(row.rental.id)}>
                              {t('rentalInstallmentsOpenRental')}
                            </Link>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </DataTable>
              </Paper>
            )}
          </>
        )}
      </Box>

      <Dialog
        open={Boolean(activeDialog)}
        onClose={() => setActiveDialog(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{t('rentalInstallmentsPixDialogTitle')}</DialogTitle>
        {activeDialog && (
          <DialogContent dividers>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 1.5 }}>
              {`${activeDialog.row.driverName} · ${activeDialog.row.vehicleName} · ${formatMoney(activeDialog.charge?.amount || activeDialog.row.amount)}`}
            </Typography>
            <Paper variant="outlined" sx={{ p: 1.5, mb: 2, whiteSpace: 'pre-line', fontSize: 13 }}>
              {buildWhatsappMessage(activeDialog.row, activeDialog.charge)}
            </Paper>
            <Typography variant="caption" color="textSecondary" sx={{ fontFamily: monoFont }}>
              {t('rentalInstallmentsPixCodeLabel')}
            </Typography>
            <Paper
              variant="outlined"
              sx={{
                p: 1.5,
                mt: 0.5,
                fontFamily: monoFont,
                fontSize: 11,
                wordBreak: 'break-all',
              }}
            >
              {activeDialog.charge?.paymentCode || '—'}
            </Paper>
          </DialogContent>
        )}
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1, px: 3, py: 2 }}>
          <Button
            startIcon={<ContentCopyIcon />}
            onClick={() => handleCopyPix(activeDialog?.charge?.paymentCode)}
            disabled={!activeDialog?.charge?.paymentCode}
          >
            {t('rentalInstallmentsCopyPix')}
          </Button>
          <Button
            startIcon={<RefreshIcon />}
            onClick={handleCheckCharge}
            disabled={checkingCharge || !activeDialog?.charge?.id}
          >
            {t('rentalInstallmentsCheckPayment')}
          </Button>
          {activeDialog && (
            <Button
              variant="contained"
              startIcon={<WhatsAppIcon />}
              component="a"
              href={
                whatsappUrl(
                  activeDialog.row.driverPhone,
                  buildWhatsappMessage(activeDialog.row, activeDialog.charge),
                ) || undefined
              }
              target="_blank"
              rel="noopener noreferrer"
              disabled={!activeDialog.row.driverPhone}
            >
              {t('rentalInstallmentsSendWhatsapp')}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toastMessage)}
        autoHideDuration={5000}
        onClose={() => setToastMessage('')}
        message={toastMessage}
      />
    </PageLayout>
  );
};

export default InstallmentsPage;
