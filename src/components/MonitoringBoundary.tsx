import { Component, type ReactNode } from 'react';
import { View, Text, Pressable } from 'react-native';
import { captureMobileError } from '../services/monitoring';
export class MonitoringBoundary extends Component<{ children?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { captureMobileError(error); }
  render() { return this.state.failed ? <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#fff' }}><Text style={{ color: '#111' }}>This screen could not load.</Text><Pressable onPress={() => this.setState({ failed: false })} style={{ paddingVertical: 20 }}><Text style={{ color: '#135fc2' }}>Try again</Text></Pressable></View> : this.props.children; }
}
