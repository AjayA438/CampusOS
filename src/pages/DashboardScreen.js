import React, { useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import {
  ListTodo, FolderPlus, NotebookPen, Users, ClipboardList,
} from 'lucide-react-native';
import Screen from '../components/layout/Screen';
import FAB from '../components/layout/FAB';
import NotesCard from '../components/cards/NotesCard';
import TaskCard from '../components/cards/TaskCard';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ScreenModal from '../components/ui/ScreenModal';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useAuth, useStorageVersion } from '../context/AuthContext';
import useLoading from '../hooks/useLoading';
import useClassModals from '../hooks/useClassModals';
import { classesFor, professorOf } from '../services/classes';
import { tasksFor, toggleCompletion, completionIdsFor } from '../services/tasks';
import { latestNote, saveNote } from '../services/notes';
import { validateNote, isValid } from '../utils/validation';
import { toast } from '../utils/toast';

function getProfessorName(classId) {
  return professorOf(classId)?.name || null;
}

function isCompleted(task, userId) {
  return completionIdsFor(task.id).includes(userId);
}

/**
 * Dashboard: editable Notes card + class-grouped task cards with computed
 * due badges, plus the Class/Note quick-action FAB.
 */
export default function DashboardScreen({ navigation }) {
  const { user } = useAuth();
  const version = useStorageVersion(); // rerender on any data change
  const loading = useLoading();
  const { openJoin, openCreate, modals } = useClassModals();

  const [noteModal, setNoteModal] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteErrors, setNoteErrors] = useState({});
  const [noteBusy, setNoteBusy] = useState(false);

  const classes = useMemo(() => classesFor(user), [user, version]);
  const tasks = useMemo(() => tasksFor(user), [user, version]);
  const note = useMemo(() => latestNote(user?.id), [user, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const classById = (id) => classes.find((c) => c.id === id);

  const sorted = [...tasks].sort((a, b) => {
    if (!a.classId !== !b.classId) return a.classId ? 1 : -1; // personal last
    if (a.classId !== b.classId) {
      return (classById(a.classId)?.courseName || '').localeCompare(
        classById(b.classId)?.courseName || '',
      );
    }
    if (!a.dueDate !== !b.dueDate) return a.dueDate ? -1 : 1;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    return a.createdAt.localeCompare(b.createdAt);
  });

  const openNote = () => {
    setNoteDraft(note?.text || '');
    setNoteErrors({});
    setNoteModal(true);
  };

  const submitNote = async () => {
    const errors = validateNote(noteDraft);
    setNoteErrors(errors);
    if (!isValid(errors)) return;
    setNoteBusy(true);
    try {
      await saveNote({ id: note?.id, ownerId: user.id, text: noteDraft });
      setNoteModal(false);
      toast.success(note ? 'Note updated' : 'Note added');
    } catch (e) {
      setNoteErrors({ text: e.message });
      toast.error('Could not save note', e.message);
    } finally {
      setNoteBusy(false);
    }
  };

  const handleToggle = async (task) => {
    try {
      const nowDone = await toggleCompletion(task.id, user.id);
      toast.success(nowDone ? 'Nice — task completed!' : 'Task marked pending');
    } catch (e) {
      toast.error('Could not update task', e.message);
    }
  };

  const fabActions = [
    {
      key: 'class',
      label: 'Class',
      icon: FolderPlus,
      onPress: (user.role === 'faculty' ? openCreate : openJoin),
    },
    { key: 'note', label: 'Note', icon: NotebookPen, onPress: openNote },
  ];

  return (
    <Screen
      title="Dashboard"
      onMenu={() => navigation.openDrawer()}
      onAvatar={() => navigation.navigate('Profile')}
      fab={<FAB actions={fabActions} bottomOffset={96} />}
    >
      <View className="px-4 pt-5">
        {loading ? (
          <View>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </View>
        ) : (
          <>
            <NotesCard note={note} onEdit={openNote} onAdd={openNote} />

            <View className="mb-3 flex-row items-center">
              <ListTodo size={17} color="#1B4332" />
              <Text className="ml-2 text-[14px] font-bold uppercase tracking-wide text-forest">
                Tasks
              </Text>
            </View>

            {sorted.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No tasks yet"
                message={
                  user.role === 'faculty'
                    ? 'Post a task from a class page and it lands on your students’ dashboards.'
                    : 'Join a class with a code, or ask your professor for an invite.'
                }
              >
                {user.role === 'student' && (
                  <Button
                    label="Join a class"
                    icon={Users}
                    small
                    variant="butter"
                    onPress={openJoin}
                  />
                )}
              </EmptyState>
            ) : (
              sorted.map((task) => {
                const cls = task.classId ? classById(task.classId) : null;
                return (
                  <TaskCard
                    key={task.id}
                    task={task}
                    className={cls?.courseName}
                    professorName={cls ? getProfessorName(cls.id) : null}
                    completed={isCompleted(task, user.id)}
                    onToggle={() => handleToggle(task)}
                  />
                );
              })
            )}
          </>
        )}
      </View>

      {/* Note modal */}
      <ScreenModal
        visible={noteModal}
        onClose={() => setNoteModal(false)}
        title={note ? 'Edit note' : 'New note'}
        footer={<Button label="Save note" onPress={submitNote} loading={noteBusy} />}
      >
        <Input
          label="Your note"
          value={noteDraft}
          onChangeText={setNoteDraft}
          placeholder="Write anything you want to remember…"
          multiline
          numberOfLines={5}
          style={{ minHeight: 130, textAlignVertical: 'top' }}
          error={noteErrors.text}
        />
      </ScreenModal>

      {modals}
    </Screen>
  );
}
