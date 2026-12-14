import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Link,
  TextField,
  Typography,
} from '@mui/material';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';
import { makeStyles } from 'tss-react/mui';
import { useNavigate } from 'react-router-dom';
import LoginLayout from './LoginLayout';
import { useLocalization, useTranslation } from '../common/components/LocalizationProvider';
import { useCatch, useAsyncTask } from '../reactHelper';
import { messagesActions, sessionActions } from '../store';
import BackIcon from '../common/components/BackIcon';
import PasswordField from '../common/components/PasswordField';
import MaskedTextField from '../common/components/MaskedTextField';
import TotpQrCodeButton from '../common/components/TotpQrCodeButton';
import ResendVerificationButton from './ResendVerificationButton';
import fetchOrThrow from '../common/util/fetchOrThrow';
import {
  formatDocument,
  formatPhone,
  isValidCpf,
  isValidEmail,
  isValidMobile,
  normalizePhone,
} from '../common/util/renterValidation';

// Tukanos: the first user of a new server is its administrator and only gives a name, an email and
// a password. Everyone else signs up for a B2C account: full name, CPF, email, mobile phone and a
// password typed twice, plus the terms when the server has them. The server checks the same rules
// (AccountValidator) and that no other user has the CPF or the email. When the server sends email, the
// account signs in after the person opens the confirmation link sent to the email (EmailVerification).

const PASSWORD_MIN_LENGTH = 8;

// A B2C account belongs to a person: digits only, up to the 11 of a CPF.
const normalizeCpf = (value) => (value || '').replace(/\D/g, '').slice(0, 11);

const useStyles = makeStyles()((theme) => ({
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
  },
  header: {
    display: 'flex',
    alignItems: 'center',
  },
  title: {
    fontSize: theme.spacing(3),
    fontWeight: 500,
    marginLeft: theme.spacing(1),
    textTransform: 'uppercase',
  },
  terms: {
    alignItems: 'flex-start',
    marginRight: 0,
  },
  termsCheckbox: {
    paddingTop: theme.spacing(0.5),
  },
  pending: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: theme.spacing(2),
    textAlign: 'center',
  },
  pendingIcon: {
    fontSize: theme.spacing(8),
  },
}));

const RegisterPage = () => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();
  const { language } = useLocalization();

  const server = useSelector((state) => state.session.server);
  const totpForce = useSelector((state) => state.session.server.attributes.totpForce);
  const { termsUrl, privacyUrl } = server.attributes;

  const signup = !server.newServer;

  const [activationCode, setActivationCode] = useState('');
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [totpKey, setTotpKey] = useState(null);
  // email of the account created, while its confirmation is pending
  const [pendingEmail, setPendingEmail] = useState(null);

  useAsyncTask(
    async ({ signal }) => {
      if (totpForce) {
        const response = await fetchOrThrow('api/users/totp', { method: 'POST', signal });
        setTotpKey(await response.text());
      }
    },
    [totpForce, setTotpKey],
  );

  const errors = {
    activationCode: !/^[A-F0-9]{24}$/.test(activationCode),
    name: !name.trim(),
    document: !isValidCpf(cpf),
    email: !isValidEmail(email.trim()),
    phone: !isValidMobile(phone),
    password: password.length < PASSWORD_MIN_LENGTH,
    passwordConfirm: passwordConfirm !== password,
  };

  // An error shows once the field was left, not while it is being typed.
  const [left, setLeft] = useState({});
  const fieldProps = (field, message, helper) => {
    const shown = left[field] && errors[field];
    return {
      onBlur: () => setLeft((previous) => ({ ...previous, [field]: true })),
      error: shown,
      helperText: shown ? t(message) : helper,
    };
  };

  const valid = signup
    ? !Object.values(errors).some(Boolean) && (!termsUrl || termsAccepted)
    : !!name && !!password && (server.newServer || /(.+)@(.+)\.(.{2,})/.test(email));

  const handleSubmit = useCatch(async (event) => {
    event.preventDefault();
    if (!valid) {
      return;
    }
    setSubmitting(true);
    try {
      const body = signup
        ? {
            name: name.trim(),
            activationCode,
            email: email.trim(),
            password,
            document: cpf,
            phone,
            totpKey,
            // the language of the page is the language of the emails, the confirmation included
            attributes: termsUrl ? { termsAccepted: true, language } : { language },
          }
        : { name, email, password, totpKey };
      const response = await fetchOrThrow('api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const user = await response.json();
      // The login page keeps the last email typed there: it opens with this one.
      window.localStorage.setItem('loginEmail', JSON.stringify(body.email));
      dispatch(sessionActions.updateServer({ ...server, newServer: false }));
      if (user.emailVerified === false) {
        setPendingEmail(user.email);
        return;
      }
      dispatch(
        messagesActions.push({
          message: t(signup ? 'signupCreated' : 'loginCreated'),
          severity: 'success',
        }),
      );
      navigate('/login');
    } finally {
      setSubmitting(false);
    }
  });

  const totpField = totpForce && (
    <TextField
      required
      label={t('loginTotpKey')}
      name="totpKey"
      value={totpKey || ''}
      slotProps={{
        input: {
          readOnly: true,
          endAdornment: (
            <InputAdornment position="end">
              <TotpQrCodeButton email={email} totpKey={totpKey} />
            </InputAdornment>
          ),
        },
      }}
    />
  );

  if (pendingEmail) {
    return (
      <LoginLayout>
        <div className={classes.pending}>
          <MarkEmailUnreadIcon className={classes.pendingIcon} color="secondary" />
          <Typography variant="h6">{t('emailVerificationTitle')}</Typography>
          <Typography color="textSecondary">
            {t('emailVerificationSentTo')} <b>{pendingEmail}</b>. {t('emailVerificationOpenLink')}
          </Typography>
          <Button
            variant="contained"
            color="secondary"
            onClick={() => navigate('/login')}
            fullWidth
          >
            {t('loginLogin')}
          </Button>
          <ResendVerificationButton email={pendingEmail} initialWait={60} fullWidth />
        </div>
      </LoginLayout>
    );
  }

  return (
    <LoginLayout>
      <div className={classes.container}>
        <div className={classes.header}>
          {!server.newServer && (
            <IconButton color="primary" onClick={() => navigate('/login')}>
              <BackIcon />
            </IconButton>
          )}
          <Typography className={classes.title} color="primary">
            {t(signup ? 'signupTitle' : 'loginRegister')}
          </Typography>
        </div>
        {signup ? (
          <>
            <TextField
              required
              label={t('j16Code')}
              name="activationCode"
              value={activationCode}
              autoComplete="one-time-code"
              onChange={(event) => setActivationCode(event.target.value.trim().toUpperCase())}
              {...fieldProps('activationCode', 'j16Invalid', t('j16CodeHelp'))}
            />
            <TextField
              required
              label={t('signupFullName')}
              name="name"
              value={name}
              autoComplete="name"
              autoFocus
              onChange={(event) => setName(event.target.value)}
              {...fieldProps('name', 'signupNameRequired')}
            />
            <MaskedTextField
              required
              label={t('signupCpf')}
              name="document"
              value={cpf}
              onChange={setCpf}
              normalize={normalizeCpf}
              format={formatDocument}
              placeholder="000.000.000-00"
              {...fieldProps('document', 'signupCpfInvalid')}
              slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'off' } }}
            />
            <TextField
              required
              type="email"
              label={t('userEmail')}
              name="email"
              value={email}
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              {...fieldProps('email', 'driverEmailInvalid')}
            />
            <MaskedTextField
              required
              type="tel"
              label={t('signupPhone')}
              name="phone"
              value={phone}
              onChange={setPhone}
              normalize={normalizePhone}
              format={formatPhone}
              placeholder="(11) 98765-4321"
              {...fieldProps('phone', 'driverPhoneInvalid')}
              slotProps={{ htmlInput: { autoComplete: 'tel-national' } }}
            />
            <PasswordField
              required
              label={t('userPassword')}
              name="password"
              value={password}
              autoComplete="new-password"
              onChange={(event) => setPassword(event.target.value)}
              {...fieldProps('password', 'signupPasswordShort', t('signupPasswordHelp'))}
            />
            <PasswordField
              required
              label={t('signupPasswordConfirm')}
              name="passwordConfirm"
              value={passwordConfirm}
              autoComplete="new-password"
              onChange={(event) => setPasswordConfirm(event.target.value)}
              {...fieldProps('passwordConfirm', 'signupPasswordMismatch')}
            />
            {totpField}
            {termsUrl && (
              <FormControlLabel
                className={classes.terms}
                control={
                  <Checkbox
                    className={classes.termsCheckbox}
                    checked={termsAccepted}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                  />
                }
                label={
                  <Typography variant="body2">
                    {t('signupTermsAccept')}{' '}
                    <Link href={termsUrl} target="_blank" rel="noopener">
                      {t('userTerms')}
                    </Link>
                    {privacyUrl && (
                      <>
                        {` ${t('signupTermsAnd')} `}
                        <Link href={privacyUrl} target="_blank" rel="noopener">
                          {t('userPrivacy')}
                        </Link>
                      </>
                    )}
                  </Typography>
                }
              />
            )}
          </>
        ) : (
          <>
            <TextField
              required
              label={t('sharedName')}
              name="name"
              value={name}
              autoComplete="name"
              autoFocus
              onChange={(event) => setName(event.target.value)}
            />
            <TextField
              required
              type="email"
              label={t('userEmail')}
              name="email"
              value={email}
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
            />
            <PasswordField
              required
              label={t('userPassword')}
              name="password"
              value={password}
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
            />
            {totpField}
          </>
        )}
        <Button
          variant="contained"
          color="secondary"
          onClick={handleSubmit}
          type="submit"
          disabled={submitting || !valid}
          fullWidth
        >
          {t(signup ? 'signupSubmit' : 'loginRegister')}
        </Button>
      </div>
    </LoginLayout>
  );
};

export default RegisterPage;
