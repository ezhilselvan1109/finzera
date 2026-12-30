import React, { type ReactNode } from 'react';

export function GestureHandlerRootView({
  children,
  style,
  testID,
}: {
  children?: ReactNode;
  style?: unknown;
  testID?: string;
}) {
  return React.createElement('GestureHandlerRootView', { style, testID }, children);
}

export function Pressable(props: Record<string, unknown> & { children?: ReactNode }) {
  return React.createElement('Pressable', props, props.children);
}
