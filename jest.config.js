module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // The Stripe SDK needs the phone; tests use its own mock.
  moduleNameMapper: {
    '^@stripe/stripe-react-native$':
      '<rootDir>/node_modules/@stripe/stripe-react-native/jest/mock.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-mmkv|react-native-nitro-modules|nitro-core)/)',
  ],
};
