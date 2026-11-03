import React, { useState } from 'react';
import { Text } from 'react-native';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ScreenModal from '../components/ui/ScreenModal';
import ClassFormFields from '../components/ClassFormFields';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { joinClass, createClass } from '../services/classes';
import {
  validateJoinCode, validateClassForm, isValid,
} from '../utils/validation';
import { toast } from '../utils/toast';

/**
 * Shared Join-class (student) and Create-class (faculty) modals used by
 * both the Dashboard FAB and the Classroom page.
 *
 *   const { openJoin, openCreate, modals } = useClassModals();
 *   … {modals}
 */
export default function useClassModals() {
  const { user } = useAuth();
  const { confirm } = useDialog();

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinErrors, setJoinErrors] = useState({});
  const [joinBusy, setJoinBusy] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState({
    courseName: '', room: '', term: '2026 - 1st Semester', days: [],
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const openJoin = () => {
    setJoinCode('');
    setJoinErrors({});
    setJoinOpen(true);
  };

  const openCreate = () => {
    setDraft({ courseName: '', room: '', term: '2026 - 1st Semester', days: [] });
    setErrors({});
    setCreateOpen(true);
  };

  const submitJoin = async () => {
    const errs = validateJoinCode(joinCode);
    setJoinErrors(errs);
    if (!isValid(errs)) return;
    setJoinBusy(true);
    try {
      const cls = await joinClass(user, joinCode);
      setJoinOpen(false);
      toast.success('Class joined!', `You are now in ${cls.courseName}.`);
    } catch (e) {
      setJoinErrors({ code: e.message });
      toast.error('Could not join', e.message);
    } finally {
      setJoinBusy(false);
    }
  };

  const submitCreate = async () => {
    const errs = validateClassForm(draft);
    setErrors(errs);
    if (!isValid(errs)) return;
    setBusy(true);
    try {
      const cls = await createClass(user, draft);
      setCreateOpen(false);
      toast.success('Class created!', `${cls.courseName} · ${cls.room}`);
      await confirm({
        title: 'Your join code',
        message: `${cls.joinCode}\n\nShare it with your students so they can join.`,
        confirmLabel: 'Got it',
      });
    } catch (e) {
      setErrors({ courseName: e.message });
      toast.error('Could not create class', e.message);
    } finally {
      setBusy(false);
    }
  };

  const modals = (
    <>
      <ScreenModal
        visible={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Join class"
        footer={<Button label="Join class" onPress={submitJoin} loading={joinBusy} />}
      >
        <Input
          label="Class code"
          value={joinCode}
          onChangeText={(v) => setJoinCode(v.toUpperCase())}
          placeholder="e.g. K7QF2M"
          autoCapitalize="characters"
          maxLength={6}
          error={joinErrors.code}
        />
        <Text className="text-[13.5px] leading-5 text-muted">
          Enter the 6-character code your professor shared with the class.
        </Text>
      </ScreenModal>

      <ScreenModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create class"
        footer={<Button label="Create class" onPress={submitCreate} loading={busy} />}
      >
        <ClassFormFields form={draft} setForm={setDraft} errors={errors} />
      </ScreenModal>
    </>
  );

  return { openJoin, openCreate, modals };
}
