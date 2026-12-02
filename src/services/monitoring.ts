import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createTelemetryClient } from '../utils/internalTelemetry.js';
const endpoint = `${(process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:3104/api').replace(/\/$/, '')}/monitoring/events`;
const telemetry = createTelemetryClient({ surface: Platform.OS === 'ios' ? 'ios' : 'android', endpoint, release: process.env.EXPO_PUBLIC_APP_RELEASE || '' });
const FATAL_KEY = 'internal-monitoring-last-js-error';
let pendingRequests = 0, currentScreen = '/restore', initialized = false;
export const captureMobileError = (error: unknown) => telemetry.reportError(error, currentScreen);
export function initializeMonitoring() {
  if (initialized) return; initialized = true;
  setInterval(() => { void telemetry.flush(); }, 5000);
  void SecureStore.getItemAsync(FATAL_KEY).then(async (value) => { if (value) { telemetry.emit(JSON.parse(value)); await telemetry.flush(); if (!telemetry.pending()) await SecureStore.deleteItemAsync(FATAL_KEY); } }).catch(() => undefined);
  const runtime = globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): ((error: Error, fatal?: boolean) => void) | undefined; setGlobalHandler(handler: (error: Error, fatal?: boolean) => void): void }; addEventListener?: (name: string, handler: (event: { reason?: unknown }) => void) => void };
  const previous = runtime.ErrorUtils?.getGlobalHandler();
  runtime.ErrorUtils?.setGlobalHandler((error, fatal) => {
    const event = captureMobileError(error);
    if (fatal) void SecureStore.setItemAsync(FATAL_KEY, JSON.stringify(event)).catch(() => undefined);
    void telemetry.flush();
    previous?.(error, fatal);
  });
  runtime.addEventListener?.('unhandledrejection', (event) => { captureMobileError(event.reason); });
}
export async function monitorApiRequest(path: string, operation: () => Promise<Response>) {
  pendingRequests += 1; const started = Date.now();
  try {
    const response = await operation();
    telemetry.emit({ kind: 'request', route: path, status: response.status, durationMs: Date.now() - started });
    if (response.status >= 500) telemetry.reportError(new Error(), path);
    return response;
  } catch (error) {
    telemetry.emit({ kind: 'request', route: path, status: 0, durationMs: Date.now() - started });
    telemetry.reportError(new Error(), path); throw error;
  } finally { pendingRequests -= 1; }
}
export function monitorScreen(name: string) {
  currentScreen = `/${name}`;
  const route = currentScreen, started = Date.now(); let idleSince = Date.now();
  const timer = setInterval(() => {
    if (pendingRequests) idleSince = Date.now();
    if (Date.now() - idleSince >= 250 || Date.now() - started >= 30000) {
      telemetry.emit({ kind: 'screen', route, durationMs: Date.now() - started, timedOut: Date.now() - started >= 30000 });
      clearInterval(timer);
    }
  }, 50);
  return () => clearInterval(timer);
}