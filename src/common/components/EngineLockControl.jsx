import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { ButtonBase, CircularProgress, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { makeStyles } from 'tss-react/mui';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useTranslation } from './LocalizationProvider';
import { useRestriction } from '../util/permissions';
import { useAttributePreference } from '../util/preferences';
import { speedFromKnots, speedUnitString } from '../util/converter';
import { useAsyncTask, useCatch } from '../../reactHelper';
import fetchOrThrow from '../util/fetchOrThrow';

const HOLD_MS = 900;
const MOVING_KNOTS = 3;

const ACTIONS = {
  block: { type: 'engineStop', blocked: true },
  unblock: { type: 'engineResume', blocked: false },
};

const useStyles = makeStyles()((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5, 2, 1),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
  state: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
    fontWeight: 500,
  },
  buttons: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: theme.spacing(1),
  },
  button: {
    position: 'relative',
    overflow: 'hidden',
    height: 44,
    borderRadius: theme.shape.borderRadius * 2,
    border: '1.5px solid var(--tone)',
    color: 'var(--tone)',
    fontWeight: 600,
    fontSize: theme.typography.body2.fontSize,
    gap: theme.spacing(0.75),
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none',
    touchAction: 'none',
    '&.Mui-focusVisible': {
      outline: '2px solid var(--tone)',
      outlineOffset: 2,
    },
    '&.Mui-disabled': {
      opacity: 0.45,
    },
  },
  suggested: {
    backgroundColor: 'var(--tone)',
    color: 'var(--on-tone)',
  },
  fill: {
    position: 'absolute',
    inset: 0,
    transformOrigin: 'left center',
    transform: 'scaleX(0)',
    backgroundColor: 'var(--fill)',
    transition: 'transform 180ms ease-out',
  },
  filling: {
    transform: 'scaleX(1)',
    transition: `transform ${HOLD_MS}ms linear`,
  },
  label: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.75),
  },
  note: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: theme.spacing(0.5),
    lineHeight: 1.35,
  },
}));

const loadAvailableCommands = async (deviceId, limitCommands, signal) => {
  const savedResponse = await fetchOrThrow(`api/commands/send?deviceId=${deviceId}`, { signal });
  const saved = await savedResponse.json();
  let types = [];
  if (!limitCommands) {
    const typesResponse = await fetchOrThrow(`api/commands/types?deviceId=${deviceId}`, {
      signal,
    });
    types = (await typesResponse.json()).map((it) => it.type);
  }
  const result = {};
  Object.entries(ACTIONS).forEach(([action, { type }]) => {
    const savedCommand = saved.find((it) => it.type === type);
    if (savedCommand) {
      result[action] = { id: savedCommand.id };
    } else if (types.includes(type)) {
      result[action] = { type, attributes: {} };
    }
  });
  return result;
};

const useAvailableCommands = (deviceId) => {
  const limitCommands = useRestriction('limitCommands');
  const [available, setAvailable] = useState({});

  useAsyncTask(
    async ({ signal }) => {
      setAvailable({});
      try {
        setAvailable(await loadAvailableCommands(deviceId, limitCommands, signal));
      } catch (error) {
        // Without the command list the control stays hidden instead of showing an error.
        if (error.name === 'AbortError') throw error;
      }
    },
    [deviceId, limitCommands],
  );

  return available;
};

const HoldButton = ({ tone, suggested, disabled, busy, icon, label, onConfirm, onShortPress }) => {
  const { classes, cx } = useStyles();
  const [holding, setHolding] = useState(false);
  const timerRef = useRef();

  const cancel = () => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
    setHolding(false);
  };

  const release = () => {
    if (timerRef.current) {
      cancel();
      onShortPress();
    }
  };

  const start = () => {
    if (disabled || busy) return;
    setHolding(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onConfirm();
    }, HOLD_MS);
  };

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleKeyDown = (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      start();
    }
  };

  const handleKeyUp = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      release();
    }
  };

  return (
    <ButtonBase
      className={cx(classes.button, suggested && classes.suggested)}
      style={{
        '--tone': tone.main,
        '--on-tone': tone.contrastText,
        '--fill': suggested ? alpha('#000', 0.28) : alpha(tone.main, 0.22),
      }}
      disabled={disabled}
      onPointerDown={start}
      onPointerUp={release}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
      aria-busy={busy}
    >
      <span className={cx(classes.fill, holding && classes.filling)} />
      <span className={classes.label}>
        {busy ? <CircularProgress size={18} color="inherit" /> : icon}
        {label}
      </span>
    </ButtonBase>
  );
};

const EngineLockControl = ({ deviceId, position }) => {
  const { classes, theme } = useStyles();
  const t = useTranslation();

  const device = useSelector((state) => state.devices.items[deviceId]);
  const speedUnit = useAttributePreference('speedUnit');
  const available = useAvailableCommands(deviceId);

  const [sending, setSending] = useState(null);
  const [result, setResult] = useState(null);
  const [hintShown, setHintShown] = useState(false);

  useEffect(() => setResult(null), [deviceId]);

  useEffect(() => {
    if (!hintShown) return undefined;
    const timer = setTimeout(() => setHintShown(false), 4000);
    return () => clearTimeout(timer);
  }, [hintShown]);

  const handleShortPress = () => {
    setResult(null);
    setHintShown(true);
  };

  const handleSend = useCatch(async (action) => {
    setSending(action);
    setHintShown(false);
    try {
      const response = await fetchOrThrow('api/commands/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...available[action], deviceId }),
      });
      setResult({ action, queued: response.status === 202, time: new Date() });
    } finally {
      setSending(null);
    }
  });

  if (!available.block && !available.unblock) {
    return null;
  }

  const blocked = position?.attributes?.blocked;
  const known = typeof blocked === 'boolean';
  const speed = position?.speed || 0;
  const moving = speed > MOVING_KNOTS;
  const offline = device?.status !== 'online';

  const blockTone = theme.palette.error;
  const unblockTone = theme.palette.success;

  const time = (value) =>
    value.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  let message;
  if (hintShown) {
    message = { text: t('engineLockHoldHint'), color: 'text.primary' };
  } else if (result) {
    // Only a position received after sending can confirm the command.
    const confirmed =
      known &&
      blocked === ACTIONS[result.action].blocked &&
      new Date(position.serverTime) > result.time;
    const prefix = result.action === 'block' ? 'engineLockBlock' : 'engineLockUnblock';
    let key = `${prefix}Sent`;
    if (confirmed) {
      key = `${prefix}Confirmed`;
    } else if (result.queued) {
      key = `${prefix}Queued`;
    }
    message = { text: t(key).replace('{time}', time(result.time)), color: 'text.primary' };
  } else if (moving && !(known && blocked)) {
    message = {
      text: t('engineLockMoving').replace(
        '{speed}',
        `${Math.round(speedFromKnots(speed, speedUnit))} ${speedUnitString(speedUnit, t)}`,
      ),
      color: 'warning.main',
      warning: true,
    };
  } else if (offline) {
    message = { text: t('engineLockOffline'), color: 'text.secondary' };
  } else {
    message = { text: t('engineLockHoldHint'), color: 'text.secondary' };
  }

  return (
    <div className={classes.root}>
      {known && (
        <Typography
          variant="body2"
          className={classes.state}
          sx={{ color: blocked ? 'error.main' : 'success.main' }}
        >
          {blocked ? <LockIcon fontSize="small" /> : <LockOpenIcon fontSize="small" />}
          {t(blocked ? 'engineLockStateBlocked' : 'engineLockStateReleased')}
        </Typography>
      )}
      <div className={classes.buttons}>
        <HoldButton
          tone={blockTone}
          suggested={known && !blocked}
          disabled={!available.block || Boolean(sending)}
          busy={sending === 'block'}
          icon={<LockIcon fontSize="small" />}
          label={t('engineLockBlock')}
          onConfirm={() => handleSend('block')}
          onShortPress={handleShortPress}
        />
        <HoldButton
          tone={unblockTone}
          suggested={known && blocked}
          disabled={!available.unblock || Boolean(sending)}
          busy={sending === 'unblock'}
          icon={<LockOpenIcon fontSize="small" />}
          label={t('engineLockUnblock')}
          onConfirm={() => handleSend('unblock')}
          onShortPress={handleShortPress}
        />
      </div>
      <Typography
        variant="caption"
        sx={{ color: message.color }}
        className={classes.note}
        role="status"
      >
        {message.warning && <WarningAmberIcon sx={{ fontSize: 16 }} />}
        {message.text}
      </Typography>
    </div>
  );
};

export default EngineLockControl;
