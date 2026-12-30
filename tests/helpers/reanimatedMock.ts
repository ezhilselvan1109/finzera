import React, { type ReactNode } from 'react';

function makeAnimatedComponent(name: string) {
  const Component = (props: Record<string, unknown> & { children?: ReactNode }) =>
    React.createElement(name, props, props.children);
  Component.displayName = name;
  return Component;
}

export function useSharedValue<T>(initialValue: T): { value: T } {
  return { value: initialValue };
}

export function useAnimatedStyle<T extends Record<string, unknown>>(factory: () => T): T {
  return factory();
}

export function withTiming<T>(toValue: T): T {
  return toValue;
}

export function withSpring<T>(toValue: T): T {
  return toValue;
}

export const Animated = {
  View: makeAnimatedComponent('Animated.View'),
  Text: makeAnimatedComponent('Animated.Text'),
  ScrollView: makeAnimatedComponent('Animated.ScrollView'),
};

export default Animated;
