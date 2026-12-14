import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Alert, Button, Container, Stack, TextField, Typography } from '@mui/material';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useCatch } from '../reactHelper';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { isValidEmail } from '../common/util/renterValidation';

const J16InvitationPage = () => {
  const t = useTranslation();
  const { registration, emailEnabled } = useSelector((state) => state.session.server);
  const [imei, setImei] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const enabled = registration && emailEnabled;
  const valid = /^[0-9]{15}$/.test(imei) && isValidEmail(email.trim());

  const submit = useCatch(async (event) => {
    event.preventDefault();
    if (!valid || !enabled || sending) {
      return;
    }
    setSending(true);
    setSent(false);
    try {
      await fetchOrThrow('api/users/j16', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imei, email: email.trim() }),
      });
      setSent(true);
      setEmail('');
      setImei('');
    } finally {
      setSending(false);
    }
  });

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'j16Invite']}>
      <Container maxWidth="xs">
        <Stack
          component="form"
          spacing={2}
          sx={{ mt: 3 }}
          onSubmit={submit}
          onChange={() => setSent(false)}
        >
          <Typography variant="h6">{t('j16Invite')}</Typography>
          <Typography variant="body2">{t('j16Instructions')}</Typography>
          {!enabled && <Alert severity="warning">{t('j16Disabled')}</Alert>}
          {sent && <Alert severity="success">{t('j16Sent')}</Alert>}
          <TextField
            required
            label={t('j16Imei')}
            value={imei}
            disabled={sending}
            slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]{15}' } }}
            onChange={(event) => setImei(event.target.value.trim())}
          />
          <TextField
            required
            type="email"
            label={t('j16Email')}
            value={email}
            disabled={sending}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" variant="contained" disabled={!valid || !enabled || sending}>
            {t('j16Send')}
          </Button>
        </Stack>
      </Container>
    </PageLayout>
  );
};

export default J16InvitationPage;
