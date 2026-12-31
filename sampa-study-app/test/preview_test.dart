import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:study/api.dart';
import 'package:study/controller.dart';
import 'package:study/design.dart';
import 'package:study/main.dart';
import 'package:study/models.dart';
import 'controller_test.dart' show MemoryStore;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    for (final entry in {
      'Sahel': ['assets/fonts/Sahel.ttf', 'assets/fonts/Sahel-Bold.ttf'],
      'Hasti': ['assets/fonts/Hasti-Heavy.ttf'],
      'MaterialIcons': ['fonts/MaterialIcons-Regular.otf']
    }.entries) {
      final font = FontLoader(entry.key);
      for (final path in entry.value) font.addFont(rootBundle.load(path));
      await font.load();
    }
  });
  Future<void> size(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
  }

  Future<void> screenshot(WidgetTester tester, GlobalKey key, String name,
      List<String> assets) async {
    await tester.runAsync(() async {
      final context = key.currentContext!;
      await Future.wait([
        ...assets,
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
          'assets/solar/$icon.png'
      ].map((path) => precacheImage(AssetImage(path), context)));
    });
    await tester.pump(const Duration(milliseconds: 500));
    expect(tester.takeException(), isNull);
    await tester.runAsync(() async {
      final boundary =
          key.currentContext!.findRenderObject() as RenderRepaintBoundary;
      final image = await boundary.toImage(pixelRatio: 2);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      if (bytes != null) {
        final d = Directory('test-output');
        await d.create(recursive: true);
        await File('${d.path}/$name.png')
            .writeAsBytes(bytes.buffer.asUint8List());
      }
      image.dispose();
    });
  }

  testWidgets('actual avatar editor and personal focus scene visual QA',
      (tester) async {
    await size(tester);
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.completeWelcome();
    await state.saveProfile(
        'کاربر نمونه', const Avatar(model: 0, accessory: 1, outfit: 2));
    final catalog = await AvatarCatalog.load();
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
        key: key, child: StudyApp(state: state, catalog: catalog)));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('پروفایل'));
    await tester.pumpAndSettle();
    await screenshot(tester, key, 'avatar-model-selection', [
      for (int i = 0; i < 6; i++) 'assets/avatars/model$i.webp',
      'assets/masks/model0_outfit.webp'
    ]);
    await tester.scrollUntilVisible(
        find.byKey(const Key('customize-avatar')), 200,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(find.byKey(const Key('customize-avatar')));
    await tester.pumpAndSettle();
    await screenshot(tester, key, 'avatar-customization',
        ['assets/avatars/model0.webp', 'assets/masks/model0_outfit.webp']);
    await tester.tap(find.byTooltip('بازگشت'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('بازگشت'));
    await tester.pumpAndSettle();
    await state.startSession(subject: 'زیست‌شناسی', targetSeconds: 0);
    now += 10800000;
    await state.finishSession();
    state.dismissCompletion();
    await state.setTheme('dark');
    await tester.tap(find.byKey(const Key('start-home')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('start-focus')).hitTestable(), findsOneWidget);
    await tester.tap(find.byKey(const Key('start-focus')));
    await tester.pumpAndSettle();
    now += 17 * 60000;
    state.tick();
    await tester.pump();
    await screenshot(tester, key, 'personal-focus-fixture', [
      'assets/personal/room.webp',
      'assets/personal/desk-occlusion.webp',
      'assets/poses/model0_m3.webp',
      'assets/masks/model0_m3_outfit.webp'
    ]);
    expect(state.session, isNotNull);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      'actual private group room and weekly competition visual QA with synthetic test records',
      (tester) async {
    await size(tester);
    final fixture = {
      'id': 'fixture',
      'name': 'گروه نمونه',
      'inviteCode': 'CODE',
      'members': [
        {
          'id': 'a',
          'alias': 'شما',
          'avatar': {'model': 0, 'accessory': 1},
          'status': 'studying',
          'seat': 0,
          'totalSeconds': 43200,
          'sessionSeconds': 1200,
          'studyDays': 4,
          'weeklyCappedSeconds': 10800
        },
        {
          'id': 'b',
          'alias': 'آوا',
          'avatar': {'model': 1, 'outfit': 2},
          'status': 'studying',
          'seat': 1,
          'totalSeconds': 10800,
          'sessionSeconds': 120,
          'studyDays': 3,
          'weeklyCappedSeconds': 7200
        },
        {
          'id': 'c',
          'alias': 'نیلوفر',
          'avatar': {'model': 2},
          'status': 'break',
          'seat': 3,
          'totalSeconds': 3600,
          'sessionSeconds': 100,
          'studyDays': 2,
          'weeklyCappedSeconds': 3600
        },
        {
          'id': 'd',
          'alias': 'آریا',
          'avatar': {'model': 4},
          'status': 'studying',
          'seat': 4,
          'totalSeconds': 25200,
          'sessionSeconds': 40,
          'studyDays': 5,
          'weeklyCappedSeconds': 14400
        },
        {
          'id': 'e',
          'alias': 'سینا',
          'avatar': {'model': 5},
          'status': 'offline',
          'seat': 5,
          'totalSeconds': 43200,
          'sessionSeconds': 0,
          'studyDays': 0,
          'weeklyCappedSeconds': 0
        },
      ]
    };
    final user = {
      'id': 'a',
      'alias': 'شما',
      'avatar': {'model': 0, 'accessory': 1},
      'totalSeconds': 43200,
      'milestone': 12
    };
    final state = StudyController(MemoryStore(),
        observeLifecycle: false,
        automaticTick: false,
        apiFactory: (base, token) =>
            StudyApi(base, token: token, client: MockClient((request) async {
              Object result = switch (request.url.path) {
                '/v1/accounts' => {
                    'token': 'fixture-test-token',
                    'recoveryCode': 'fixture-secret',
                    'user': user
                  },
                '/v1/groups' => {
                    'groups': [fixture]
                  },
                '/v1/groups/fixture' => {'group': fixture},
                _ => {'user': user}
              };
              return http.Response(jsonEncode(result), 200,
                  headers: {'content-type': 'application/json; charset=utf-8'});
            })));
    await state.init();
    await state.completeWelcome();
    await state.setApiBase('https://study.invalid/');
    await state.saveProfile('شما', const Avatar(model: 0, accessory: 1));
    await state.createAccount();
    final catalog = await AvatarCatalog.load();
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
        key: key, child: StudyApp(state: state, catalog: catalog)));
    await tester.pumpAndSettle();
    await tester.tap(find.text('گروه‌ها'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('ورود به اتاق'), 200,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('ورود به اتاق'));
    await tester.pumpAndSettle();
    expect(find.text('گروه نمونه'), findsOneWidget);
    await screenshot(tester, key, 'group-room-fixture', [
      'assets/room.webp',
      'assets/room-table-occlusion.webp',
      'assets/room-chair-occlusion.webp',
      'assets/poses/model0_m12.webp',
      'assets/poses/model1_m3.webp',
      'assets/poses/model2_m1.webp',
      'assets/poses/model4_m7.webp',
      'assets/masks/model1_m3_outfit.webp',
      for (int i = 0; i < 6; i++) 'assets/avatars/model$i.webp'
    ]);
    await tester.scrollUntilVisible(find.text('رقابت هفتگی'), 250,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('رقابت هفتگی'));
    await tester.pumpAndSettle();
    await screenshot(tester, key, 'weekly-competition-fixture',
        [for (int i = 0; i < 6; i++) 'assets/avatars/model$i.webp']);
    expect(find.text('۱. آریا'), findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
}
