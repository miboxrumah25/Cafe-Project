export const formatIDR = (value: number | string) => {
  if (!value) return '';
  const numericValue = typeof value === 'string' ? parseFloat(value.replace(/[^0-9]/g, '')) : value;
  if (isNaN(numericValue)) return '';
  return new Intl.NumberFormat('id-ID').format(numericValue);
};

export const parseIDR = (value: string) => {
  return value.replace(/[^0-9]/g, '');
};
