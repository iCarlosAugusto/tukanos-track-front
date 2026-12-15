import { createContext, use } from 'react';

// Tukanos: a form that sends the user away to create a missing item (a select's "add new" option)
// keeps what was typed in its history entry, and gets it back when the user returns. The item
// created on the way is handed back to the select that asked for it, which then selects it.
export const FormDraftContext = createContext(null);

// The item of the form being edited, if any.
export const useFormDraft = () => use(FormDraftContext);

const createdKey = (token) => `selectCreated:${token}`;

export const storeCreatedItem = (token, item) => {
  sessionStorage.setItem(createdKey(token), JSON.stringify(item));
};

// The item created for `token`, once: it is removed as it is read.
export const takeCreatedItem = (token) => {
  const stored = sessionStorage.getItem(createdKey(token));
  if (!stored) {
    return null;
  }
  sessionStorage.removeItem(createdKey(token));
  return JSON.parse(stored);
};
