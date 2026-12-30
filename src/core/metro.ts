import { translators, type TranslatorName } from './registry';

export interface FeromeOptions {
  /** Set a translator to `false` to leave its package alone. All are on by default. */
  translators?: Partial<Record<TranslatorName, boolean>>;
}

// Metro's own types are not a dependency of this package, so these describe
// only the parts used here and stay compatible with any Metro config object.
type ResolveRequest = (context: any, moduleName: string, platform: any) => any;
interface MetroConfigLike {
  resolver?: object | undefined;
}

/**
 * Redirects supported packages to their browser implementation on web.
 * Every other import, and every import on iOS and Android, resolves as before.
 */
export function withFerome<Config extends MetroConfigLike>(
  config: Config,
  options: FeromeOptions = {},
): Config {
  const toggles: Record<string, boolean | undefined> = options.translators ?? {};
  for (const name of Object.keys(toggles)) {
    if (!Object.hasOwn(translators, name)) {
      throw new Error(
        `@ferome/web: unknown translator "${name}". Available: ${Object.keys(translators).join(', ')}.`,
      );
    }
  }

  const redirects = new Map(
    Object.entries(translators)
      .filter(([name]) => toggles[name] !== false)
      .map(([, translator]) => [translator.packageName, translator.entry]),
  );
  const { resolveRequest: existing } = (config.resolver ?? {}) as {
    resolveRequest?: ResolveRequest | null;
  };

  const resolveRequest: ResolveRequest = (context, moduleName, platform) => {
    const entry = platform === 'web' ? redirects.get(moduleName) : undefined;
    if (entry) {
      return context.resolveRequest(context, entry, platform);
    }
    return (existing ?? context.resolveRequest)(context, moduleName, platform);
  };

  return { ...config, resolver: { ...config.resolver, resolveRequest } };
}
