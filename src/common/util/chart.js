// Categorical slots 1 and 2 of the reference data-viz palette, validated as an adjacent pair against
// the page background of each theme (#fafafa light, #212121 dark).
export const seriesColors = {
  light: { first: '#2a78d6', second: '#eb6834', grid: '#e1e0d9', axis: '#c3c2b7' },
  dark: { first: '#3987e5', second: '#d95926', grid: '#2c2c2a', axis: '#383835' },
};

export const deltaColors = {
  light: { up: '#006300', down: '#d03b3b' },
  dark: { up: '#0ca30c', down: '#e66767' },
};

// Round axis ticks (1, 2, 2.5 or 5 times a power of ten), about four steps, zero included. Counts use
// whole steps only.
export const niceTicks = (values, { integer = false, empty = 10000 } = {}) => {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const raw = (max - min || empty) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const multipliers = integer ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  let step = multipliers.map((m) => m * magnitude).find((value) => value >= raw);
  if (integer) {
    step = Math.max(1, Math.round(step));
  }
  const start = Math.floor(min / step) * step;
  const end = Math.max(Math.ceil(max / step) * step, start + step);
  const ticks = [];
  for (let index = 0; start + index * step <= end; index += 1) {
    ticks.push(start + index * step);
  }
  return ticks;
};
