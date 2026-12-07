import { InputAdornment, TextField } from '@mui/material';
import { currencySymbol } from '../../common/util/money';

const zero = (0).toLocaleString(undefined, { minimumFractionDigits: 2 });

// A field for an amount in currency units, with the currency symbol in front. An empty field
// stands for zero, so that a new form shows a hint instead of a 0 to delete first.
const MoneyField = ({ value, onChange, suffix, slotProps, ...props }) => (
  <TextField
    {...props}
    type="number"
    value={value || ''}
    onChange={onChange}
    placeholder={zero}
    slotProps={{
      ...slotProps,
      htmlInput: { min: 0, step: 0.01, inputMode: 'decimal', ...slotProps?.htmlInput },
      input: {
        startAdornment: <InputAdornment position="start">{currencySymbol}</InputAdornment>,
        endAdornment: suffix && <InputAdornment position="end">{suffix}</InputAdornment>,
      },
    }}
  />
);

export default MoneyField;
