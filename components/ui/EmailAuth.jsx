import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Link } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthField } from '@/components/ui/AuthField';
import { AuthScreen } from '@/components/ui/AuthScreen';
import { OtpInput } from '@/components/ui/OtpInput';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { colors, spacing } from '@/constants/theme';
import { useAppState } from '@/context/AppState';
import { haptics } from '@/utils/haptics';
import { themed } from '@/utils/themedStyles';

export function EmailAuth({ top }) {
  const { loginWithEmail, verifyEmailAccount, resendEmailOtp } = useAppState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // Signing in to an account that never entered its sign-up code: a code was sent, ask for it.
  const [pending, setPending] = useState(null);
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(0);
  const verifying = useRef(false);

  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const confirm = async (nextCode = code) => {
    if (verifying.current) return;
    if (nextCode.length !== 6) return setError('Enter the 6-digit code.');
    verifying.current = true;
    setError('');
    setLoading(true);
    try {
      await verifyEmailAccount(pending.email, nextCode);
      haptics.success();
    } catch (err) {
      haptics.error();
      setError(err.message || 'That code didn’t work.');
      setCode('');
      verifying.current = false;
      setLoading(false);
    }
    return undefined;
  };

  const resend = async () => {
    setError('');
    try {
      const result = await resendEmailOtp(pending.email);
      setSeconds(result?.retryAfter || 60);
    } catch (err) {
      if (err.data?.retryAfter) setSeconds(err.data.retryAfter);
      setError(err.message || 'Could not send a new code.');
    }
  };

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      await loginWithEmail(email, password);
      haptics.success();
    } catch (err) {
      setLoading(false);
      if (err.code === 'NOT_VERIFIED') {
        setPending({ email: err.data?.email || email.trim().toLowerCase(), phoneHint: err.data?.phoneHint || '' });
        setCode('');
        setSeconds(err.data?.codeSent === false ? 0 : err.data?.retryAfter || 60);
        setError(err.data?.codeSent === false ? err.message : '');
        return;
      }
      haptics.error();
      setError(err.message || 'Login failed. Check your credentials.');
    }
  };

  if (pending) {
    return (
      <AuthScreen
        title="Confirm your account"
        subtitle={`Your account was never confirmed. We sent a 6-digit code to ${pending.phoneHint ? `your phone (${pending.phoneHint})` : 'your phone'}.`}
        onBack={() => {
          setPending(null);
          setError('');
        }}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <OtpInput
          value={code}
          onChange={(next) => {
            setCode(next);
            setError('');
            if (next.length === 6) confirm(next);
          }}
          error={Boolean(error)}
        />
        <PrimaryButton label="Confirm & sign in" onPress={() => confirm()} loading={loading} />
        <View style={styles.resendRow}>
          {seconds > 0 ? (
            <Text style={styles.muted}>Send again in {seconds}s</Text>
          ) : (
            <Pressable onPress={resend} hitSlop={8}>
              <Text style={styles.link}>Send a new code</Text>
            </Pressable>
          )}
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title="Welcome back"
      top={top}
      subtitle="Use the same email and password as the QuickX website.">
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Email</Text>
      <AuthField
        icon="envelope-o"
        value={email}
        onChangeText={setEmail}
        placeholder="you@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />

      <Text style={styles.label}>Password</Text>
      <AuthField
        icon="lock"
        value={password}
        onChangeText={setPassword}
        placeholder="Your password"
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        right={
          <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10} style={styles.eyeBtn}>
            <FontAwesome name={showPassword ? 'eye-slash' : 'eye'} size={18} color={colors.muted} />
          </Pressable>
        }
      />

      <Link href="/(auth)/forgot-password" style={styles.forgot}>
        Forgot password?
      </Link>

      <PrimaryButton label="Sign in" onPress={submit} loading={loading} style={{ marginTop: spacing.lg }} />

      <View style={styles.footer}>
        <Text style={styles.footerText}>New to QuickXLearn? </Text>
        <Link href="/(auth)/signup" style={styles.link}>
          Create an account
        </Link>
      </View>
    </AuthScreen>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    error: { color: colors.danger, fontWeight: '600', marginBottom: spacing.md, fontSize: 14 },
    label: { color: colors.text, fontWeight: '700', fontSize: 13, marginBottom: spacing.sm },
    eyeBtn: { paddingLeft: spacing.sm },
    forgot: { color: colors.primary, fontWeight: '700', fontSize: 14, alignSelf: 'flex-end' },
    footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: spacing.xl },
    footerText: { color: colors.muted, fontSize: 14 },
    link: { color: colors.primary, fontWeight: '700', fontSize: 14 },
    muted: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    resendRow: { alignItems: 'center', marginTop: spacing.xl },
  })
);
