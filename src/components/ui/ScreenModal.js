import React from 'react';
import { Modal, View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';

/**
 * Bottom-sheet style modal used for every form (notes, tasks, join class,
 * edit profile, change password, ...).
 */
export default function ScreenModal({
  visible,
  onClose,
  title,
  children,
  footer,
}) {
  const { t } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        className="flex-1 justify-end bg-ink/50"
        onPress={onClose}
        accessibilityLabel="Close dialog"
      >
        <Pressable
          onPress={(e) => e.stopPropagation?.()}
          className="max-h-[88%] w-full rounded-t-3xl border-t-4 border-line px-5 pb-8 pt-4"
          style={{ backgroundColor: t.card }}
        >
          <View className="mb-1 flex-row items-center justify-between">
            <Text
              className="flex-1 text-center text-[17px] font-bold"
              style={{ color: t.text }}
            >
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="absolute right-0 top-0 rounded-full p-1.5 active:opacity-70"
            >
              <X size={20} color={t.text} />
            </Pressable>
          </View>

          <View className="mx-auto mb-3 h-1.5 w-12 rounded-full" style={{ backgroundColor: t.line + '33' }} />

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={20}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
            {!!footer && <View className="mt-2">{footer}</View>}
          </KeyboardAvoidingView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
