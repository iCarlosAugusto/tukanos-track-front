import { useState } from 'react';
import { Button, CircularProgress, TextField, Typography } from '@mui/material';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { makeStyles } from 'tss-react/mui';
import { useNavigate, useSearchParams } from 'react-router-dom';
import LoginLayout from './LoginLayout';
import ResendVerificationButton from './ResendVerificationButton';
import { useTranslation } from '../common/components/LocalizationProvider';
import usePersistedState from '../common/util/usePersistedState';
import { useAsyncTask } from '../reactHelper';

// Tukanos: page of the link sent to the email of a B2C sign-up. It confirms
// the email; when the link expired, the person asks for another one.
// Address: /verify-email?emailVerification=...

const useStyles = makeStyles()((theme) => ({
  container: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: theme.spacing(2),
    textAlign: 'center',
  },
  icon: {
    fontSize: theme.spacing(8),
  },
}));

const VerifyEmailPage = () => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const t = useTranslation();

  const [searchParams] = useSearchParams();
  // not "token": a token in the address signs in (Navigation)
  const token = searchParams.get('emailVerification');

  // The login page keeps the last email typed there.
  const [email, setEmail] = usePersistedState('loginEmail', '');

  // verifying, verified, expired (or invalid link), removed (a newer sign-up replaced the account)
  const [status, setStatus] = useState(token ? 'verifying' : 'expired');

  // Confirming again changes nothing, so the request is safe to repeat.
  useAsyncTask(
    async ({ signal }) => {
      if (token) {
        const response = await fetch('api/email/verify', {
          method: 'POST',
          body: new URLSearchParams({ token }),
          signal,
        });
        if (response.ok) {
          setStatus('verified');
        } else {
          setStatus(response.status === 404 ? 'removed' : 'expired');
        }
      }
    },
    [token],
  );

  return (
    <LoginLayout>
      <div className={classes.container}>
        {status === 'verifying' && <CircularProgress />}
        {status === 'verified' && (
          <>
            <MarkEmailReadIcon className={classes.icon} color="secondary" />
            <Typography variant="h6">{t('emailVerificationDone')}</Typography>
            <Typography color="textSecondary">{t('emailVerificationDoneHelp')}</Typography>
            <Button
              variant="contained"
              color="secondary"
              onClick={() => navigate('/login', { replace: true })}
              fullWidth
            >
              {t('loginLogin')}
            </Button>
          </>
        )}
        {status === 'expired' && (
          <>
            <LinkOffIcon className={classes.icon} color="error" />
            <Typography variant="h6">{t('emailVerificationExpired')}</Typography>
            <Typography color="textSecondary">{t('emailVerificationExpiredHelp')}</Typography>
            <TextField
              type="email"
              label={t('userEmail')}
              value={email}
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              fullWidth
            />
            <ResendVerificationButton
              email={email}
              variant="contained"
              color="secondary"
              fullWidth
            />
            <Button onClick={() => navigate('/login', { replace: true })} fullWidth>
              {t('loginLogin')}
            </Button>
          </>
        )}
        {status === 'removed' && (
          <>
            <LinkOffIcon className={classes.icon} color="error" />
            <Typography variant="h6">{t('emailVerificationRemoved')}</Typography>
            <Button
              variant="contained"
              color="secondary"
              onClick={() => navigate('/register', { replace: true })}
              fullWidth
            >
              {t('signupSubmit')}
            </Button>
          </>
        )}
      </div>
    </LoginLayout>
  );
};

export default VerifyEmailPage;
