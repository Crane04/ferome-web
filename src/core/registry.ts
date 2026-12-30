import path from 'node:path';

export interface Translator {
  /** The exact import this translator replaces on web. */
  packageName: string;
  /** Absolute path, without extension, of the browser implementation. */
  entry: string;
}

const translatorPath = (name: string) => path.join(__dirname, '..', 'translators', name, 'index');

/** To add a translator, add its folder under src/translators and one entry here. */
export const translators = {
  'google-signin': {
    packageName: '@react-native-google-signin/google-signin',
    entry: translatorPath('google-signin'),
  },
} satisfies Record<string, Translator>;

export type TranslatorName = keyof typeof translators;
