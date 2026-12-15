import { Fragment, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Autocomplete,
  TextField,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  createFilterOptions,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RefreshIcon from '@mui/icons-material/Refresh';
import { makeStyles } from 'tss-react/mui';
import { useAsyncTask } from '../../reactHelper';
import fetchOrThrow from '../util/fetchOrThrow';
import { useRestriction } from '../util/permissions';
import { takeCreatedItem, useFormDraft } from '../util/formDraft';
import { useTranslation } from './LocalizationProvider';

const useStyles = makeStyles()((theme) => ({
  autocompleteMultiple: {
    '& .MuiAutocomplete-inputRoot': {
      flexWrap: 'nowrap',
      overflow: 'hidden',
    },
    '& .MuiAutocomplete-input': {
      minWidth: '1px !important',
    },
    '& .MuiAutocomplete-tag .MuiChip-label': {
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  },
  createOption: {
    color: theme.palette.primary.main,
    fontWeight: 500,
    gap: theme.spacing(1),
    borderTop: `1px solid ${theme.palette.divider}`,
  },
  emptyMessage: {
    padding: theme.spacing(1, 2),
    color: theme.palette.text.secondary,
    ...theme.typography.body2,
  },
}));

// Tukanos: the last option of a select can lead to the page that creates a new item.
const CREATE_OPTION = { createOption: true };
const isCreate = (option) => option === CREATE_OPTION;
const defaultFilterOptions = createFilterOptions();

const SelectField = ({
  label,
  fullWidth,
  multiple,
  value = null,
  emptyValue = null,
  emptyTitle = '',
  onChange,
  endpoint,
  data,
  keyGetter = (item) => item.id,
  titleGetter = (item) => item.name,
  helperText,
  placeholder,
  singleLine,
  allValue,
  createPath,
  createTitle,
  noItemsText,
}) => {
  const { classes } = useStyles();
  const t = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const formDraft = useFormDraft();
  const readonly = useRestriction('readonly');
  const [items, setItems] = useState();
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const canCreate = Boolean(createPath) && !readonly;

  // Which select of the form asked for a new item, so that only that one takes it back.
  const createField = `${createPath}|${endpoint || ''}|${label || ''}`;

  // Tukanos: the form is kept in the history entry, with a token the creation page hands back
  // with the item it creates.
  const handleCreate = () => {
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    navigate(location, {
      replace: true,
      state: {
        ...location.state,
        ...(formDraft ? { formDraft } : {}),
        selectCreate: { field: createField, token },
      },
    });
    navigate(createPath, { state: { selectCreateToken: token } });
  };

  const findOption = (option) => {
    if (option != null && typeof option === 'object') {
      return option;
    }
    return items.find((obj) => keyGetter(obj) === option);
  };

  const getOptionLabel = (option) => {
    if (isCreate(option)) {
      return createTitle || t('sharedAdd');
    }
    option = findOption(option);
    return option ? titleGetter(option) : emptyTitle;
  };

  useEffect(() => setItems(data), [data]);

  useAsyncTask(
    async ({ signal }) => {
      void reloadKey;
      if (endpoint) {
        setLoadFailed(false);
        try {
          const response = await fetchOrThrow(endpoint, { signal });
          setItems(await response.json());
        } catch (error) {
          if (error.name !== 'AbortError') {
            setLoadFailed(true);
          }
          throw error;
        }
      }
    },
    [endpoint, reloadKey],
  );

  // Back from the creation page: the item created there is selected.
  const pendingCreate = location.state?.selectCreate;
  useEffect(() => {
    if (!items || pendingCreate?.field !== createField) {
      return;
    }
    const created = takeCreatedItem(pendingCreate.token);
    if (!created) {
      return;
    }
    const key = keyGetter(created);
    if (!items.some((it) => keyGetter(it) === key)) {
      setItems([...items, created]);
    }
    const nextValue = multiple ? [...(value || []).filter((it) => it !== key), key] : key;
    onChange({ target: { value: nextValue } });
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [items, pendingCreate?.token]);

  const emptyText = noItemsText || t('selectNoItems');

  if (!items) {
    let endAdornment = (
      <InputAdornment position="end">
        <CircularProgress size={20} aria-label={t('sharedLoading')} />
      </InputAdornment>
    );
    if (loadFailed) {
      endAdornment = (
        <InputAdornment position="end">
          <IconButton
            edge="end"
            onClick={() => setReloadKey((key) => key + 1)}
            aria-label={t('selectRetry')}
          >
            <RefreshIcon />
          </IconButton>
        </InputAdornment>
      );
    }
    return (
      <TextField
        size={singleLine ? 'small' : 'medium'}
        fullWidth={fullWidth}
        label={label}
        value=""
        disabled={!loadFailed}
        error={loadFailed}
        helperText={loadFailed ? t('selectLoadError') : helperText}
        slotProps={{ input: { readOnly: true, endAdornment } }}
      />
    );
  }

  const autocompleteValue = multiple
    ? (value || []).map((it) => findOption(it)).filter((it) => it != null)
    : findOption(value) || null;

  return (
    <Autocomplete
      size={singleLine ? 'small' : 'medium'}
      multiple={multiple}
      className={multiple && singleLine ? classes.autocompleteMultiple : undefined}
      options={canCreate ? [...items, CREATE_OPTION] : items}
      filterOptions={(options, state) => {
        const filtered = defaultFilterOptions(
          options.filter((option) => !isCreate(option)),
          state,
        );
        return canCreate ? [...filtered, CREATE_OPTION] : filtered;
      }}
      getOptionLabel={getOptionLabel}
      noOptionsText={items.length ? t('selectNoMatches') : emptyText}
      renderOption={({ key, className, ...props }, option) =>
        isCreate(option) ? (
          <Fragment key="create-option">
            {props['data-option-index'] === 0 && (
              <li role="presentation" className={classes.emptyMessage}>
                {items.length ? t('selectNoMatches') : emptyText}
              </li>
            )}
            <li className={`${className} ${classes.createOption}`} {...props}>
              <AddIcon fontSize="small" />
              {getOptionLabel(option)}
            </li>
          </Fragment>
        ) : (
          <li key={keyGetter(option) || key} className={className} {...props}>
            {titleGetter(option)}
          </li>
        )
      }
      isOptionEqualToValue={(option, selectedOption) =>
        !isCreate(option) && keyGetter(option) === keyGetter(selectedOption)
      }
      value={autocompleteValue}
      onChange={(_, selectedValue) => {
        if (multiple ? selectedValue.some(isCreate) : isCreate(selectedValue)) {
          handleCreate();
          return;
        }
        if (multiple) {
          let nextValue = selectedValue.map((item) => keyGetter(item));
          if (allValue && nextValue.length > 1) {
            const previousHadAll = (value || []).includes(allValue);
            if (nextValue.includes(allValue)) {
              nextValue = previousHadAll ? nextValue.filter((it) => it !== allValue) : [allValue];
            }
          }
          onChange({ target: { value: nextValue } });
        } else {
          onChange({ target: { value: selectedValue ? keyGetter(selectedValue) : emptyValue } });
        }
      }}
      renderValue={
        multiple && singleLine
          ? (tagValue, getItemProps) => {
              if (!tagValue.length) {
                return null;
              }
              return (
                <>
                  <Chip
                    key={keyGetter(tagValue[0])}
                    {...getItemProps({ index: 0 })}
                    label={titleGetter(tagValue[0])}
                    size="small"
                    sx={{ minWidth: 0 }}
                  />
                  {tagValue.length > 1 && (
                    <Chip label={`${tagValue.length - 1}`} size="small" sx={{ flexShrink: 0 }} />
                  )}
                </>
              );
            }
          : undefined
      }
      fullWidth={fullWidth}
      disableCloseOnSelect={multiple}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          helperText={helperText}
          placeholder={multiple && !autocompleteValue.length ? placeholder : undefined}
          slotProps={{
            ...params.slotProps,
            inputLabel: {
              ...params.slotProps?.inputLabel,
              shrink:
                (multiple && !autocompleteValue.length && Boolean(placeholder)) ||
                params.slotProps?.inputLabel?.shrink,
            },
          }}
        />
      )}
    />
  );
};

export default SelectField;
