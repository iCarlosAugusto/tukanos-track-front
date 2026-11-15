import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link as RouterLink } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Box,
  Link,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import useSettingsStyles from './common/useSettingsStyles';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { formatTime } from '../common/util/formatter';
import { formatMoney } from '../common/util/money';
import { useAsyncTask } from '../reactHelper';
import { entryTypeKeys, paymentMethodKeys } from './components/RentalStatementView';

const Section = ({ title, children }) => (
  <Box sx={{ mt: 3 }}>
    <Typography variant="subtitle1" sx={{ px: 2, mb: 1 }}>
      {title}
    </Typography>
    {children}
  </Box>
);

const RentalLink = ({ rentalId, children }) => (
  <Link component={RouterLink} to={`/settings/rental/${rentalId}`}>
    {children}
  </Link>
);

const CashierPage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const devices = useSelector((state) => state.devices.items);

  const [day, setDay] = useState(() => dayjs().format('YYYY-MM-DD'));
  const [report, setReport] = useState();
  const [drivers, setDrivers] = useState({});

  useAsyncTask(async ({ signal }) => {
    const response = await fetchOrThrow('api/drivers', { signal });
    const data = await response.json();
    setDrivers(Object.fromEntries(data.map((driver) => [driver.id, driver])));
  }, []);

  useAsyncTask(
    async ({ signal }) => {
      setReport(null);
      if (!day) {
        return;
      }
      const query = new URLSearchParams({
        from: dayjs(day).startOf('day').toISOString(),
        to: dayjs(day).endOf('day').toISOString(),
      });
      const response = await fetchOrThrow(`api/rentals/cashier?${query.toString()}`, { signal });
      setReport(await response.json());
    },
    [day],
  );

  const total = (key) => report.methods.reduce((sum, method) => sum + method[key], 0);

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'rentalCashier']}>
      <Box sx={{ p: 2 }}>
        <TextField
          type="date"
          size="small"
          value={day}
          onChange={(event) => setDay(event.target.value)}
          label={t('rentalCashierDay')}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Box>
      {report && (
        <>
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
                      <RentalLink rentalId={entry.rentalId}>{`#${entry.rentalId}`}</RentalLink>
                    </TableCell>
                    <TableCell>
                      {t(entryTypeKeys[entry.type])}
                      {entry.description ? ` · ${entry.description}` : ''}
                    </TableCell>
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
                      <RentalLink rentalId={item.rentalId}>{`#${item.rentalId}`}</RentalLink>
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
        </>
      )}
    </PageLayout>
  );
};

export default CashierPage;
