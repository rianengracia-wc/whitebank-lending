module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.spec.ts'],
  testTimeout: 60000, // beforeAll hooks migrate and reseed the database; the 5 s default timed out under load
};
