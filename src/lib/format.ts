export const formatIDR = (value: number | string) => {
  if (value === undefined || value === null || value === '') return '';
  const numericValue = typeof value === 'string' ? parseFloat(value.replace(/[^0-9]/g, '')) : value;
  if (isNaN(numericValue)) return '';
  return new Intl.NumberFormat('id-ID').format(numericValue);
};

export const parseIDR = (value: string | number) => {
  if (typeof value === 'number') return value.toString();
  return (value || '').replace(/[^0-9]/g, '');
};
