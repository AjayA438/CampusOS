import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { View, Text, Pressable, Modal } from 'react-native';

const DialogContext = createContext(null);

/**
 * Bottom sheet used for every confirmation and action list.
 * React Native's Alert.alert() is a no-op stub on web, so we render our own
 * branded sheet on every platform instead — identical look and behavior.
 */
function DialogSheet({ config, onSelect }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onSelect(null)}>
      <Pressable className="flex-1 items-end justify-end bg-ink/45" onPress={() => onSelect(null)}>
        <View className="w-full rounded-t-3xl bg-cream pb-8 pt-3">
          <View className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line/30" />

          {!!config.title && (
            <Text className="px-6 text-center font-bold text-[17px] text-ink">{config.title}</Text>
          )}
          {!!config.message && (
            <Text className="mt-2 px-8 text-center text-[13.5px] leading-5 text-muted">
              {config.message}
            </Text>
          )}

          <View className="mt-5 px-4">
            {config.options.map((option) => (
              <Pressable
                key={option.key}
                onPress={() => onSelect(option.key)}
                className={[
                  'mb-2 items-center rounded-2xl border-2 py-4 active:opacity-70',
                  option.style === 'destructive'
                    ? 'bg-danger/5 border-danger/30'
                    : 'bg-sagebg border-line',
                ].join(' ')}
              >
                <Text
                  className={`text-[15px] font-semibold ${
                    option.style === 'destructive' ? 'text-danger' : 'text-ink'
                  }`}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}

/**
 * Cross-platform dialogs (iOS, Android, web).
 *   const { confirm, actions } = useDialog();
 *   if (await confirm({ title, message, confirmLabel, destructive })) { … }
 */
export function DialogProvider({ children }) {
  const [sheet, setSheet] = useState(null);

  const open = useCallback(
    (config) =>
      new Promise((resolve) => {
        setSheet({ ...config, resolve });
      }),
    []
  );

  const close = useCallback((key) => {
    setSheet((current) => {
      current?.resolve(key);
      return null;
    });
  }, []);

  const value = useMemo(
    () => ({
      /** Resolves true when the user picks the confirm action. */
      confirm: ({ title, message, confirmLabel = 'OK', cancelLabel = 'Cancel', destructive }) =>
        open({
          title,
          message,
          options: [
            { key: '__cancel__', label: cancelLabel, style: 'cancel' },
            { key: '__confirm__', label: confirmLabel, style: destructive ? 'destructive' : 'default' },
          ],
        }).then((key) => key === '__confirm__'),

      /** Opens a list of choices; resolves with the picked key (or null). */
      actions: (title, options) => open({ title, options }),
    }),
    [open]
  );

  return (
    <DialogContext.Provider value={value}>
      {children}
      {!!sheet && <DialogSheet config={sheet} onSelect={close} />}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error('useDialog must be used inside <DialogProvider>');
  return ctx;
}

export default DialogContext;
