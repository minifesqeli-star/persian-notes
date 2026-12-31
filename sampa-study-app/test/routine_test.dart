import 'package:flutter_test/flutter_test.dart';
import 'package:study/controller.dart';
import 'package:study/routine.dart';
import 'controller_test.dart' show MemoryStore;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('pomodoro rounds, short and long rests persist and exclude break time',
      () async {
    final store = MemoryStore();
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    Future<void> settle() async {
      await Future<void>.delayed(Duration.zero);
    }

    var state = make();
    await state.init();
    const plan = FocusPlan(
        mode: 'pomodoro',
        focusSeconds: 60,
        shortRestSeconds: 60,
        longRestSeconds: 120,
        rounds: 3,
        longEvery: 2);
    expect(
        await state.startSession(
            subject: 'زیست', targetSeconds: 180, plan: plan),
        isTrue);
    now += 60000;
    state.tick();
    await settle();
    expect(state.session?.plan.resting, isTrue);
    expect(state.session?.plan.round, 1);
    expect(state.restSeconds.value, 60);
    expect(state.seconds.value, 60);
    now += 90000;
    state.tick();
    expect(state.restSeconds.value, 0);
    expect(state.session?.plan.resting, isTrue);
    // Expired break never auto-starts study, including across restart.
    state.dispose();
    state = make();
    await state.init();
    expect(state.session?.plan.resting, isTrue);
    expect(state.seconds.value, 60);
    expect(state.restSeconds.value, 0);
    await state.nextRound();
    expect(state.session?.plan.round, 2);
    expect(state.session?.running, isTrue);
    now += 60000;
    state.tick();
    await settle();
    expect(state.session?.plan.longBreak, isTrue);
    expect(state.restSeconds.value, 120);
    expect(state.seconds.value, 120);
    now += 30000;
    await state.togglePause();
    expect(state.restSeconds.value, 90);
    now += 60000;
    state.tick();
    expect(state.restSeconds.value, 90);
    state.dispose();
    state = make();
    await state.init();
    expect(state.session?.plan.restRunning, isFalse);
    expect(state.restSeconds.value, 90);
    await state.togglePause();
    now += 10000;
    state.tick();
    expect(state.restSeconds.value, 80);
    // User may skip remaining rest and consciously start next round.
    await state.nextRound();
    expect(state.session?.plan.round, 3);
    now += 60000;
    state.tick();
    await settle();
    expect(state.session, isNull);
    expect(state.records.single.elapsedSeconds, 180);
    expect(state.records.single.mode, 'pomodoro');
    expect(state.records.single.roundsCompleted, 3);
    expect(
        state.records.single.spans
            .fold<int>(0, (sum, span) => sum + span.endMs - span.startMs),
        180000);
    state.dispose();
  });
  test('locked/process-killed pomodoro boundary does not count rest as focus',
      () async {
    final store = MemoryStore();
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    var state = make();
    await state.init();
    const plan = FocusPlan(
        mode: 'pomodoro', focusSeconds: 60, shortRestSeconds: 60, rounds: 2);
    await state.startSession(subject: 'ریاضی', targetSeconds: 120, plan: plan);
    state.dispose();
    now += 300000;
    state = make();
    await state.init();
    expect(state.session?.plan.resting, isTrue);
    expect(state.seconds.value, 60);
    expect(state.restSeconds.value, 0);
    await state.finishSession();
    expect(state.records.single.elapsedSeconds, 60);
    expect(state.records.single.roundsCompleted, 1);
    state.dispose();
  });
  test(
      'deep timer extension is persistent and bounded; free and stopwatch record net time',
      () async {
    final store = MemoryStore();
    int now = DateTime(2026, 12, 31, 10).millisecondsSinceEpoch;
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    var state = make();
    await state.init();
    await state.startSession(
        subject: 'فیزیک',
        targetSeconds: 3600,
        plan: const FocusPlan(mode: 'deep', focusSeconds: 3600));
    now += 1500000;
    expect(await state.extendDeep(), isTrue);
    expect(state.session?.targetSeconds, 4500);
    state.dispose();
    state = make();
    await state.init();
    expect(state.session?.targetSeconds, 4500);
    expect(state.session?.plan.mode, 'deep');
    expect(state.seconds.value, 1500);
    now += 300000;
    await state.finishSession();
    expect(state.records.first.mode, 'deep');
    for (final mode in ['free', 'stopwatch']) {
      await state.startSession(
          subject: 'مطالعه آزاد',
          targetSeconds: 0,
          plan: FocusPlan(mode: mode));
      now += 120000;
      await state.togglePause();
      now += 60000;
      await state.togglePause();
      now += 30000;
      await state.finishSession();
      expect(state.records.first.elapsedSeconds, 150);
      expect(state.records.first.mode, mode);
    }
    await state.startSession(
        subject: 'فیزیک',
        targetSeconds: 43200,
        plan: const FocusPlan(mode: 'deep', focusSeconds: 43200));
    expect(await state.extendDeep(), isFalse);
    await state.finishSession();
    state.dispose();
  });
  test('invalid duration/rest/round parameters are normalized safely', () {
    final plan = FocusPlan.fromJson({
      'mode': 'pomodoro',
      'focusSeconds': 999999,
      'rounds': 100,
      'shortRestSeconds': 0,
      'longRestSeconds': 999999,
      'longEvery': 0
    });
    expect(plan.rounds, 12);
    expect(plan.totalTargetSeconds, lessThanOrEqualTo(86400));
    expect(plan.shortRestSeconds, 60);
    expect(plan.longRestSeconds, 10800);
    expect(plan.longEvery, 2);
  });
  test(
      'stopwatch part markers use net seconds, survive restart, and include final tail',
      () async {
    final store = MemoryStore();
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    var state = make();
    await state.init();
    await state.startSession(
        subject: 'ریاضی',
        targetSeconds: 0,
        plan: const FocusPlan(mode: 'stopwatch'));
    now += 30000;
    expect(await state.markLap(), isTrue);
    expect(state.session?.lapMarks, [30]);
    await state.togglePause();
    now += 60000;
    expect(await state.markLap(), isFalse);
    await state.togglePause();
    now += 20000;
    expect(await state.markLap(), isTrue);
    expect(state.session?.lapMarks, [30, 50]);
    state.dispose();
    state = make();
    await state.init();
    expect(state.session?.lapMarks, [30, 50]);
    expect(state.seconds.value, 50);
    now += 10000;
    await state.finishSession();
    expect(state.records.single.elapsedSeconds, 60);
    expect(state.records.single.lapSeconds, [30, 20, 10]);
    state.dispose();
    state = make();
    await state.init();
    expect(state.records.single.lapSeconds, [30, 20, 10]);
    state.dispose();
  });
}
