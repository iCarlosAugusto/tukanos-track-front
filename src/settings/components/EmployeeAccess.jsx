import { useSelector } from 'react-redux';
import {
  Autocomplete,
  Box,
  Checkbox,
  FormControlLabel,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { modules } from '../../common/util/employee';

const labels = {
  view: 'employeeView',
  create: 'sharedAdd',
  edit: 'sharedEdit',
  delete: 'sharedRemove',
};

const EmployeeAccess = ({ item, setItem }) => {
  const t = useTranslation();
  const access = item.employeeAccess || { scope: 'devices', ids: [], grants: [] };
  const { scope, ids, grants } = access;
  const options = Object.values(
    useSelector((state) => (scope === 'groups' ? state.groups.items : state.devices.items)),
  );
  const update = (changes) => setItem({ ...item, employeeAccess: { ...access, ...changes } });
  const toggle = (module, action, checked) => {
    const grant = `${module}.${action}`;
    const next = new Set(grants);
    if (checked) {
      next.add(`${module}.view`);
      next.add(grant);
    } else if (action === 'view') {
      grants.filter((key) => key.startsWith(`${module}.`)).forEach((key) => next.delete(key));
    } else {
      next.delete(grant);
    }
    update({ grants: [...next] });
  };
  return (
    <Box sx={{ display: 'grid', gap: 2, py: 2 }}>
      <Typography variant="h6">{t('employeeAccess')}</Typography>
      <Typography variant="body2">{t('employeeHint')}</Typography>
      <TextField
        select
        label={t('employeeScope')}
        value={scope}
        onChange={(event) =>
          update({
            scope: event.target.value,
            ids: [],
            grants: grants.filter((key) => key !== 'devices.create'),
          })
        }
      >
        <MenuItem value="all">{t('employeeAll')}</MenuItem>
        <MenuItem value="groups">{t('employeeGroups')}</MenuItem>
        <MenuItem value="devices">{t('employeeDevices')}</MenuItem>
      </TextField>
      {scope !== 'all' && (
        <Autocomplete
          multiple
          options={options}
          getOptionLabel={(option) => option.name}
          value={options.filter((option) => ids.includes(option.id))}
          onChange={(_, selected) => update({ ids: selected.map((option) => option.id) })}
          renderInput={(params) => (
            <TextField
              {...params}
              label={t(scope === 'groups' ? 'employeeGroups' : 'employeeDevices')}
            />
          )}
        />
      )}
      {modules.map(([module, title, actions]) => (
        <Box key={module}>
          <Typography variant="subtitle2">{t(title)}</Typography>
          {actions.map((action) => (
            <FormControlLabel
              key={action}
              label={t(
                module === 'finance' && action === 'create' ? 'employeeEntry' : labels[action],
              )}
              control={
                <Checkbox
                  checked={grants.includes(`${module}.${action}`)}
                  disabled={module === 'devices' && action === 'create' && scope !== 'all'}
                  onChange={(_, checked) => toggle(module, action, checked)}
                />
              }
            />
          ))}
        </Box>
      ))}
    </Box>
  );
};

export default EmployeeAccess;
