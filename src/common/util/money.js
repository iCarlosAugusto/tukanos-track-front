// Tukanos: the server keeps every money value in cents; the screens show and take currency units.
const currency = 'BRL';

export const fromCents = (cents) => Number(cents || 0) / 100;

export const toCents = (value) => Math.round(Number(value || 0) * 100);

export const formatMoney = (cents) =>
  fromCents(cents).toLocaleString(undefined, { style: 'currency', currency });

// The symbol money fields put before the amount, such as R$.
export const currencySymbol =
  new Intl.NumberFormat(undefined, { style: 'currency', currency })
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value || currency;
