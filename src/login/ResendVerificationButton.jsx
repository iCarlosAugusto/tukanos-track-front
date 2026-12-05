import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Button } from '@mui/material';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useCatch } from '../reactHelper';
import { messagesActions } from '../store';
import fetchOrThrow from '../common/util/fetchOrThrow';

// Tukanos: sends the email confirmation link of a sign-up again. The server sends it at most once a
// minute (EmailVerification) and answers the same whether or not the email has a pending sign-up.
const WAIT_SECONDS = 60;

const ResendVerificationButton = ({ email, initialWait = 0, ...props }) => {
  const dispatch = useDispatch();
  const t = useTranslation();

  const [wait, setWait] = useState(initialWait);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (wait <= 0) {
      return undefined;
    }
    const timeout = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timeout);
  }, [wait]);

  const handleClick = useCatch(async () => {
    setSending(true);
    try {
      await fetchOrThrow('api/email/resend', {
        method: 'POST',
        body: new URLSearchParams({ email: email.trim() }),
      });
      dispatch(messagesActions.push({ message: t('emailVerificationSent'), severity: 'success' }));
      setWait(WAIT_SECONDS);
    } finally {
      setSending(false);
    }
  });

  return (
    <Button onClick={handleClick} disabled={sending || wait > 0 || !email?.trim()} {...props}>
      {wait > 0 ? `${t('emailVerificationResend')} (${wait}s)` : t('emailVerificationResend')}
    </Button>
  );
};

export default ResendVerificationButton;
