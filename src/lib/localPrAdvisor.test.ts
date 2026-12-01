import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerLocalAdvisorQuery,
  buildLiveClockSnapshot,
  evaluatePrControlSystem,
  getTimeOfDayPeriod,
  pickTipForPeriod,
} from './localPrAdvisor';
import { createEmptyDatabase } from './prflowLogic';
import type { ContentItem, ScheduleConflict, TeamUser } from '../types/prflow';

test('getTimeOfDayPeriod maps local hours to pagi, siang, sore, malam accurately', () => {
  assert.equal(getTimeOfDayPeriod(new Date(2026, 10, 26, 6, 30)), 'pagi');
  assert.equal(getTimeOfDayPeriod(new Date(2026, 10, 26, 12, 15)), 'siang');
  assert.equal(getTimeOfDayPeriod(new Date(2026, 10, 26, 16, 0)), 'sore');
  assert.equal(getTimeOfDayPeriod(new Date(2026, 10, 26, 21, 45)), 'malam');
  assert.equal(getTimeOfDayPeriod(new Date(2026, 10, 26, 2, 0)), 'malam');
});

test('buildLiveClockSnapshot produces Indonesian greeting with user name and live time metadata', () => {
  const snap = buildLiveClockSnapshot('A. Farisy', new Date(2026, 10, 26, 8, 5));
  assert.equal(snap.period, 'pagi');
  assert.equal(snap.headline, 'Halo, Selamat Pagi, A. Farisy');
  assert.ok(snap.timeLabel.length >= 4);
  assert.ok(snap.dateLabel.length > 0);
  assert.ok(snap.timeZoneLabel.length > 0);
});

test('pickTipForPeriod returns deterministic non-empty tips across seeds', () => {
  const tip0 = pickTipForPeriod('pagi', 0);
  const tip1 = pickTipForPeriod('pagi', 1);
  assert.ok(tip0.length > 20);
  assert.notEqual(tip0, tip1);
});

test('evaluatePrControlSystem reports fresh onboarding readiness for empty database', () => {
  const db = createEmptyDatabase();
  const report = evaluatePrControlSystem(db, [], 1, new Date(2026, 10, 26, 9, 0));
  assert.equal(report.statusLabel, 'Siap Dimulai');
  assert.equal(report.statusTone, 'fresh');
  assert.equal(report.score, 100);
  assert.ok(report.recommendations.length >= 2);
});

test('evaluatePrControlSystem flags critical control alerts when schedule conflicts or crisis exist', () => {
  const db = createEmptyDatabase();
  const crew: TeamUser = {
    id: 'usr-1',
    name: 'Raka',
    role: 'Videografer',
    email: 'raka@studio.id',
    color: 'bg-sky-600',
  };
  const item: ContentItem = {
    id: 'cnt-1',
    campaignId: 'cmp-1',
    ownerId: 'usr-1',
    title: 'Klarifikasi Layanan Q4',
    phase: 4,
    research: {
      audience: 'Media Nasional',
      trends: 'ESG',
      issueAudit: 'Sensitif',
      issueRisk: 'Tinggi',
      funnel: 'Awareness',
      kpiMetric: 'Reach',
      kpiTarget: 10000,
      pillar: 'Reputasi',
      peso: 'Earned',
      competitorNotes: '',
      format: 'Press Release',
    },
    planning: {
      brief: 'Brief',
      outline: '',
      needsBriefRevision: false,
      briefRevisionNote: '',
      takeDate: '2026-12-01',
      publishDate: '2026-12-02',
      publishTime: '17:00',
      crewIds: ['usr-1'],
      location: 'Jakarta',
      travelEstimate: '30m',
      gcalSynced: false,
      gdriveGenerated: false,
    },
    production: {
      stage: 'siap_tayang',
      preProdChecklist: { kamera: true, audio: true, lighting: true, briefingMeet: true },
      qcChecklist: { visualAudio: true, tonePR: true, brandSafety: true, akurasiData: true },
      revisions: [],
    },
    distribution: {
      channels: ['Siaran Pers/Media'],
      published: true,
      sentiment: { positive: 40, neutral: 30, negative: 30 },
      mentions: 120,
      responseStatus: 'Belum Direspon',
    },
    evaluation: {
      kpiActual: 5000,
      auditCause: '',
      auditNotes: '',
      actionTaken: '',
      archived: false,
    },
  };
  db.users = [crew];
  db.contents = [item];
  const conflicts: ScheduleConflict[] = [{ date: '2026-12-01', user: crew, items: [item, item] }];

  const report = evaluatePrControlSystem(db, conflicts, 1, new Date(2026, 10, 26, 16, 0));
  assert.equal(report.statusTone, 'critical');
  assert.ok(report.score < 65);
  assert.ok(report.recommendations.some((r) => r.id === 'ctrl-conflict'));
  assert.ok(report.recommendations.some((r) => r.id === 'ctrl-crisis'));

  const ans = answerLocalAdvisorQuery('cek jadwal bentrok kru', db, conflicts, 1);
  assert.match(ans.headline, /Bentrok Jadwal/i);
  assert.equal(ans.suggestedAction?.target, 'phase2');
});
