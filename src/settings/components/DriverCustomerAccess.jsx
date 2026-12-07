import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { makeStyles } from 'tss-react/mui';
import {
  Alert,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Typography,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useRestriction } from '../../common/util/permissions';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { messagesActions } from '../../store';

// Tukanos: the renter's access to the customer app (DriverResource /access on the server). The
// invitation goes to the email saved on the driver, with a link to choose the password.

const useStyles = makeStyles()((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1.5),
  },
  status: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
  },
  email: {
    overflowWrap: 'anywhere',
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
  },
}));

const DriverCustomerAccess = ({ driverId, savedEmail, currentEmail }) => {
  const { classes } = useStyles();
  const t = useTranslation();
  const dispatch = useDispatch();
  const readonly = useRestriction('readonly');

  // undefined while loading, null without an access.
  const [access, setAccess] = useState();
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`api/drivers/${driverId}/access`);
    if (response.status === 404) {
      setAccess(null);
    } else if (response.ok) {
      setAccess(await response.json());
    } else {
      setAccess(null);
      throw new Error(await response.text());
    }
  }, [driverId]);

  useEffect(() => {
    load().catch((error) => dispatch(messagesActions.push(error.message)));
  }, [load, dispatch]);

  const saved = savedEmail?.trim().toLowerCase() || '';
  const current = currentEmail?.trim().toLowerCase() || '';
  // The server sends the invitation to the stored email, so a change must be saved first.
  const unsaved = saved !== current;
  const canInvite = !!saved && !unsaved && !busy;

  const invite = async () => {
    setBusy(true);
    try {
      const response = await fetchOrThrow(`api/drivers/${driverId}/access`, { method: 'POST' });
      const result = await response.json();
      setAccess(result);
      dispatch(
        messagesActions.push({
          message: t('customerAccessInviteSent').replace('{email}', result.email),
          severity: 'success',
        }),
      );
    } catch (error) {
      dispatch(messagesActions.push(error.message));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setRevoking(false);
    setBusy(true);
    try {
      await fetchOrThrow(`api/drivers/${driverId}/access`, { method: 'DELETE' });
      setAccess(null);
      dispatch(messagesActions.push({ message: t('customerAccessRevoked'), severity: 'success' }));
    } catch (error) {
      dispatch(messagesActions.push(error.message));
    } finally {
      setBusy(false);
    }
  };

  if (access === undefined) {
    return <CircularProgress size={24} />;
  }

  return (
    <div className={classes.root}>
      {access ? (
        <>
          <div className={classes.status}>
            <Chip
              size="small"
              color={access.disabled ? 'default' : 'success'}
              label={access.disabled ? t('customerAccessDisabled') : t('customerAccessActive')}
            />
            <Typography variant="body2" className={classes.email}>
              {access.email}
            </Typography>
          </div>
          {!unsaved && saved && saved !== access.email && (
            <Alert severity="info">
              {t('customerAccessEmailChanged').replace('{email}', saved)}
            </Alert>
          )}
        </>
      ) : (
        <Typography variant="body2" color="textSecondary">
          {t('customerAccessNone')}
        </Typography>
      )}
      {!readonly && !saved && !current && (
        <Alert severity="info">{t('customerAccessEmailRequired')}</Alert>
      )}
      {!readonly && unsaved && <Alert severity="warning">{t('customerAccessSaveFirst')}</Alert>}
      {!readonly && (
        <div className={classes.actions}>
          <Button
            variant="outlined"
            startIcon={busy ? <CircularProgress size={16} /> : <SendIcon />}
            onClick={invite}
            disabled={!canInvite}
          >
            {access ? t('customerAccessResend') : t('customerAccessInvite')}
          </Button>
          {access && (
            <Button
              color="error"
              startIcon={<PersonOffIcon />}
              onClick={() => setRevoking(true)}
              disabled={busy}
            >
              {t('customerAccessRevoke')}
            </Button>
          )}
        </div>
      )}
      <Dialog open={revoking} onClose={() => setRevoking(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{t('customerAccessRevokeTitle')}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t('customerAccessRevokeText')}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRevoking(false)} autoFocus>
            {t('sharedCancel')}
          </Button>
          <Button color="error" onClick={revoke}>
            {t('customerAccessRevoke')}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

export default DriverCustomerAccess;
