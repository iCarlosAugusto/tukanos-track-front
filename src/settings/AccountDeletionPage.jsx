import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Alert, Button, Container, Stack, TextField, Typography } from '@mui/material';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import { useTranslation } from '../common/components/LocalizationProvider';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import { useCatch } from '../reactHelper';
import useSettingsStyles from './common/useSettingsStyles';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useManager, useRestriction } from '../common/util/permissions';
import { nativePostMessage } from '../common/components/NativeInterface';
import { sessionActions } from '../store';

// The App Store and Play require that a user can start deleting the account inside the app.
// A rental company (manager) or a read-only user only asks for it: contracts, payments and the
// staff accounts depend on it, so an administrator finishes the deletion.
const AccountDeletionPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const user = useSelector((state) => state.session.user);
  const manager = useManager();
  const readonly = useRestriction('readonly');
  const onlyRequest = manager || readonly;

  const [email, setEmail] = useState('');
  const [requested, setRequested] = useState(Boolean(user.attributes.deletionRequested));

  const emailMatches = email.trim().toLowerCase() === user.email.toLowerCase();

  const handleDelete = useCatch(async () => {
    await fetchOrThrow(`api/users/${user.id}`, { method: 'DELETE' });
    nativePostMessage('logout');
    navigate('/login');
    dispatch(sessionActions.updateUser(null));
  });

  const handleRequest = useCatch(async () => {
    await fetchOrThrow('api/users/deletion', { method: 'POST' });
    setRequested(true);
  });

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'userDeleteAccount']}>
      <Container maxWidth="xs" className={classes.container}>
        <Stack spacing={2}>
          <Typography variant="h6">{t('userDeleteAccount')}</Typography>
          {requested ? (
            <Alert severity="success">{t('accountDeletionRequested')}</Alert>
          ) : (
            <>
              <Typography variant="body2">
                {t(onlyRequest ? 'accountDeletionRequestInfo' : 'accountDeletionInfo')}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                {t('accountDeletionRetention')}
              </Typography>
              <TextField
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                label={t('accountDeletionConfirmEmail')}
                autoComplete="off"
              />
              <Button
                variant="contained"
                color="error"
                startIcon={<DeleteForeverIcon />}
                disabled={!emailMatches}
                onClick={onlyRequest ? handleRequest : handleDelete}
              >
                {t(onlyRequest ? 'accountDeletionRequest' : 'userDeleteAccount')}
              </Button>
            </>
          )}
        </Stack>
      </Container>
    </PageLayout>
  );
};

export default AccountDeletionPage;
