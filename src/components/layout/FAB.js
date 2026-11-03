import React, { useRef, useState } from 'react';
import { View, Text, Pressable, Animated, StyleSheet } from 'react-native';
import { Plus, X } from 'lucide-react-native';

/**
 * Expanding floating action button.
 *   <FAB actions={[{ key, label, icon, onPress }, …]} />
 * Tap the big button: mini-buttons fan out above it with tilted labels
 * (150–250ms spring). Tap the backdrop to close.
 */
export default function FAB({ actions = [], bottomOffset = 28 }) {
  const [open, setOpen] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  const toggle = (next) => {
    setOpen(next);
    Animated.spring(progress, {
      toValue: next ? 1 : 0,
      useNativeDriver: true,
      friction: 7,
      tension: 70,
    }).start();
  };

  const miniOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const miniTranslate = progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  const plusRotate = progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });

  return (
    <>
      {open && (
        <Pressable
          style={StyleSheet.absoluteFillObject}
          onPress={() => toggle(false)}
          accessibilityLabel="Close menu"
        />
      )}

      <View style={[styles.wrap, { bottom: bottomOffset }]} pointerEvents="box-none">
        {actions.map((action, i) => (
          <Animated.View
            key={action.key}
            style={{
              opacity: miniOpacity,
              transform: [
                { translateY: miniTranslate },
                { scale: progress },
              ],
              marginBottom: 10 + i * 2,
            }}
            pointerEvents={open ? 'auto' : 'none'}
          >
            <View className="flex-row items-center">
              <Text
                className="mr-2 font-bold text-[13px] text-ink"
                style={{ transform: [{ rotate: i % 2 === 0 ? '-8deg' : '6deg' }] }}
              >
                {action.label}
              </Text>
              <Pressable
                onPress={() => {
                  toggle(false);
                  action.onPress();
                }}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                className="h-11 w-11 items-center justify-center rounded-full border-2 border-line active:opacity-80"
                style={{ backgroundColor: '#74C69D', shadowColor: '#081C15', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 5 }}
              >
                <action.icon size={20} color="#081C15" strokeWidth={2.5} />
              </Pressable>
            </View>
          </Animated.View>
        ))}

        <Pressable
          onPress={() => toggle(!open)}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close quick actions' : 'Open quick actions'}
          accessibilityState={{ expanded: open }}
          className="h-16 w-16 items-center justify-center rounded-full border-4 border-line active:opacity-90"
          style={{
            backgroundColor: '#FFFFFF',
            shadowColor: '#081C15',
            shadowOpacity: 0.3,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            elevation: 8,
          }}
        >
          <Animated.View style={{ transform: [{ rotate: plusRotate }] }}>
            <Plus size={30} color="#1B4332" strokeWidth={3} />
          </Animated.View>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 20,
    alignItems: 'flex-end',
  },
});
