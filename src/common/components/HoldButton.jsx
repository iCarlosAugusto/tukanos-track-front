import { useEffect, useRef, useState } from 'react';
import { ButtonBase, CircularProgress } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { makeStyles } from 'tss-react/mui';

export const HOLD_MS = 900;

const useStyles = makeStyles()((theme) => ({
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
}));

// A button that only fires after being held down, for commands that are hard to undo. A short
// press calls onShortPress, so the caller can explain the gesture.
const HoldButton = ({
  tone,
  suggested,
  disabled,
  busy,
  icon,
  label,
  onConfirm,
  onShortPress,
  className,
}) => {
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
      onShortPress?.();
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
      className={cx(classes.button, suggested && classes.suggested, className)}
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

export default HoldButton;
