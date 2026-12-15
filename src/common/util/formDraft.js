import { createContext, use } from 'react';

// Tukanos: a form that sends the user away to create a missing item (a select's "add new" option)
// keeps what was typed in its history entry, and gets it back when the user returns.
export const FormDraftContext = createContext(null);

// Stores the form being edited, if any, before leaving it.
export const useKeepFormDraft = () => use(FormDraftContext);
