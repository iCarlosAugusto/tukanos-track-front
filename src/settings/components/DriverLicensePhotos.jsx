import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { makeStyles } from 'tss-react/mui';
import {
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import AddAPhotoIcon from '@mui/icons-material/AddAPhoto';
import CachedIcon from '@mui/icons-material/Cached';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useRestriction } from '../../common/util/permissions';
import compressImage from '../../common/util/compressImage';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import { messagesActions } from '../../store';

// Tukanos: photos of the renter's driver's license (CNH), front and back. On an existing driver a
// photo is sent as soon as it is chosen; on a new one it waits in `pending` until the driver is
// saved (see DriverPage), as the server needs the driver id.

export const LICENSE_SIDES = [
  { side: 'front', field: 'licenseFrontImage', label: 'driverLicenseFront' },
  { side: 'back', field: 'licenseBackImage', label: 'driverLicenseBack' },
];

export const uploadLicensePhoto = async (driverId, side, blob) => {
  const response = await fetchOrThrow(`api/drivers/${driverId}/license/${side}`, {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'image/jpeg' },
    body: blob,
  });
  return response.json();
};

const useStyles = makeStyles()((theme) => ({
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: theme.spacing(2),
  },
  slot: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
    minWidth: 0,
  },
  frame: {
    position: 'relative',
    width: '100%',
    aspectRatio: '3 / 2',
    borderRadius: theme.shape.borderRadius,
    overflow: 'hidden',
    backgroundColor: theme.palette.action.hover,
  },
  frameEmpty: {
    border: `1px dashed ${theme.palette.divider}`,
    backgroundColor: 'transparent',
    color: theme.palette.text.secondary,
    '&:hover': {
      borderColor: theme.palette.primary.main,
      color: theme.palette.primary.main,
    },
  },
  thumbnail: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    display: 'block',
  },
  empty: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    padding: theme.spacing(1),
    textAlign: 'center',
  },
  overlay: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  // Text only: with icons, two buttons do not fit side by side under a photo on a phone.
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: theme.spacing(0.5),
    '& > *': {
      minWidth: 0,
    },
  },
  hiddenInput: {
    display: 'none',
  },
  viewerTitle: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing(1),
    paddingRight: theme.spacing(1),
  },
  viewer: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    backgroundColor: theme.palette.grey[900],
    cursor: 'zoom-in',
  },
  viewerZoomed: {
    display: 'block',
    overflow: 'auto',
    cursor: 'zoom-out',
  },
  viewerImage: {
    display: 'block',
    maxWidth: '100%',
    maxHeight: 'calc(100vh - 160px)',
    objectFit: 'contain',
  },
  viewerImageZoomed: {
    maxWidth: 'none',
    maxHeight: 'none',
  },
}));

// A blob chosen for a driver that is not saved yet has no server URL.
const useObjectUrl = (blob) => {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }
    const value = URL.createObjectURL(blob);
    setUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [blob]);
  return url;
};

const LicensePhotoSlot = ({ label, src, busy, readonly, onChoose, onView, onRemove }) => {
  const { classes, cx } = useStyles();
  const t = useTranslation();

  return (
    <div className={classes.slot}>
      <Typography variant="body2" color="textSecondary">
        {label}
      </Typography>
      {src ? (
        <ButtonBase className={classes.frame} onClick={onView} aria-label={t('driverLicenseView')}>
          <img src={src} alt={label} className={classes.thumbnail} />
          {busy && (
            <div className={classes.overlay}>
              <CircularProgress size={32} />
            </div>
          )}
        </ButtonBase>
      ) : (
        <ButtonBase
          className={cx(classes.frame, classes.frameEmpty)}
          onClick={onChoose}
          disabled={busy || readonly}
        >
          {busy ? (
            <CircularProgress size={32} />
          ) : (
            <div className={classes.empty}>
              <AddAPhotoIcon />
              <Typography variant="caption">
                {readonly ? t('driverLicenseNoPhoto') : t('driverLicenseAddPhoto')}
              </Typography>
            </div>
          )}
        </ButtonBase>
      )}
      {src && !readonly && (
        <div className={classes.actions}>
          <Button size="small" onClick={onChoose} disabled={busy}>
            {t('driverLicenseReplace')}
          </Button>
          <Button size="small" color="error" onClick={onRemove} disabled={busy}>
            {t('sharedRemove')}
          </Button>
        </div>
      )}
    </div>
  );
};

const LicensePhotoViewer = ({ title, src, busy, readonly, onReplace, onRemove, onClose }) => {
  const { classes, cx } = useStyles();
  const t = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  // A tap shows the photo at its real size, to read the small print of the document.
  const [zoomed, setZoomed] = useState(false);

  return (
    <Dialog open={!!src} onClose={onClose} fullScreen={fullScreen} maxWidth="lg">
      <DialogTitle className={classes.viewerTitle}>
        {title}
        <IconButton onClick={onClose} aria-label={t('sharedHide')}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent
        className={cx(classes.viewer, zoomed && classes.viewerZoomed)}
        onClick={() => setZoomed(!zoomed)}
      >
        {src && (
          <img
            src={src}
            alt={title}
            className={cx(classes.viewerImage, zoomed && classes.viewerImageZoomed)}
          />
        )}
        {busy && (
          <div className={classes.overlay}>
            <CircularProgress />
          </div>
        )}
      </DialogContent>
      {!readonly && (
        <DialogActions>
          <Button startIcon={<CachedIcon />} onClick={onReplace} disabled={busy}>
            {t('driverLicenseReplace')}
          </Button>
          <Button color="error" startIcon={<DeleteIcon />} onClick={onRemove} disabled={busy}>
            {t('sharedRemove')}
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
};

const DriverLicensePhotos = ({ item, setItem, pending, setPending, onBusyChange }) => {
  const { classes } = useStyles();
  const t = useTranslation();
  const dispatch = useDispatch();
  const readonly = useRestriction('readonly');

  const [busy, setBusy] = useState({});
  const [viewing, setViewing] = useState(null);
  const [removing, setRemoving] = useState(null);

  const cameraInputRef = useRef();
  const fileInputRef = useRef();
  // Side the picker was opened for. A ref, as the change event comes after the click handler.
  const pickingSideRef = useRef(null);
  const [menuAnchor, setMenuAnchor] = useState(null);

  // A phone gets the choice of the camera or the gallery. Elsewhere "capture" means nothing, so
  // the file picker opens right away.
  const touch = useMediaQuery('(pointer: coarse)');

  const frontPending = useObjectUrl(pending.front);
  const backPending = useObjectUrl(pending.back);
  const pendingUrls = { front: frontPending, back: backPending };

  useEffect(() => {
    onBusyChange(Object.values(busy).some(Boolean));
  }, [busy, onBusyChange]);

  const sourceOf = ({ side, field }) => {
    if (item.id) {
      // The file name changes with every upload, so a replaced photo is never shown from cache.
      return item[field]
        ? `api/drivers/${item.id}/license/${side}?v=${encodeURIComponent(item[field])}`
        : null;
    }
    return pendingUrls[side];
  };

  const showError = (error) => dispatch(messagesActions.push(error.message));

  const handleFile = async ({ side, field }, file) => {
    setBusy((previous) => ({ ...previous, [side]: true }));
    try {
      let blob;
      try {
        blob = await compressImage(file);
      } catch {
        throw new Error(t('imageErrorUnsupported'));
      }
      if (item.id) {
        const saved = await uploadLicensePhoto(item.id, side, blob);
        // Only the photo: the rest of the form may hold changes that are not saved yet.
        setItem((previous) => ({ ...previous, [field]: saved[field] }));
      } else {
        setPending((previous) => ({ ...previous, [side]: blob }));
      }
    } catch (error) {
      showError(error);
    } finally {
      setBusy((previous) => ({ ...previous, [side]: false }));
    }
  };

  const openPicker = (side, anchor) => {
    pickingSideRef.current = side;
    if (touch) {
      setMenuAnchor(anchor);
    } else {
      fileInputRef.current.click();
    }
  };

  const pickFrom = (input) => {
    setMenuAnchor(null);
    input.current.click();
  };

  const handleInputChange = (event) => {
    const [file] = event.target.files;
    // Cleared so that choosing the same file again still fires a change.
    event.target.value = '';
    const definition = LICENSE_SIDES.find(({ side }) => side === pickingSideRef.current);
    if (file && definition) {
      handleFile(definition, file);
    }
  };

  const handleRemove = async () => {
    const { side, field } = removing;
    setRemoving(null);
    setViewing(null);
    if (!item.id) {
      setPending((previous) => ({ ...previous, [side]: null }));
      return;
    }
    setBusy((previous) => ({ ...previous, [side]: true }));
    try {
      await fetchOrThrow(`api/drivers/${item.id}/license/${side}`, { method: 'DELETE' });
      setItem((previous) => ({ ...previous, [field]: null }));
    } catch (error) {
      showError(error);
    } finally {
      setBusy((previous) => ({ ...previous, [side]: false }));
    }
  };

  const viewingSide = LICENSE_SIDES.find(({ side }) => side === viewing);

  return (
    <>
      <div className={classes.grid}>
        {LICENSE_SIDES.map((definition) => (
          <LicensePhotoSlot
            key={definition.side}
            label={t(definition.label)}
            src={sourceOf(definition)}
            busy={!!busy[definition.side]}
            readonly={readonly}
            onChoose={(event) => openPicker(definition.side, event.currentTarget)}
            onView={() => setViewing(definition.side)}
            onRemove={() => setRemoving(definition)}
          />
        ))}
      </div>
      {!item.id && (pending.front || pending.back) && (
        <Typography variant="caption" color="textSecondary">
          {t('driverLicensePhotosPending')}
        </Typography>
      )}
      <LicensePhotoViewer
        title={viewingSide ? `${t('driverLicensePhotos')} · ${t(viewingSide.label)}` : ''}
        src={viewingSide ? sourceOf(viewingSide) : null}
        busy={!!busy[viewing]}
        readonly={readonly}
        onReplace={(event) => openPicker(viewing, event.currentTarget)}
        onRemove={() => setRemoving(viewingSide)}
        onClose={() => setViewing(null)}
      />
      <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
        <MenuItem onClick={() => pickFrom(cameraInputRef)}>
          <ListItemIcon>
            <PhotoCameraIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('driverLicenseTakePhoto')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => pickFrom(fileInputRef)}>
          <ListItemIcon>
            <PhotoLibraryIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('driverLicenseChoosePhoto')}</ListItemText>
        </MenuItem>
      </Menu>
      <input
        ref={cameraInputRef}
        className={classes.hiddenInput}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInputChange}
      />
      <input
        ref={fileInputRef}
        className={classes.hiddenInput}
        type="file"
        accept="image/*"
        onChange={handleInputChange}
      />
      <Dialog open={!!removing} onClose={() => setRemoving(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{t('driverLicenseRemoveConfirm')}</DialogTitle>
        <DialogActions>
          <Button onClick={() => setRemoving(null)} autoFocus>
            {t('sharedCancel')}
          </Button>
          <Button color="error" onClick={handleRemove}>
            {t('sharedRemove')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default DriverLicensePhotos;
