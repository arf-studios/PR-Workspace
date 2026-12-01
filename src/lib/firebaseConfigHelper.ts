export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
}

export interface FirebaseEnvOverrides {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
  VITE_FIREBASE_MEASUREMENT_ID?: string;
}

function pickNonEmpty(override: unknown, fallback: string): string {
  if (typeof override === 'string') {
    const trimmed = override.trim();
    if (trimmed.length > 0) return trimmed;
  }
  return fallback;
}

/**
 * Resolves Firebase client configuration by allowing optional VITE_FIREBASE_*
 * environment overrides (useful on external hosts like Vercel) while falling
 * back seamlessly to firebase-applet-config.json.
 */
export function resolveFirebaseConfig(
  fileConfig: FirebaseAppletConfig,
  env?: FirebaseEnvOverrides
): FirebaseAppletConfig {
  const e = env ?? {};
  return {
    ...fileConfig,
    apiKey: pickNonEmpty(e.VITE_FIREBASE_API_KEY, fileConfig.apiKey),
    authDomain: pickNonEmpty(e.VITE_FIREBASE_AUTH_DOMAIN, fileConfig.authDomain),
    projectId: pickNonEmpty(e.VITE_FIREBASE_PROJECT_ID, fileConfig.projectId),
    storageBucket: pickNonEmpty(e.VITE_FIREBASE_STORAGE_BUCKET, fileConfig.storageBucket ?? ''),
    messagingSenderId: pickNonEmpty(
      e.VITE_FIREBASE_MESSAGING_SENDER_ID,
      fileConfig.messagingSenderId ?? ''
    ),
    appId: pickNonEmpty(e.VITE_FIREBASE_APP_ID, fileConfig.appId),
    firestoreDatabaseId: pickNonEmpty(
      e.VITE_FIREBASE_DATABASE_ID,
      fileConfig.firestoreDatabaseId
    ),
    measurementId: pickNonEmpty(e.VITE_FIREBASE_MEASUREMENT_ID, fileConfig.measurementId ?? ''),
  };
}

export interface FormattedAuthError {
  silent: boolean;
  title: string;
  message: string;
  code: string;
}

/**
 * Translates Firebase Auth error objects into actionable Indonesian guidance,
 * specifically surfacing the active hostname when auth/unauthorized-domain occurs
 * on external deployments such as Vercel.
 */
export function formatFirebaseAuthError(
  error: unknown,
  currentHostname: string,
  projectId: string
): FormattedAuthError {
  const rawCode =
    error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
      ? (error as { code: string }).code
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const combined = `${rawCode} ${rawMessage}`.toLowerCase();

  if (
    combined.includes('auth/popup-closed-by-user') ||
    combined.includes('auth/cancelled-popup-request')
  ) {
    return {
      silent: true,
      title: 'Login Dibatalkan',
      message: '',
      code: rawCode || 'auth/popup-closed-by-user',
    };
  }

  if (combined.includes('auth/unauthorized-domain')) {
    const safeHost = currentHostname.trim() || 'domain-ini';
    const safeProject = projectId.trim() || 'project Firebase Anda';
    return {
      silent: false,
      title: 'Domain Belum Diizinkan di Firebase',
      message: `Domain "${safeHost}" belum terdaftar di Authorized Domains Firebase (${safeProject}). Tambahkan domain tersebut di Firebase Console -> Authentication -> Settings -> Authorized domains.`,
      code: 'auth/unauthorized-domain',
    };
  }

  if (combined.includes('auth/popup-blocked')) {
    return {
      silent: false,
      title: 'Popup Login Diblokir Browser',
      message:
        'Izinkan jendela popup untuk situs ini di pengaturan browser Anda, lalu coba klik Masuk Google Cloud Sync lagi.',
      code: 'auth/popup-blocked',
    };
  }

  if (combined.includes('auth/network-request-failed')) {
    return {
      silent: false,
      title: 'Koneksi Jaringan Bermasalah',
      message: 'Tidak dapat menghubungi layanan autentikasi Google. Periksa koneksi internet Anda lalu coba lagi.',
      code: 'auth/network-request-failed',
    };
  }

  return {
    silent: false,
    title: 'Gagal Menghubungkan Google',
    message: rawMessage || 'Gagal masuk dengan akun Google. Silakan coba beberapa saat lagi.',
    code: rawCode || 'auth/unknown',
  };
}
