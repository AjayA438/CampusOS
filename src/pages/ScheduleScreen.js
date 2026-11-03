import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import {
  ChevronLeft, ChevronRight, CalendarDays, NotebookPen, ListPlus, DoorOpen,
} from 'lucide-react-native';
import Screen from '../components/layout/Screen';
import FAB from '../components/layout/FAB';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import ScreenModal from '../components/ui/ScreenModal';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useAuth, useStorageVersion } from '../context/AuthContext';
import useLoading from '../hooks/useLoading';
import { classesFor } from '../services/classes';
import { tasksFor, createTask, hasCompleted } from '../services/tasks';
import { saveNote } from '../services/notes';
import {
  WEEKDAYS, todayISO, parseISO, startOfWeek, monthLabel,
  isoWeekday, dueBadge, shortLabel,
} from '../utils/dates';
import { validateTask, validateNote, isValid } from '../utils/validation';
import { toast } from '../utils/toast';

const DAY_SWATCH = {
  class: '#B7E4C7',
  busy: '#1B4332',
  weekend: '#E6EFE8',
  free: '#FFFFFF',
};

/**
 * Schedule: month header with prev/next, Mon–Sun color-coded week strip
 * with legend, tap-a-day detail, and the Task/Note FAB.
 */
export default function ScheduleScreen({ navigation }) {
  const { user } = useAuth();
  const version = useStorageVersion();
  const loading = useLoading();

  const [selected, setSelected] = useState(todayISO());
  const [taskModal, setTaskModal] = useState(false);
  const [noteModal, setNoteModal] = useState(false);

  const classes = useMemo(() => classesFor(user), [user, version]);
  const tasks = useMemo(() => tasksFor(user), [user, version]);

  const selectedDate = parseISO(selected);
  const weekStart = startOfWeek(selectedDate);
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  const shiftMonthBy = (delta) => {
    // Clamp the day so the 31st doesn't roll into the next month.
    const y = selectedDate.getFullYear();
    const m = selectedDate.getMonth() + delta;
    const lastDay = new Date(y, m + 1, 0).getDate();
    const day = Math.min(selectedDate.getDate(), lastDay);
    setSelected(todayISO(new Date(y, m, day)));
  };

  const shiftWeekBy = (delta) => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + delta * 7);
    setSelected(todayISO(next));
  };

  /** Does any visible class meet on this weekday? */
  const classDay = (iso) => classes.some((c) => c.days.includes(isoWeekday(iso)));
  const busyDay = (iso) =>
    classDay(iso) && tasks.some((t) => t.dueDate === iso);

  const dayStyle = (iso) => {
    const isWeekend = isoWeekday(iso) >= 6;
    if (busyDay(iso)) return DAY_SWATCH.busy;
    if (classDay(iso)) return DAY_SWATCH.class;
    if (isWeekend) return DAY_SWATCH.weekend;
    return DAY_SWATCH.free;
  };

  const dayClasses = classes.filter((c) => c.days.includes(isoWeekday(selected)));
  const dayTasks = tasks.filter((t) => t.dueDate === selected);

  // ---- Task modal ----
  const [taskDraft, setTaskDraft] = useState({
    title: '', dueDate: selected, classId: '',
  });
  const [taskErrors, setTaskErrors] = useState({});
  const [taskBusy, setTaskBusy] = useState(false);

  const openTask = () => {
    setTaskDraft({ title: '', dueDate: selected, classId: '' });
    setTaskErrors({});
    setTaskModal(true);
  };

  const submitTask = async () => {
    const errors = validateTask(taskDraft);
    setTaskErrors(errors);
    if (!isValid(errors)) return;
    setTaskBusy(true);
    try {
      await createTask({
        classId: taskDraft.classId || null,
        title: taskDraft.title,
        dueDate: taskDraft.dueDate || null,
        createdBy: user.id,
      });
      setTaskModal(false);
      toast.success('Task added', taskDraft.classId ? 'Students will see it on their dashboard.' : 'Saved to your personal tasks.');
    } catch (e) {
      setTaskErrors({ title: e.message });
      toast.error('Could not add task', e.message);
    } finally {
      setTaskBusy(false);
    }
  };

  // ---- Note modal ----
  const [noteDraft, setNoteDraft] = useState('');
  const [noteErrors, setNoteErrors] = useState({});
  const [noteBusy, setNoteBusy] = useState(false);

  const submitNote = async () => {
    const errors = validateNote(noteDraft);
    setNoteErrors(errors);
    if (!isValid(errors)) return;
    setNoteBusy(true);
    try {
      await saveNote({ ownerId: user.id, text: noteDraft });
      setNoteModal(false);
      setNoteDraft('');
      toast.success('Note added');
    } catch (e) {
      setNoteErrors({ text: e.message });
      toast.error('Could not save note', e.message);
    } finally {
      setNoteBusy(false);
    }
  };

  const fabActions = [
    { key: 'task', label: 'Task', icon: ListPlus, onPress: openTask },
    {
      key: 'note',
      label: 'Note',
      icon: NotebookPen,
      onPress: () => {
        setNoteErrors({});
        setNoteModal(true);
      },
    },
  ];

  const selectableClasses = classes; // faculty: their classes; students: enrolled

  return (
    <Screen
      title="Schedule"
      onMenu={() => navigation.openDrawer()}
      onAvatar={() => navigation.navigate('Profile')}
      fab={<FAB actions={fabActions} bottomOffset={96} />}
    >
      <View className="px-4 pt-5">
        {loading ? (
          <CardSkeleton />
        ) : (
          <>
            {/* month header */}
            <View className="flex-row items-center justify-between rounded-2xl border-2 border-line bg-forest px-2 py-3">
              <Pressable
                onPress={() => shiftMonthBy(-1)}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                className="rounded-full p-2 active:opacity-70"
              >
                <ChevronLeft size={22} color="#FFFFFF" />
              </Pressable>
              <Text className="text-[19px] font-bold text-cream">
                {monthLabel(selectedDate)}
              </Text>
              <Pressable
                onPress={() => shiftMonthBy(1)}
                accessibilityRole="button"
                accessibilityLabel="Next month"
                className="rounded-full p-2 active:opacity-70"
              >
                <ChevronRight size={22} color="#FFFFFF" />
              </Pressable>
            </View>

            {/* week strip */}
            <View className="mt-3 overflow-hidden rounded-3xl border-2 border-line bg-white">
              <View className="flex-row items-center border-b-2 border-line">
                <Pressable
                  onPress={() => shiftWeekBy(-1)}
                  accessibilityRole="button"
                  accessibilityLabel="Previous week"
                  className="px-2 py-2 active:opacity-60"
                >
                  <ChevronLeft size={16} color="#0F172A" />
                </Pressable>
                {weekDays.map((d) => {
                  const iso = todayISO(d);
                  const isSelected = iso === selected;
                  return (
                    <Text
                      key={iso}
                      className="flex-1 py-2 text-center text-[12.5px] font-bold"
                      style={{ color: isoWeekday(iso) >= 6 ? '#94A3B8' : '#1B4332' }}
                    >
                      {WEEKDAYS[(d.getDay() + 6) % 7]}
                    </Text>
                  );
                })}
                <Pressable
                  onPress={() => shiftWeekBy(1)}
                  accessibilityRole="button"
                  accessibilityLabel="Next week"
                  className="px-2 py-2 active:opacity-60"
                >
                  <ChevronRight size={16} color="#0F172A" />
                </Pressable>
              </View>

              <View className="flex-row items-stretch p-1.5">
                {weekDays.map((d) => {
                  const iso = todayISO(d);
                  const isSelected = iso === selected;
                  const isToday = iso === todayISO();
                  return (
                    <Pressable
                      key={iso}
                      onPress={() => setSelected(iso)}
                      accessibilityRole="button"
                      accessibilityLabel={`Select ${shortLabel(iso)}`}
                      accessibilityState={{ selected: isSelected }}
                      className="mx-0.5 flex-1 items-center rounded-xl border-2 py-1.5"
                      style={{
                        borderColor: isSelected ? '#0F172A' : 'transparent',
                        backgroundColor: isSelected ? '#F1F7F2' : 'transparent',
                      }}
                    >
                      <Text
                        className="text-[13px] font-bold"
                        style={{ color: isToday ? '#DC2626' : '#0F172A' }}
                      >
                        {d.getDate()}
                      </Text>
                      <View
                        className="mt-1 h-6 w-full rounded-md border border-line/30"
                        style={{ backgroundColor: dayStyle(iso) }}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* legend */}
            <View className="mt-2.5 flex-row flex-wrap items-center px-1">
              {[
                { c: DAY_SWATCH.class, label: 'Class day' },
                { c: DAY_SWATCH.busy, label: 'Busy (class + due)' },
                { c: DAY_SWATCH.weekend, label: 'Weekend' },
              ].map((item) => (
                <View key={item.label} className="mr-4 flex-row items-center">
                  <View
                    className="h-3.5 w-3.5 rounded border border-line/40"
                    style={{ backgroundColor: item.c }}
                  />
                  <Text className="ml-1.5 text-[11.5px] font-semibold text-muted">
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>

            {/* selected day detail */}
            <View className="mt-5">
              <Text className="mb-2 text-[14px] font-bold uppercase tracking-wide text-forest">
                {shortLabel(selected)}
              </Text>

              {dayClasses.length === 0 && dayTasks.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="Nothing scheduled"
                  message="No classes or tasks for this day. Tap another day, or use the + button."
                />
              ) : (
                <>
                  {dayClasses.map((cls) => (
                    <Pressable
                      key={cls.id}
                      onPress={() => navigation.navigate('ClassDetail', { classId: cls.id })}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${cls.courseName}`}
                      className="mb-3 flex-row items-center rounded-2xl border-2 border-line px-4 py-3 active:opacity-90"
                      style={{ backgroundColor: '#B7E4C7' }}
                    >
                      <DoorOpen size={18} color="#0F172A" />
                      <View className="ml-3 flex-1">
                        <Text className="text-[14.5px] font-bold text-ink" numberOfLines={1}>
                          {cls.courseName}
                        </Text>
                        <Text className="text-[12px] text-muted" numberOfLines={1}>
                          {cls.room} · {cls.term}
                        </Text>
                      </View>
                      <ChevronRight size={18} color="#0F172A" />
                    </Pressable>
                  ))}

                  {dayTasks.map((task) => {
                    const badge = dueBadge(task.dueDate);
                    const done = hasCompleted(task.id, user.id);
                    return (
                      <View
                        key={task.id}
                        className="mb-3 flex-row items-center rounded-2xl border-2 border-line px-4 py-3"
                        style={{ backgroundColor: '#FFFFFF' }}
                      >
                        <View
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: done ? '#1B4332' : '#DC2626' }}
                        />
                        <Text
                          className="ml-3 flex-1 text-[14px] font-semibold text-ink"
                          style={{
                            textDecorationLine: done ? 'line-through' : 'none',
                            opacity: done ? 0.6 : 1,
                          }}
                          numberOfLines={2}
                        >
                          {task.title}
                        </Text>
                        {badge && (
                          <View className="ml-2 rounded-full border-2 border-line bg-white px-2.5 py-1">
                            <Text
                              className="text-[11.5px] font-bold"
                              style={{ color: badge.late ? '#DC2626' : '#0F172A' }}
                            >
                              {badge.text}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </>
              )}
            </View>
          </>
        )}
      </View>

      {/* Task modal */}
      <ScreenModal
        visible={taskModal}
        onClose={() => setTaskModal(false)}
        title="New task"
        footer={<Button label="Add task" onPress={submitTask} loading={taskBusy} />}
      >
        <Input
          label="Task"
          value={taskDraft.title}
          onChangeText={(v) => setTaskDraft((p) => ({ ...p, title: v }))}
          placeholder="e.g. Finish the lab report"
          error={taskErrors.title}
        />
        <Input
          label="Due date"
          value={taskDraft.dueDate}
          onChangeText={(v) => setTaskDraft((p) => ({ ...p, dueDate: v }))}
          placeholder="YYYY-MM-DD"
          error={taskErrors.dueDate}
        />

        {user.role === 'faculty' && (
          <>
            <Text className="mb-1.5 text-[13px] font-semibold text-ink">
              Assign to (optional)
            </Text>
            <View className="mb-4 flex-row flex-wrap">
              <Pressable
                onPress={() => setTaskDraft((p) => ({ ...p, classId: '' }))}
                accessibilityRole="radio"
                accessibilityState={{ selected: !taskDraft.classId }}
                className="mb-2 mr-2 rounded-full border-2 border-line px-3.5 py-2"
                style={{ backgroundColor: !taskDraft.classId ? '#1B4332' : '#FFFFFF' }}
              >
                <Text
                  className="text-[13px] font-bold"
                  style={{ color: !taskDraft.classId ? '#FFFFFF' : '#0F172A' }}
                >
                  Personal
                </Text>
              </Pressable>
              {selectableClasses.map((cls) => (
                <Pressable
                  key={cls.id}
                  onPress={() => setTaskDraft((p) => ({ ...p, classId: cls.id }))}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: taskDraft.classId === cls.id }}
                  className="mb-2 mr-2 rounded-full border-2 border-line px-3.5 py-2"
                  style={{
                    backgroundColor:
                      taskDraft.classId === cls.id ? '#1B4332' : '#FFFFFF',
                  }}
                >
                  <Text
                    className="text-[13px] font-bold"
                    style={{
                      color: taskDraft.classId === cls.id ? '#FFFFFF' : '#0F172A',
                    }}
                    numberOfLines={1}
                  >
                    {cls.courseName}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        <Text className="text-[12px] text-muted">
          Students enrolled in the class will see this on their dashboard.
        </Text>
      </ScreenModal>

      {/* Note modal */}
      <ScreenModal
        visible={noteModal}
        onClose={() => setNoteModal(false)}
        title="New note"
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
    </Screen>
  );
}
