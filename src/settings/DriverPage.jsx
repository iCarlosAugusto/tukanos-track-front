import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import TextField from '@mui/material/TextField';
import { Accordion, AccordionSummary, AccordionDetails, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import EditItemView from './components/EditItemView';
import EditAttributesAccordion from './components/EditAttributesAccordion';
import DriverLicensePhotos, {
  LICENSE_SIDES,
  uploadLicensePhoto,
} from './components/DriverLicensePhotos';
import DriverCustomerAccess from './components/DriverCustomerAccess';
import { useTranslation } from '../common/components/LocalizationProvider';
import MaskedTextField from '../common/components/MaskedTextField';
import {
  formatDocument,
  formatPhone,
  isValidDocument,
  isValidEmail,
  isValidMobile,
  normalizeDocument,
  normalizePhone,
} from '../common/util/renterValidation';
import SettingsMenu from './components/SettingsMenu';
import useSettingsStyles from './common/useSettingsStyles';

// Tukanos: the identifier is not in the form. The server generates it for a new driver
// (RentalService.generateDriverUniqueId) and an edit sends back the one that was loaded.

const DriverPage = () => {
  const { classes } = useSettingsStyles();
  const t = useTranslation();

  const navigate = useNavigate();

  const [item, setItem] = useState();

  // License photos chosen before a new driver exists, sent once it is saved.
  const [pendingPhotos, setPendingPhotos] = useState({});
  const [uploading, setUploading] = useState(false);

  // Email as stored on the server: the customer access invitation is sent to it.
  const [savedEmail, setSavedEmail] = useState();
  useEffect(() => {
    if (item?.id && savedEmail === undefined) {
      setSavedEmail(item.email || '');
    }
  }, [item, savedEmail]);

  // Renter fields are optional, but a filled one must be valid (the server checks it again).
  const renterErrors = {
    document: !!item?.document && !isValidDocument(item.document),
    phone: !!item?.phone && !isValidMobile(item.phone),
    email: !!item?.email?.trim() && !isValidEmail(item.email.trim()),
  };
  const renterValid = !Object.values(renterErrors).some(Boolean);

  // An error shows once the field is left, not while it is being typed. Data loaded with a problem
  // shows it right away.
  const [focusedField, setFocusedField] = useState(null);
  const renterFieldProps = (field, message) => ({
    onFocus: () => setFocusedField(field),
    onBlur: () => setFocusedField(null),
    error: renterErrors[field] && focusedField !== field,
    helperText: renterErrors[field] && focusedField !== field ? t(message) : null,
  });

  const setField = (field) => (value) => setItem((previous) => ({ ...previous, [field]: value }));

  const validate = () => item && item.name && !uploading && renterValid;

  const onItemSaved = async (saved) => {
    // Every upload answers with the driver, so this ends up with the photos that did go through.
    let current = saved;
    try {
      for (const { side } of LICENSE_SIDES) {
        if (pendingPhotos[side]) {
          current = await uploadLicensePhoto(saved.id, side, pendingPhotos[side]);
        }
      }
    } catch (error) {
      // The driver exists already: open it, so that saving again does not create a second one.
      setPendingPhotos({});
      setItem(current);
      navigate(`/settings/driver/${saved.id}`, { replace: true });
      throw error;
    }
  };

  const licenseExpired = item?.licenseExpiration && dayjs(item.licenseExpiration).isBefore(dayjs());

  return (
    <EditItemView
      endpoint="drivers"
      item={item}
      setItem={setItem}
      validate={validate}
      onItemSaved={onItemSaved}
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
            </AccordionDetails>
          </Accordion>
          {/* Opened when the loaded data has a problem, as it blocks the save button. */}
          <Accordion defaultExpanded={!renterValid}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('driverRenter')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <MaskedTextField
                value={item.document}
                onChange={setField('document')}
                normalize={normalizeDocument}
                format={formatDocument}
                label={t('driverDocument')}
                {...renterFieldProps('document', 'driverDocumentInvalid')}
                slotProps={{
                  htmlInput: {
                    autoCapitalize: 'characters',
                    autoComplete: 'off',
                    spellCheck: false,
                  },
                }}
              />
              <MaskedTextField
                type="tel"
                value={item.phone}
                onChange={setField('phone')}
                normalize={normalizePhone}
                format={formatPhone}
                label={t('driverPhone')}
                placeholder="(11) 98765-4321"
                {...renterFieldProps('phone', 'driverPhoneInvalid')}
                slotProps={{ htmlInput: { autoComplete: 'off' } }}
              />
              <TextField
                type="email"
                value={item.email || ''}
                onChange={(event) => setField('email')(event.target.value)}
                label={t('driverEmail')}
                {...renterFieldProps('email', 'driverEmailInvalid')}
                slotProps={{ htmlInput: { autoComplete: 'off', spellCheck: false } }}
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
          <Accordion>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle1">{t('driverLicensePhotos')}</Typography>
            </AccordionSummary>
            <AccordionDetails className={classes.details}>
              <DriverLicensePhotos
                item={item}
                setItem={setItem}
                pending={pendingPhotos}
                setPending={setPendingPhotos}
                onBusyChange={setUploading}
              />
            </AccordionDetails>
          </Accordion>
          {item.id && (
            <Accordion>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle1">{t('customerAccess')}</Typography>
              </AccordionSummary>
              <AccordionDetails className={classes.details}>
                <DriverCustomerAccess
                  driverId={item.id}
                  savedEmail={savedEmail}
                  currentEmail={item.email}
                />
              </AccordionDetails>
            </Accordion>
          )}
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
