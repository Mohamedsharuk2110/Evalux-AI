// Strict Integer Formatting Utilities
export const toInteger = (val: number | string | null | undefined): number => {
  if (val === null || val === undefined || val === '') return 0;
  const num = typeof val === "string" ? parseFloat(val) : val;
  return isNaN(num) ? 0 : Math.round(num);
};

export const toWholeInt = toInteger;
