import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Alert } from '@mui/material';
import { useAsyncTask } from '../../reactHelper';
import { useLocalization, useTranslation } from '../../common/components/LocalizationProvider';
import fetchOrThrow from '../../common/util/fetchOrThrow';

const J16Trial = () => {
  const t = useTranslation();
  const { language } = useLocalization();
  const status = useSelector(
    (state) => state.devices.items[state.session.user.trialDeviceId]?.status,
  );
  const [account, setAccount] = useState(null);
  useAsyncTask(
    async ({ signal }) => {
      if (!status) {
        return;
      }
      const response = await fetchOrThrow('api/session', { signal });
      const user = await response.json();
      setAccount({ ...user, expired: new Date(user.trialEndsAt).getTime() <= Date.now() });
    },
    [status],
  );
  if (!account || account.isPremium) {
    return null;
  }
  const end = account.trialEndsAt && new Date(account.trialEndsAt);
  let message = t('j16Waiting');
  if (end) {
    message = !account.expired
      ? t('j16Until').replace('{date}', end.toLocaleString(language.replace('_', '-')))
      : t('j16Expired');
  }
  return (
    <Alert severity="info" sx={{ mb: 2 }}>
      {message}
    </Alert>
  );
};

export default J16Trial;
