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
import 'package:study/stats.dart';
import 'controller_test.dart' show MemoryStore;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    for (final entry in {
      'Sahel': ['assets/fonts/Sahel.ttf', 'assets/fonts/Sahel-Bold.ttf'],
      'Hasti': ['assets/fonts/Hasti-Heavy.ttf'],
      'MaterialIcons': ['fonts/MaterialIcons-Regular.otf']
    }.entries) {
      final loader = FontLoader(entry.key);
      for (final path in entry.value) loader.addFont(rootBundle.load(path));
      await loader.load();
    }
  });
  StudyRecord fixture(DateTime from, int minutes, String subject, int id) {
    final a = from.millisecondsSinceEpoch, b = a + minutes * 60000;
    return StudyRecord(
        id: 'fixture-$id',
        subject: subject,
        startedAt: a,
        endedAt: b,
        elapsedSeconds: minutes * 60,
        spans: [StudySpan(a, b)]);
  }

  test(
      'period totals, average, subject distribution and live time share exact real records',
      () async {
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    state.records = [
      fixture(DateTime(2026, 12, 30, 9), 90, 'شیمی', 1),
      fixture(DateTime(2026, 12, 24, 9), 120, 'ریاضی', 2),
      fixture(DateTime(2026, 12, 31, 7), 30, 'زیست‌شناسی', 3),
    ];
    await state.startSession(
        subject: 'زیست‌شناسی',
        targetSeconds: 0,
        plan: const FocusPlan(mode: 'free'));
    now += 17 * 60000 + 42000;
    state.tick();
    final today = StudyStatsSnapshot.from(state, 1);
    expect(today.total, (30 + 17) * 60 + 42);
    expect(today.completedCount, 1);
    expect(today.subjects['زیست‌شناسی'], today.total);
    final week = StudyStatsSnapshot.from(state, 7);
    expect(week.total, today.total + 90 * 60);
    expect(week.average, week.total ~/ 7);
    expect(week.daysStudied, 2);
    expect(week.subjects.values.fold(0, (a, b) => a + b), week.total);
    final month = StudyStatsSnapshot.from(state, 30);
    expect(month.total, week.total + 120 * 60);
    expect(month.series.length, 30);
    expect(month.completedCount, 3);
    await state.finishSession();
    expect(StudyStatsSnapshot.from(state, 7).total, week.total);
    state.dispose();
  });
  testWidgets(
      'real stats week, month, day, 60-day, history and live summary at 390',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    int now = DateTime(2026, 12, 31, 12).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.completeWelcome();
    await state.setTheme('light');
    final names = ['زیست‌شناسی', 'شیمی', 'ریاضی', 'فیزیک', 'مطالعه آزاد'];
    int counter = 0;
    for (int i = 14; i >= 0; i--) {
      final day = DateTime(2026, 12, 31 - i);
      if (i % 4 == 0 && i != 0) continue;
      state.records.add(fixture(DateTime(day.year, day.month, day.day, 8),
          50 + (i * 29) % 130, names[i % 5], counter++));
      if (i % 3 == 0)
        state.records.add(fixture(DateTime(day.year, day.month, day.day, 10),
            25 + (i * 11) % 100, names[(i + 2) % 5], counter++));
    }
    await state.startSession(
        subject: 'زیست‌شناسی',
        targetSeconds: 0,
        plan: const FocusPlan(mode: 'free'));
    now += 754000;
    state.tick();
    final catalog = await AvatarCatalog.load(), key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
        key: key, child: StudyApp(state: state, catalog: catalog)));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('بازگشت'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('آمار').last);
    await tester.pumpAndSettle();
    Future<void> capture(String name) async {
      await tester.runAsync(() async {
        final c = key.currentContext!;
        await Future.wait([
          ...studyIconNames.values.toSet(),
          'home',
          'groups',
          'focus',
          'stats',
          'more',
          'profile',
          'moon',
          'sun'
        ].map(
            (name) => precacheImage(AssetImage('assets/solar/$name.png'), c)));
      });
      await tester.pump(const Duration(milliseconds: 200));
      expect(tester.takeException(), isNull);
      await tester.runAsync(() async {
        final img = await (key.currentContext!.findRenderObject()
                as RenderRepaintBoundary)
            .toImage(pixelRatio: 2);
        final data = await img.toByteData(format: ui.ImageByteFormat.png);
        final folder = Directory('test-output');
        await folder.create(recursive: true);
        if (data != null)
          await File('${folder.path}/$name.png')
              .writeAsBytes(data.buffer.asUint8List());
        img.dispose();
      });
    }

    expect(find.byKey(const Key('period-study-total')), findsOneWidget);
    await capture('stats-r6-week');
    await tester.tap(find.byKey(const Key('stats-day-2')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.tap(find.byKey(const Key('stats-period-60')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('stats-day-59')), findsOneWidget);
    await capture('stats-r6-60-day');
    await tester.tap(find.byKey(const Key('stats-period-1')));
    await tester.pumpAndSettle();
    await capture('stats-r6-today');
    await tester.scrollUntilVisible(find.text('سوابق جلسات'), 170,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('سوابق جلسات'));
    await tester.pumpAndSettle();
    expect(find.text('خروجی CSV'), findsOneWidget);
    await capture('stats-r6-history');
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      'stats all periods remain accessible at 320px and 200 percent text',
      (tester) async {
    tester.view.physicalSize = const Size(320, 800);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    final state = StudyController(MemoryStore(),
        observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.completeWelcome();
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    await tester.tap(find.text('آمار').last);
    await tester.pumpAndSettle();
    for (final n in [1, 30, 60, 7]) {
      await tester.tap(find.byKey(Key('stats-period-$n')));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: 'period $n');
      expect(find.byKey(const Key('period-study-total')), findsOneWidget);
    }
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
}
