import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Input from './ui/Input';

const DAYS = [
  { n: 1, label: 'Mon' }, { n: 2, label: 'Tue' }, { n: 3, label: 'Wed' },
  { n: 4, label: 'Thu' }, { n: 5, label: 'Fri' }, { n: 6, label: 'Sat' },
  { n: 7, label: 'Sun' },
];

/**
 * Shared create/edit class form fields: course name, room, term and the
 * schedule-day chips. Used by the Dashboard/Classroom modals and the
 * faculty-only ClassForm page.
 */
export default function ClassFormFields({ form, setForm, errors }) {
  const set = (patch) => setForm((p) => ({ ...p, ...patch }));

  const toggleDay = (n) => {
    const days = form.days.includes(n)
      ? form.days.filter((d) => d !== n)
      : [...form.days, n];
    set({ days });
  };

  return (
    <View>
      <Input
        label="Course name"
        value={form.courseName}
        onChangeText={(v) => set({ courseName: v })}
        placeholder="e.g. Fundamentals of Programming"
        error={errors.courseName}
      />
      <Input
        label="Room"
        value={form.room}
        onChangeText={(v) => set({ room: v })}
        placeholder="e.g. Room 302"
        error={errors.room}
      />
      <Input
        label="Term"
        value={form.term}
        onChangeText={(v) => set({ term: v })}
        placeholder="e.g. 2026 - 1st Semester"
        error={errors.term}
      />

      <Text className="mb-1.5 text-[13px] font-semibold text-ink">
        Schedule days
      </Text>
      <View className="mb-1.5 flex-row flex-wrap">
        {DAYS.map((day) => {
          const active = form.days.includes(day.n);
          return (
            <Pressable
              key={day.n}
              onPress={() => toggleDay(day.n)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              accessibilityLabel={day.label}
              className="mb-2 mr-2 rounded-full border-2 border-line px-3.5 py-2 active:opacity-80"
              style={{ backgroundColor: active ? '#B7E4C7' : '#FFFFFF' }}
            >
              <Text
                className="text-[13px] font-bold"
                style={{ color: '#0F172A', opacity: active ? 1 : 0.55 }}
              >
                {day.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!!errors.days && (
        <Text className="mb-3 text-[12px] font-medium text-danger">
          {errors.days}
        </Text>
      )}
    </View>
  );
}
