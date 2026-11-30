import { useWideLayout } from '@/shared/styles/useWideLayout';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { entrance } from './login.animations';
import { styles } from './login.styles';
import { useLoginForm } from './useLoginForm';

const AnimatedImage = Animated.createAnimatedComponent(Image);

export default function LoginScreen() {
  const wide = useWideLayout();
  const form = useLoginForm();
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [visible, setVisible] = useState(false);


  return (
    <View style={styles.screen}>
      <AnimatedImage entering={entrance.corner} source={require('@/assets/images/login/corner.svg')} style={styles.corner} contentFit="fill" />
      <AnimatedImage entering={entrance.waves} source={require('@/assets/images/login/waves.svg')} style={styles.waves} contentFit="fill" />
      <SafeAreaView style={styles.flex}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={[styles.form, wide && styles.wideForm]}>
              <View style={styles.brand}>
                <AnimatedImage entering={entrance.logo} source={require('@/assets/images/login/truck.svg')} style={styles.truck} />
                <Animated.Text entering={entrance.name} style={styles.brandName}>Waste Collection</Animated.Text>
                <Animated.Text entering={entrance.subtitle} style={styles.subtitle}>and Monitoring System</Animated.Text>
              </View>
              <Animated.Text entering={entrance.heading} accessibilityRole="header" style={styles.heading}>Login</Animated.Text>
              <Animated.Text entering={entrance.intro} style={styles.intro}>Sign in to your account</Animated.Text>
              <Animated.View entering={entrance.email} style={styles.field}>
                <Image source={require('@/assets/images/login/mail.svg')} style={styles.icon} />
                <TextInput
                  placeholder="Email address"
                  placeholderTextColor="#616561"
                  accessibilityLabel="Email address"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordInput.current?.focus()}
                  value={form.email}
                  onChangeText={form.changeEmail}
                  style={styles.input}
                />
              </Animated.View>
              <Animated.View entering={entrance.password} style={styles.field}>
                <Image source={require('@/assets/images/login/lock.svg')} style={styles.icon} />
                <TextInput
                  ref={passwordInput}
                  placeholder="Password"
                  placeholderTextColor="#616561"
                  accessibilityLabel="Password"
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry={!visible}
                  returnKeyType="go"
                  onSubmitEditing={form.submit}
                  value={form.password}
                  onChangeText={form.changePassword}
                  style={styles.input}
                />
                <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
                  onPress={() => setVisible(!visible)} style={styles.toggle}>
                  <Image source={require('@/assets/images/login/eye.svg')} style={styles.icon} />
                </Pressable>
              </Animated.View>
              <Animated.View entering={entrance.options} style={styles.options}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: form.remember }}
                  onPress={() => form.setRemember(!form.remember)} style={styles.remember}>
                  <Text style={[styles.check, form.remember && styles.checked]}>{form.remember ? '✓' : ''}</Text>
                  <Text style={styles.small}>Remember me</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={form.resetPassword} style={styles.linkButton}>
                  <Text style={styles.link}>Forgot password?</Text>
                </Pressable>
              </Animated.View>
              {form.message ? <Animated.Text entering={entrance.feedback} accessibilityRole="alert" style={styles.message}>{form.message}</Animated.Text> : null}
              <Animated.View entering={entrance.submit}>
                <Pressable accessibilityRole="button" onPress={form.submit}
                  style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
                  <Text style={styles.buttonText}>Login</Text>
                </Pressable>
              </Animated.View>
              <Animated.View entering={entrance.footer} style={styles.footer}>
                <Text style={styles.small}>Don&apos;t have an account?</Text>
                <Pressable accessibilityRole="button" style={styles.linkButton} onPress={() => router.push('/register')}>
                  <Text style={styles.link}>Create account</Text>
                </Pressable>
              </Animated.View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
