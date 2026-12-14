import { createContext, use } from 'react';
import { createPortal } from 'react-dom';

// Tukanos: the page header (PageLayout) offers a place for the page's main actions. Without it
// (phone, or a page with its own header) the fallback is rendered where PageActions is used.
export const PageActionsContext = createContext(null);

const PageActions = ({ children, fallback = null }) => {
  const target = use(PageActionsContext);
  if (target) {
    return createPortal(children, target);
  }
  return fallback;
};

export default PageActions;
