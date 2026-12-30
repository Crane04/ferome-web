import { describe, expect, it, vi } from 'vitest';
import { withFerome } from '../../src/core/metro';

const PACKAGE = '@react-native-google-signin/google-signin';

function setup(existing?: any, options?: any) {
  const context = {
    resolveRequest: vi.fn((_context: unknown, name: string) => ({ type: 'sourceFile', filePath: name })),
  };
  const config = withFerome({ resolver: { resolveRequest: existing, sourceExts: ['ts'] }, keep: 1 }, options);
  const resolve = (name: string, platform: string | null) =>
    (config.resolver as any).resolveRequest(context, name, platform).filePath;
  return { config, context, resolve };
}

describe('withFerome', () => {
  it('redirects the package on web', () => {
    expect(setup().resolve(PACKAGE, 'web')).toMatch(/translators\/google-signin\/index$/);
  });

  it.each(['ios', 'android', null])('leaves the package alone on %s', (platform) => {
    expect(setup().resolve(PACKAGE, platform)).toBe(PACKAGE);
  });

  it.each([`${PACKAGE}/package.json`, `${PACKAGE}-extra`, '@react-native-google-signin', 'react'])(
    'does not redirect the near match %s',
    (name) => {
      expect(setup().resolve(name, 'web')).toBe(name);
    },
  );

  it('calls an existing resolver for everything it does not handle', () => {
    const existing = vi.fn((_context: unknown, name: string) => ({ type: 'sourceFile', filePath: `custom:${name}` }));
    const { resolve, context } = setup(existing);
    expect(resolve('react', 'web')).toBe('custom:react');
    expect(resolve(PACKAGE, 'ios')).toBe(`custom:${PACKAGE}`);
    expect(existing).toHaveBeenCalledWith(context, 'react', 'web');
    expect(resolve(PACKAGE, 'web')).toMatch(/google-signin\/index$/);
    expect(existing).toHaveBeenCalledTimes(2);
  });

  it('can turn a translator off', () => {
    expect(setup(undefined, { translators: { 'google-signin': false } }).resolve(PACKAGE, 'web')).toBe(PACKAGE);
  });

  it('rejects an unknown translator name', () => {
    expect(() => setup(undefined, { translators: { googel: false } })).toThrow(/unknown translator "googel"/);
  });

  it('keeps other settings and does not change the original config', () => {
    const original = { resolver: { sourceExts: ['ts'] }, keep: 1 };
    const wrapped = withFerome(original);
    expect(wrapped).toMatchObject({ keep: 1, resolver: { sourceExts: ['ts'] } });
    expect(original.resolver).not.toHaveProperty('resolveRequest');
  });
});
