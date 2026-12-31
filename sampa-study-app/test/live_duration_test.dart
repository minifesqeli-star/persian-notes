import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:study/controller.dart';
import 'package:study/design.dart';
import 'package:study/main.dart';
import 'package:study/models.dart';
import 'package:study/routine.dart';

import 'controller_test.dart' show MemoryStore;

class CountingStore extends MemoryStore {
  int writes = 0;

  @override
  Future<void> write(String value) async {
    writes++;
    await super.write(value);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    for (final entry in {
      'Sahel': ['assets/fonts/Sahel.ttf', 'assets/fonts/Sahel-Bold.ttf'],
      'Hasti': ['assets/fonts/Hasti-Heavy.ttf'],
      'MaterialIcons': ['fonts/MaterialIcons-Regular.otf']
    }.entries) {
      final font = FontLoader(entry.key);
      for (final path in entry.value) {
        font.addFont(rootBundle.load(path));
      }
      await font.load();
    }
  });

  test('live net study is day/subject scoped, restored and finalized once',
      () async {
    final store = CountingStore();
    final oldDay = DateTime(2026, 12, 31);
    final newDay = DateTime(2027, 1, 1);
    var now = DateTime(2026, 12, 31, 23, 55).millisecondsSinceEpoch;
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    var state = make();
    await state.init();
    await state.startSession(subject: 'زیست', targetSeconds: 0);
    final saved = store.value;
    final writes = store.writes;

    for (var i = 0; i < 600; i++) {
      now += 1000;
      state.tick();
    }
    expect(store.writes, writes);
    expect(store.value, saved);
    expect(state.records, isEmpty);
    expect(state.periodRecords(2), isEmpty);
    expect(state.displayRecords.single.pending, isFalse);
    expect(state.pendingCount, 0);
    expect(state.todaySeconds, 300);
    expect(state.todaySubjectSeconds('زیست'), 300);
    expect(state.todaySubjectSeconds('ریاضی'), 0);
    expect(state.subjectTotals(2), {'زیست': 600});
    expect(state.periodSeconds(2), 600);
    expect(state.secondsOn(oldDay), 300);
    expect(studyTimeline(newDay, state.displayRecords).first.seconds, 300);
    await state.togglePause();
    now += 600000;
    state.tick();
    expect(state.todaySeconds, 300);
    state.dispose();

    state = make();
    await state.init();
    expect(state.session!.running, isFalse);
    expect(state.periodSeconds(2), 600);
    expect(state.records, isEmpty);
    await state.togglePause();
    now += 300000;
    state.tick();
    expect(state.todaySeconds, 600);
    // Recover a running span without writing every tick.
    state.dispose();
    state = make();
    await state.init();
    expect(state.session!.running, isTrue);
    expect(state.periodSeconds(2), 900);
    expect(state.subjectTotals(2), {'زیست': 900});
    expect(state.secondsOn(oldDay), 300);
    expect(
        studyTimeline(newDay, state.displayRecords)
            .fold<int>(0, (a, b) => a + b.seconds),
        600);
    final provisional = state.liveStudyRecord!;
    final record = await state.finishSession();
    expect(record!.id, provisional.id);
    expect(record.elapsedSeconds, 900);
    expect(state.liveStudyRecord, isNull);
    expect(state.displayRecords.length, 1);
    expect(state.periodRecords(2).length, 1);
    expect(state.periodSeconds(2), 900);
    expect(state.todaySeconds, 600);
    expect(await state.finishSession(), isNull);
    state.dispose();
  });

  test('a fractional midnight boundary never drops recorded whole seconds',
      () async {
    final midnight = DateTime(2027, 1, 1).millisecondsSinceEpoch;
    var now = midnight - 500;
    final state = StudyController(CountingStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.startSession(subject: 'زیست', targetSeconds: 0);
    now = midnight + 500;
    state.tick();
    expect(state.periodSeconds(2), 1);
    expect(state.todaySeconds, 1);
    await state.finishSession();
    expect(state.periodSeconds(2), 1);
    state.dispose();
  });

  test('Pomodoro rests and waiting after a rest do not add study time',
      () async {
    var now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(CountingStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.startSession(
        subject: 'زیست',
        targetSeconds: 120,
        plan: const FocusPlan(
            mode: 'pomodoro',
            focusSeconds: 60,
            shortRestSeconds: 60,
            rounds: 2));
    now += 60000;
    state.tick();
    await Future<void>.delayed(Duration.zero);
    expect(state.todaySeconds, 60);
    expect(state.session!.plan.resting, isTrue);
    now += 90000;
    state.tick();
    expect(state.todaySeconds, 60);
    expect(state.records, isEmpty);
    await state.nextRound();
    now += 30000;
    state.tick();
    expect(state.todaySeconds, 90);
    expect(state.todaySubjectSeconds('زیست'), 90);
    now += 30000;
    state.tick();
    await Future<void>.delayed(Duration.zero);
    expect(state.records.single.elapsedSeconds, 120);
    expect(state.todaySeconds, 120);
    expect(state.liveStudyRecord, isNull);
    state.dispose();
  });

  testWidgets('home and stats update while focus continues in background',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    var now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(CountingStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.completeWelcome();
    final catalog = await AvatarCatalog.load();
    final name = state.subjects.first.name;
    final subjectKey = Key('subject-total-${state.subjects.first.id}');
    await state.setTheme('light');
    await state.saveProfile('آریا', const Avatar());
    final captureKey = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
        key: captureKey, child: StudyApp(state: state, catalog: catalog)));
    Future<void> capture(String name) async {
      await tester.runAsync(() async {
        for (final path in [
          'assets/poses/model0_study.webp',
          'assets/avatars/model0.webp',
          'assets/room.webp',
          for (final icon in [
            ...studyIconNames.values.toSet(),
            'home',
            'groups',
            'focus',
            'stats',
            'more',
            'profile',
            'moon',
            'sun'
          ])
            'assets/solar/$icon.png',
        ]) {
          await precacheImage(AssetImage(path), captureKey.currentContext!);
        }
      });
      await tester.pump(const Duration(milliseconds: 300));
      expect(tester.takeException(), isNull);
      await tester.runAsync(() async {
        final render = captureKey.currentContext!.findRenderObject()
            as RenderRepaintBoundary;
        final img = await render.toImage(pixelRatio: 2);
        final data = await img.toByteData(format: ui.ImageByteFormat.png);
        final dir = Directory('test-output');
        await dir.create(recursive: true);
        await File('${dir.path}/$name.png')
            .writeAsBytes(data!.buffer.asUint8List());
        img.dispose();
      });
    }

    await tester.pumpAndSettle();
    await state.startSession(subject: name, targetSeconds: 0);
    await tester.pumpAndSettle();
    now += 61000;
    state.tick();
    await tester.pump();
    expect(tester.widget<Text>(find.byKey(const Key('today-study-total'))).data,
        timeOf(61, secondsAlways: true));
    expect(tester.widget<Text>(find.byKey(subjectKey)).data,
        timeOf(61, secondsAlways: true));
    await state.togglePause();
    now += 120000;
    state.tick();
    await tester.pump();
    expect(state.todaySeconds, 61);
    await state.togglePause();
    now += 693000;
    state.tick();
    await tester.pump();
    expect(state.todaySeconds, 754);
    await capture('live-home');
    await tester.tap(find.text('آمار'));
    await tester.pumpAndSettle();
    now += 1000;
    state.tick();
    await tester.pump();
    await capture('live-stats');
    expect(
        tester.widget<Text>(find.byKey(const Key('period-study-total'))).data,
        timeOf(755, secondsAlways: true));
    expect(state.records, isEmpty);
    await state.finishSession();
    await tester.pumpAndSettle();
    expect(
        tester.widget<Text>(find.byKey(const Key('period-study-total'))).data,
        durationOf(755));
    expect(state.periodSeconds(7), 755);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
}
