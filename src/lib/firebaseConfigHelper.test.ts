import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFirebaseAuthError,
  resolveFirebaseConfig,
  type FirebaseAppletConfig,
} from './firebaseConfigHelper';

const BASE_CONFIG: FirebaseAppletConfig = {
  projectId: 'sixth-surf-rdrm3',
  appId: '1:817271669497:web:2a0328a1c1217e60201828',
  apiKey: 'AIzaTestKey',
  authDomain: 'sixth-surf-rdrm3.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-prflowworkspacep-d41ab66c-d042-46ba-b37d-38a528a8c69d',
  storageBucket: 'sixth-surf-rdrm3.firebasestorage.app',
  messagingSenderId: '817271669497',
  measurementId: '',
};

test('resolveFirebaseConfig falls back cleanly to firebase-applet-config.json when env overrides are absent or blank', () => {
  const resolved = resolveFirebaseConfig(BASE_CONFIG, {
    VITE_FIREBASE_PROJECT_ID: '   ',
    VITE_FIREBASE_API_KEY: '',
  });
  assert.equal(resolved.projectId, BASE_CONFIG.projectId);
  assert.equal(resolved.apiKey, BASE_CONFIG.apiKey);
  assert.equal(resolved.firestoreDatabaseId, BASE_CONFIG.firestoreDatabaseId);
});

test('resolveFirebaseConfig applies trimmed VITE_FIREBASE_* overrides for external deployments', () => {
  const resolved = resolveFirebaseConfig(BASE_CONFIG, {
    VITE_FIREBASE_PROJECT_ID: ' custom-prod-proj ',
    VITE_FIREBASE_AUTH_DOMAIN: 'custom-prod-proj.firebaseapp.com',
    VITE_FIREBASE_DATABASE_ID: '(default)',
  });
  assert.equal(resolved.projectId, 'custom-prod-proj');
  assert.equal(resolved.authDomain, 'custom-prod-proj.firebaseapp.com');
  assert.equal(resolved.firestoreDatabaseId, '(default)');
  assert.equal(resolved.apiKey, BASE_CONFIG.apiKey);
});

test('formatFirebaseAuthError gives actionable guidance for auth/unauthorized-domain on Vercel', () => {
  const res = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
    'pr-flow-workspace-q3bp-42k4tf3ii-arf-studios.vercel.app',
    'sixth-surf-rdrm3'
  );
  assert.equal(res.silent, false);
  assert.equal(res.code, 'auth/unauthorized-domain');
  assert.match(res.message, /pr-flow-workspace-q3bp-42k4tf3ii-arf-studios\.vercel\.app/);
  assert.match(res.message, /sixth-surf-rdrm3/);
  assert.match(res.message, /Authorized domains/i);
});

test('formatFirebaseAuthError treats user-closed popup as silent', () => {
  const res = formatFirebaseAuthError(
    new Error('Firebase: Error (auth/popup-closed-by-user).'),
    'localhost',
    'sixth-surf-rdrm3'
  );
  assert.equal(res.silent, true);
});

test('formatFirebaseAuthError explains popup-blocked clearly', () => {
  const res = formatFirebaseAuthError(
    { code: 'auth/popup-blocked', message: 'Popup blocked' },
    'pr-flow-workspace-q3bp-42k4tf3ii-arf-studios.vercel.app',
    'sixth-surf-rdrm3'
  );
  assert.equal(res.silent, false);
  assert.equal(res.code, 'auth/popup-blocked');
  assert.match(res.message, /popup/i);
});
