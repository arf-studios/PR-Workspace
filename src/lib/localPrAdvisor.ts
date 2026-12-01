import type {
  PRFlowDatabase,
  PesoModel,
  ScheduleConflict,
} from '../types/prflow';
import { computeDashboardMetrics, formatDateID } from './prflowLogic';

export type TimeOfDayPeriod = 'pagi' | 'siang' | 'sore' | 'malam';

export interface LiveClockSnapshot {
  period: TimeOfDayPeriod;
  greetingLabel: string;
  headline: string;
  timeLabel: string;
  dateLabel: string;
  timeZoneLabel: string;
}

export type ControlSeverity = 'critical' | 'warning' | 'info' | 'positive';

export type ControlActionTarget =
  | 'new-campaign'
  | 'new-user'
  | 'new-content'
  | 'phase1'
  | 'phase2'
  | 'phase3'
  | 'phase4'
  | 'phase5'
  | 'crew';

export interface ControlRecommendation {
  id: string;
  severity: ControlSeverity;
  category: string;
  title: string;
  detail: string;
  actionLabel: string;
  actionTarget: ControlActionTarget;
}

export interface LocalControlReport {
  score: number;
  statusLabel: 'Siap Dimulai' | 'Optimal' | 'Perlu Perhatian' | 'Tindakan Kritis';
  statusTone: 'fresh' | 'optimal' | 'attention' | 'critical';
  summary: string;
  cadenceTip: string;
  recommendations: ControlRecommendation[];
  metricsSnapshot: {
    campaigns: number;
    contents: number;
    conflicts: number;
    qcPending: number;
    crisisCount: number;
    underperformingKpi: number;
  };
}

export interface AdvisorQueryAnswer {
  topic: string;
  headline: string;
  body: string;
  bullets: string[];
  suggestedAction?: {
    label: string;
    target: ControlActionTarget;
  };
}

const TIME_BASED_TIPS: Record<TimeOfDayPeriod, readonly string[]> = {
  pagi: [
    'Pagi adalah waktu ideal untuk pitching media dan finalisasi sudut pandang berita sebelum redaksi rapat pagi.',
    'Awali hari dengan meninjau kalender produksi hari ini agar tidak ada jadwal kru yang bertabrakan.',
    'Narasi PR yang kuat selalu lahir dari riset audiens yang jujur, bukan sekadar tren sesaat.',
    'Cek kembali satu pesan kunci (key message) utama kampanye hari ini agar seluruh kanal tetap konsisten.',
    'Reputasi dibangun setiap pagi lewat disiplin detail kecil—dari akurasi data hingga nada komunikasi.',
  ],
  siang: [
    'Gunakan momentum jam siang untuk menuntaskan approval klien dan pemeriksaan QC Brand Safety.',
    'Pastikan folder aset mentah dan final di DAM sudah tertaut rapi sebelum masuk fase distribusi sore.',
    'Koordinasi singkat 10 menit dengan kru produksi dapat mencegah revisi berulang di jam tayang.',
    'Uji kembali konsistensi pesan PESO: seimbangkan konten edukasi organik dengan kampanye berbayar.',
    'Kualitas komunikasi terbaik muncul ketika tim strategis dan eksekusi bergerak dalam satu ritme.',
  ],
  sore: [
    'Jelang jam prime-time sore, pastikan jadwal publikasi multi-kanal dan tim community management sudah siap.',
    'Pantau sentimen publik dalam 60 menit pertama setelah konten live untuk menangkap respons lebih dini.',
    'Sore hari cocok untuk merangkum progres Kanban dan mencatat poin revisi penting untuk esok hari.',
    'Setiap komentar audiens adalah sinyal berharga—respons yang cepat dan empatik memperkuat kepercayaan brand.',
    'Tutup jam produksi dengan memastikan seluruh aset final sudah versi terbaru dan lolos pemeriksaan brand safety.',
  ],
  malam: [
    'Malam yang tenang adalah momen tepat untuk mengevaluasi capaian KPI dan mengarsipkan pembelajaran tim.',
    'Rapikan prioritas konten untuk esok pagi agar tim memulai hari dengan arah yang jelas tanpa terburu-buru.',
    'Jika tidak ada krisis PR aktif, beri ruang istirahat bagi tim—kreativitas strategi butuh energi yang segar.',
    'Dokumentasikan satu pelajaran penting hari ini ke Arsip Pembelajaran agar siklus kampanye berikutnya lebih tajam.',
    'Evaluasi jujur malam ini adalah fondasi keunggulan kampanye PR esok hari.',
  ],
};

const CADENCE_ADVICE: Record<TimeOfDayPeriod, string> = {
  pagi: 'Ritme Kendali Pagi: fokus pada riset isu (Fase 1), pitching media, dan sinkronisasi jadwal kru harian.',
  siang: 'Ritme Kendali Siang: percepat proses produksi, QC Brand Safety, serta persetujuan akhir klien (Fase 3).',
  sore: 'Ritme Kendali Sore: siapkan rilis prime-time dan kawal sentimen serta respons publik (Fase 4).',
  malam: 'Ritme Kendali Malam: evaluasi gap KPI, dokumentasi arsip pembelajaran, dan susun agenda esok (Fase 5).',
};

export function getTimeOfDayPeriod(date: Date = new Date()): TimeOfDayPeriod {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

export function getGreetingLabelForPeriod(period: TimeOfDayPeriod): string {
  switch (period) {
    case 'pagi':
      return 'Selamat Pagi';
    case 'siang':
      return 'Selamat Siang';
    case 'sore':
      return 'Selamat Sore';
    case 'malam':
      return 'Selamat Malam';
  }
}

export function buildLiveClockSnapshot(
  userName: string | null | undefined,
  date: Date = new Date()
): LiveClockSnapshot {
  const period = getTimeOfDayPeriod(date);
  const greetingLabel = getGreetingLabelForPeriod(period);
  const cleanName = (userName || '').trim();
  const headline = cleanName
    ? `Halo, ${greetingLabel}, ${cleanName}`
    : `Halo, ${greetingLabel}`;

  const timeLabel = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  const dateLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);

  let timeZoneLabel = 'Waktu Lokal';
  try {
    const parts = new Intl.DateTimeFormat('id-ID', { timeZoneName: 'short' }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) {
      timeZoneLabel = tzPart;
    } else {
      timeZoneLabel = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Waktu Lokal';
    }
  } catch {
    timeZoneLabel = 'Waktu Lokal';
  }

  return {
    period,
    greetingLabel,
    headline,
    timeLabel,
    dateLabel,
    timeZoneLabel,
  };
}

export function getTipsForPeriod(period: TimeOfDayPeriod): readonly string[] {
  return TIME_BASED_TIPS[period];
}

export function pickTipForPeriod(period: TimeOfDayPeriod, indexSeed: number): string {
  const list = TIME_BASED_TIPS[period];
  const safeIndex = Math.abs(Math.floor(indexSeed)) % list.length;
  return list[safeIndex];
}

/**
 * Rule-based local PR Control-System Engine.
 * Evaluates live relational workspace signals (campaigns, 5-phase contents,
 * schedule conflicts, QC backlog, sentiment risks, KPI variance, PESO mix,
 * and time-of-day cadence) with zero external API latency.
 */
export function evaluatePrControlSystem(
  db: PRFlowDatabase,
  conflicts: ScheduleConflict[],
  onlineCrewCount: number,
  date: Date = new Date()
): LocalControlReport {
  const period = getTimeOfDayPeriod(date);
  const cadenceTip = CADENCE_ADVICE[period];
  const metrics = computeDashboardMetrics(db.contents);

  const qcPendingItems = db.contents.filter(
    (c) =>
      c.phase === 3 &&
      (c.production.stage === 'qc_safety' ||
        c.production.stage === 'approval' ||
        c.planning.needsBriefRevision)
  );

  const unrespondedLive = db.contents.filter(
    (c) => c.distribution.published && c.distribution.responseStatus === 'Belum Direspon'
  );

  const underperformingKpi = db.contents.filter(
    (c) =>
      c.phase >= 4 &&
      c.research.kpiTarget > 0 &&
      c.evaluation.kpiActual > 0 &&
      c.evaluation.kpiActual < c.research.kpiTarget * 0.75
  );

  const recommendations: ControlRecommendation[] = [];

  // Rule 1: Completely fresh workspace onboarding control plan
  if (db.campaigns.length === 0 && db.contents.length === 0) {
    if (db.users.length === 0) {
      recommendations.push({
        id: 'ctrl-init-crew',
        severity: 'info',
        category: 'Kesiapan Tim',
        title: 'Siapkan Direktori Tim atau Sinkronkan Anggota Kru',
        detail:
          onlineCrewCount > 0
            ? 'Sesi Anda sudah aktif. Tambahkan anggota tim produksi atau undang rekan lewat halaman Anggota Kru agar penugasan jadwal take akurat.'
            : 'Belum ada anggota tim produksi terdaftar. Tambahkan kru pertama agar detektor bentrok jadwal aktif otomatis.',
        actionLabel: 'Tambah Kru',
        actionTarget: 'new-user',
      });
    }
    recommendations.push({
      id: 'ctrl-init-campaign',
      severity: 'info',
      category: 'Inisiasi Proyek',
      title: 'Buat Kampanye Klien Pertama Anda',
      detail:
        'Workspace dalam kondisi 100% bersih tanpa data demo. Buat satu kampanye klien untuk mengelompokkan konten, anggaran, dan laporan KPI.',
      actionLabel: 'Buat Kampanye',
      actionTarget: 'new-campaign',
    });
    recommendations.push({
      id: 'ctrl-init-content',
      severity: 'positive',
      category: 'Pipeline PR',
      title: 'Mulai Item Konten Fase 1 (Riset & PESO)',
      detail:
        'Susun target audiens, audit risiko isu, dan model PESO pada item konten pertama agar seluruh pipeline 5 fase mulai bekerja.',
      actionLabel: 'Buat Konten',
      actionTarget: 'new-content',
    });

    return {
      score: 100,
      statusLabel: 'Siap Dimulai',
      statusTone: 'fresh',
      summary:
        'Sistem kendali lokal aktif dalam mode workspace bersih. Mulai dari penambahan kampanye klien dan konten Fase 1.',
      cadenceTip,
      recommendations,
      metricsSnapshot: {
        campaigns: 0,
        contents: 0,
        conflicts: 0,
        qcPending: 0,
        crisisCount: 0,
        underperformingKpi: 0,
      },
    };
  }

  let score = 100;

  // Rule 2: Crew Schedule Conflicts (High priority control signal)
  if (conflicts.length > 0) {
    score -= Math.min(35, conflicts.length * 18);
    const first = conflicts[0];
    recommendations.push({
      id: 'ctrl-conflict',
      severity: 'critical',
      category: 'Kendali Jadwal',
      title: `Selesaikan ${conflicts.length} Bentrok Jadwal Kru`,
      detail: `${first.user.name} dijadwalkan pada ${first.items.length} sesi take di tanggal ${formatDateID(first.date)}. Geser salah satu jadwal take agar produksi tidak terhambat.`,
      actionLabel: 'Buka Kalender Fase 2',
      actionTarget: 'phase2',
    });
  }

  // Rule 3: PR Crisis / High Negative Sentiment
  if (metrics.crisisItems.length > 0) {
    score -= Math.min(35, metrics.crisisItems.length * 20);
    recommendations.push({
      id: 'ctrl-crisis',
      severity: 'critical',
      category: 'Kendali Krisis PR',
      title: `${metrics.crisisItems.length} Konten Membutuhkan Audit / Respon Krisis`,
      detail: `Terdeteksi sentimen negatif tinggi atau risiko isu pada "${metrics.crisisItems[0].title}". Aktifkan tindakan klarifikasi PR di Fase 5.`,
      actionLabel: 'Audit di Fase 5',
      actionTarget: 'phase5',
    });
  }

  // Rule 4: Unresponded Community Management on Live Content
  if (unrespondedLive.length > 0) {
    score -= Math.min(18, unrespondedLive.length * 8);
    recommendations.push({
      id: 'ctrl-community',
      severity: 'warning',
      category: 'Distribusi & Sentimen',
      title: `${unrespondedLive.length} Konten Live Belum Direspon`,
      detail: `Konten "${unrespondedLive[0].title}" sudah tayang namun status community management masih "Belum Direspon".`,
      actionLabel: 'Pantau di Fase 4',
      actionTarget: 'phase4',
    });
  }

  // Rule 5: QC Brand Safety & Approval Queue
  if (qcPendingItems.length > 0) {
    score -= Math.min(15, qcPendingItems.length * 5);
    recommendations.push({
      id: 'ctrl-qc',
      severity: 'warning',
      category: 'Kontrol Kualitas (QC)',
      title: `${qcPendingItems.length} Konten Menunggu QC Brand Safety / Approval`,
      detail: `Selesaikan tinjauan pada "${qcPendingItems[0].title}" agar alur produksi tidak menumpuk sebelum jadwal tayang.`,
      actionLabel: 'Tinjau Kanban Fase 3',
      actionTarget: 'phase3',
    });
  }

  // Rule 6: KPI Variance Control
  if (underperformingKpi.length > 0) {
    score -= Math.min(15, underperformingKpi.length * 7);
    recommendations.push({
      id: 'ctrl-kpi',
      severity: 'warning',
      category: 'Evaluasi KPI',
      title: `${underperformingKpi.length} Konten di Bawah 75% Target KPI`,
      detail: `Lakukan audit penyebab dan jalankan A/B Testing atau Repurposing untuk "${underperformingKpi[0].title}".`,
      actionLabel: 'Optimasi di Fase 5',
      actionTarget: 'phase5',
    });
  }

  // Rule 7: PESO Portfolio Balance Check (when >= 2 contents exist)
  if (db.contents.length >= 2) {
    const usedPeso = new Set<PesoModel>(db.contents.map((c) => c.research.peso));
    if (usedPeso.size === 1) {
      const onlyModel = Array.from(usedPeso)[0];
      score -= 6;
      recommendations.push({
        id: 'ctrl-peso-balance',
        severity: 'info',
        category: 'Strategi PESO',
        title: `Diversifikasi Portofolio di Luar ${onlyModel} Media`,
        detail: `Seluruh ${db.contents.length} konten saat ini masih terpusat pada ${onlyModel}. Pertimbangkan menambahkan Earned atau Owned Media untuk ketahanan reputasi.`,
        actionLabel: 'Atur di Fase 1',
        actionTarget: 'phase1',
      });
    }
  }

  // Rule 8: Missing Campaign Association or Empty Content
  if (db.campaigns.length > 0 && db.contents.length === 0) {
    recommendations.push({
      id: 'ctrl-need-content',
      severity: 'info',
      category: 'Pipeline PR',
      title: `Buat Konten Pertama untuk ${db.campaigns[0].name}`,
      detail:
        'Kampanye sudah tersedia namun belum memiliki item konten. Mulai dari Fase 1 Riset & Strategi PESO.',
      actionLabel: 'Buat Konten',
      actionTarget: 'new-content',
    });
  }

  // Healthy state fallback recommendation
  if (recommendations.length === 0) {
    recommendations.push({
      id: 'ctrl-healthy',
      severity: 'positive',
      category: 'Stabilitas Pipeline',
      title: 'Seluruh Indikator Kendali PR dalam Kondisi Stabil',
      detail: `Tidak ditemukan bentrok jadwal maupun krisis sentimen pada ${db.contents.length} konten aktif. Lanjutkan ritme produksi dan dokumentasikan arsip pembelajaran.`,
      actionLabel: 'Lihat Evaluasi Fase 5',
      actionTarget: 'phase5',
    });
  }

  const boundedScore = Math.max(15, Math.min(100, score));
  let statusLabel: LocalControlReport['statusLabel'] = 'Optimal';
  let statusTone: LocalControlReport['statusTone'] = 'optimal';
  if (boundedScore < 65 || conflicts.length > 0 || metrics.crisisItems.length > 0) {
    statusLabel = 'Tindakan Kritis';
    statusTone = 'critical';
  } else if (boundedScore < 90) {
    statusLabel = 'Perlu Perhatian';
    statusTone = 'attention';
  }

  const summary =
    statusTone === 'critical'
      ? `Terdeteksi sinyal kendali prioritas tinggi (${conflicts.length} bentrok jadwal, ${metrics.crisisItems.length} isu krisis) yang perlu segera ditangani.`
      : statusTone === 'attention'
        ? `Pipeline berjalan baik namun ada ${recommendations.length} titik kontrol yang dapat dioptimalkan sekarang.`
        : `Pipeline ${db.contents.length} konten lintas ${db.campaigns.length} kampanye dalam kondisi terkendali optimal.`;

  return {
    score: boundedScore,
    statusLabel,
    statusTone,
    summary,
    cadenceTip,
    recommendations: recommendations.slice(0, 4),
    metricsSnapshot: {
      campaigns: db.campaigns.length,
      contents: db.contents.length,
      conflicts: conflicts.length,
      qcPending: qcPendingItems.length,
      crisisCount: metrics.crisisItems.length,
      underperformingKpi: underperformingKpi.length,
    },
  };
}

/**
 * Answers natural Indonesian control queries completely locally using live
 * workspace telemetry (no cloud AI call required).
 */
export function answerLocalAdvisorQuery(
  rawQuery: string,
  db: PRFlowDatabase,
  conflicts: ScheduleConflict[],
  onlineCrewCount: number,
  date: Date = new Date()
): AdvisorQueryAnswer {
  const q = rawQuery.trim().toLowerCase();
  const report = evaluatePrControlSystem(db, conflicts, onlineCrewCount, date);
  const metrics = computeDashboardMetrics(db.contents);

  if (q.includes('peso') || q.includes('strategi') || q.includes('riset')) {
    const counts: Record<PesoModel, number> = { Paid: 0, Earned: 0, Shared: 0, Owned: 0 };
    for (const c of db.contents) {
      counts[c.research.peso] = (counts[c.research.peso] || 0) + 1;
    }
    const missing = (Object.keys(counts) as PesoModel[]).filter((k) => counts[k] === 0);
    return {
      topic: 'Analisis Strategi PESO',
      headline:
        db.contents.length === 0
          ? 'Rekomendasi Awal Arsitektur PESO'
          : `Distribusi PESO dari ${db.contents.length} Konten Aktif`,
      body:
        db.contents.length === 0
          ? 'Mulai dengan menetapkan minimal 1 konten Owned Media (artikel/profil brand) dan 1 konten Earned Media (siaran pers) sebagai fondasi kredibilitas.'
          : `Komposisi saat ini: Paid (${counts.Paid}), Earned (${counts.Earned}), Shared (${counts.Shared}), Owned (${counts.Owned}).`,
      bullets: [
        missing.length > 0
          ? `Pilar yang belum terisi: ${missing.join(', ')}. Pertimbangkan menambahkannya pada siklus berikutnya.`
          : 'Keempat pilar PESO sudah terwakili secara seimbang.',
        'Pastikan setiap konten Fase 1 memiliki target KPI numerik dan audit risiko isu sebelum masuk produksi.',
      ],
      suggestedAction: { label: 'Buka Fase 1: Riset & PESO', target: 'phase1' },
    };
  }

  if (q.includes('jadwal') || q.includes('bentrok') || q.includes('kru') || q.includes('tim')) {
    return {
      topic: 'Kendali Jadwal & Kesiapan Kru',
      headline:
        conflicts.length > 0
          ? `${conflicts.length} Bentrok Jadwal Kru Terdeteksi`
          : 'Jadwal Produksi Kru Bebas Bentrok',
      body:
        conflicts.length > 0
          ? `Sistem kendali mendeteksi tabrakan jadwal untuk ${conflicts.map((c) => `${c.user.name} (${formatDateID(c.date)})`).join(', ')}.`
          : `Saat ini terdaftar ${db.users.length} kru produksi dengan ${onlineCrewCount} anggota aktif online.`,
      bullets: [
        conflicts.length > 0
          ? 'Segera ubah tanggal take atau alihkan penugasan kru pada Kalender Fase 2.'
          : 'Gunakan ekspor .ICS di Fase 2 agar jadwal take tersinkron ke kalender perangkat tim.',
        'Pantau status aktif/non-aktif tim secara langsung melalui halaman Anggota Kru.',
      ],
      suggestedAction:
        conflicts.length > 0
          ? { label: 'Selesaikan di Fase 2', target: 'phase2' }
          : { label: 'Buka Anggota Kru', target: 'crew' },
    };
  }

  if (q.includes('qc') || q.includes('krisis') || q.includes('sentimen') || q.includes('brand')) {
    return {
      topic: 'Kendali QC Brand Safety & Krisis',
      headline:
        metrics.crisisItems.length > 0
          ? `Peringatan: ${metrics.crisisItems.length} Konten Perlu Respon Krisis`
          : 'Status Brand Safety & Sentimen Terkendali',
      body: `Rata-rata sentimen positif saat ini ${metrics.avgPositiveSentiment}% dari ${metrics.publishedCount} konten live, dengan ${report.metricsSnapshot.qcPending} konten di antrean QC/Approval.`,
      bullets: [
        metrics.crisisItems.length > 0
          ? `Prioritaskan klarifikasi PR untuk "${metrics.crisisItems[0].title}" di Fase 5.`
          : 'Pastikan keempat checklist QC (Visual/Audio, Tone PR, Brand Safety, Akurasi Data) dicentang sebelum publikasi.',
        'Tanggapi komentar publik di Fase 4 agar status Community Management tidak tertahan di "Belum Direspon".',
      ],
      suggestedAction:
        metrics.crisisItems.length > 0
          ? { label: 'Buka Evaluasi Fase 5', target: 'phase5' }
          : { label: 'Buka Kanban Fase 3', target: 'phase3' },
    };
  }

  if (q.includes('kpi') || q.includes('evaluasi') || q.includes('arsip')) {
    return {
      topic: 'Kendali Evaluasi KPI & Arsip',
      headline: `Skor Kesehatan Pipeline: ${report.score}/100 (${report.statusLabel})`,
      body:
        report.metricsSnapshot.underperformingKpi > 0
          ? `Ada ${report.metricsSnapshot.underperformingKpi} konten dengan capaian aktual di bawah 75% target KPI.`
          : `Tercatat ${db.archives.length} arsip pembelajaran tersimpan untuk referensi siklus kampanye selanjutnya.`,
      bullets: [
        'Tentukan akar masalah (Algoritma, Pesan, Waktu Tayang, atau Isu Eksternal) sebelum memilih aksi optimasi.',
        'Kloning konten berkinerja tinggi ke siklus berikutnya agar pola sukses dapat direplikasi.',
      ],
      suggestedAction: { label: 'Buka Evaluasi Fase 5', target: 'phase5' },
    };
  }

  // Default: Prioritas hari ini & ringkasan sistem kendali
  const topRec = report.recommendations[0];
  return {
    topic: 'Rekomendasi Prioritas Sistem Kendali',
    headline: topRec ? topRec.title : 'Ringkasan Kendali Workspace',
    body: `${report.summary} ${report.cadenceTip}`,
    bullets: report.recommendations.slice(0, 3).map((r) => `[${r.category}] ${r.title}: ${r.detail}`),
    suggestedAction: topRec
      ? { label: topRec.actionLabel, target: topRec.actionTarget }
      : undefined,
  };
}
