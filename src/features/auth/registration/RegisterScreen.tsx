import { useWideLayout } from '@/shared/styles/useWideLayout';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { entrance } from '../login.animations';
import { styles } from '../login.styles';
import { registrationStyles as s } from './register.styles';
import { useRegistration } from './useRegistration';

const inputs = [
  { key: 'name', label: 'Full name', autoComplete: 'name' },
  { key: 'email', label: 'Email address', autoComplete: 'email' },
  { key: 'password', label: 'Password', autoComplete: 'new-password' },
  { key: 'confirmation', label: 'Confirm password', autoComplete: 'new-password' },
] as const;

function backToLogin() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function RegisterScreen() {
  const wide = useWideLayout();
  const form = useRegistration();
  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.form, wide && styles.wideForm]}>
            <Pressable accessibilityRole="button" onPress={backToLogin} style={s.back}>
              <Text style={styles.link}>‹  Back to login</Text>
            </Pressable>
            {form.complete ? (
              <Animated.View entering={entrance.feedback}>
                <Text accessibilityRole="header" style={s.heading}>Account created</Text>
                <Text style={styles.small}>Your account for {form.fields.email.trim()} has been created. An administrator will review your request for {form.role} access.</Text>
              </Animated.View>
            ) : (
              <>
                <Animated.View entering={entrance.name}>
                  <Text accessibilityRole="header" style={s.heading}>Create account</Text>
                </Animated.View>
                <Animated.View entering={entrance.email}>
                  <Text style={s.label}>Requested role</Text>
                  <View style={s.roles} accessibilityRole="radiogroup" accessibilityLabel="Requested role">
                    {(['resident', 'collector', 'admin'] as const).map(role => {
                      const selected = form.role === role;
                      return <Pressable key={role} accessibilityRole="radio" accessibilityLabel={role}
                        accessibilityState={{ checked: selected, disabled: form.busy }} disabled={form.busy}
                        onPress={() => form.setRole(role)} style={[s.option, selected && s.selected]}>
                        <Text style={[s.box, selected && s.checked]}>{selected ? '✓' : ''}</Text>
                        <Text style={s.roleName}>{role}</Text>
                      </Pressable>;
                    })}
                  </View>
                  <Text style={styles.small}>Account access requires administrator approval.</Text>
                  {inputs.map(({ key, label, autoComplete }) => (
                    <View key={key}>
                      <Text style={s.label}>{label}</Text>
                      <TextInput accessibilityLabel={label} style={s.input} value={form.fields[key]}
                        onChangeText={value => form.change(key, value)} editable={!form.busy}
                        autoComplete={autoComplete} autoCapitalize={key === 'name' ? 'words' : 'none'}
                        autoCorrect={false} keyboardType={key === 'email' ? 'email-address' : 'default'}
                        secureTextEntry={key === 'password' || key === 'confirmation'}
                        onSubmitEditing={key === 'confirmation' ? form.submit : undefined} />
                    </View>
                  ))}
                </Animated.View>
                {form.error ? <Text accessibilityRole="alert" style={styles.message}>{form.error}</Text> : null}
                <Animated.View entering={entrance.submit}>
                  <Pressable accessibilityRole="button" disabled={form.busy} onPress={form.submit}
                    style={({ pressed }) => [styles.button, (pressed || form.busy) && styles.pressed]}>
                    <Text style={styles.buttonText}>{form.busy ? 'Creating account…' : 'Create account'}</Text>
                  </Pressable>
                </Animated.View>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
