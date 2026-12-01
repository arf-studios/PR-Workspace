import { normalizeWorkspaceId } from './prflowLogic';
import { PR_AGENCY_ROLES, type AgencySession } from '../types/prflow';

export interface GoogleUserLike {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}

export interface BuildGoogleSessionOptions {
  preferredWorkspaceId?: string;
  preferredRole?: string;
  existingSession?: AgencySession | null;
  nowIso?: string;
}

/**
 * Derives a clean, deterministic Workspace ID for a Google/Gmail user.
 * Honors an explicitly provided Workspace ID or existing session ID first;
 * otherwise builds a readable PR-<HANDLE> code from the email or UID.
 */
export function deriveWorkspaceIdFromGoogle(
  email: string | null | undefined,
  uid: string,
  preferredWorkspaceId?: string
): string {
  const manual = normalizeWorkspaceId((preferredWorkspaceId ?? '').trim().replace(/\s+/g, '-'));
  if (manual.length >= 3) {
    return manual.slice(0, 24);
  }

  const localPart = (email ?? '').split('@')[0] ?? '';
  const cleanedHandle = localPart
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 12);

  if (cleanedHandle.length >= 2) {
    return normalizeWorkspaceId(`PR-${cleanedHandle}`);
  }

  const uidSuffix = uid
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return normalizeWorkspaceId(`PR-${uidSuffix || 'AGENCY'}`);
}

/**
 * Builds an AgencySession directly from a Firebase Google Auth user so
 * signing in with Gmail on the Landing Page skips manual login and integrates
 * immediately with Dashboard Presence & Anggota Kru.
 */
export function buildAgencySessionFromGoogleUser(
  googleUser: GoogleUserLike,
  options: BuildGoogleSessionOptions = {}
): AgencySession {
  const email = (googleUser.email || '').trim().toLowerCase() || `${googleUser.uid}@gmail.com`;
  const fallbackName = email
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
  const name = (googleUser.displayName || '').trim() || fallbackName || 'Pengguna PRFlow';

  const existing = options.existingSession;
  const workspaceId =
    existing?.workspaceId && normalizeWorkspaceId(existing.workspaceId).length >= 3
      ? normalizeWorkspaceId(existing.workspaceId)
      : deriveWorkspaceIdFromGoogle(email, googleUser.uid, options.preferredWorkspaceId);

  const role =
    (options.preferredRole && options.preferredRole.trim()) ||
    existing?.role ||
    PR_AGENCY_ROLES[0];

  return {
    workspaceId,
    email,
    name,
    role,
    loginAt: options.nowIso || new Date().toISOString(),
    authProvider: 'google',
    photoURL: googleUser.photoURL || undefined,
    cloudUid: googleUser.uid,
  };
}

/**
 * Merges an authenticated Google account into an active local session or
 * hydrates a fresh session for returning Gmail users.
 */
export function syncSessionWithGoogleUser(
  currentSession: AgencySession | null,
  googleUser: GoogleUserLike,
  nowIso?: string
): AgencySession {
  if (!currentSession) {
    return buildAgencySessionFromGoogleUser(googleUser, { nowIso });
  }

  const nextEmail = (googleUser.email || '').trim().toLowerCase() || currentSession.email;
  const nextName = (googleUser.displayName || '').trim() || currentSession.name;

  return {
    ...currentSession,
    name: nextName,
    email: nextEmail,
    authProvider: 'google',
    photoURL: googleUser.photoURL || currentSession.photoURL,
    cloudUid: googleUser.uid,
  };
}
