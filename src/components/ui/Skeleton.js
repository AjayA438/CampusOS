import React, { useEffect, useRef } from 'react';
import { View, Animated } from 'react-native';

/** Pulsing skeleton block for loading states. */
export function SkeletonBlock({ className = '', height = 16, radius = 12 }) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      className={className}
      style={{ height, opacity, borderRadius: radius, backgroundColor: '#D8F3DC' }}
    />
  );
}

/** Skeleton shaped like a task/class card. */
export function CardSkeleton() {
  return (
    <View className="mb-4 overflow-hidden rounded-3xl border-2 border-line/30 bg-white/70 p-3">
      <SkeletonBlock height={34} radius={17} />
      <SkeletonBlock className="mt-3" height={54} radius={16} />
    </View>
  );
}

export default SkeletonBlock;
