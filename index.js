/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { registerBackgroundHandler } from './src/notifications/push';
import {
  registerRingBackgroundHandler,
  setupNotificationChannels,
} from './src/notifications/ring';
import { name as appName } from './app.json';

// Android: the channel pushes ring on (valiant_default), made before any push arrives.
setupNotificationChannels();
registerRingBackgroundHandler();
registerBackgroundHandler();
AppRegistry.registerComponent(appName, () => App);
