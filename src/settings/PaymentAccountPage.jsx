import { useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  Chip,
  CircularProgress,
  Container,
  Dialog,
  DialogActions,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import useSettingsStyles from './common/useSettingsStyles';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useRestriction } from '../common/util/permissions';
import { useAsyncTask, useCatch } from '../reactHelper';
import { messagesActions } from '../store';

// Tukanos: the rental company connects its account at a payment gateway (PaymentAccountResource on
// the server). Renters pay their installments online only while the account is active. Secrets are
// never sent back by the server: an empty field keeps the stored value.

const providerLabels = { efi: 'paymentProviderEfi', teste: 'paymentProviderTest' };

const statusColors = { active: 'success', pending: 'warning', error: 'error' };

const fieldLabels = {
  environment: 'paymentEnvironment',
  clientId: 'paymentClientId',
  clientSecret: 'paymentClientSecret',
  pixKey: 'paymentPixKey',
  certificate: 'paymentCertificate',
};

// The server explains the account state in English; the known cases are translated here, and the
// gateway's own words follow after a colon.
const knownStates = [
  ['The server has no public address', 'paymentNoPublicAddress', false],
  ['Test gateway', 'paymentTestGatewayNote', false],
  ['The certificate could not be opened', 'paymentCertificateInvalid', false],
  ['Webhook not registered', 'paymentWebhookFailed', true],
];

const statusText = (message, t) => {
  if (message.startsWith('Missing: ')) {
    const fields = message.substring('Missing: '.length).split(', ');
    return [
      t('paymentMissing'),
      fields.map((field) => t(fieldLabels[field] || field)).join(', '),
    ].join(' ');
  }
  const known = knownStates.find(([prefix]) => message.startsWith(prefix));
  if (!known) {
    return message;
  }
  const [, key, withDetail] = known;
  return withDetail
    ? [t(key), message.substring(message.indexOf(':') + 1).trim()].join(' ')
    : t(key);
};

const PaymentAccountPage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();
  const dispatch = useDispatch();
  const userId = useSelector((state) => state.session.user.id);
  const readonly = useRestriction('readonly');

  const [account, setAccount] = useState();
  const [provider, setProvider] = useState('');
  const [settings, setSettings] = useState({});
  const [secrets, setSecrets] = useState({});
  const [certificate, setCertificate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const fileRef = useRef();

  const load = (value) => {
    setAccount(value);
    setProvider(value.provider || value.providers[0] || '');
    setSettings(value.settings || {});
    setSecrets({});
    setCertificate(null);
  };

  useAsyncTask(async ({ signal }) => {
    const response = await fetchOrThrow('api/payments/account', { signal });
    load(await response.json());
  }, []);

  // Employees see the account of their company; only the company user changes it.
  const editable = account && !readonly && account.userId === userId;
  const efi = provider === 'efi';
  const secretSet = (key) => account?.provider === provider && account.secrets.includes(key);

  const setSetting = (key) => (event) => setSettings({ ...settings, [key]: event.target.value });
  const setSecret = (key) => (event) => setSecrets({ ...secrets, [key]: event.target.value });

  const handleSave = useCatch(async () => {
    setBusy(true);
    try {
      let response = await fetchOrThrow('api/payments/account', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, settings, secrets }),
      });
      if (certificate) {
        response = await fetchOrThrow('api/payments/account/secrets/certificate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-pkcs12' },
          body: certificate,
        });
      }
      response = await fetchOrThrow('api/payments/account/activate', { method: 'POST' });
      const result = await response.json();
      load(result);
      if (result.status === 'active') {
        dispatch(
          messagesActions.push({ message: t('paymentAccountActivated'), severity: 'success' }),
        );
      }
    } finally {
      setBusy(false);
    }
  });

  const handleRemove = useCatch(async () => {
    setRemoving(false);
    await fetchOrThrow('api/payments/account', { method: 'DELETE' });
    const response = await fetchOrThrow('api/payments/account');
    load(await response.json());
  });

  const secretProps = (key, label) => ({
    type: 'password',
    value: secrets[key] || '',
    onChange: setSecret(key),
    label: t(label),
    placeholder: secretSet(key) ? t('paymentSecretSaved') : '',
    helperText: secretSet(key) ? t('paymentSecretKeep') : null,
    disabled: !editable,
    slotProps: { inputLabel: { shrink: true }, htmlInput: { autoComplete: 'new-password' } },
  });

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'paymentAccount']}>
      <Container maxWidth="xs" className={classes.container}>
        {!account ? (
          <CircularProgress />
        ) : (
          <>
            <Accordion defaultExpanded>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle1">{t('paymentAccount')}</Typography>
              </AccordionSummary>
              <AccordionDetails className={classes.details}>
                <Typography variant="body2" color="textSecondary">
                  {t('paymentAccountHelp')}
                </Typography>
                {account.configured && (
                  <div>
                    <Chip
                      size="small"
                      color={statusColors[account.status] || 'default'}
                      label={t(`paymentStatus_${account.status}`)}
                    />
                  </div>
                )}
                {account.statusMessage && (
                  <Alert severity={account.status === 'error' ? 'error' : 'info'}>
                    {statusText(account.statusMessage, t)}
                  </Alert>
                )}
                {account.status === 'active' && !account.webhook && provider !== 'teste' && (
                  <Typography variant="caption" color="textSecondary">
                    {t('paymentNoWebhook')}
                  </Typography>
                )}
                {!editable && account.userId !== userId && (
                  <Alert severity="info">{t('paymentCompanyOnly')}</Alert>
                )}
                <FormControl fullWidth disabled={!editable}>
                  <InputLabel>{t('paymentProvider')}</InputLabel>
                  <Select
                    label={t('paymentProvider')}
                    value={provider}
                    onChange={(event) => setProvider(event.target.value)}
                  >
                    {account.providers.map((name) => (
                      <MenuItem key={name} value={name}>
                        {providerLabels[name] ? t(providerLabels[name]) : name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                {efi && (
                  <>
                    <FormControl fullWidth disabled={!editable}>
                      <InputLabel>{t('paymentEnvironment')}</InputLabel>
                      <Select
                        label={t('paymentEnvironment')}
                        value={settings.environment || ''}
                        onChange={setSetting('environment')}
                      >
                        <MenuItem value="homologation">
                          {t('paymentEnvironmentHomologation')}
                        </MenuItem>
                        <MenuItem value="production">{t('paymentEnvironmentProduction')}</MenuItem>
                      </Select>
                    </FormControl>
                    <TextField
                      label={t('paymentClientId')}
                      value={settings.clientId || ''}
                      onChange={setSetting('clientId')}
                      disabled={!editable}
                      slotProps={{ htmlInput: { autoComplete: 'off', spellCheck: false } }}
                    />
                    <TextField {...secretProps('clientSecret', 'paymentClientSecret')} />
                    <TextField
                      label={t('paymentPixKey')}
                      value={settings.pixKey || ''}
                      onChange={setSetting('pixKey')}
                      disabled={!editable}
                      helperText={t('paymentPixKeyHelp')}
                      slotProps={{ htmlInput: { autoComplete: 'off', spellCheck: false } }}
                    />
                    <div>
                      <Button
                        variant="outlined"
                        startIcon={<UploadFileIcon />}
                        onClick={() => fileRef.current.click()}
                        disabled={!editable}
                      >
                        {t('paymentCertificate')}
                      </Button>
                      <Typography
                        variant="caption"
                        color="textSecondary"
                        component="p"
                        sx={{ mt: 0.5 }}
                      >
                        {certificate
                          ? certificate.name
                          : secretSet('certificate')
                            ? t('paymentCertificateSaved')
                            : t('paymentCertificateHelp')}
                      </Typography>
                      <input
                        ref={fileRef}
                        type="file"
                        accept=".p12,application/x-pkcs12"
                        hidden
                        onChange={(event) => {
                          setCertificate(event.target.files[0] || null);
                          event.target.value = '';
                        }}
                      />
                    </div>
                    <TextField
                      {...secretProps('certificatePassword', 'paymentCertificatePassword')}
                    />
                  </>
                )}
              </AccordionDetails>
            </Accordion>
            {editable && (
              <div className={classes.buttons}>
                {account.configured && (
                  <Button
                    color="error"
                    variant="outlined"
                    onClick={() => setRemoving(true)}
                    disabled={busy}
                  >
                    {t('sharedRemove')}
                  </Button>
                )}
                <Button
                  color="primary"
                  variant="contained"
                  onClick={handleSave}
                  disabled={busy || !provider}
                  startIcon={busy ? <CircularProgress size={16} /> : null}
                >
                  {t('paymentSaveActivate')}
                </Button>
              </div>
            )}
          </>
        )}
      </Container>
      <Dialog open={removing} onClose={() => setRemoving(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{t('paymentRemoveConfirm')}</DialogTitle>
        <DialogActions>
          <Button onClick={() => setRemoving(false)} autoFocus>
            {t('sharedCancel')}
          </Button>
          <Button color="error" onClick={handleRemove}>
            {t('sharedRemove')}
          </Button>
        </DialogActions>
      </Dialog>
    </PageLayout>
  );
};

export default PaymentAccountPage;
