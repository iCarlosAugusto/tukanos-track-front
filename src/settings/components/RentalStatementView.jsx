import { useState } from 'react';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import UndoIcon from '@mui/icons-material/Undo';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useAttributePreference } from '../../common/util/preferences';
import { distanceFromMeters, distanceUnitString } from '../../common/util/converter';
import { formatTime } from '../../common/util/formatter';
import { formatMoney, fromCents, toCents } from '../../common/util/money';
import { useRestriction } from '../../common/util/permissions';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { useAsyncTask, useCatch } from '../../reactHelper';
import useSettingsStyles from '../common/useSettingsStyles';
import { RentalPaymentChip } from '../RentalsPage';

export const entryTypeKeys = {
  rent: 'rentalEntryRent',
  extraDistance: 'rentalEntryExtraDistance',
  fee: 'rentalEntryFee',
  discount: 'rentalEntryDiscount',
  payment: 'rentalEntryPayment',
  refund: 'rentalEntryRefund',
  deposit: 'rentalEntryDeposit',
  depositRefund: 'rentalEntryDepositRefund',
  depositApplied: 'rentalEntryDepositApplied',
  reversal: 'rentalEntryReversal',
};

export const paymentMethodKeys = {
  pix: 'rentalMethodPix',
  card: 'rentalMethodCard',
  cash: 'rentalMethodCash',
  other: 'rentalMethodOther',
};

const moneyTypes = ['payment', 'refund', 'deposit', 'depositRefund'];
const describedTypes = ['fee', 'discount'];

// Effect of an entry on the balance: 1 charges the renter, -1 credits the renter, 0 is deposit only.
const balanceSign = {
  rent: 1,
  extraDistance: 1,
  fee: 1,
  refund: 1,
  discount: -1,
  payment: -1,
  depositApplied: -1,
  deposit: 0,
  depositRefund: 0,
};

const statusColors = { open: 'warning', settled: 'success', credit: 'info' };
const statusKeys = {
  open: 'rentalFinancialOpen',
  settled: 'rentalFinancialSettled',
  credit: 'rentalFinancialCredit',
};

const installmentColors = {
  paid: 'success',
  upcoming: 'default',
  due: 'warning',
  overdue: 'error',
};
const installmentKeys = {
  paid: 'rentalInstallmentPaid',
  upcoming: 'rentalInstallmentUpcoming',
  due: 'rentalInstallmentDue',
  overdue: 'rentalInstallmentOverdue',
};

// A monthly installment, posted or not: it carries its number and due time.
const isInstallment = (entry) => Boolean(entry.attributes?.installment);

const actionGroups = {
  charge: ['fee', 'discount'],
  payment: ['payment', 'refund'],
  deposit: ['deposit', 'depositApplied', 'depositRefund'],
};

// Deposit asked in the contract and not received yet.
const depositToReceive = (rental, statement) =>
  Math.max((rental.depositAmount || 0) - statement.depositReceived, 0);

// Only the options that can succeed: the deposit can be used or given back once it was received.
const availableTypes = (group, statement) =>
  actionGroups[group].filter((type) => {
    if (type === 'depositApplied') {
      return statement.depositHeld > 0 && statement.postedBalance > 0;
    }
    if (type === 'depositRefund') {
      return statement.depositHeld > 0;
    }
    return true;
  });

const EntryDialog = ({ group, statement, rental, onClose, onSaved }) => {
  const t = useTranslation();
  const types = availableTypes(group, statement);

  const suggestedAmount = (type) => {
    const balance = statement.balance;
    switch (type) {
      case 'payment':
        // Nothing owed now: suggest the next installment, paid in advance.
        return balance > 0 ? balance : statement.payment?.nextDueAmount || 0;
      case 'refund':
        return Math.max(-balance, 0);
      case 'deposit':
        return depositToReceive(rental, statement);
      case 'depositApplied':
        return Math.min(statement.depositHeld, Math.max(statement.postedBalance, 0));
      case 'depositRefund':
        return statement.depositHeld;
      default:
        return 0;
    }
  };

  const [type, setType] = useState(types[0]);
  const [amount, setAmount] = useState(() => fromCents(suggestedAmount(types[0])));
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('pix');

  const changeType = (value) => {
    setType(value);
    setAmount(fromCents(suggestedAmount(value)));
  };

  const needsDescription = describedTypes.includes(type);
  const needsMethod = moneyTypes.includes(type);
  const valid = toCents(amount) > 0 && (!needsDescription || description.trim());

  const save = useCatch(async () => {
    const response = await fetchOrThrow(`api/rentals/${rental.id}/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        amount: toCents(amount),
        description: description.trim() || null,
        paymentMethod: needsMethod ? paymentMethod : null,
      }),
    });
    onSaved(await response.json());
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t(entryTypeKeys[type])}</DialogTitle>
      <DialogContent
        sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}
      >
        {group === 'deposit' && statement.depositHeld <= 0 && (
          <Alert severity="info">{t('rentalDepositNoneHeld')}</Alert>
        )}
        {types.length > 1 && (
          <FormControl>
            <InputLabel>{t('sharedType')}</InputLabel>
            <Select
              label={t('sharedType')}
              value={type}
              onChange={(event) => changeType(event.target.value)}
            >
              {types.map((value) => (
                <MenuItem key={value} value={value}>
                  {t(entryTypeKeys[value])}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
        <TextField
          type="number"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          label={t('rentalAmount')}
          slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
        />
        {needsMethod && (
          <FormControl>
            <InputLabel>{t('rentalPaymentMethod')}</InputLabel>
            <Select
              label={t('rentalPaymentMethod')}
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value)}
            >
              {Object.entries(paymentMethodKeys).map(([value, key]) => (
                <MenuItem key={value} value={value}>
                  {t(key)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
        <TextField
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          label={t('rentalEntryDescription')}
          required={needsDescription}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('sharedCancel')}</Button>
        <Button variant="contained" onClick={save} disabled={!valid}>
          {t('sharedSave')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const ReversalDialog = ({ entry, rental, onClose, onSaved }) => {
  const t = useTranslation();
  const [description, setDescription] = useState('');

  const save = useCatch(async () => {
    const response = await fetchOrThrow(`api/rentals/${rental.id}/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'reversal',
        reversedEntryId: entry.id,
        description: description.trim() || null,
      }),
    });
    onSaved(await response.json());
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('rentalReverse')}</DialogTitle>
      <DialogContent
        sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}
      >
        <Typography variant="body2">
          {`${t(entryTypeKeys[entry.type])} · ${formatMoney(entry.amount)}`}
        </Typography>
        <TextField
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          label={t('rentalReverseReason')}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('sharedCancel')}</Button>
        <Button variant="contained" color="error" onClick={save}>
          {t('rentalReverse')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const RentalStatementView = ({ rental, reloadKey, onChanged }) => {
  const weekly = rental.billingPeriod === 'weekly';
  const installmentKey = weekly ? 'rentalInstallmentWeekly' : 'rentalInstallment';
  const installmentsKey = weekly ? 'rentalInstallmentsWeekly' : 'rentalInstallments';
  const { classes } = useSettingsStyles();
  const t = useTranslation();
  const readonly = useRestriction('readonly');
  const distanceUnit = useAttributePreference('distanceUnit');

  const [statement, setStatement] = useState();
  const [dialogGroup, setDialogGroup] = useState(null);
  const [reversing, setReversing] = useState(null);

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      const response = await fetchOrThrow(`api/rentals/${rental.id}/statement`, { signal });
      setStatement(await response.json());
    },
    [rental.id, reloadKey],
  );

  const postCharges = useCatch(async () => {
    const response = await fetchOrThrow(`api/rentals/${rental.id}/charges`, { method: 'POST' });
    setStatement(await response.json());
    onChanged();
  });

  const saved = (updated) => {
    setDialogGroup(null);
    setReversing(null);
    setStatement(updated);
    onChanged();
  };

  if (!statement) {
    return null;
  }

  const entriesById = Object.fromEntries(statement.entries.map((entry) => [entry.id, entry]));
  const reversedIds = new Set(
    statement.entries.filter((e) => e.type === 'reversal').map((e) => e.reversedEntryId),
  );

  const installmentText = (installment) => {
    const parts = [
      // An open-ended contract has no known total until the return.
      installment.total ? `${installment.number}/${installment.total}` : `${installment.number}`,
      `${t('rentalDueOn')} ${formatTime(installment.dueTime, 'date')}`,
    ];
    if (installment.days) {
      parts.push(`${installment.days} ${t('rentalProRataDays')}`);
    }
    return parts.join(' · ');
  };

  const details = (entry) => {
    const parts = [];
    if (isInstallment(entry)) {
      parts.push(
        installmentText({
          number: entry.attributes.installment,
          total: entry.attributes.installments,
          dueTime: entry.attributes.dueTime,
          days: entry.attributes.days,
        }),
      );
    } else if (entry.type === 'rent') {
      parts.push(`${entry.attributes.days} × ${formatMoney(entry.attributes.unitPrice)}`);
    } else if (entry.type === 'extraDistance') {
      const distance = distanceFromMeters(entry.attributes.distance, distanceUnit);
      parts.push(
        `${distance} ${distanceUnitString(distanceUnit, t)} × ${formatMoney(entry.attributes.unitPrice)}/km`,
      );
    } else if (entry.type === 'reversal') {
      const original = entriesById[entry.reversedEntryId];
      if (original) {
        parts.push(t(entryTypeKeys[original.type]));
      }
    }
    if (entry.paymentMethod) {
      parts.push(t(paymentMethodKeys[entry.paymentMethod]));
    }
    if (entry.description) {
      parts.push(entry.description);
    }
    return parts.join(' · ');
  };

  const signedAmount = (entry) => {
    let sign = balanceSign[entry.type];
    if (entry.type === 'reversal') {
      const original = entriesById[entry.reversedEntryId];
      sign = original ? -balanceSign[original.type] : 0;
    }
    if (sign > 0) {
      return `+ ${formatMoney(entry.amount)}`;
    }
    if (sign < 0) {
      return `− ${formatMoney(entry.amount)}`;
    }
    return formatMoney(entry.amount);
  };

  const entryRow = (entry, pending) => {
    const reversed = reversedIds.has(entry.id);
    const style = {
      fontStyle: pending ? 'italic' : 'normal',
      textDecoration: reversed ? 'line-through' : 'none',
      opacity: pending || reversed ? 0.7 : 1,
    };
    return (
      <TableRow key={pending ? `pending-${entry.type}` : entry.id}>
        <TableCell sx={style}>
          <Typography variant="body2">
            {isInstallment(entry) ? t(installmentKey) : t(entryTypeKeys[entry.type])}
            {pending && ` (${t('rentalPreview')})`}
          </Typography>
          <Typography variant="caption" color="textSecondary">
            {[pending ? null : formatTime(entry.entryTime, 'minutes'), details(entry)]
              .filter(Boolean)
              .join(' · ')}
          </Typography>
        </TableCell>
        <TableCell align="right" sx={{ ...style, whiteSpace: 'nowrap' }}>
          {signedAmount(entry)}
        </TableCell>
        <TableCell padding="none" sx={{ width: 40 }}>
          {!pending && !readonly && !reversed && entry.type !== 'reversal' && (
            <Tooltip title={t('rentalReverse')}>
              <IconButton size="small" onClick={() => setReversing(entry)}>
                <UndoIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </TableCell>
      </TableRow>
    );
  };

  const totals = [
    [t('rentalTotalCharges'), statement.charges],
    [t('rentalTotalDiscounts'), -statement.discounts],
    [t('rentalTotalPayments'), -statement.payments],
    [t('rentalTotalRefunds'), statement.refunds],
    [t('rentalEntryDepositApplied'), -statement.depositApplied],
  ].filter(([, value]) => value !== 0);

  const deposit = [
    [t('rentalDepositContract'), rental.depositAmount || 0],
    [t('rentalDepositReceived'), statement.depositReceived],
    [t('rentalDepositAppliedTotal'), statement.depositApplied],
    [t('rentalDepositRefunded'), statement.depositRefunded],
  ].filter(([, value]) => value !== 0);

  const toReceive = depositToReceive(rental, statement);
  const showDeposit = (rental.depositAmount || 0) > 0 || statement.depositReceived > 0;

  const canPostCharges = rental.status === 'finished' && !statement.chargesPosted && !readonly;

  // Installments not posted yet are listed in their own table, with what is paid of each.
  const pendingRows = statement.pending.filter((entry) => !isInstallment(entry));
  const installments = statement.installments || [];

  return (
    <Accordion defaultExpanded>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="subtitle1">{t('rentalStatement')}</Typography>
          <Chip
            size="small"
            color={statusColors[statement.status]}
            label={t(statusKeys[statement.status])}
          />
          {installments.length > 0 && (
            <RentalPaymentChip rental={rental} payment={statement.payment} />
          )}
        </Box>
      </AccordionSummary>
      <AccordionDetails className={classes.details}>
        <Table size="small">
          <TableBody>
            {statement.entries.map((entry) => entryRow(entry, false))}
            {pendingRows.map((entry) => entryRow(entry, true))}
            {statement.entries.length === 0 && pendingRows.length === 0 && (
              <TableRow>
                <TableCell colSpan={3}>
                  <Typography variant="body2" color="textSecondary">
                    {t('rentalNoEntries')}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {installments.length > 0 && (
          <>
            <Typography variant="subtitle2">{t(installmentsKey)}</Typography>
            <Table size="small">
              <TableBody>
                {installments.map((installment) => (
                  <TableRow key={installment.number}>
                    <TableCell>
                      <Typography variant="body2">{installmentText(installment)}</Typography>
                      {installment.paid > 0 && installment.paid < installment.amount && (
                        <Typography variant="caption" color="textSecondary">
                          {`${t('rentalInstallmentPaidPart')}: ${formatMoney(installment.paid)}`}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {formatMoney(installment.amount)}
                    </TableCell>
                    <TableCell align="right" sx={{ width: 110 }}>
                      <Chip
                        size="small"
                        variant="outlined"
                        color={installmentColors[installment.status]}
                        label={t(installmentKeys[installment.status])}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
        <Table size="small">
          <TableBody>
            {totals.map(([label, value]) => (
              <TableRow key={label}>
                <TableCell>{label}</TableCell>
                <TableCell align="right">{formatMoney(value)}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell>
                <Typography variant="subtitle2">
                  {statement.balance < 0 ? t('rentalCredit') : t('rentalBalance')}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography variant="subtitle2">
                  {formatMoney(Math.abs(statement.balance))}
                </Typography>
              </TableCell>
            </TableRow>
            {deposit.map(([label, value]) => (
              <TableRow key={label}>
                <TableCell>{label}</TableCell>
                <TableCell align="right">{formatMoney(value)}</TableCell>
              </TableRow>
            ))}
            {showDeposit && (
              <TableRow>
                <TableCell>
                  <Typography variant="subtitle2">{t('rentalDepositHeld')}</Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="subtitle2">{formatMoney(statement.depositHeld)}</Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {toReceive > 0 && rental.status !== 'cancelled' && (
          <Alert severity="warning">
            {`${t('rentalDepositToReceive')}: ${formatMoney(toReceive)}`}
          </Alert>
        )}
        {!readonly && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {canPostCharges && (
              <Button variant="contained" onClick={postCharges}>
                {t('rentalPostCharges')}
              </Button>
            )}
            <Button variant="outlined" onClick={() => setDialogGroup('payment')}>
              {t('rentalAddPayment')}
            </Button>
            <Button variant="outlined" onClick={() => setDialogGroup('charge')}>
              {t('rentalAddCharge')}
            </Button>
            <Button variant="outlined" onClick={() => setDialogGroup('deposit')}>
              {t('rentalAddDeposit')}
            </Button>
          </Box>
        )}
      </AccordionDetails>
      {dialogGroup && (
        <EntryDialog
          group={dialogGroup}
          statement={statement}
          rental={rental}
          onClose={() => setDialogGroup(null)}
          onSaved={saved}
        />
      )}
      {reversing && (
        <ReversalDialog
          entry={reversing}
          rental={rental}
          onClose={() => setReversing(null)}
          onSaved={saved}
        />
      )}
    </Accordion>
  );
};

export default RentalStatementView;
