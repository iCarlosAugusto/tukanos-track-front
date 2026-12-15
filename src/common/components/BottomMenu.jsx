import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate, useLocation } from 'react-router-dom';
import { Paper, BottomNavigation, BottomNavigationAction, Badge, Tooltip } from '@mui/material';

import PersonIcon from '@mui/icons-material/Person';
import ExitToAppIcon from '@mui/icons-material/ExitToApp';

import { useTranslation } from './LocalizationProvider';
import { useRestriction } from '../util/permissions';
import AccountMenu from './AccountMenu';
import useLogout from '../util/useLogout';
import { useRentalHome } from '../util/rentalHome';
import { MapPinIcon, ReportsIcon, SettingsIcon, TodayIcon } from './NavigationIcons';

// Tukanos: `vertical` is the icon rail on the left of the desktop map.
const RailAction = ({ vertical, label, ...props }) => {
  const action = (
    <BottomNavigationAction label={vertical ? undefined : label} aria-label={label} {...props} />
  );
  return vertical ? (
    <Tooltip title={label} placement="right">
      {action}
    </Tooltip>
  ) : (
    action
  );
};

const BottomMenu = ({ vertical = false, hideAccount = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useLogout();
  const t = useTranslation();

  const readonly = useRestriction('readonly');
  const rentalHome = useRentalHome();
  const disableReports = useRestriction('disableReports');
  const devices = useSelector((state) => state.devices.items);
  const user = useSelector((state) => state.session.user);
  const socket = useSelector((state) => state.session.socket);
  const selectedDeviceId = useSelector((state) => state.devices.selectedId);

  const [anchorEl, setAnchorEl] = useState(null);

  const currentSelection = () => {
    if (location.pathname === `/settings/user/${user.id}`) {
      return 'account';
    }
    if (location.pathname.startsWith('/settings')) {
      return 'settings';
    }
    if (location.pathname.startsWith('/reports')) {
      return 'reports';
    }
    if (location.pathname === '/') {
      return 'map';
    }
    if (location.pathname === '/today') {
      return 'today';
    }
    return null;
  };

  const handleSelection = (event, value) => {
    switch (value) {
      case 'today':
        navigate('/today');
        break;
      case 'map':
        navigate('/');
        break;
      case 'reports': {
        let id = selectedDeviceId;
        if (id == null) {
          const deviceIds = Object.keys(devices);
          if (deviceIds.length === 1) {
            id = deviceIds[0];
          }
        }

        if (id != null) {
          navigate(`/reports/combined?deviceId=${id}`);
        } else {
          navigate('/reports/combined');
        }
        break;
      }
      case 'settings':
        navigate('/settings/preferences?menu=true');
        break;
      case 'account':
        setAnchorEl(event.currentTarget);
        break;
      case 'logout':
        logout();
        break;
      default:
        break;
    }
  };

  return (
    <Paper
      square
      elevation={vertical ? 0 : 3}
      sx={vertical ? { height: '100%', borderRight: 1, borderColor: 'divider' } : undefined}
    >
      <BottomNavigation
        value={currentSelection()}
        onChange={handleSelection}
        showLabels={!vertical}
        sx={{
          '& .MuiBottomNavigationAction-root': { minWidth: 0, px: 0.5 },
          ...(vertical && {
            flexDirection: 'column',
            justifyContent: 'flex-start',
            height: 'auto',
            width: 72,
            gap: 1,
            py: 1.5,
            backgroundColor: 'transparent',
            '& .MuiBottomNavigationAction-root': { minWidth: 0, flex: 'none', py: 1.5 },
            '& .MuiBottomNavigationAction-label': { display: 'none' },
          }),
        }}
      >
        {rentalHome && (
          <RailAction
            vertical={vertical}
            label={t('rentalToday')}
            icon={<TodayIcon />}
            value="today"
          />
        )}
        <RailAction
          vertical={vertical}
          label={t('mapTitle')}
          icon={
            <Badge color="error" variant="dot" overlap="circular" invisible={socket !== false}>
              <MapPinIcon />
            </Badge>
          }
          value="map"
        />
        {!disableReports && (
          <RailAction
            vertical={vertical}
            label={t('reportTitle')}
            icon={<ReportsIcon />}
            value="reports"
          />
        )}
        {!readonly && (
          <RailAction
            vertical={vertical}
            label={t('settingsTitle')}
            icon={<SettingsIcon />}
            value="settings"
          />
        )}
        {!hideAccount &&
          (readonly ? (
            <RailAction
              vertical={vertical}
              label={t('loginLogout')}
              icon={<ExitToAppIcon />}
              value="logout"
            />
          ) : (
            <RailAction
              vertical={vertical}
              label={t('settingsUser')}
              icon={<PersonIcon />}
              value="account"
            />
          ))}
      </BottomNavigation>
      <AccountMenu anchorEl={anchorEl} onClose={() => setAnchorEl(null)} onLogout={logout} />
    </Paper>
  );
};

export default BottomMenu;
