import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  Megaphone, ListTodo, Users, Pencil, Send, Trash2, ChevronDown,
  ClipboardList,
} from 'lucide-react-native';
import Screen from '../components/layout/Screen';
import ClassCard from '../components/cards/ClassCard';
import AnnouncementItem from '../components/cards/AnnouncementItem';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Checkbox from '../components/ui/Checkbox';
import ScreenModal from '../components/ui/ScreenModal';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useAuth, useStorageVersion } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import useLoading from '../hooks/useLoading';
import { getClass, professorOf, rosterOf } from '../services/classes';
import {
  allTasks, createTask, deleteTask, toggleCompletion,
  completionIdsFor, hasCompleted,
} from '../services/tasks';
import { announcementsFor, postAnnouncement, deleteAnnouncement } from '../services/announcements';
import { dueBadge } from '../utils/dates';
import { validateTask, isValid } from '../utils/validation';
import { toast } from '../utils/toast';

/** Class detail: announcements → tasks → roster. */
export default function ClassDetailScreen({ navigation, route }) {
  const classId = route?.params?.classId;
  const { user } = useAuth();
  const version = useStorageVersion();
  const loading = useLoading();
  const { confirm } = useDialog();

  const cls = useMemo(() => getClass(classId), [classId, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const tasks = useMemo(
    () => allTasks().filter((t) => t.classId === classId),
    [classId, version],
  );
  const announcements = useMemo(
    () => announcementsFor(classId),
    [classId, version],
  );
  const roster = useMemo(() => rosterOf(classId), [classId, version]);

  const isFaculty = user.role === 'faculty';
  const isProfessor = cls?.professorId === user.id;

  // announcement composer
  const [announcement, setAnnouncement] = useState('');
  const [annBusy, setAnnBusy] = useState(false);

  // task composer
  const [taskModal, setTaskModal] = useState(false);
  const [taskDraft, setTaskDraft] = useState({ title: '', dueDate: '' });
  const [taskErrors, setTaskErrors] = useState({});
  const [taskBusy, setTaskBusy] = useState(false);

  // faculty: which task's roster is expanded
  const [expanded, setExpanded] = useState(null);

  if (!cls) {
    return (
      <Screen title="Class" onBack={() => navigation.goBack()}>
        <View className="px-4 pt-8">
          <EmptyState
            icon={ClipboardList}
            title="Class not found"
            message="This class may have been removed."
          >
            <Button label="Back to classroom" onPress={() => navigation.goBack()} />
          </EmptyState>
        </View>
      </Screen>
    );
  }

  const copyCode = async () => {
    try {
      await Clipboard.setStringAsync(cls.joinCode);
      toast.success('Join code copied', cls.joinCode);
    } catch {
      toast.info('Join code', cls.joinCode);
    }
  };

  const submitAnnouncement = async () => {
    if (!announcement.trim()) {
      toast.error('Write an announcement first');
      return;
    }
    setAnnBusy(true);
    try {
      await postAnnouncement({ classId, text: announcement, createdBy: user.id });
      setAnnouncement('');
      toast.success('Announcement posted');
    } catch (e) {
      toast.error('Could not post', e.message);
    } finally {
      setAnnBusy(false);
    }
  };

  const removeAnnouncement = async (item) => {
    const ok = await confirm({
      title: 'Delete announcement?',
      message: 'This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteAnnouncement(item.id, user);
      toast.success('Announcement deleted');
    } catch (e) {
      toast.error('Not allowed', e.message);
    }
  };

  const submitTask = async () => {
    const errors = validateTask(taskDraft);
    setTaskErrors(errors);
    if (!isValid(errors)) return;
    setTaskBusy(true);
    try {
      await createTask({
        classId,
        title: taskDraft.title,
        dueDate: taskDraft.dueDate || null,
        createdBy: user.id,
      });
      setTaskModal(false);
      setTaskDraft({ title: '', dueDate: '' });
      toast.success('Task posted to class');
    } catch (e) {
      setTaskErrors({ title: e.message });
      toast.error('Could not post task', e.message);
    } finally {
      setTaskBusy(false);
    }
  };

  const removeTask = async (task) => {
    const ok = await confirm({
      title: 'Delete task?',
      message: `"${task.title}" and its completions will be removed.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteTask(task.id, user);
      toast.success('Task deleted');
    } catch (e) {
      toast.error('Not allowed', e.message);
    }
  };

  const toggleTask = async (task) => {
    try {
      const done = await toggleCompletion(task.id, user.id);
      toast.success(done ? 'Nice — task completed!' : 'Task marked pending');
    } catch (e) {
      toast.error('Could not update', e.message);
    }
  };

  return (
    <Screen
      title="Classroom"
      onBack={() => navigation.goBack()}
      onAvatar={() => navigation.navigate('Profile')}
    >
      <View className="px-4 pt-5">
        {loading ? (
          <View>
            <CardSkeleton />
            <CardSkeleton />
          </View>
        ) : (
          <>
            {/* hero card */}
            <ClassCard
              cls={cls}
              professorName={professorOf(cls.id)?.name}
              showCode={isFaculty}
              onCopyCode={copyCode}
              onPress={() => {}}
            />

            {/* faculty actions */}
            {isFaculty && (
              <View className="mb-5 flex-row">
                <View className="flex-1 mr-2">
                  <Button
                    label="Post task"
                    small
                    onPress={() => {
                      setTaskErrors({});
                      setTaskModal(true);
                    }}
                  />
                </View>
                <View className="flex-1 ml-2">
                  <Button
                    label="Edit class"
                    small
                    variant="outline"
                    icon={Pencil}
                    onPress={() => navigation.navigate('ClassForm', { classId })}
                  />
                </View>
              </View>
            )}

            {/* announcements */}
            <View className="mb-3 flex-row items-center">
              <Megaphone size={17} color="#1B4332" />
              <Text className="ml-2 text-[14px] font-bold uppercase tracking-wide text-forest">
                Announcements
              </Text>
            </View>

            {isFaculty && (
              <View
                className="mb-4 rounded-2xl border-2 border-line p-3"
                style={{ backgroundColor: '#FFFFFF' }}
              >
                <TextInput
                  value={announcement}
                  onChangeText={setAnnouncement}
                  placeholder="Share an update with your class…"
                  placeholderTextColor="#64748B"
                  multiline
                  accessibilityLabel="New announcement"
                  className="min-h-[70px] rounded-xl px-3 py-2 text-[14px]"
                  style={{ color: '#0F172A', textAlignVertical: 'top' }}
                />
                <View className="mt-2 items-end">
                  <Button
                    label="Post"
                    small
                    icon={Send}
                    onPress={submitAnnouncement}
                    loading={annBusy}
                    disabled={!announcement.trim()}
                  />
                </View>
              </View>
            )}

            {announcements.length === 0 ? (
              <View
                className="mb-5 rounded-2xl border-2 border-dashed px-4 py-5"
                style={{ borderColor: '#0F172A44' }}
              >
                <Text className="text-center text-[13px] text-muted">
                  No announcements yet.
                </Text>
              </View>
            ) : (
              announcements.map((item) => (
                <View key={item.id} className="mb-5">
                  <AnnouncementItem
                    item={item}
                    authorName={professorOf(cls.id)?.name}
                    canDelete={item.createdBy === user.id}
                    onDelete={() => removeAnnouncement(item)}
                  />
                </View>
              ))
            )}

            {/* tasks */}
            <View className="mb-3 flex-row items-center">
              <ListTodo size={17} color="#1B4332" />
              <Text className="ml-2 text-[14px] font-bold uppercase tracking-wide text-forest">
                Tasks
              </Text>
            </View>

            {tasks.length === 0 ? (
              <View
                className="mb-5 rounded-2xl border-2 border-dashed px-4 py-5"
                style={{ borderColor: '#0F172A44' }}
              >
                <Text className="text-center text-[13px] text-muted">
                  {isFaculty
                    ? 'No tasks yet — post one and it appears on every student’s dashboard.'
                    : 'No tasks posted for this class yet.'}
                </Text>
              </View>
            ) : (
              tasks.map((task) => {
                const badge = dueBadge(task.dueDate);
                const doneIds = completionIdsFor(task.id);
                const mine = hasCompleted(task.id, user.id);
                const canDelete = task.createdBy === user.id || isProfessor;

                return (
                  <View
                    key={task.id}
                    className="mb-3 overflow-hidden rounded-2xl border-2 border-line"
                    style={{ backgroundColor: '#FFFFFF' }}
                  >
                    <View className="flex-row items-center px-3.5 py-3">
                      {!isFaculty && (
                        <View className="mr-3">
                          <Checkbox
                            checked={mine}
                            onToggle={() => toggleTask(task)}
                            label={`Mark "${task.title}" as ${mine ? 'not done' : 'done'}`}
                          />
                        </View>
                      )}

                      <View className="flex-1">
                        <Text
                          className="text-[14.5px] font-semibold text-ink"
                          style={{
                            textDecorationLine:
                              !isFaculty && mine ? 'line-through' : 'none',
                            opacity: !isFaculty && mine ? 0.6 : 1,
                          }}
                        >
                          {task.title}
                        </Text>
                        <View className="mt-1 flex-row items-center">
                          {badge && (
                            <View
                              className="rounded-full border border-line px-2 py-0.5"
                              style={{
                                backgroundColor: badge.late ? '#FEE2E2' : '#F1F7F2',
                              }}
                            >
                              <Text
                                className="text-[11px] font-bold"
                                style={{ color: badge.late ? '#DC2626' : '#0F172A' }}
                              >
                                {badge.text}
                              </Text>
                            </View>
                          )}
                          {isFaculty && (
                            <Text className="ml-2 text-[11.5px] font-semibold text-muted">
                              {doneIds.length}/{roster.length} completed
                            </Text>
                          )}
                        </View>
                      </View>

                      {isFaculty && (
                        <View className="flex-row items-center">
                          <Pressable
                            onPress={() =>
                              setExpanded(expanded === task.id ? null : task.id)
                            }
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel="Show who completed this task"
                            className="rounded-full p-1.5 active:opacity-70"
                          >
                            <ChevronDown
                              size={18}
                              color="#0F172A"
                              style={{
                                transform: [
                                  { rotate: expanded === task.id ? '180deg' : '0deg' },
                                ],
                              }}
                            />
                          </Pressable>
                          {canDelete && (
                            <Pressable
                              onPress={() => removeTask(task)}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel="Delete task"
                              className="rounded-full p-1.5 active:opacity-70"
                            >
                              <Trash2 size={16} color="#DC2626" />
                            </Pressable>
                          )}
                        </View>
                      )}
                    </View>

                    {/* faculty: per-student completion list */}
                    {isFaculty && expanded === task.id && (
                      <View
                        className="border-t-2 border-line px-3.5 py-3"
                        style={{ backgroundColor: '#F1F7F2' }}
                      >
                        {roster.length === 0 ? (
                          <Text className="text-[12.5px] text-muted">
                            No students enrolled yet.
                          </Text>
                        ) : (
                          roster.map((student) => {
                            const done = doneIds.includes(student.id);
                            return (
                              <View
                                key={student.id}
                                className="mb-1.5 flex-row items-center"
                              >
                                <View
                                  className="h-6 w-6 items-center justify-center rounded-full"
                                  style={{
                                    backgroundColor: done ? '#1B4332' : '#FFFFFF',
                                    borderWidth: 1,
                                    borderColor: '#0F172A',
                                  }}
                                >
                                  <Text
                                    className="text-[10px] font-bold"
                                    style={{ color: done ? '#FFFFFF' : '#94A3B8' }}
                                  >
                                    {done ? '✓' : '·'}
                                  </Text>
                                </View>
                                <Text
                                  className="ml-2 flex-1 text-[13px] font-medium text-ink"
                                  style={{
                                    textDecorationLine: done ? 'none' : 'none',
                                    opacity: done ? 1 : 0.65,
                                  }}
                                >
                                  {student.name}
                                </Text>
                                <Text className="text-[11.5px] text-muted">
                                  {student.idNumber}
                                </Text>
                              </View>
                            );
                          })
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}

            {/* roster */}
            <View className="mb-3 mt-2 flex-row items-center">
              <Users size={17} color="#1B4332" />
              <Text className="ml-2 text-[14px] font-bold uppercase tracking-wide text-forest">
                {isFaculty ? 'Student roster' : 'Classmates'}
              </Text>
            </View>

            {isFaculty ? (
              roster.length === 0 ? (
                <View
                  className="rounded-2xl border-2 border-dashed px-4 py-5"
                  style={{ borderColor: '#0F172A44' }}
                >
                  <Text className="text-center text-[13px] text-muted">
                    No students yet — share your join code.
                  </Text>
                </View>
              ) : (
                roster.map((student) => (
                  <View
                    key={student.id}
                    className="mb-2 flex-row items-center rounded-2xl border-2 border-line/40 px-3.5 py-2.5"
                    style={{ backgroundColor: '#FFFFFF' }}
                  >
                    <View className="h-9 w-9 items-center justify-center rounded-full bg-sage">
                      <Text className="text-[12px] font-bold text-ink">
                        {student.name
                          .split(' ')
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join('')}
                      </Text>
                    </View>
                    <View className="ml-3 flex-1">
                      <Text className="text-[14px] font-semibold text-ink" numberOfLines={1}>
                        {student.name}
                      </Text>
                      <Text className="text-[11.5px] text-muted">{student.idNumber}</Text>
                    </View>
                  </View>
                ))
              )
            ) : (
              <View
                className="rounded-2xl border-2 border-line px-4 py-4"
                style={{ backgroundColor: '#B7E4C7' }}
              >
                <Text className="text-center text-[14px] font-semibold text-ink">
                  {Math.max(roster.length - 1, 0)} classmate
                  {roster.length - 1 === 1 ? '' : 's'} in this class
                </Text>
              </View>
            )}
          </>
        )}
      </View>

      {/* post task modal (faculty) */}
      <ScreenModal
        visible={taskModal}
        onClose={() => setTaskModal(false)}
        title="Post task"
        footer={<Button label="Post task" onPress={submitTask} loading={taskBusy} />}
      >
        <Input
          label="Task"
          value={taskDraft.title}
          onChangeText={(v) => setTaskDraft((p) => ({ ...p, title: v }))}
          placeholder="e.g. Finish chapter 4 exercises"
          error={taskErrors.title}
        />
        <Input
          label="Due date (optional)"
          value={taskDraft.dueDate}
          onChangeText={(v) => setTaskDraft((p) => ({ ...p, dueDate: v }))}
          placeholder="YYYY-MM-DD"
          error={taskErrors.dueDate}
        />
        <Text className="text-[12px] text-muted">
          Posted tasks appear on every enrolled student’s dashboard and schedule.
        </Text>
      </ScreenModal>
    </Screen>
  );
}
