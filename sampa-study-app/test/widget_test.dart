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
import 'package:study/room.dart';
import 'package:study/routine.dart';
import 'controller_test.dart' show MemoryStore;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    final sahel = FontLoader('Sahel')
      ..addFont(rootBundle.load('assets/fonts/Sahel.ttf'))
      ..addFont(rootBundle.load('assets/fonts/Sahel-Bold.ttf'));
    await sahel.load();
    final hasti = FontLoader('Hasti')
      ..addFont(rootBundle.load('assets/fonts/Hasti-Heavy.ttf'));
    await hasti.load();
    final material = FontLoader('MaterialIcons')
      ..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'));
    await material.load();
  });
  Future<void> size(WidgetTester tester, double width,
      {double scale = 1}) async {
    tester.view.physicalSize = Size(width, 800);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = scale;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  }

  testWidgets(
      '320px, 200% text: home navigation and settings render without overflow',
      (tester) async {
    await size(tester, 320, scale: 2);
    final state = StudyController(MemoryStore(),
        observeLifecycle: false, automaticTick: false);
    await state.init();
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    expect(find.text('امروز'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('بیشتر'));
    await tester.pumpAndSettle();
    expect(find.text('بیشتر'), findsWidgets);
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('آمار'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets('guest timer start/pause/end through real controls',
      (tester) async {
    await size(tester, 390);
    int now = DateTime(2026, 12, 31, 10).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('start-home')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('start-focus')).hitTestable(), findsOneWidget);
    await tester.tap(find.byKey(const Key('start-focus')));
    await tester.pumpAndSettle();
    expect(state.session, isNotNull);
    now += 60000;
    state.tick();
    await tester.pump();
    expect(state.seconds.value, 60);
    await tester.tap(find.text('مکث'));
    await tester.pumpAndSettle();
    expect(state.session?.running, isFalse);
    now += 60000;
    state.tick();
    await tester.pump();
    expect(state.seconds.value, 60);
    await tester.tap(find.byKey(const Key('end-focus')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('ثبت و پایان'));
    await tester.pumpAndSettle();
    expect(state.records.single.elapsedSeconds, 60);
    expect(find.text('جلسه ثبت شد'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      'seats follow the table while keeping the original model and pose',
      (tester) async {
    await size(tester, 390);
    final catalog = await AvatarCatalog.load();
    const layouts = <int, List<(TableAngle?, bool)>>{
      2: [(TableAngle.diagonal, false), (TableAngle.rearDiagonal, true)],
      4: [
        (TableAngle.diagonal, false),
        (TableAngle.diagonal, true),
        (TableAngle.rearDiagonal, true),
        (TableAngle.rearDiagonal, false)
      ],
      // The center of the far row uses the original portrait.
      6: [
        (TableAngle.diagonal, false),
        (null, false),
        (TableAngle.diagonal, true),
        (TableAngle.profile, true),
        (TableAngle.rear, false),
        (TableAngle.nearSide, false)
      ]
    };
    for (final count in layouts.keys) {
      final avatars = List.generate(count,
          (i) => Avatar(model: i, hair: 1, skin: 2, outfit: 3, accessory: 4));
      final centers = <int, Offset>{};
      for (final resting in [false, true]) {
        final group = StudyGroup(
            id: 'room$count',
            name: '',
            inviteCode: '',
            preferences: GroupPreferences(capacity: count, lightingAuto: false),
            members: [
              for (int i = 0; i < count; i++)
                Member(
                    id: 'm$i',
                    alias: '',
                    avatar: avatars[i],
                    seat: i,
                    status: resting ? 'break' : 'studying',
                    totalSeconds: 3600,
                    sessionSeconds: 0,
                    milestone: 1)
            ]);
        await tester.pumpWidget(MaterialApp(
            home: Scaffold(
                body: LiveRoom(
                    group: group,
                    userId: '',
                    catalog: catalog,
                    fresh: true,
                    reduceMotion: true))));
        await tester.pumpAndSettle();
        for (int i = 0; i < count; i++) {
          final match = find.byWidgetPredicate(
              (w) => w is AvatarVisual && identical(w.avatar, avatars[i]));
          final art = tester.widget<AvatarVisual>(match);
          final (expected, mirror) = layouts[count]![i];
          expect(art.tableAngle, expected);
          if (expected != null) expect(art.flip, mirror);
          expect(art.pose, resting ? 'break' : 'm1');
          final center = tester.getCenter(match);
          if (resting) {
            // The original front portrait compensates for small pose offsets.
            if (expected != null) expect(center, centers[i]);
          } else {
            centers[i] = center;
          }
          final files = tester
              .widgetList<Image>(
                  find.descendant(of: match, matching: find.byType(Image)))
              .map((image) => (image.image as AssetImage).assetName);
          if (expected == null) {
            expect(files, contains(catalog.base(avatars[i], art.pose)));
          } else {
            final stem = 'assets/table/m${i}_${art.pose}';
            expect(files, containsAll(['$stem.webp', '${stem}_tint.webp']));
          }
        }
        expect(tester.takeException(), isNull);
      }
    }
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
      'live room uses real seat member data and milestone asset selection; exports QA screenshot',
      (tester) async {
    await size(tester, 390);
    final catalog = await AvatarCatalog.load();
    expect(catalog.has('assets/room.webp'), isTrue);
    for (int model = 0; model < 6; model++) {
      for (final pose in ['study', 'break', 'm1', 'm3', 'm7', 'm12']) {
        expect(catalog.has('assets/poses/model${model}_$pose.webp'), isTrue);
        expect(catalog.has('assets/table/m${model}_$pose.webp'), isTrue);
        expect(catalog.has('assets/table/m${model}_${pose}_tint.webp'), isTrue);
      }
    }
    final group = StudyGroup(
        id: 'fixture',
        name: 'میز آزمون تصویری',
        preferences: const GroupPreferences(lightingAuto: false),
        inviteCode: 'FIXTURE',
        members: [
          Member.fromJson({
            'id': 'a',
            'alias': 'شما',
            'avatar': {'model': 0, 'accessory': 1},
            'seat': 0,
            'status': 'studying',
            'totalSeconds': 43200
          }),
          Member.fromJson({
            'id': 'b',
            'alias': 'آوا',
            'avatar': {'model': 1, 'outfit': 2, 'accessory': 3},
            'seat': 1,
            'status': 'studying',
            'totalSeconds': 10800
          }),
          Member.fromJson({
            'id': 'c',
            'alias': 'سارا',
            'avatar': {'model': 2, 'accessory': 2},
            'seat': 3,
            'status': 'break',
            'totalSeconds': 3600
          }),
          Member.fromJson({
            'id': 'd',
            'alias': 'آریا',
            'avatar': {'model': 4},
            'seat': 4,
            'status': 'studying',
            'totalSeconds': 25200
          }),
          Member.fromJson({
            'id': 'e',
            'alias': 'سینا',
            'avatar': {'model': 5},
            'seat': 5,
            'status': 'offline',
            'totalSeconds': 43200
          }),
        ]);
    final key = GlobalKey();
    await tester.pumpWidget(MaterialApp(
        theme: studyTheme(Brightness.light),
        home: Directionality(
            textDirection: TextDirection.rtl,
            child: Scaffold(
                body: RepaintBoundary(
                    key: key,
                    child: Padding(
                        padding: const EdgeInsets.all(14),
                        child:
                            Column(mainAxisSize: MainAxisSize.min, children: [
                          const HText('میز آزمون تصویری'),
                          const Text('داده مصنوعی فقط برای آزمون'),
                          const SizedBox(height: 12),
                          LiveRoom(
                              group: group,
                              userId: 'a',
                              catalog: catalog,
                              fresh: true,
                              reduceMotion: true),
                        ])))))));
    await tester.pumpAndSettle();
    await tester.runAsync(() async {
      final context = key.currentContext!;
      await Future.wait([
        'assets/room.webp',
        for (final icon in [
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
        'assets/room-table-occlusion.webp',
        'assets/room-chair-occlusion.webp',
        'assets/table/m0_m12.webp',
        'assets/poses/model1_m3.webp',
        'assets/table/m2_break.webp',
        'assets/table/m4_m7.webp',
        'assets/masks/model1_m3_outfit.webp'
      ].map((asset) => precacheImage(AssetImage(asset), context)));
    });
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(AvatarVisual), findsNWidgets(4));
    expect(find.text('شما'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.runAsync(() async {
      final boundary =
          key.currentContext!.findRenderObject() as RenderRepaintBoundary;
      final image = await boundary.toImage(pixelRatio: 2);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      if (bytes != null) {
        final dir = Directory('test-output');
        await dir.create(recursive: true);
        await File('${dir.path}/room-fixture.png')
            .writeAsBytes(bytes.buffer.asUint8List());
      }
      image.dispose();
    });
    await tester.pumpWidget(const SizedBox.shrink());
  });
  testWidgets('320px 200% focus setup and active controls remain reachable',
      (tester) async {
    await size(tester, 320, scale: 2);
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('start-home')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.byKey(const Key('start-focus')).hitTestable(), findsOneWidget);
    await tester.tap(find.byKey(const Key('start-focus')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('focus-timer')), findsOneWidget);
    expect(find.byKey(const Key('end-focus')), findsOneWidget);
    expect(tester.takeException(), isNull);
    now += 3600000;
    await state.finishSession();
    await tester.pumpAndSettle();
    expect(find.text('جلسه ثبت شد'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      '320px 200% avatar setup/edit and guest group panel remain usable',
      (tester) async {
    await size(tester, 320, scale: 2);
    final state = StudyController(MemoryStore(),
        observeLifecycle: false, automaticTick: false);
    await state.init();
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('پروفایل'));
    await tester.pumpAndSettle();
    expect(find.text('کاراکتر من'), findsOneWidget);
    expect(tester.takeException(), isNull);
    final choose = find.byKey(const Key('customize-avatar'));
    await tester.scrollUntilVisible(choose, 280,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(choose);
    await tester.pumpAndSettle();
    expect(find.text('شخصی‌سازی'), findsOneWidget);
    expect(tester.takeException(), isNull);
    final save = find.byKey(const Key('save-avatar'));
    await tester.scrollUntilVisible(save, 280,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(state.profileSet, isTrue);
    await tester.tap(find.text('گروه‌ها'));
    await tester.pumpAndSettle();
    expect(find.text('با هم درس بخونیم'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  for (final theme in ['light', 'dark']) {
    testWidgets('390px $theme home and all navigation destinations render',
        (tester) async {
      await size(tester, 390);
      final state = StudyController(MemoryStore(),
          observeLifecycle: false, automaticTick: false);
      await state.init();
      await state.setTheme(theme);
      final catalog = await AvatarCatalog.load();
      final key = GlobalKey();
      await tester.pumpWidget(RepaintBoundary(
          key: key, child: StudyApp(state: state, catalog: catalog)));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      Future<void> capture(String name) async {
        await tester.runAsync(() async {
          for (final path in [
            'assets/poses/model0_study.webp',
            'assets/avatars/model0.webp',
            'assets/room.webp',
          ]) await precacheImage(AssetImage(path), key.currentContext!);
        });
        await tester.pump(const Duration(milliseconds: 300));
        await tester.runAsync(() async {
          final boundary =
              key.currentContext!.findRenderObject() as RenderRepaintBoundary;
          final img = await boundary.toImage(pixelRatio: 2);
          final bytes = await img.toByteData(format: ui.ImageByteFormat.png);
          if (bytes != null) {
            final d = Directory('test-output');
            await d.create(recursive: true);
            await File('${d.path}/$name-$theme.png')
                .writeAsBytes(bytes.buffer.asUint8List());
          }
          img.dispose();
        });
      }

      await capture('home');
      for (final tab in [
        ('گروه‌ها', 'groups'),
        ('تمرکز', 'focus-setup'),
        ('آمار', 'stats'),
        ('بیشتر', 'settings'),
        ('خانه', 'home-return')
      ]) {
        await tester.tap(find.text(tab.$1).last);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull,
            reason: 'tab ${tab.$1} theme $theme');
        await capture(tab.$2);
      }
      await tester.pumpWidget(const SizedBox.shrink());
      state.dispose();
    });
  }
  testWidgets('320px 200% all modes and pomodoro round controls accessible',
      (tester) async {
    await size(tester, 320, scale: 2);
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('start-home')));
    await tester.pumpAndSettle();
    for (final mode in [
      'آزاد',
      'کرنومتر',
      'تمرکز عمیق',
      'زمان‌دار',
      'پومودورو'
    ]) {
      final chip = find.widgetWithText(ChoiceChip, mode);
      expect(chip.hitTestable(), findsOneWidget, reason: 'mode control $mode');
      await tester.tap(chip);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: 'mode $mode');
    }
    expect(find.text('چرخه مطالعه و استراحت'), findsOneWidget);
    expect(find.byKey(const Key('start-focus')).hitTestable(), findsOneWidget);
    await tester.tap(find.byKey(const Key('start-focus')));
    await tester.pumpAndSettle();
    expect(state.session?.plan.mode, 'pomodoro');
    now += 25 * 60000;
    state.tick();
    await tester.pumpAndSettle();
    expect(state.session?.plan.resting, isTrue);
    expect(find.byKey(const Key('next-round')), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.tap(find.byKey(const Key('next-round')));
    await tester.pumpAndSettle();
    expect(state.session?.plan.round, 2);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets('all 36 seated poses keep the same hip and floor line',
      (tester) async {
    final catalog = await AvatarCatalog.load();
    final baseline = <int, Rect>{};
    for (final pose in ['study', 'break', 'm1', 'm3', 'm7', 'm12']) {
      for (var model = 0; model < 6; model++) {
        await tester.pumpWidget(MaterialApp(
            home: Center(
                child: SizedBox(
                    width: 320,
                    height: 400,
                    child: PersonalStudyScene(
                        avatar: Avatar(model: model),
                        catalog: catalog,
                        pose: pose,
                        reduceMotion: true)))));
        await tester.pump();
        final sprite = find.byType(AvatarVisual);
        final seat = tester.getRect(find.byType(SeatedAvatar));
        expect(tester.widget<AvatarVisual>(sprite).pose, pose);
        final rect = tester.getRect(sprite);
        final atRest = baseline.putIfAbsent(model, () => rect);
        expect((rect.bottom - atRest.bottom).abs(), lessThan(3));
        expect((rect.center.dx - atRest.center.dx).abs(), lessThan(9));
        expect((rect.top + .7 * rect.height - seat.top) / seat.height,
            closeTo(.619, .006));
        expect(
            (rect.bottom - seat.top) / seat.height, inInclusiveRange(.80, .83));
        expect(tester.takeException(), isNull);
      }
    }
  });

  testWidgets(
      'home and statistics follow focus seconds while the session is open',
      (tester) async {
    await size(tester, 390);
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.startSession(subject: 'شیمی', targetSeconds: 0);
    await tester.pumpWidget(
        StudyApp(state: state, catalog: await AvatarCatalog.load()));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('بازگشت'));
    await tester.pumpAndSettle();
    now += 32950;
    state.tick();
    await tester.pump();
    expect(find.text(timeOf(32, secondsAlways: true)), findsWidgets);
    final portrait = find.descendant(
        of: find.byTooltip('ویرایش کاراکتر'),
        matching: find.byType(PersonalStudyScene));
    expect(tester.widget<PersonalStudyScene>(portrait).pose, 'study');
    await state.togglePause();
    await tester.pumpAndSettle();
    expect(tester.widget<PersonalStudyScene>(portrait).pose, 'break');
    await state.togglePause();
    await tester.pumpAndSettle();
    await tester.tap(find.text('آمار').last);
    await tester.pumpAndSettle();
    now += 1200;
    state.tick();
    await tester.pump();
    expect(find.text(timeOf(34, secondsAlways: true)), findsWidgets);
    await state.togglePause();
    now += 15000;
    state.tick();
    await tester.pump();
    expect(find.text(timeOf(34, secondsAlways: true)), findsWidgets);
    await state.finishSession();
    await tester.pumpAndSettle();
    expect(state.periodSeconds(7), 34);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets('390px subject quick action directly starts default focus',
      (tester) async {
    await size(tester, 390);
    final state = StudyController(MemoryStore(),
        observeLifecycle: false, automaticTick: false);
    await state.init();
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    final quick = find.byTooltip('شروع سریع ۲۵ دقیقه · زیست‌شناسی');
    await tester.ensureVisible(quick);
    await tester.tap(quick);
    await tester.pumpAndSettle();
    expect(state.session?.subject, 'زیست‌شناسی');
    expect(state.session?.targetSeconds, 1500);
    expect(state.session?.plan.mode, 'timed');
    expect(find.byKey(const Key('focus-timer')), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets('390px deep focus extend is reachable and persists target',
      (tester) async {
    await size(tester, 390);
    final state = StudyController(MemoryStore(),
        observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.startSession(
        subject: 'ریاضی',
        targetSeconds: 3600,
        plan: const FocusPlan(mode: 'deep', focusSeconds: 3600));
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    await tester.tap(find.text('۱۵ دقیقه بیشتر'));
    await tester.pumpAndSettle();
    expect(state.session?.targetSeconds, 4500);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      'stopwatch records explicit study part and shows exact duration in completion',
      (tester) async {
    await size(tester, 390);
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.startSession(
        subject: 'ریاضی',
        targetSeconds: 0,
        plan: const FocusPlan(mode: 'stopwatch'));
    final catalog = await AvatarCatalog.load();
    await tester.pumpWidget(StudyApp(state: state, catalog: catalog));
    await tester.pumpAndSettle();
    now += 30000;
    state.tick();
    await tester.pump();
    await tester.tap(find.byKey(const Key('mark-lap')));
    await tester.pumpAndSettle();
    expect(state.session?.lapMarks, [30]);
    now += 20000;
    await state.finishSession();
    await tester.pumpAndSettle();
    expect(state.records.single.lapSeconds, [30, 20]);
    await tester.scrollUntilVisible(find.text('پارت‌ها'), 180,
        scrollable: find.byType(Scrollable).first);
    expect(find.text('پارت ۱'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
}
