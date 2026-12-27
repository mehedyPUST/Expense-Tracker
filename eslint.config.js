import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['.next/**/*', 'dist/**/*', 'node_modules/**/*', 'server.js'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
