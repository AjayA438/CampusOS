import React from 'react';
import { View, Text, Pressable } from 'react-native';
import Checkbox from '../ui/Checkbox';
import { dueBadge } from '../../utils/dates';
import { useTheme } from '../../context/ThemeContext';

/**
 * Task card in the design's language: thick-outlined pill header carrying
 * class name + professor, sage body with the task description, completion
 * checkbox, and a computed due badge ("3 days left" / "4 days late").
 */
export default function TaskCard({ task, className, professorName, completed, onToggle }) {
  const { t } = useTheme();
  const badge = dueBadge(task.dueDate);
  const isPersonal = !task.classId;

  return (
    <View className="mb-5">
      {/* header pill */}
      <View
        className="flex-row items-center justify-between self-start rounded-full border-[2.5px] py-2 pl-3 pr-4"
        style={{
          borderColor: t.line,
          backgroundColor: isPersonal ? '#B7E4C7' : '#FFFFFF',
          marginLeft: 8,
          maxWidth: '94%',
        }}
      >
        <View className="flex-row items-center" style={{ minWidth: 0 }}>
          <Checkbox
            checked={completed}
            onToggle={onToggle}
            label={`Mark "${task.title}" as ${completed ? 'not done' : 'done'}`}
          />
          <Text
            numberOfLines={1}
            className="ml-2 text-[13.5px] font-bold"
            style={{ color: '#1B4332' }}
          >
            {isPersonal ? 'Personal' : className}
          </Text>
        </View>
        {!isPersonal && !!professorName && (
          <Text
            numberOfLines={1}
            className="ml-2 text-[12px] font-bold italic"
            style={{ color: t.sub }}
          >
            {professorName}
          </Text>
        )}
      </View>

      {/* body */}
      <View
        className="-mt-2.5 rounded-3xl border-2 border-line px-4 pb-4 pt-5"
        style={{ backgroundColor: t.cardAlt, shadowColor: '#081C15', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 }}
      >
        <View className="flex-row items-start">
          <View
            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: '#0F172A' }}
          />
          <Text
            className="ml-2.5 flex-1 text-[15px] leading-6"
            style={{
              color: '#0F172A',
              textDecorationLine: completed ? 'line-through' : 'none',
              opacity: completed ? 0.6 : 1,
            }}
          >
            {task.title}
          </Text>
        </View>

        <View className="mt-3 flex-row items-center justify-end">
          {badge && (
            <View
              className="rounded-full border-2 border-line px-3 py-1"
              style={{
                backgroundColor: badge.late ? '#FEE2E2' : completed ? '#F0F7F2' : '#FFFFFF',
              }}
            >
              <Text
                className="text-[12.5px] font-bold"
                style={{ color: badge.late ? '#DC2626' : '#0F172A' }}
              >
                {badge.text}
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
