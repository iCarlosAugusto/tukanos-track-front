import { List, ListSubheader } from '@mui/material';
import MapIcon from '@mui/icons-material/Map';
import AssessmentIcon from '@mui/icons-material/Assessment';
import MailOutlinedIcon from '@mui/icons-material/MailOutlined';
import TuneIcon from '@mui/icons-material/Tune';
import DrawIcon from '@mui/icons-material/Draw';
import NotificationsIcon from '@mui/icons-material/Notifications';
import FolderIcon from '@mui/icons-material/Folder';
import PersonIcon from '@mui/icons-material/Person';
import SettingsIcon from '@mui/icons-material/Settings';
import BuildIcon from '@mui/icons-material/Build';
import PeopleIcon from '@mui/icons-material/People';
import TodayIcon from '@mui/icons-material/Today';
import SendIcon from '@mui/icons-material/Send';
import RouterIcon from '@mui/icons-material/Router';
import DnsIcon from '@mui/icons-material/Dns';
import HelpIcon from '@mui/icons-material/Help';
import PaymentIcon from '@mui/icons-material/Payment';
import CampaignIcon from '@mui/icons-material/Campaign';
import CalculateIcon from '@mui/icons-material/Calculate';
import CarRentalIcon from '@mui/icons-material/CarRental';
import DashboardIcon from '@mui/icons-material/SpaceDashboard';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import GavelIcon from '@mui/icons-material/Gavel';
import PolicyIcon from '@mui/icons-material/Policy';
import PersonRemoveIcon from '@mui/icons-material/PersonRemove';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useTranslation } from '../../common/components/LocalizationProvider';
import {
  useAdministrator,
  useManager,
  useRentalAccount,
  useRestriction,
} from '../../common/util/permissions';
import { useCan } from '../../common/util/employee';
import useFeatures from '../../common/util/useFeatures';
import MenuItem from '../../common/components/MenuItem';
import { nativeEnvironment } from '../../common/components/NativeInterface';

const SettingsMenu = () => {
  const t = useTranslation();
  const location = useLocation();

  const readonly = useRestriction('readonly');
  const admin = useAdministrator();
  const manager = useManager();
  const rentalAccount = useRentalAccount();
  const financeView = useCan('finance.view');
  const userId = useSelector((state) => state.session.user.id);
  const supportLink = useSelector((state) => state.session.server.attributes.support);
  const billingLink = useSelector((state) => state.session.user.attributes.billingLink);
  const termsUrl = useSelector((state) => state.session.server.attributes.termsUrl);
  const privacyUrl = useSelector((state) => state.session.server.attributes.privacyUrl);

  const features = useFeatures();

  return (
    <>
      <List>
        {!readonly && !features.disableDrivers && rentalAccount && (
          <>
            <ListSubheader>{t('menuRental')}</ListSubheader>
            <MenuItem
              title={t('rentalToday')}
              link="/today"
              icon={<DashboardIcon />}
              selected={location.pathname === '/today'}
            />
            <MenuItem
              title={t('rentalTitle')}
              link="/settings/rentals"
              icon={<CarRentalIcon />}
              selected={location.pathname.startsWith('/settings/rental')}
            />
            {financeView && (
              <MenuItem
                title={t('rentalInstallments')}
                link="/settings/installments"
                icon={<ReceiptLongIcon />}
                selected={location.pathname.startsWith('/settings/installments')}
              />
            )}
            <MenuItem
              title={t('rentalCashier')}
              link="/settings/cashier"
              icon={<PointOfSaleIcon />}
              selected={location.pathname.startsWith('/settings/cashier')}
            />
            <MenuItem
              title={t('paymentAccount')}
              link="/settings/payment"
              icon={<AccountBalanceIcon />}
              selected={location.pathname.startsWith('/settings/payment')}
            />
          </>
        )}
        <ListSubheader>{t('menuFleet')}</ListSubheader>
        {features.disableTabs && (
          <>
            <MenuItem title={t('mapTitle')} link="/" icon={<MapIcon />} selected={false} />
            <MenuItem
              title={t('reportTitle')}
              link="/reports/combined"
              icon={<AssessmentIcon />}
              selected={false}
            />
          </>
        )}
        {!readonly && (
          <>
            <MenuItem
              title={t('deviceTitle')}
              link="/settings/devices"
              icon={<DnsIcon />}
              selected={location.pathname.startsWith('/settings/device')}
            />
            <MenuItem
              title={t('sharedGeofences')}
              link="/geofences"
              icon={<DrawIcon />}
              selected={location.pathname.startsWith('/settings/geofence')}
            />
            {!features.disableGroups && (
              <MenuItem
                title={t('settingsGroups')}
                link="/settings/groups"
                icon={<FolderIcon />}
                selected={location.pathname.startsWith('/settings/group')}
              />
            )}
            {!features.disableDrivers && (
              <MenuItem
                title={t('sharedDrivers')}
                link="/settings/drivers"
                icon={<PersonIcon />}
                selected={location.pathname.startsWith('/settings/driver')}
              />
            )}
            {!features.disableCalendars && (
              <MenuItem
                title={t('sharedCalendars')}
                link="/settings/calendars"
                icon={<TodayIcon />}
                selected={location.pathname.startsWith('/settings/calendar')}
              />
            )}
            {admin && !features.disableComputedAttributes && (
              <MenuItem
                title={t('sharedComputedAttributes')}
                link="/settings/attributes"
                icon={<CalculateIcon />}
                selected={location.pathname.startsWith('/settings/attribute')}
              />
            )}
            {!features.disableMaintenance && (
              <MenuItem
                title={t('sharedMaintenance')}
                link="/settings/maintenances"
                icon={<BuildIcon />}
                selected={location.pathname.startsWith('/settings/maintenance')}
              />
            )}
            {!features.disableSavedCommands && (
              <MenuItem
                title={t('sharedSavedCommands')}
                link="/settings/commands"
                icon={<SendIcon />}
                selected={location.pathname.startsWith('/settings/command')}
              />
            )}
          </>
        )}
        <ListSubheader>{t('menuAccount')}</ListSubheader>
        <MenuItem
          title={t('sharedPreferences')}
          link="/settings/preferences"
          icon={<TuneIcon />}
          selected={location.pathname === '/settings/preferences'}
        />
        {!readonly && (
          <>
            <MenuItem
              title={t('sharedNotifications')}
              link="/settings/notifications"
              icon={<NotificationsIcon />}
              selected={location.pathname.startsWith('/settings/notification')}
            />
            <MenuItem
              title={t('settingsUser')}
              link={`/settings/user/${userId}`}
              icon={<PersonIcon />}
              selected={location.pathname === `/settings/user/${userId}`}
            />
          </>
        )}
        {/* The store apps cannot point to a payment page outside the store (App Store 3.1.1). */}
        {billingLink && !nativeEnvironment && (
          <MenuItem title={t('userBilling')} link={billingLink} icon={<PaymentIcon />} />
        )}
        {supportLink && (
          <MenuItem title={t('settingsSupport')} link={supportLink} icon={<HelpIcon />} external />
        )}
        {termsUrl && (
          <MenuItem title={t('userTerms')} link={termsUrl} icon={<GavelIcon />} external />
        )}
        {privacyUrl && (
          <MenuItem title={t('userPrivacy')} link={privacyUrl} icon={<PolicyIcon />} external />
        )}
        {!admin && (
          <MenuItem
            title={t('userDeleteAccount')}
            link="/settings/account-deletion"
            icon={<PersonRemoveIcon />}
            selected={location.pathname === '/settings/account-deletion'}
          />
        )}
      </List>
      {manager && (
        <>
          <List>
            <ListSubheader>{t('menuAdmin')}</ListSubheader>
            {admin && (
              <MenuItem
                title={t('j16Invite')}
                link="/settings/j16"
                icon={<MailOutlinedIcon />}
                selected={location.pathname === '/settings/j16'}
              />
            )}
            {admin && (
              <MenuItem
                title={t('settingsProtocols')}
                link="/settings/protocols"
                icon={<RouterIcon />}
                selected={location.pathname === '/settings/protocols'}
              />
            )}
            <MenuItem
              title={t('serverAnnouncement')}
              link="/settings/announcement"
              icon={<CampaignIcon />}
              selected={location.pathname === '/settings/announcement'}
            />
            {admin && (
              <MenuItem
                title={t('settingsServer')}
                link="/settings/server"
                icon={<SettingsIcon />}
                selected={location.pathname === '/settings/server'}
              />
            )}
            <MenuItem
              title={t('settingsUsers')}
              link="/settings/users"
              icon={<PeopleIcon />}
              selected={
                location.pathname.startsWith('/settings/user') &&
                location.pathname !== `/settings/user/${userId}`
              }
            />
          </List>
        </>
      )}
    </>
  );
};

export default SettingsMenu;
