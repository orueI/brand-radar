import { en, type LocaleKeys } from './en';

const locales: Record<string, Record<string, string>> = { en };
let currentLocale = 'en';

export function setLocale(locale: string) {
  if (locales[locale]) {
    currentLocale = locale;
  }
}

export function t(key: LocaleKeys): string {
  return locales[currentLocale]?.[key] ?? key;
}

export function registerLocale(locale: string, strings: Record<string, string>) {
  locales[locale] = strings;
}
