import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthField } from '@/components/ui/AuthField';
import { AuthScreen } from '@/components/ui/AuthScreen';
import { OtpInput } from '@/components/ui/OtpInput';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { colors, spacing } from '@/constants/theme';
import { useAppState } from '@/context/AppState';
import { isStrongPassword, requestPasswordReset } from '@/utils/auth';
import { haptics } from '@/utils/haptics';
import { themed } from '@/utils/themedStyles';

/** Where the code went, for "We sent a code to …". */
function sentTo(data) {
  const channels = data?.channels || [];
  if (channels.includes('sms') && channels.includes('email')) return `your phone (${data.phoneHint}) and email`;
  if (channels.includes('sms')) return `your phone (${data.phoneHint})`;
  if (channels.includes('email')) return 'your email';
  return null;
}

/**
 * Forgot password in two steps:
 *   1. Phone number or email → a 6-digit code by SMS (and email).
 *   2. Code + new password → password changed and signed in.
 */
export default function ForgotPasswordScreen() {
  const { resetPasswordWithCode } = useAppState();
  const [step, setStep] = useState('ask');
  const [identifier, setIdentifier] = useState('');
  const [sent, setSent] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const ask = async (again = false) => {
    setError('');
    setNotice('');
    if (!identifier.trim()) return setError('Enter your phone number or email.');
    setLoading(true);
    try {
      const data = await requestPasswordReset(identifier);
      setSent(data);
      setStep('code');
      setCode('');
      setSeconds(data?.retryAfter || 60);
      if (again) setNotice('We sent a new code.');
    } catch (err) {
      if (err.data?.retryAfter) setSeconds(err.data.retryAfter);
      setError(err.message || 'Could not send the code.');
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  const reset = async () => {
    setError('');
    setNotice('');
    if (code.length !== 6) return setError('Enter the 6-digit code.');
    if (!isStrongPassword(password)) {
      return setError('Password must be 8+ characters with uppercase, lowercase, a number and a symbol (@$!%*?&).');
    }
    if (password !== confirm) return setError('The two passwords do not match.');
    setLoading(true);
    try {
      await resetPasswordWithCode(identifier, code, password);
      haptics.success();
      // Signed in: the auth layout moves on to the app.
    } catch (err) {
      haptics.error();
      setError(err.message || 'That code didn’t work.');
      setLoading(false);
    }
    return undefined;
  };

  if (step === 'code') {
    const where = sentTo(sent);
    return (
      <AuthScreen
        title="Enter the code"
        subtitle={
          where
            ? `We sent a 6-digit code to ${where}. Enter it with your new password.`
            : `If an account matches ${identifier.trim()}, we sent it a 6-digit code.`
        }
        onBack={() => {
          setStep('ask');
          setError('');
          setNotice('');
        }}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.success}>{notice}</Text> : null}
        {sent?.devCode && __DEV__ ? <Text style={styles.muted}>Dev code: {sent.devCode}</Text> : null}

        <OtpInput
          value={code}
          onChange={(next) => {
            setCode(next);
            setError('');
          }}
          error={Boolean(error)}
        />

        <Text style={styles.label}>New password</Text>
        <AuthField
          icon="lock"
          value={password}
          onChangeText={setPassword}
          placeholder="New password"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          right={
            <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10} style={styles.eye}>
              <FontAwesome name={showPassword ? 'eye-slash' : 'eye'} size={18} color={colors.muted} />
            </Pressable>
          }
        />
        <Text style={styles.label}>Repeat new password</Text>
        <AuthField
          icon="lock"
          value={confirm}
          onChangeText={setConfirm}
          placeholder="Repeat new password"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={reset}
        />

        <PrimaryButton label="Change password" onPress={reset} loading={loading} style={{ marginTop: spacing.sm }} />

        <View style={styles.resendRow}>
          {seconds > 0 ? (
            <Text style={styles.muted}>Send again in {seconds}s</Text>
          ) : (
            <Pressable onPress={() => ask(true)} hitSlop={8}>
              <Text style={styles.link}>Send a new code</Text>
            </Pressable>
          )}
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Forgot password" subtitle="Enter the phone number or email on your account. We’ll send you a 6-digit code.">
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.label}>Phone number or email</Text>
      <AuthField
        icon="user"
        value={identifier}
        onChangeText={setIdentifier}
        placeholder="024 123 4567 or you@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="username"
        returnKeyType="go"
        onSubmitEditing={() => ask()}
      />
      <PrimaryButton label="Send code" onPress={() => ask()} loading={loading} />

      <Link href="/(auth)/login" style={styles.back}>
        Back to sign in
      </Link>
    </AuthScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    error: { color: colors.danger, fontWeight: '600', marginBottom: spacing.md, fontSize: 14 },
    success: { color: colors.success, fontWeight: '600', marginBottom: spacing.md, fontSize: 14 },
    label: { color: colors.text, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm, marginTop: spacing.md },
    eye: { paddingLeft: spacing.sm },
    muted: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    link: { color: colors.primary, fontWeight: '700', fontSize: 14 },
    back: { color: colors.primary, fontWeight: '700', marginTop: spacing.xl, textAlign: 'center' },
    resendRow: { alignItems: 'center', marginTop: spacing.xl },
  })
);
