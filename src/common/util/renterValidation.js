// Tukanos: renter data (CPF or CNPJ, mobile phone, e-mail). The rules are the same as in
// RenterValidator.java on the server; values are kept normalized (no punctuation) and only the field
// shows them with a mask.

// Area codes (DDD) in use in Brazil.
const AREA_CODES = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43,
  44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77,
  79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;

// Fills the "#" slots of a pattern; a separator is only written when a character follows it, so
// erasing never leaves a dangling "." or "-".
const applyPattern = (raw, pattern) => {
  let result = '';
  let index = 0;
  for (const char of pattern) {
    if (index >= raw.length) {
      break;
    }
    if (char === '#') {
      result += raw[index];
      index += 1;
    } else {
      result += char;
    }
  }
  return result;
};

const repeated = (value) => new Set(value).size === 1;

// Modulo 11 check digit of CPF and CNPJ, weights counted from the right. Letters of the new
// alphanumeric CNPJ count as their character code minus the code of "0", like digits do.
const checkDigit = (value, length, maxWeight) => {
  let sum = 0;
  let weight = 2;
  for (let i = length - 1; i >= 0; i -= 1) {
    sum += (value.charCodeAt(i) - 48) * weight;
    weight = weight === maxWeight ? 2 : weight + 1;
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
};

export const normalizeDocument = (value) =>
  (value || '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 14);

// CPF while it can still be one (up to 11 digits), CNPJ from the 12th character or the first letter.
export const formatDocument = (value) => {
  const raw = normalizeDocument(value);
  const cpf = raw.length <= 11 && /^\d*$/.test(raw);
  return applyPattern(raw, cpf ? '###.###.###-##' : '##.###.###/####-##');
};

export const isValidCpf = (value) =>
  /^\d{11}$/.test(value) &&
  !repeated(value) &&
  checkDigit(value, 9, 11) === Number(value[9]) &&
  checkDigit(value, 10, 11) === Number(value[10]);

// Since July 2026 the first 12 characters of a CNPJ may be letters; the check digits never are.
export const isValidCnpj = (value) =>
  /^[0-9A-Z]{12}\d{2}$/.test(value) &&
  !repeated(value) &&
  checkDigit(value, 12, 9) === Number(value[12]) &&
  checkDigit(value, 13, 9) === Number(value[13]);

export const isValidDocument = (value) => isValidCpf(value) || isValidCnpj(value);

// Digits only, without the country code: a number pasted as "+55 (11) 98765-4321" still fits.
export const normalizePhone = (value) => {
  let digits = (value || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 11);
};

export const formatPhone = (value) => applyPattern(normalizePhone(value), '(##) #####-####');

export const isValidMobile = (value) =>
  /^\d{11}$/.test(value) && AREA_CODES.has(Number(value.slice(0, 2))) && value[2] === '9';

export const isValidEmail = (value) => (value || '').length <= 128 && EMAIL.test(value || '');
