import React from "react";
import { MonitoringBoundary } from "./src/components/MonitoringBoundary";
import { registerRootComponent } from 'expo';

import App from './App';
import { initializeMonitoring } from './src/services/monitoring';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
initializeMonitoring();
function MonitoredApp() { return React.createElement(MonitoringBoundary, null, React.createElement(App)); }
registerRootComponent(MonitoredApp);
