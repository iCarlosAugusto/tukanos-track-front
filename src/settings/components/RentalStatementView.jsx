import { useCan } from '../../common/util/employee';
import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import UndoIcon from '@mui/icons-material/Undo';
import dayjs from 'dayjs';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useAttributePreference } from '../../common/util/preferences';
import { distanceFromMeters, distanceUnitString } from '../../common/util/converter';
import { formatTime } from '../../common/util/formatter';
import { formatMoney, fromCents, toCents } from '../../common/util/money';
import { useRestriction } from '../../common/util/permissions';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { useAsyncTask, useCatch } from '../../reactHelper';
import MoneyField from './MoneyField';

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

// A translated text with its {name} placeholders filled in. A text not loaded yet shows as empty.
export const fill = (text, values) =>
  Object.entries(values).reduce(
    (result, [name, value]) => result.replace(`{${name}}`, value),
    text || '',
  );

export const tabular = { fontVariantNumeric: 'tabular-nums' };

export const closedStatuses = ['finished', 'cancelled'];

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

// Rows a list shows before "show all".
const visibleRows = 5;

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

// What the statement leads with. A closed rental settles its balance against the deposit still
// held, so what is left is either to collect or to give back; a running one shows what is owed now.
const settlementOf = (rental, statement) => {
  const { balance, depositHeld } = statement;
  if (closedStatuses.includes(rental.status)) {
    const settle = balance - depositHeld;
    if (settle > 0) {
      return { key: 'rentalSettleCollect', amount: settle, tone: 'warning.main' };
    }
    if (settle < 0) {
      return { key: 'rentalSettleReturn', amount: -settle, tone: 'info.main' };
    }
    if (balance > 0) {
      return { key: 'rentalSettleUseDeposit', amount: balance, tone: 'text.primary' };
    }
    return { key: 'rentalSettleDone', amount: 0, tone: 'success.main' };
  }
  if (balance > 0) {
    const overdue = statement.payment?.status === 'overdue';
    return overdue
      ? { key: 'rentalSettleOverdue', amount: balance, tone: 'error.main' }
      : { key: 'rentalSettleOwed', amount: balance, tone: 'warning.main' };
  }
  if (balance < 0) {
    return { key: 'rentalCredit', amount: -balance, tone: 'info.main' };
  }
  return { key: 'rentalSettleUpToDate', amount: 0, tone: 'success.main' };
};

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
        <MoneyField
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          label={t('rentalAmount')}
          autoFocus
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

// A titled block of the rental page, with its rows in an outlined box.
export const RentalSection = ({ title, description, children }) => (
  <Box component="section">
    <Box sx={{ mb: 1 }}>
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      {description && (
        <Typography variant="body2" color="textSecondary">
          {description}
        </Typography>
      )}
    </Box>
    {children}
  </Box>
);

// One line of a list: what it is and when on the left, the amount and its state on the right.
const Row = ({ first, title, meta, amount, status, action, muted, struck }) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 1.5,
      pl: 2,
      pr: action !== undefined ? 1 : 2,
      py: 1.25,
      borderTop: first ? 0 : 1,
      borderColor: 'divider',
      color: muted ? 'text.secondary' : 'text.primary',
    }}
  >
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography
        variant="body2"
        sx={{ fontWeight: 500, color: 'inherit', textDecoration: struck ? 'line-through' : 'none' }}
      >
        {title}
      </Typography>
      {meta && (
        <Typography variant="caption" color="textSecondary" component="p">
          {meta}
        </Typography>
      )}
    </Box>
    <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
      <Typography
        variant="body2"
        sx={{
          fontWeight: 500,
          color: 'inherit',
          whiteSpace: 'nowrap',
          textDecoration: struck ? 'line-through' : 'none',
          ...tabular,
        }}
      >
        {amount}
      </Typography>
      {status}
    </Box>
    {action !== undefined && <Box sx={{ width: 34, flexShrink: 0 }}>{action}</Box>}
  </Box>
);

const ShowAll = ({ hidden, expanded, onToggle }) => {
  const t = useTranslation();
  if (!hidden && !expanded) {
    return null;
  }
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider', px: 1, py: 0.5 }}>
      <Button size="small" onClick={onToggle}>
        {expanded ? t('rentalShowLess') : fill(t('rentalShowAll'), { count: hidden })}
      </Button>
    </Box>
  );
};

// One line of the money worked out, with a minus for what lowers the balance.
const LedgerLine = ({ label, amount, out = false, strong = false, children }) => (
  <Box
    sx={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: 2,
      py: 0.4,
    }}
  >
    <Typography variant="body2" sx={{ fontWeight: strong ? 600 : 400 }}>
      {label}
    </Typography>
    <Typography
      variant="body2"
      sx={{ fontWeight: strong ? 600 : 400, textAlign: 'right', ...tabular }}
    >
      {children || (out && amount ? `− ${formatMoney(amount)}` : formatMoney(amount))}
    </Typography>
  </Box>
);

const RentalStatementView = ({ rental, reloadKey, onChanged }) => {
  const weekly = rental.billingPeriod === 'weekly';
  const installmentKey = weekly ? 'rentalInstallmentWeekly' : 'rentalInstallment';
  const installmentsKey = weekly ? 'rentalInstallmentsWeekly' : 'rentalInstallments';
  const t = useTranslation();
  const create = useCan('finance.create');
  const readonly = useRestriction('readonly') || !create;
  const distanceUnit = useAttributePreference('distanceUnit');

  const [statement, setStatement] = useState();
  const [dialogGroup, setDialogGroup] = useState(null);
  const [reversing, setReversing] = useState(null);
  const [allEntries, setAllEntries] = useState(false);
  const [allInstallments, setAllInstallments] = useState(false);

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

  const installmentTitle = (number, total) =>
    `${t(installmentKey)} ${total ? `${number}/${total}` : number}`;

  const installmentMeta = (installment) => {
    const parts = [
      fill(t('rentalInstallmentDueOn'), { date: formatTime(installment.dueTime, 'date') }),
    ];
    if (installment.days) {
      parts.push(`${installment.days} ${t('rentalProRataDays')}`);
    }
    if (installment.paid > 0 && installment.paid < installment.amount) {
      parts.push(`${t('rentalInstallmentPaidPart')} ${formatMoney(installment.paid)}`);
    }
    return parts.join(' · ');
  };

  const details = (entry) => {
    const parts = [];
    if (isInstallment(entry)) {
      parts.push(
        fill(t('rentalInstallmentDueOn'), {
          date: formatTime(entry.attributes.dueTime, 'date'),
        }),
      );
      if (entry.attributes.days) {
        parts.push(`${entry.attributes.days} ${t('rentalProRataDays')}`);
      }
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

  const entryTitle = (entry) =>
    isInstallment(entry)
      ? installmentTitle(entry.attributes.installment, entry.attributes.installments)
      : t(entryTypeKeys[entry.type]);

  const settlement = settlementOf(rental, statement);
  const closed = closedStatuses.includes(rental.status);
  const payment = statement.payment;

  let caption = null;
  if (!closed && payment?.nextDueTime) {
    const due = dayjs(payment.nextDueTime);
    caption = fill(t(due.isBefore(dayjs()) ? 'rentalDueSince' : 'rentalNextDueOn'), {
      date: formatTime(payment.nextDueTime, 'date'),
      amount: formatMoney(payment.nextDueAmount),
    });
  }

  const lines = [
    { key: 'charged', label: t('rentalLedgerCharged'), amount: statement.charges, always: true },
    { key: 'pending', label: t('rentalLedgerPending'), amount: statement.pendingCharges },
    { key: 'discounts', label: t('rentalTotalDiscounts'), amount: statement.discounts, out: true },
    {
      key: 'paid',
      label: t('rentalLedgerPaid'),
      amount: statement.payments,
      out: true,
      always: true,
    },
    { key: 'refunds', label: t('rentalTotalRefunds'), amount: statement.refunds },
    {
      key: 'applied',
      label: t('rentalEntryDepositApplied'),
      amount: statement.depositApplied,
      out: true,
    },
  ].filter((line) => line.always || line.amount);

  let balanceText = formatMoney(0);
  if (statement.balance > 0) {
    balanceText = fill(t('rentalCashierOwes'), { amount: formatMoney(statement.balance) });
  } else if (statement.balance < 0) {
    balanceText = fill(t('rentalCashierCredit'), { amount: formatMoney(-statement.balance) });
  }

  const toReceive = depositToReceive(rental, statement);
  const showDeposit = (rental.depositAmount || 0) > 0 || statement.depositReceived > 0;
  const canPostCharges = rental.status === 'finished' && !statement.chargesPosted && !readonly;

  // Installments not posted yet are listed in their own block, with what is paid of each.
  const pendingRows = statement.pending.filter((entry) => !isInstallment(entry));
  const installments = statement.installments || [];

  // A long schedule keeps what is not paid and the last payments in view.
  const recentPaid = new Set(
    installments
      .filter((installment) => installment.status === 'paid')
      .slice(-2)
      .map((installment) => installment.number),
  );
  const shownInstallments = allInstallments
    ? installments
    : installments.filter(
        (installment) => installment.status !== 'paid' || recentPaid.has(installment.number),
      );

  // Newest first: what just happened is what is looked for.
  const entries = [...statement.entries].reverse();
  const shownEntries = allEntries ? entries : entries.slice(0, visibleRows);
  const hasEntries = entries.length > 0 || pendingRows.length > 0;

  return (
    <>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }} component="section">
        <Typography variant="subtitle2" color="textSecondary" component="h2">
          {t(settlement.key)}
        </Typography>
        <Typography
          sx={{
            fontWeight: 700,
            fontSize: { xs: '1.75rem', sm: '2rem' },
            lineHeight: 1.2,
            letterSpacing: '-0.01em',
            color: settlement.tone,
            ...tabular,
          }}
        >
          {formatMoney(settlement.amount)}
        </Typography>
        {caption && (
          <Typography variant="body2" color="textSecondary" sx={{ mt: 0.5 }}>
            {caption}
          </Typography>
        )}
        {canPostCharges && (
          <Alert
            severity="warning"
            sx={{ mt: 2 }}
            action={
              <Button color="inherit" size="small" onClick={postCharges}>
                {t('rentalPostCharges')}
              </Button>
            }
          >
            {t('rentalChargesNotPosted')}
          </Alert>
        )}
        <Divider sx={{ my: 2 }} />
        {lines.map((line) => (
          <LedgerLine key={line.key} label={line.label} amount={line.amount} out={line.out} />
        ))}
        <Divider sx={{ my: 1 }} />
        <LedgerLine label={t('rentalCashierBalanceCol')} strong>
          {balanceText}
        </LedgerLine>
        {showDeposit && (
          <LedgerLine label={t('rentalCashierDepositInHand')} amount={statement.depositHeld} />
        )}
        {toReceive > 0 && rental.status !== 'cancelled' && (
          <Typography variant="caption" component="p" sx={{ color: 'warning.main', mt: 0.5 }}>
            {fill(t('rentalDepositMissing'), { amount: formatMoney(toReceive) })}
          </Typography>
        )}
        {!readonly && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2.5 }}>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setDialogGroup('payment')}
            >
              {t('rentalAddPayment')}
            </Button>
            <Button onClick={() => setDialogGroup('charge')}>{t('rentalAddCharge')}</Button>
            <Button onClick={() => setDialogGroup('deposit')}>{t('rentalAddDeposit')}</Button>
          </Box>
        )}
      </Paper>

      {installments.length > 0 && (
        <RentalSection title={t(installmentsKey)}>
          <Paper variant="outlined">
            {shownInstallments.map((installment, index) => (
              <Row
                key={installment.number}
                first={index === 0}
                title={installmentTitle(installment.number, installment.total)}
                meta={installmentMeta(installment)}
                amount={formatMoney(installment.amount)}
                muted={installment.status === 'paid'}
                status={
                  <Chip
                    size="small"
                    variant="outlined"
                    color={installmentColors[installment.status]}
                    label={t(installmentKeys[installment.status])}
                    sx={{ mt: 0.5, height: 22 }}
                  />
                }
              />
            ))}
            <ShowAll
              hidden={installments.length - shownInstallments.length}
              expanded={allInstallments}
              onToggle={() => setAllInstallments(!allInstallments)}
            />
          </Paper>
        </RentalSection>
      )}

      <RentalSection title={t('rentalEntries')}>
        <Paper variant="outlined">
          {pendingRows.map((entry, index) => (
            <Row
              key={`pending-${entry.type}`}
              first={index === 0}
              title={entryTitle(entry)}
              meta={details(entry)}
              amount={signedAmount(entry)}
              muted
              status={
                <Typography variant="caption" color="textSecondary">
                  {t('rentalPreview')}
                </Typography>
              }
              action={readonly ? undefined : null}
            />
          ))}
          {shownEntries.map((entry, index) => {
            const reversed = reversedIds.has(entry.id);
            const reversible = !readonly && !reversed && entry.type !== 'reversal';
            return (
              <Row
                key={entry.id}
                first={index === 0 && pendingRows.length === 0}
                title={entryTitle(entry)}
                meta={[formatTime(entry.entryTime, 'minutes'), details(entry)]
                  .filter(Boolean)
                  .join(' · ')}
                amount={signedAmount(entry)}
                muted={reversed}
                struck={reversed}
                action={
                  readonly
                    ? undefined
                    : reversible && (
                        <Tooltip title={t('rentalReverse')}>
                          <IconButton
                            size="small"
                            onClick={() => setReversing(entry)}
                            aria-label={t('rentalReverse')}
                          >
                            <UndoIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )
                }
              />
            );
          })}
          {!hasEntries && (
            <Typography variant="body2" color="textSecondary" sx={{ px: 2, py: 1.5 }}>
              {t('rentalNoEntriesHint')}
            </Typography>
          )}
          <ShowAll
            hidden={entries.length - shownEntries.length}
            expanded={allEntries}
            onToggle={() => setAllEntries(!allEntries)}
          />
        </Paper>
      </RentalSection>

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
    </>
  );
};

export default RentalStatementView;
