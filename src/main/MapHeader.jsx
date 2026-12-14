import { useState } from 'react';
import { Avatar, Badge, Box, IconButton, SvgIcon, Tooltip, Typography } from '@mui/material';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import { useSelector } from 'react-redux';
import AccountMenu from '../common/components/AccountMenu';
import { useTranslation } from '../common/components/LocalizationProvider';
import useFeatures from '../common/util/useFeatures';
import useLogout from '../common/util/useLogout';
import EventsDrawer from './EventsDrawer';

const MapHeader = ({ showAccount }) => {
  const t = useTranslation();
  const { disableEvents } = useFeatures();
  const logout = useLogout();
  const connected = useSelector((state) => state.session.socket);
  const eventsCount = useSelector((state) => state.events.items.length);
  const name = useSelector((state) => state.session.user.name);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [accountAnchor, setAccountAnchor] = useState(null);

  const initials = name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();

  return (
    <Box
      component="header"
      sx={{
        display: 'flex',
        flexShrink: 0,
        alignItems: 'center',
        gap: '14px',
        px: 2.5,
        py: 1.25,
        minHeight: 61,
        borderBottom: 1,
        borderColor: 'divider',
        bgcolor: 'background.default',
        '@media print': { display: 'none' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', mr: 'auto' }}>
        <SvgIcon viewBox="0 0 28 28" color="primary" sx={{ fontSize: 26 }}>
          <circle cx="14" cy="14" r="12" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="m14 14-6 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="14" cy="14" r="2.4" />
        </SvgIcon>
        <Typography variant="h5" component="span" sx={{ fontSize: 21, letterSpacing: 0 }}>
          TUKANOS
          <Box component="span" sx={{ color: 'primary.main' }}>
            TRACK
          </Box>
        </Typography>
      </Box>
      <Typography
        component="span"
        role="status"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          color: connected ? 'primary.main' : 'text.secondary',
          fontFamily: (theme) => theme.typography.fontFamilyMono,
          fontSize: 12,
        }}
      >
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'currentColor' }} />
        {t(connected ? 'mapConnectionLive' : 'mapConnectionOffline')}
      </Typography>
      {!disableEvents && (
        <>
          <Tooltip title={t('mapAlerts')}>
            <IconButton
              onClick={() => setEventsOpen(true)}
              aria-label={t('mapAlerts')}
              sx={{ width: 40, height: 40, border: 1, borderColor: 'divider' }}
            >
              <Badge
                color="secondary"
                badgeContent={eventsCount}
                sx={{
                  '& .MuiBadge-badge': {
                    top: -1,
                    right: -8,
                    fontFamily: (theme) => theme.typography.fontFamilyMono,
                    fontSize: 10,
                  },
                }}
              >
                <NotificationsNoneIcon sx={{ fontSize: 18 }} />
              </Badge>
            </IconButton>
          </Tooltip>
          <EventsDrawer open={eventsOpen} onClose={() => setEventsOpen(false)} />
        </>
      )}
      {showAccount && (
        <>
          <Tooltip title={t('settingsUser')}>
            <IconButton
              onClick={(event) => setAccountAnchor(event.currentTarget)}
              aria-label={t('settingsUser')}
              aria-haspopup="menu"
              aria-expanded={Boolean(accountAnchor)}
              sx={{ p: 0 }}
            >
              <Avatar
                sx={{
                  width: 38,
                  height: 38,
                  bgcolor: 'divider',
                  color: 'text.primary',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {initials}
              </Avatar>
            </IconButton>
          </Tooltip>
          <AccountMenu
            anchorEl={accountAnchor}
            onClose={() => setAccountAnchor(null)}
            onLogout={logout}
          />
        </>
      )}
    </Box>
  );
};

export default MapHeader;
