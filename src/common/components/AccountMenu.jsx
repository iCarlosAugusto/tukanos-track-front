import { Menu, MenuItem, Typography } from '@mui/material';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from './LocalizationProvider';
import { useRestriction } from '../util/permissions';

const AccountMenu = ({ anchorEl, onClose, onLogout }) => {
  const navigate = useNavigate();
  const t = useTranslation();
  const readonly = useRestriction('readonly');
  const userId = useSelector((state) => state.session.user.id);

  const handleAccount = () => {
    onClose();
    navigate(`/settings/user/${userId}`);
  };

  const handleLogout = () => {
    onClose();
    onLogout();
  };

  return (
    <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={onClose}>
      {!readonly && (
        <MenuItem onClick={handleAccount}>
          <Typography color="textPrimary">{t('settingsUser')}</Typography>
        </MenuItem>
      )}
      <MenuItem onClick={handleLogout}>
        <Typography color="error">{t('loginLogout')}</Typography>
      </MenuItem>
    </Menu>
  );
};

export default AccountMenu;
