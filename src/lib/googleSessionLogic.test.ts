import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgencySessionFromGoogleUser,
  deriveWorkspaceIdFromGoogle,
  syncSessionWithGoogleUser,
} from './googleSessionLogic';
import type { AgencySession } from '../types/prflow';

test('deriveWorkspaceIdFromGoogle prefers valid manual workspace ID', () => {
  assert.equal(
    deriveWorkspaceIdFromGoogle('farisy@gmail.com', 'uid123456', ' pr studio 01 '),
    'PR-STUDIO-01'
  );
});

test('deriveWorkspaceIdFromGoogle derives clean ID from Gmail handle when manual ID is blank', () => {
  assert.equal(deriveWorkspaceIdFromGoogle('abd.farisy1976@gmail.com', 'uid123456', ''), 'PR-ABD-FARISY19');
  assert.equal(deriveWorkspaceIdFromGoogle('', 'abc987xyz', ''), 'PR-ABC987');
});

test('buildAgencySessionFromGoogleUser creates a complete Google-synced AgencySession', () => {
  const session = buildAgencySessionFromGoogleUser(
    {
      uid: 'google-uid-1',
      displayName: 'A. Farisy',
      email: 'abd.farisy1976@gmail.com',
      photoURL: 'https://lh3.googleusercontent.com/avatar.jpg',
    },
    {
      preferredRole: 'Content Strategist',
      nowIso: '2026-11-26T22:00:00.000Z',
    }
  );

  assert.equal(session.name, 'A. Farisy');
  assert.equal(session.email, 'abd.farisy1976@gmail.com');
  assert.equal(session.role, 'Content Strategist');
  assert.equal(session.authProvider, 'google');
  assert.equal(session.cloudUid, 'google-uid-1');
  assert.equal(session.photoURL, 'https://lh3.googleusercontent.com/avatar.jpg');
  assert.match(session.workspaceId, /^PR-/);
});

test('syncSessionWithGoogleUser upgrades an active local session while preserving workspaceId and role', () => {
  const localSession: AgencySession = {
    workspaceId: 'PR-ARF-STUDIO',
    email: 'admin@arf.id',
    name: 'Admin Lokal',
    role: 'Media & Production Lead',
    loginAt: '2026-11-26T10:00:00.000Z',
    authProvider: 'local',
  };

  const merged = syncSessionWithGoogleUser(localSession, {
    uid: 'g-uid-99',
    displayName: 'Farisy Gmail',
    email: 'farisy@gmail.com',
    photoURL: 'https://example.com/photo.png',
  });

  assert.equal(merged.workspaceId, 'PR-ARF-STUDIO');
  assert.equal(merged.role, 'Media & Production Lead');
  assert.equal(merged.name, 'Farisy Gmail');
  assert.equal(merged.email, 'farisy@gmail.com');
  assert.equal(merged.authProvider, 'google');
  assert.equal(merged.cloudUid, 'g-uid-99');
  assert.equal(merged.photoURL, 'https://example.com/photo.png');
});

test('syncSessionWithGoogleUser hydrates a fresh session when no local session exists', () => {
  const hydrated = syncSessionWithGoogleUser(
    null,
    {
      uid: 'g-uid-42',
      displayName: null,
      email: 'nina.pr@gmail.com',
      photoURL: null,
    },
    '2026-11-26T22:10:00.000Z'
  );

  assert.equal(hydrated.name, 'Nina Pr');
  assert.equal(hydrated.email, 'nina.pr@gmail.com');
  assert.equal(hydrated.authProvider, 'google');
  assert.equal(hydrated.workspaceId, 'PR-NINA-PR');
});
