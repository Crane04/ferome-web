import type { GoogleSigninButton as PackageButton, GoogleSigninButtonProps } from '@react-native-google-signin/google-signin';
import { Image, Pressable, StyleSheet, Text, useColorScheme } from 'react-native';

const Size = { Icon: 0, Standard: 1, Wide: 2 };
const Color = { Dark: 'dark', Light: 'light' } as const;

// Google's "G" mark, required in its four standard colours by the branding guidelines.
const GOOGLE_LOGO =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' +
      '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
      '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
      '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
      '</svg>',
  );

/**
 * Behaves like the package's button: it calls `onPress`, and the app then calls
 * `signIn()`. Google's own button, the only one that can issue an ID token,
 * appears in the dialog that `signIn()` opens.
 */
function Button({ onPress, style, color, size = Size.Standard, disabled, ...rest }: GoogleSigninButtonProps) {
  const scheme = useColorScheme();
  const dark = (color ?? scheme) === Color.Dark;
  const label = size === Size.Wide ? 'Sign in with Google' : 'Sign in';

  return (
    <Pressable
      accessibilityLabel="Sign in with Google"
      {...rest}
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => onPress?.()}
      style={[
        styles.button,
        dark ? styles.dark : styles.light,
        size === Size.Icon ? styles.icon : size === Size.Wide ? styles.wide : styles.standard,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Image source={{ uri: GOOGLE_LOGO }} style={styles.logo} />
      {size === Size.Icon ? null : (
        <Text numberOfLines={1} style={[styles.label, dark ? styles.darkLabel : styles.lightLabel]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export const GoogleSigninButton: typeof PackageButton = Object.assign(Button, { Size, Color });

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 4,
  },
  light: { backgroundColor: '#ffffff', borderColor: '#747775' },
  dark: { backgroundColor: '#131314', borderColor: '#8e918f' },
  disabled: { opacity: 0.4 },
  icon: { width: 48, height: 48 },
  standard: { width: 230, height: 48 },
  wide: { width: 312, height: 48 },
  logo: { width: 20, height: 20 },
  label: { fontSize: 14, fontWeight: '500', fontFamily: 'Roboto, system-ui, sans-serif' },
  lightLabel: { color: '#1f1f1f' },
  darkLabel: { color: '#e3e3e3' },
});
