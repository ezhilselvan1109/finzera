import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

/**
 * PHASE-00 minimal root scaffold placeholder.
 * Feature screens, navigation, database boot, and theme wiring begin in PHASE-01+.
 */
export default function App(): React.JSX.Element {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Finzera</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1E1B4B',
  },
});
