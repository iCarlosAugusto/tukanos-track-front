import { useLayoutEffect, useRef } from 'react';
import { TextField } from '@mui/material';

// Tukanos: a text field that keeps its value normalized (letters and digits only) and shows it
// formatted. The caret stays after the same character while the mask adds or removes separators,
// and erasing a separator erases the character next to it, as the separator itself is not data.

const isData = (char) => /[0-9A-Za-z]/.test(char);

const countData = (text) => [...text].filter(isData).length;

const MaskedTextField = ({ value, onChange, normalize, format, ...props }) => {
  const inputRef = useRef(null);
  // Data characters before the caret after the last edit, or null when there is nothing to restore.
  const caretRef = useRef(null);

  const raw = value || '';
  const formatted = format(raw);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (caretRef.current === null || !input || document.activeElement !== input) {
      return;
    }
    let position = 0;
    let count = 0;
    while (position < input.value.length && count < caretRef.current) {
      if (isData(input.value[position])) {
        count += 1;
      }
      position += 1;
    }
    input.setSelectionRange(position, position);
    caretRef.current = null;
  });

  const handleChange = (event) => {
    const { value: typed, selectionStart } = event.target;
    let next = normalize(typed);
    let before = countData(typed.slice(0, selectionStart ?? typed.length));

    // Only a separator went away: erase the data character next to it instead.
    if (next === raw && typed.length < formatted.length) {
      if (event.nativeEvent?.inputType === 'deleteContentForward') {
        next = raw.slice(0, before) + raw.slice(before + 1);
      } else if (before > 0) {
        next = raw.slice(0, before - 1) + raw.slice(before);
        before -= 1;
      }
      next = normalize(next);
    }

    if (next === raw) {
      // Refused input (a symbol, or past the maximum length): React puts the old text back right
      // after this handler and the caret would jump to the end, so it goes back to where it was.
      const position = Math.max(0, (selectionStart ?? 0) - (typed.length - formatted.length));
      queueMicrotask(() => inputRef.current?.setSelectionRange(position, position));
      return;
    }

    caretRef.current = Math.min(before, next.length);
    onChange(next);
  };

  return <TextField {...props} value={formatted} onChange={handleChange} inputRef={inputRef} />;
};

export default MaskedTextField;
