import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Pencil, BadgeCheck } from 'lucide-react-native';
import Screen from '../components/layout/Screen';
import StatCard from '../components/cards/StatCard';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ScreenModal from '../components/ui/ScreenModal';
import { useAuth, useStorageVersion } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { updateProfile } from '../services/auth';
import { statsFor } from '../services/tasks';
import { validateProfile, isValid } from '../utils/validation';
import { toast } from '../utils/toast';

/** Profile: avatar upload, identity, computed stats and edit modal. */
export default function ProfileScreen({ navigation, route }) {
  const { user, refresh } = useAuth();
  const version = useStorageVersion();
  const { actions } = useDialog();

  const stats = useMemo(() => statsFor(user), [user, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const [editOpen, setEditOpen] = useState(!!route?.params?.edit);
  const [form, setForm] = useState({
    fullName: user?.name || '',
    idNumber: user?.idNumber || '',
    email: user?.email || '',
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const initials = (user?.name || '?')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const openEdit = () => {
    setForm({
      fullName: user.name,
      idNumber: user.idNumber,
      email: user.email,
    });
    setErrors({});
    setEditOpen(true);
  };

  // Settings → "Edit profile" lands here with { edit: true }.
  useEffect(() => {
    if (route?.params?.edit) {
      openEdit();
      navigation.setParams({ edit: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.edit]);

  const changePhoto = async () => {
    const choice = await actions('Change photo', [
      { key: 'library', label: 'Choose from gallery' },
      { key: 'remove', label: 'Remove current photo' },
      { key: '__cancel__', label: 'Cancel' },
    ]);
    if (choice === 'remove') {
      await updateProfile(user.id, { avatar: null });
      refresh();
      toast.success('Photo removed');
      return;
    }
    if (choice !== 'library') return;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.error('Permission denied', 'Allow photo access to change your picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    const dataUrl = asset.base64
      ? `data:image/jpeg;base64,${asset.base64}`
      : asset.uri;
    try {
      await updateProfile(user.id, { avatar: dataUrl });
      refresh();
      toast.success('Photo updated');
    } catch (e) {
      toast.error('Could not save photo', e.message);
    }
  };

  const save = async () => {
    const errs = validateProfile(form);
    setErrors(errs);
    if (!isValid(errs)) return;
    setBusy(true);
    try {
      await updateProfile(user.id, {
        fullName: form.fullName,
        idNumber: form.idNumber,
        email: form.email,
      });
      refresh();
      setEditOpen(false);
      toast.success('Profile updated');
    } catch (e) {
      if (e.field) setErrors({ [e.field]: e.message });
      toast.error('Could not save', e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title="Profile"
      onBack={() => navigation.goBack()}
      onAvatar={openEdit}
    >
      <View className="px-4 pt-5">
        {/* hero card */}
        <View
          className="items-center rounded-3xl border-2 border-line px-5 pb-6 pt-8"
          style={{ backgroundColor: '#1B4332' }}
        >
          {/* arched avatar */}
          <Pressable
            onPress={changePhoto}
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            className="active:opacity-85"
          >
            <View
              className="h-36 w-32 items-center justify-center overflow-hidden border-[5px] border-cream"
              style={{
                borderTopLeftRadius: 64,
                borderTopRightRadius: 64,
                borderBottomLeftRadius: 24,
                borderBottomRightRadius: 24,
                backgroundColor: '#F1F7F2',
              }}
            >
              {user?.avatar ? (
                <Image source={{ uri: user.avatar }} style={{ width: '100%', height: '100%' }} />
              ) : (
                <Text className="text-[42px] font-bold text-forest">{initials}</Text>
              )}
            </View>
            <View
              className="absolute -bottom-1 -right-1 rounded-full border-2 border-cream bg-butter p-2"
              style={{ shadowColor: '#081C15', shadowOpacity: 0.3, shadowRadius: 6, elevation: 4 }}
            >
              <Camera size={15} color="#0F172A" />
            </View>
          </Pressable>

          <Text
            className="mt-4 text-center text-[22px] font-extrabold uppercase text-cream"
            numberOfLines={2}
          >
            {user?.name}
          </Text>
          <Text className="mt-1 text-[17px] font-bold text-butter">
            {user?.idNumber}
          </Text>

          {/* role badge */}
          <View className="mt-2 flex-row items-center rounded-full border-2 border-cream px-3 py-1">
            <BadgeCheck size={13} color="#FFFFFF" />
            <Text className="ml-1.5 text-[12px] font-bold uppercase text-cream">
              {user?.role === 'faculty' ? 'Faculty' : 'Student'}
            </Text>
          </View>

          {/* stats */}
          <View className="mt-6 w-full flex-row px-1">
            <View className="mr-2 flex-1">
              <StatCard value={stats.done} label="Done" />
            </View>
            <View className="mx-2 flex-1">
              <StatCard value={stats.due} label="Due" tint="#B7E4C7" />
            </View>
            <View className="ml-2 flex-1">
              <StatCard value={stats.course} label="Course" />
            </View>
          </View>

          <Text className="mt-6 text-center text-[12.5px] italic text-cream/90">
            Your semester, all in one place.
          </Text>
        </View>

        {/* quick stats note */}
        <View className="mt-4">
          <Button label="Edit profile" icon={Pencil} variant="light" onPress={openEdit} />
        </View>
      </View>

      {/* edit modal */}
      <ScreenModal
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit profile"
        footer={<Button label="Save changes" onPress={save} loading={busy} />}
      >
        <Input
          label="Full name"
          value={form.fullName}
          onChangeText={(v) => setForm((p) => ({ ...p, fullName: v }))}
          autoCapitalize="words"
          error={errors.fullName}
        />
        <Input
          label="ID number"
          value={form.idNumber}
          onChangeText={(v) => setForm((p) => ({ ...p, idNumber: v }))}
          autoCapitalize="characters"
          error={errors.idNumber}
        />
        <Input
          label="Email"
          value={form.email}
          onChangeText={(v) => setForm((p) => ({ ...p, email: v }))}
          keyboardType="email-address"
          autoCapitalize="none"
          error={errors.email}
        />
      </ScreenModal>
    </Screen>
  );
}
