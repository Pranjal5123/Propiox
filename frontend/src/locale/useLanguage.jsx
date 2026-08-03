import lang from './translation/en_us';

function normalizeKey(key) {
  return String(key)
    .toLowerCase()
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/ /g, '_');
}

function fallbackLabel(key) {
  return String(key)
    .replace(/_/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function getLabel(key) {
  if (key == null || key === '') return '';
  const normalized = normalizeKey(key);
  if (lang[normalized]) return lang[normalized];
  if (lang[key]) return lang[key];
  return fallbackLabel(key);
}

const useLanguage = () => getLabel;

export default useLanguage;
