import {
  GoogleSignin,
  GoogleSigninButton,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
  type User,
} from '@react-native-google-signin/google-signin';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

GoogleSignin.configure({
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
});

/** Shows the initial when there is no photo or Google's photo server refuses it. */
function Avatar({ user }: { user: User['user'] }) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  if (user.photo && user.photo !== failedPhoto) {
    return (
      <Image
        accessibilityLabel="Profile photo"
        onError={() => setFailedPhoto(user.photo)}
        source={{ uri: user.photo }}
        style={styles.photo}
      />
    );
  }
  const [initial = '?'] = user.name?.trim() || user.email;
  return (
    <View style={[styles.photo, styles.initial]}>
      <Text style={styles.initialText}>{initial.toUpperCase()}</Text>
    </View>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(GoogleSignin.getCurrentUser());
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    setMessage('');
    try {
      await GoogleSignin.hasPlayServices();
      const response = await GoogleSignin.signIn();
      if (isSuccessResponse(response)) {
        setUser(response.data);
      } else {
        setMessage('Sign-in was cancelled.');
      }
    } catch (error) {
      if (isErrorWithCode(error) && error.code === statusCodes.IN_PROGRESS) {
        setMessage('Sign-in is already in progress.');
      } else {
        setMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await GoogleSignin.signOut();
    setUser(null);
    setMessage('Signed out.');
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text accessibilityRole="header" style={styles.title}>
        Google Sign-In
      </Text>
      {user ? (
        <View style={styles.section}>
          <Avatar user={user.user} />
          <Text style={styles.name}>{user.user.name}</Text>
          <Text>{user.user.email}</Text>
          <Text>User ID: {user.user.id}</Text>
          <Text>ID token: {user.idToken ? 'received' : 'missing'}</Text>
          <Pressable accessibilityRole="button" onPress={signOut} style={styles.button}>
            <Text style={styles.buttonText}>Sign out</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.section}>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={signIn}
            style={[styles.button, busy && styles.busy]}
          >
            <Text style={styles.buttonText}>Custom sign-in button</Text>
          </Pressable>
          <GoogleSigninButton size={GoogleSigninButton.Size.Wide} disabled={busy} onPress={signIn} />
        </View>
      )}
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 24 },
  title: { fontSize: 24, fontWeight: '600' },
  section: { alignItems: 'center', gap: 12 },
  photo: { width: 72, height: 72, borderRadius: 36 },
  initial: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b57d0' },
  initialText: { color: '#ffffff', fontSize: 32, fontWeight: '600' },
  name: { fontSize: 18, fontWeight: '600' },
  button: { backgroundColor: '#1f1f1f', borderRadius: 4, paddingHorizontal: 20, paddingVertical: 14 },
  busy: { opacity: 0.4 },
  buttonText: { color: '#ffffff', fontWeight: '500' },
  message: { maxWidth: 480 },
});
