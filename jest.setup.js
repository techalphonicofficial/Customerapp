/* eslint-env jest */
/* Firebase native modules are not available in Jest. */
jest.mock('@react-native-firebase/app', () => ({
  getApp: jest.fn(() => ({})),
}));
jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(async () => 'test-token'),
  onMessage: jest.fn(() => () => {}),
  onNotificationOpenedApp: jest.fn(() => () => {}),
  getInitialNotification: jest.fn(async () => null),
  onTokenRefresh: jest.fn(() => () => {}),
  requestPermission: jest.fn(async () => 1),
  setBackgroundMessageHandler: jest.fn(),
}));

/* Live map: Firebase Auth / Realtime Database and the map view. */
jest.mock('@react-native-firebase/auth', () => ({
  getAuth: jest.fn(() => ({ currentUser: null })),
  signInWithCustomToken: jest.fn(async () => ({})),
  signOut: jest.fn(async () => {}),
}));
jest.mock('@react-native-firebase/database', () => ({
  getDatabase: jest.fn(() => ({})),
  ref: jest.fn(() => ({})),
  onValue: jest.fn(() => () => {}),
}));
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MapView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ fitToCoordinates: jest.fn() }));
    return React.createElement(View, props, props.children);
  });
  const Marker = props => React.createElement(View, props, props.children);
  const Polyline = props => React.createElement(View, props);
  return { __esModule: true, default: MapView, Marker, Polyline };
});

/* Notification channels and ringing (notifee). */
jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn(async () => 'valiant_default'),
    displayNotification: jest.fn(async () => 'id'),
    cancelNotification: jest.fn(async () => {}),
    onBackgroundEvent: jest.fn(),
    onForegroundEvent: jest.fn(() => () => {}),
    getInitialNotification: jest.fn(async () => null),
  },
  AndroidImportance: { LOW: 2, DEFAULT: 3, HIGH: 4 },
  AndroidVisibility: { PUBLIC: 1 },
  EventType: { PRESS: 1 },
}));

/* Welcome video on the sign-in screen. */
jest.mock('react-native-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: props => React.createElement(View, props),
  };
});

/* Google sign-in is a native module. */
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(async () => ({ type: 'cancelled', data: null })),
    signOut: jest.fn(async () => null),
  },
  isErrorWithCode: () => false,
  statusCodes: {},
}));
