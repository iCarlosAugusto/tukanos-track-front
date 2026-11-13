import { useState } from 'react';
import dayjs from 'dayjs';
import TextField from '@mui/material/TextField';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Typography,
  InputAdornment,
  IconButton,
  Tooltip,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import EditItemView from './components/EditItemView';
import EditAttributesAccordion from './components/EditAttributesAccordion';
import { useTranslation } from '../common/components/LocalizationProvider';
import SettingsMenu from './components/SettingsMenu';
import useSettingsStyles from './common/useSettingsStyles';

// Tukanos: renters usually have no RFID card, so the identifier can be generated. It must not be
// the document: identifiers are unique across the whole server, documents only per account.
const generateUniqueId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return `LOC-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
};

const DriverPage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const [item, setItem] = useState();

  const validate = () => item && item.name && item.uniqueId;

  const licenseExpired = item?.licenseExpiration && dayjs(item.licenseExpiration).isBefore(dayjs());

  return (
    <EditItemView
      endpoint="drivers"
      item={item}
      setItem={setItem}
      validate={validate}
      menu={<SettingsMenu />}
      breadcrumbs={['settingsTitle', 'sharedDriver']}
    >
      {item && (
        <>
          <Accordion defaultExpanded>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('sharedRequired')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <TextField
                value={item.name || ''}
                onChange={(event) => setItem({ ...item, name: event.target.value })}
                label={t('sharedName')}
              />
              <TextField
                value={item.uniqueId || ''}
                onChange={(event) => setItem({ ...item, uniqueId: event.target.value })}
                label={t('deviceIdentifier')}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <Tooltip title={t('driverGenerateId')}>
                          <IconButton
                            edge="end"
                            onClick={() => setItem({ ...item, uniqueId: generateUniqueId() })}
                          >
                            <AutorenewIcon />
                          </IconButton>
                        </Tooltip>
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </AccordionDetails>
          </Accordion>
          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('driverRenter')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <TextField
                value={item.document || ''}
                onChange={(event) => setItem({ ...item, document: event.target.value })}
                label={t('driverDocument')}
              />
              <TextField
                value={item.phone || ''}
                onChange={(event) => setItem({ ...item, phone: event.target.value })}
                label={t('driverPhone')}
              />
              <TextField
                type="email"
                value={item.email || ''}
                onChange={(event) => setItem({ ...item, email: event.target.value })}
                label={t('driverEmail')}
              />
              <TextField
                value={item.licenseNumber || ''}
                onChange={(event) => setItem({ ...item, licenseNumber: event.target.value })}
                label={t('driverLicenseNumber')}
              />
              <TextField
                type="date"
                value={
                  item.licenseExpiration
                    ? dayjs(item.licenseExpiration).locale('en').format('YYYY-MM-DD')
                    : ''
                }
                onChange={(event) =>
                  setItem({
                    ...item,
                    licenseExpiration: event.target.value
                      ? dayjs(event.target.value).toISOString()
                      : null,
                  })
                }
                label={t('driverLicenseExpiration')}
                error={licenseExpired}
                helperText={licenseExpired ? t('driverLicenseExpired') : null}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </AccordionDetails>
          </Accordion>
          <EditAttributesAccordion
            attributes={item.attributes}
            setAttributes={(attributes) => setItem({ ...item, attributes })}
            definitions={{}}
          />
        </>
      )}
    </EditItemView>
  );
};

export default DriverPage;
