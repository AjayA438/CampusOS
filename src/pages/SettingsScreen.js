import React, { useState } from 'react';
import { View, Text, Pressable, Switch } from 'react-native';
import {
  ChevronRight, KeyRound, Palette, Bell, RotateCcw, LogOut, User,
} from 'lucide-react-native';
import Screen from '../components/layout/Screen';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ScreenModal from '../components/ui/ScreenModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useDialog } from '../context/DialogContext';
import { getSettings, updateSettings } from '../services/settings';
import { changePassword } from '../services/auth';
import { resetDemo } from '../services/seed';
import { validatePasswordChange, isValid } from '../utils/validation';
import { toast } from '../utils/toast';

/** Settings: profile, password, theme, notifications, reset and logout. */
export default function SettingsScreen({ navigation }) {
  const { user, logout } = useAuth();
  const { mode, setTheme, t } = useTheme();
  const { confirm } = useDialog();

  const isDark = mode === 'dark';
  const [notifOn, setNotifOn] = useState(() => getSettings().notifications);

  // change password modal
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });
  const [pwdErrors, setPwdErrors] = useState({});
  const [pwdBusy, setPwdBusy] = useState(false);

  const toggleTheme = async (value) => {
    await setTheme(value ? 'dark' : 'light');
    toast.success(value ? 'Dark theme on' : 'Light theme on');
  };

  const toggleNotifications = async (value) => {
    setNotifOn(value);
    await updateSettings({ notifications: value });
    toast.info(value ? 'Notifications on' : 'Notifications off');
  };

  const openPassword = () => {
    setPwd({ current: '', next: '', confirm: '' });
    setPwdErrors({});
    setPwdOpen(true);
  };

  const submitPassword = async () => {
    const errs = validatePasswordChange(pwd);
    setPwdErrors(errs);
    if (!isValid(errs)) return;
    setPwdBusy(true);
    try {
      await changePassword(user.id, { current: pwd.current, next: pwd.next });
      setPwdOpen(false);
      toast.success('Password changed', 'Use your new password next time you sign in.');
    } catch (e) {
      if (e.field) setPwdErrors({ [e.field]: e.message });
      toast.error('Could not change password', e.message);
    } finally {
      setPwdBusy(false);
    }
  };

  const doReset = async () => {
    const ok = await confirm({
      title: 'Reset demo data?',
      message:
        'All classes, tasks, notes and accounts return to the seeded demo state. You will be logged out and need to sign in again.',
      confirmLabel: 'Reset everything',
      destructive: true,
    });
    if (!ok) return;
    try {
      await resetDemo();
      await logout();
      toast.success('Demo data reset', 'Sign in again to explore.');
    } catch (e) {
      toast.error('Could not reset', e.message);
    }
  };

  const doLogout = async () => {
    const ok = await confirm({
      title: 'Log out?',
      message: 'You can log back in anytime with your ID and password.',
      confirmLabel: 'Log out',
      destructive: true,
    });
    if (ok) await logout();
  };

  const Row = ({ icon: Icon, label, value, onPress, right }) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress && right === undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="flex-row items-center border-b border-line/70 px-4 py-4 active:bg-sagebg"
      style={{ opacity: onPress ? 1 : 1 }}
    >
      <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: '#F1F7F2' }}>
        <Icon size={17} color="#1B4332" />
      </View>
      <Text className="ml-3 flex-1 text-[15px] font-semibold" style={{ color: t.text }}>
        {label}
      </Text>
      {value ? (
        <Text className="mr-2 text-[13.5px]" style={{ color: t.sub }}>
          {value}
        </Text>
      ) : null}
      {right !== undefined ? right : onPress ? (
        <ChevronRight size={18} color={t.sub} />
      ) : null}
    </Pressable>
  );

  return (
    <Screen
      title="Settings"
      onBack={() => navigation.goBack()}
      onAvatar={() => navigation.navigate('Profile')}
    >
      <View className="px-4 pt-5">
        {/* account */}
        <Text className="mb-2 text-[13px] font-bold uppercase tracking-wide" style={{ color: isDark ? '#74C69D' : '#1B4332' }}>
          Account
        </Text>
        <View className="mb-6 overflow-hidden rounded-3xl border border-line" style={{ backgroundColor: t.card }}>
          <Row icon={User} label="Edit profile" onPress={() => navigation.navigate('Profile', { edit: true })} />
          <Row icon={KeyRound} label="Change password" onPress={openPassword} />
        </View>

        {/* appearance */}
        <Text className="mb-2 text-[13px] font-bold uppercase tracking-wide" style={{ color: isDark ? '#74C69D' : '#1B4332' }}>
          Appearance
        </Text>
        <View className="mb-6 overflow-hidden rounded-3xl border border-line" style={{ backgroundColor: t.card }}>
          <Row
            icon={Palette}
            label="Dark theme"
            right={
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                accessibilityLabel="Toggle dark theme"
                trackColor={{ false: '#E6EFE8', true: '#1B4332' }}
                thumbColor="#FFFFFF"
              />
            }
          />
          <Row
            icon={Bell}
            label="Notifications"
            right={
              <Switch
                value={notifOn}
                onValueChange={toggleNotifications}
                accessibilityLabel="Toggle notifications"
                trackColor={{ false: '#E6EFE8', true: '#1B4332' }}
                thumbColor="#FFFFFF"
              />
            }
          />
        </View>

        {/* data */}
        <Text className="mb-2 text-[13px] font-bold uppercase tracking-wide" style={{ color: isDark ? '#74C69D' : '#1B4332' }}>
          Data
        </Text>
        <View className="mb-6 overflow-hidden rounded-3xl border border-line" style={{ backgroundColor: t.card }}>
          <Row icon={RotateCcw} label="Reset demo data" onPress={doReset} />
        </View>

        {/* session */}
        <View className="overflow-hidden rounded-3xl border border-line" style={{ backgroundColor: t.card }}>
          <Pressable
            onPress={doLogout}
            accessibilityRole="button"
            accessibilityLabel="Log out"
            className="flex-row items-center px-4 py-4 active:bg-sagebg"
          >
            <View className="h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: '#FEE2E2' }}>
              <LogOut size={17} color="#DC2626" />
            </View>
            <Text className="ml-3 text-[15px] font-semibold text-danger">Log out</Text>
          </Pressable>
        </View>

        <Text className="mt-5 text-center text-[11.5px]" style={{ color: t.sub }}>
          CampusOs · demo build · signed in as {user?.idNumber}
        </Text>
      </View>

      {/* change password modal */}
      <ScreenModal
        visible={pwdOpen}
        onClose={() => setPwdOpen(false)}
        title="Change password"
        footer={<Button label="Update password" onPress={submitPassword} loading={pwdBusy} />}
      >
        <Input
          label="Current password"
          value={pwd.current}
          onChangeText={(v) => setPwd((p) => ({ ...p, current: v }))}
          secureTextEntry
          error={pwdErrors.current}
        />
        <Input
          label="New password"
          value={pwd.next}
          onChangeText={(v) => setPwd((p) => ({ ...p, next: v }))}
          placeholder="At least 8 characters"
          secureTextEntry
          error={pwdErrors.next}
        />
        <Input
          label="Confirm new password"
          value={pwd.confirm}
          onChangeText={(v) => setPwd((p) => ({ ...p, confirm: v }))}
          secureTextEntry
          error={pwdErrors.confirm}
        />
      </ScreenModal>
    </Screen>
  );
}
