import React, { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Save } from 'lucide-react-native';
import Screen from '../components/layout/Screen';
import Button from '../components/ui/Button';
import ClassFormFields from '../components/ClassFormFields';
import EmptyState from '../components/ui/EmptyState';
import { useAuth, useStorageVersion } from '../context/AuthContext';
import { getClass, updateClass } from '../services/classes';
import { validateClassForm, isValid } from '../utils/validation';
import { toast } from '../utils/toast';

/**
 * Faculty-only class editor (role-restricted route): students who land
 * here are redirected back with a friendly message.
 */
export default function ClassFormScreen({ navigation, route }) {
  const { user } = useAuth();
  const version = useStorageVersion();
  const classId = route?.params?.classId;

  const [form, setForm] = useState({
    courseName: '', room: '', term: '', days: [],
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // ---- role guard ----
  const isFaculty = user?.role === 'faculty';
  useEffect(() => {
    if (!isFaculty) {
      toast.info('Faculty only', 'This page is for professors. Taking you back.');
      navigation.goBack();
    }
  }, [isFaculty, navigation]);

  // ---- load class ----
  useEffect(() => {
    if (!isFaculty) return;
    const cls = getClass(classId);
    if (!cls) {
      toast.error('Class not found');
      navigation.goBack();
      return;
    }
    setForm({
      courseName: cls.courseName,
      room: cls.room,
      term: cls.term,
      days: [...cls.days],
    });
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, version]);

  const submit = async () => {
    const errs = validateClassForm(form);
    setErrors(errs);
    if (!isValid(errs)) return;
    setBusy(true);
    try {
      await updateClass(classId, form);
      toast.success('Class updated');
      navigation.goBack();
    } catch (e) {
      setErrors({ courseName: e.message });
      toast.error('Could not save', e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!isFaculty) return null; // guard redirect in flight

  return (
    <Screen title="Edit class" onBack={() => navigation.goBack()} onAvatar={() => navigation.navigate('Profile')}>
      <View className="px-4 pt-6">
        {!loaded ? null : (
          <View
            className="rounded-3xl border-2 border-line p-5"
            style={{ backgroundColor: '#FFFFFF' }}
          >
            <Text className="mb-4 text-[15px] font-bold text-forest">
              Class details
            </Text>
            <ClassFormFields form={form} setForm={setForm} errors={errors} />
            <View className="mt-2">
              <Button label="Save changes" icon={Save} onPress={submit} loading={busy} />
            </View>
          </View>
        )}

        {!loaded && (
          <EmptyState
            icon={Save}
            title="Nothing to edit"
            message="Open a class from your classroom list first."
          >
            <Button label="Back" small variant="ghost" onPress={() => navigation.goBack()} />
          </EmptyState>
        )}
      </View>
    </Screen>
  );
}
