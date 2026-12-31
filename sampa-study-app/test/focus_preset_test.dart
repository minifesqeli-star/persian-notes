import 'package:flutter_test/flutter_test.dart';
import 'package:study/controller.dart';
import 'package:study/design.dart';
import 'package:study/routine.dart';
import 'package:study/models.dart';
import 'controller_test.dart' show MemoryStore;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('all Solar glyphs are present in the actual Flutter bundle', () async {
    final catalog = await AvatarCatalog.load();
    final names = {
      ...studyIconNames.values,
      'home',
      'groups',
      'focus',
      'stats',
      'more',
      'profile',
      'moon',
      'sun'
    };
    expect(names.length, 63);
    for (final name in names) {
      expect(catalog.has('assets/solar/$name.png'), isTrue, reason: name);
    }
  });
  test(
      'per-subject previous focus configuration persists, never replays running or group state',
      () async {
    final store = MemoryStore();
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    var s = make();
    await s.init();
    expect(s.lastFocusSubjectId, isNull);
    expect(s.quickPlanFor('bio').totalTargetSeconds, 1500);
    final plan = const FocusPlan(
        mode: 'pomodoro',
        focusSeconds: 3000,
        shortRestSeconds: 600,
        longRestSeconds: 1200,
        rounds: 2,
        longEvery: 2,
        round: 2,
        resting: true,
        restRunning: true,
        restAccumulatedMs: 180000);
    expect(
        await s.startSession(
            subject: 'شیمی', targetSeconds: 6000, plan: plan, goal: 'خصوصی'),
        isTrue);
    now += 60000;
    s.tick();
    await s.finishSession();
    expect(s.lastFocusSubjectId, 'chem');
    expect(s.quickPlanFor('chem').totalTargetSeconds, 6000);
    expect(s.quickPlanFor('chem').round, 1);
    expect(s.quickPlanFor('chem').resting, isFalse);
    s.dispose();
    s = make();
    await s.init();
    expect(s.lastFocusSubjectId, 'chem');
    expect(s.quickPlanFor('chem').shortRestSeconds, 600);
    expect(s.quickPlanFor('chem').restRunning, isFalse);
    expect(s.quickPlanFor('bio').totalTargetSeconds, 1500);
    expect(
        await s.startSession(
            subject: 'زیست‌شناسی',
            targetSeconds: 0,
            groupId: 'old-private-group',
            plan: const FocusPlan(mode: 'free')),
        isFalse);
    expect(s.lastFocusSubjectId, 'chem');
    expect(
        await s.startSession(
            subject: 'زیست‌شناسی',
            targetSeconds: 0,
            plan: const FocusPlan(mode: 'free')),
        isTrue);
    now += 60000;
    s.tick();
    await s.finishSession();
    expect(s.quickPlanFor('bio').isCountUp, isTrue);
    await s.removeSubject('bio');
    expect(s.presetFor('bio'), isNull);
    expect(s.lastFocusSubjectId, isNull);
    s.dispose();
  });

  test(
      '10 minute timeline uses only real spans, merges overlaps, excludes pauses and midnight',
      () {
    final day = DateTime(2026, 12, 31);
    int ms(int hours, int mins) =>
        DateTime(day.year, day.month, day.day, hours, mins)
            .millisecondsSinceEpoch;
    final primary = StudyRecord(
        id: 'a',
        subject: 'زیست‌شناسی',
        startedAt: ms(9, 0),
        endedAt: ms(9, 24),
        elapsedSeconds: 840,
        spans: [
          StudySpan(ms(9, 0), ms(9, 10)),
          StudySpan(ms(9, 20), ms(9, 24))
        ]);
    final duplicate = StudyRecord(
        id: 'b',
        subject: 'ریاضی',
        startedAt: ms(9, 4),
        endedAt: ms(9, 8),
        elapsedSeconds: 240,
        spans: [StudySpan(ms(9, 4), ms(9, 8))]);
    final unknown = StudyRecord(
        id: 'c',
        subject: 'مطالعه آزاد',
        startedAt: ms(9, 10),
        endedAt: ms(9, 19),
        elapsedSeconds: 540);
    final midnight = StudyRecord(
        id: 'd',
        subject: 'شیمی',
        startedAt: ms(0, -5),
        endedAt: ms(0, 5),
        elapsedSeconds: 600,
        spans: [StudySpan(ms(0, -5), ms(0, 5))]);
    final bins = studyTimeline(day, [primary, duplicate, unknown, midnight]);
    expect(bins.length, 144);
    expect(bins[0].seconds, 300);
    expect(bins[54].seconds, 600);
    expect(bins[55].seconds, 0);
    expect(bins[56].seconds, 240);
    expect(bins.fold(0, (a, b) => a + b.seconds), 1140);
  });

  test('timeline caps inconsistent spans to the recorded net duration', () {
    final day = DateTime(2026, 12, 31);
    final start = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final record = StudyRecord(
        id: 'x',
        subject: 'test',
        startedAt: start,
        endedAt: start + 1200000,
        elapsedSeconds: 60,
        spans: [StudySpan(start, start + 1200000)]);
    final bins = studyTimeline(day, [record]);
    expect(bins[54].seconds, 60);
    expect(bins[55].seconds, 0);
  });
}
