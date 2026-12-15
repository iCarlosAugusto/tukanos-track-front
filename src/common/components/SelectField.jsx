import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Autocomplete, TextField, Chip, createFilterOptions } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { makeStyles } from 'tss-react/mui';
import { useAsyncTask } from '../../reactHelper';
import fetchOrThrow from '../util/fetchOrThrow';
import { useRestriction } from '../util/permissions';
import { useKeepFormDraft } from '../util/formDraft';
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
}) => {
  const { classes } = useStyles();
  const t = useTranslation();
  const navigate = useNavigate();
  const keepFormDraft = useKeepFormDraft();
  const readonly = useRestriction('readonly');
  const [items, setItems] = useState();

  const canCreate = Boolean(createPath) && !readonly;

  const handleCreate = () => {
    keepFormDraft?.();
    navigate(createPath);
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
      if (endpoint) {
        const response = await fetchOrThrow(endpoint, { signal });
        setItems(await response.json());
      }
    },
    [endpoint],
  );

  if (items) {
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
        renderOption={({ key, className, ...props }, option) =>
          isCreate(option) ? (
            <li key="create-option" className={`${className} ${classes.createOption}`} {...props}>
              <AddIcon fontSize="small" />
              {getOptionLabel(option)}
            </li>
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
  }
  return null;
};

export default SelectField;
