import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { GraduationCap, ClipboardList, LogIn, UserPlus } from 'lucide-react-native';
import Logo from '../components/layout/Logo';
import Watermark from '../components/layout/Watermark';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Checkbox from '../components/ui/Checkbox';
import { useAuth } from '../context/AuthContext';
import { validateLogin, validateRegister, isValid } from '../utils/validation';
import { toast } from '../utils/toast';

const DEMO = [
  {
    key: 'student',
    label: 'Student',
    icon: GraduationCap,
    identifier: '11-22-333',
    password: 'student123',
    name: 'Juan Dela Cruz',
  },
  {
    key: 'faculty',
    label: 'Faculty',
    icon: ClipboardList,
    identifier: 'FAC-001',
    password: 'faculty123',
    name: 'Ms. Maria Corazon Adriano',
  },
];

/**
 * Single login system for both roles: ID number OR email + password.
 * Register tab creates accounts with a Student/Faculty role selector.
 *
 * ⚠️ Passwords use demo-only hashing (see utils/hash.js) — a real backend
 * is required for production.
 */
export default function LoginScreen() {
  const { login, register } = useAuth();
  const [tab, setTab] = useState('login');
  const [busy, setBusy] = useState(false);

  // login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [loginErrors, setLoginErrors] = useState({});

  // register state
  const [fullName, setFullName] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [email, setEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState('student');
  const [regErrors, setRegErrors] = useState({});

  const fillDemo = (account) => {
    setTab('login');
    setIdentifier(account.identifier);
    setPassword(account.password);
    setLoginErrors({});
    toast.info(`${account.label} demo`, `Filled in ${account.name}'s credentials.`);
  };

  const submitLogin = async () => {
    const errors = validateLogin({ identifier, password });
    setLoginErrors(errors);
    if (!isValid(errors)) return;

    setBusy(true);
    try {
      const user = await login({ identifier, password, remember });
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
    } catch (e) {
      const field = e.field || 'identifier';
      setLoginErrors({ [field]: e.message });
      toast.error('Sign in failed', e.message);
    } finally {
      setBusy(false);
    }
  };

  const submitRegister = async () => {
    const errors = validateRegister({
      fullName, idNumber, email, password: regPassword, confirm,
    });
    setRegErrors(errors);
    if (!isValid(errors)) return;

    setBusy(true);
    try {
      const user = await register({
        fullName, idNumber, email, password: regPassword, role,
      });
      toast.success('Account created!', `Signed in as ${user.name}.`);
    } catch (e) {
      if (e.field) setRegErrors({ [e.field]: e.message });
      toast.error('Registration failed', e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-sagebg">
      <Watermark size={340} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}
        >
          {/* brand */}
          <View className="mb-7 items-center">
            <Logo size={72} />
            <Text className="mt-3 text-[30px] font-bold text-forest">CampusOs</Text>
            <Text className="text-[13.5px] font-medium text-muted">
              Your classroom organizer
            </Text>
          </View>

          {/* card */}
          <View
            className="rounded-3xl border-[3px] border-line bg-cream p-5"
            style={{ shadowColor: '#081C15', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 5 }}
          >
            {/* tabs */}
            <View className="mb-5 flex-row rounded-full border-2 border-line bg-sagebg p-1">
              {['login', 'register'].map((key) => (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === key }}
                  accessibilityLabel={key === 'login' ? 'Sign in tab' : 'Register tab'}
                  className={`flex-1 items-center rounded-full py-2.5 ${
                    tab === key ? 'bg-forest' : ''
                  }`}
                >
                  <Text
                    className={`text-[14px] font-bold ${
                      tab === key ? 'text-cream' : 'text-ink'
                    }`}
                  >
                    {key === 'login' ? 'Login' : 'Register'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {tab === 'login' ? (
              <View>
                <Input
                  label="ID number or email"
                  value={identifier}
                  onChangeText={setIdentifier}
                  placeholder="11-22-333 or you@school.edu"
                  autoCapitalize="none"
                  error={loginErrors.identifier}
                  accessibilityLabel="ID number or email"
                />
                <Input
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Your password"
                  secureTextEntry
                  error={loginErrors.password}
                />

                <Pressable
                  onPress={() => setRemember(!remember)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: remember }}
                  className="mb-4 flex-row items-center"
                >
                  <Checkbox
                    checked={remember}
                    onToggle={() => setRemember(!remember)}
                    label="Remember me"
                  />
                  <Text className="ml-2.5 text-[13.5px] font-medium text-ink">
                    Remember me
                  </Text>
                </Pressable>

                <Button
                  label="Sign in"
                  icon={LogIn}
                  onPress={submitLogin}
                  loading={busy}
                />

                {/* demo accounts hint */}
                <View className="mt-5 rounded-2xl border-2 border-dashed border-line/50 bg-butter/50 p-3.5">
                  <Text className="mb-2 text-center text-[12px] font-bold uppercase tracking-wide text-ink">
                    Demo accounts — tap to fill
                  </Text>
                  {DEMO.map((account) => (
                    <Pressable
                      key={account.key}
                      onPress={() => fillDemo(account)}
                      accessibilityRole="button"
                      accessibilityLabel={`Fill ${account.label} demo credentials`}
                      className="mb-2 flex-row items-center rounded-xl border-2 border-line bg-cream px-3 py-2.5 last:mb-0 active:opacity-80"
                    >
                      <account.icon size={17} color="#1B4332" />
                      <View className="ml-2.5 flex-1">
                        <Text className="text-[12.5px] font-bold text-forest">
                          {account.label} · {account.name}
                        </Text>
                        <Text className="text-[12px] text-muted">
                          {account.identifier} / {account.password}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              <View>
                <Input
                  label="Full name"
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g. Juan Dela Cruz"
                  autoCapitalize="words"
                  error={regErrors.fullName}
                />
                <Input
                  label="ID number"
                  value={idNumber}
                  onChangeText={setIdNumber}
                  placeholder="e.g. 11-22-444"
                  autoCapitalize="characters"
                  error={regErrors.idNumber}
                />
                <Input
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@school.edu"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  error={regErrors.email}
                />
                <Input
                  label="Password"
                  value={regPassword}
                  onChangeText={setRegPassword}
                  placeholder="At least 8 characters"
                  secureTextEntry
                  error={regErrors.password}
                />
                <Input
                  label="Confirm password"
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder="Repeat your password"
                  secureTextEntry
                  error={regErrors.confirm}
                />

                {/* role selector */}
                <Text className="mb-1.5 text-[13px] font-semibold text-ink">I am a</Text>
                <View className="mb-5 flex-row">
                  {[
                    { key: 'student', label: 'Student', icon: GraduationCap },
                    { key: 'faculty', label: 'Faculty', icon: ClipboardList },
                  ].map((option) => (
                    <Pressable
                      key={option.key}
                      onPress={() => setRole(option.key)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: role === option.key }}
                      className={`mr-2 flex-1 flex-row items-center justify-center rounded-2xl border-2 py-3 ${
                        role === option.key
                          ? 'border-line bg-forest'
                          : 'border-line/40 bg-sagebg'
                      }`}
                    >
                      <option.icon
                        size={16}
                        color={role === option.key ? '#FFFFFF' : '#0F172A'}
                      />
                      <Text
                        className={`ml-2 text-[14px] font-bold ${
                          role === option.key ? 'text-cream' : 'text-ink'
                        }`}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Button
                  label="Create account"
                  icon={UserPlus}
                  onPress={submitRegister}
                  loading={busy}
                />
              </View>
            )}
          </View>

          <Text className="mt-5 text-center text-[11.5px] leading-4 text-muted">
            Demo app — passwords are hashed for display only.{'\n'}A real backend is
            required for production.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
