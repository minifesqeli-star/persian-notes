import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:study/campaigns.dart';
import 'package:study/main.dart';
import 'package:study/controller.dart';
import 'controller_test.dart' show MemoryStore;
import 'package:study/design.dart';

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
  const now = 1000000000;
  final fixture = {
    'id': 'demo',
    'placement': 'home',
    'title': 'نمونه بنر آموزشی',
    'detail': 'معرفی کتاب و منابع مطالعه',
    'url': 'https://education.example.org/books',
    'sponsored': true,
    'expiresAt': now + 600000
  };
  test(
      'public catalog never sends an identity; one placement, expiry, dismiss, fallback',
      () async {
    var clock = now, requests = 0;
    final catalog = CampaignCatalog(
        now: () => clock,
        client: MockClient((req) async {
          requests++;
          expect(req.headers['Authorization'], isNull);
          expect(req.url.query, isEmpty);
          expect(req.url.path, '/v1/campaigns');
          return http.Response.bytes(
              utf8.encode(jsonEncode({
                'campaigns': [
                  fixture,
                  {
                    ...fixture,
                    'id': 'other',
                    'url': 'https://example.org/?track=1'
                  }
                ]
              })),
              200);
        }));
    expect(catalog.forPlacement('home')!.id, 'sampa-note');
    await catalog.refresh();
    await catalog.refresh();
    expect(requests, 1);
    expect(catalog.forPlacement('home')!.id, 'demo');
    expect(catalog.forPlacement('stats')!.id, 'sampa-consulting');
    clock += 700000;
    expect(catalog.forPlacement('home')!.id, 'sampa-note');
    catalog.dismiss('home');
    expect(catalog.forPlacement('home'), isNull);
    expect(StudyCampaign.parse({...fixture, 'url': 'http://example.org'}, now),
        isNull);
    catalog.dispose();
  });
  testWidgets(
      'banner label, explicit external link, hide in study, close and accessibility',
      (tester) async {
    tester.view.physicalSize = const Size(320, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    Uri? opened;
    final catalog = CampaignCatalog(
        now: () => now,
        client: MockClient((_) async => http.Response.bytes(
            utf8.encode(jsonEncode({
              'campaigns': [fixture]
            })),
            200)),
        open: (u) async {
          opened = u;
          return true;
        });
    await tester.runAsync(catalog.refresh);
    final key = GlobalKey();
    Future<void> show(bool study, {double scale = 2}) async {
      await tester.pumpWidget(MaterialApp(
          theme: studyTheme(Brightness.light),
          home: Builder(
              builder: (ctx) => MediaQuery(
                  data: MediaQuery.of(ctx)
                      .copyWith(textScaler: TextScaler.linear(scale)),
                  child: Directionality(
                      textDirection: TextDirection.rtl,
                      child: Scaffold(
                          body: RepaintBoundary(
                              key: key,
                              child: PaddedList(children: [
                                CampaignSlot(
                                    catalog: catalog,
                                    placement: 'home',
                                    studying: study),
                              ]))))))));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }

    await show(false);
    expect(find.text('تبلیغات'), findsOneWidget);
    final close = tester.getSize(find.byTooltip('بستن بنر'));
    expect(close.width, greaterThanOrEqualTo(44));
    expect(close.height, greaterThanOrEqualTo(44));
    expect(opened, isNull);
    await tester.tap(find.byKey(const ValueKey('billboard-home')));
    await tester.pumpAndSettle();
    expect(opened, Uri.parse(fixture['url']! as String));
    await show(true);
    expect(find.byKey(const ValueKey('campaign-home')), findsNothing);
    await show(false, scale: 1);
    await tester.runAsync(() async {
      final boundary =
          key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
      final image = await boundary.toImage(pixelRatio: 2);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      Directory('test-output').createSync(recursive: true);
      File('test-output/campaign-direct.png')
          .writeAsBytesSync(bytes!.buffer.asUint8List());
      image.dispose();
    });
    await tester.tap(find.byTooltip('بستن بنر'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('campaign-home')), findsNothing);
    catalog.dispose();
  });
  test(
      'popup cooldown persists across launches, and never qualifies before two sessions',
      () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    int clock = now;
    CampaignCatalog make() => CampaignCatalog(
        preferences: prefs,
        now: () => clock,
        client: MockClient((_) async => http.Response.bytes(
            utf8.encode(jsonEncode({
              'campaigns': [
                {
                  ...fixture,
                  'id': 'popup-demo',
                  'placement': 'popup',
                  'expiresAt': now + 10 * CampaignCatalog.popupCooldownMs
                }
              ]
            })),
            200)));
    final first = make();
    await first.refresh();
    expect(first.popupAvailable(1), isNull);
    expect(await first.claimPopup(2), isNotNull);
    expect(await first.claimPopup(8), isNull);
    first.dispose();
    final second = make();
    await second.refresh();
    expect(second.popupAvailable(9), isNull);
    clock += CampaignCatalog.popupCooldownMs - 1;
    expect(second.popupAvailable(9), isNull);
    clock++;
    expect(second.popupAvailable(9), isNotNull);
    expect(await second.claimPopup(9), isNotNull);
    second.dispose();
  });
  testWidgets(
      'actual shell: campaign slots, one popup at natural break, no ads during study',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    int clock = DateTime(2026, 12, 31, 12).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => clock, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.completeWelcome();
    await state.setTheme('light');
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final campaigns = CampaignCatalog(
        preferences: prefs,
        now: () => now,
        client: MockClient((_) async => http.Response.bytes(
            utf8.encode(jsonEncode({
              'campaigns': [
                fixture,
                {
                  ...fixture,
                  'id': 'completion-demo',
                  'placement': 'completion'
                },
                {...fixture, 'id': 'popup-demo', 'placement': 'popup'}
              ]
            })),
            200)));
    await tester.runAsync(campaigns.refresh);
    final avatar = await AvatarCatalog.load(), key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
        key: key,
        child: StudyApp(state: state, catalog: avatar, campaigns: campaigns)));
    await tester.pumpAndSettle();
    Future<void> capture(String name) async {
      await tester.runAsync(() async {
        final c = key.currentContext!;
        await Future.wait([
          ...studyIconNames.values.toSet(),
          'Book',
          'Link',
          'UsersGroupRounded',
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
        Directory('test-output').createSync(recursive: true);
        File('test-output/$name.png')
            .writeAsBytesSync(data!.buffer.asUint8List());
        img.dispose();
      });
    }

    double fraction(Finder finder) {
      if (finder.evaluate().isEmpty) return 0;
      final r = tester.getRect(finder);
      final v = tester.getRect(find.byType(Scrollable).first);
      final inter = r.intersect(v);
      return inter.width <= 0 || inter.height <= 0
          ? 0
          : (inter.width * inter.height) / (r.width * r.height);
    }

    final homeFraction = fraction(find.byKey(const ValueKey('billboard-home')));
    print('QA_INITIAL_HOME_FRACTION=${homeFraction.toStringAsFixed(3)}');
    expect(tester.getRect(find.byKey(const Key('start-home'))).bottom,
        lessThan(tester.getRect(find.byType(Scrollable).first).bottom));
    await capture('campaign-home-initial');
    await tester.scrollUntilVisible(
        find.byKey(const ValueKey('campaign-home')), 180,
        scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    expect(find.text('تبلیغات'), findsOneWidget);
    await capture('campaign-home');
    await tester.tap(find.text('آمار').last);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
        find.byKey(const ValueKey('campaign-stats')), 180,
        scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    expect(find.text('از خانواده سمپا'), findsOneWidget);
    await capture('campaign-stats');
    await tester.tap(find.text('بیشتر').last);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('خانواده سمپا'), 180,
        scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('خانواده سمپا'));
    await tester.pumpAndSettle();
    expect(find.text('سمپا نوت'), findsOneWidget);
    expect(find.text('سمپا مشاوره'), findsOneWidget);
    await capture('campaign-family');
    await tester.tap(find.byTooltip('بازگشت'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('خانه').last);
    await tester.pumpAndSettle();
    await state.startSession(subject: 'زیست‌شناسی', targetSeconds: 1500);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('campaign-home')), findsNothing);
    await tester.tap(find.text('آمار').last);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('campaign-stats')), findsNothing);
    clock += 24 * 60000;
    state.tick();
    await state.finishSession();
    await tester.tap(find.text('تمرکز').last);
    await tester.pumpAndSettle();
    final completion = find.byKey(const ValueKey('billboard-completion'));
    final done = find.text('بازگشت به خانه');
    expect(done, findsOneWidget);
    final completionFraction = fraction(completion);
    print(
        'QA_INITIAL_COMPLETION_FRACTION=${completionFraction.toStringAsFixed(3)}');
    expect(completionFraction, greaterThanOrEqualTo(.5));
    final adRect = tester.getRect(completion), doneRect = tester.getRect(done);
    expect(doneRect.top - adRect.bottom, greaterThanOrEqualTo(24));
    await capture('campaign-completion');
    await tester.tap(done);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('start-home')), findsOneWidget);
    expect(find.byKey(const ValueKey('campaign-popup')), findsNothing);
    Future<void> completeAnother() async {
      await state.startSession(subject: 'زیست‌شناسی', targetSeconds: 1500);
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('campaign-popup')), findsNothing);
      clock += 24 * 60000;
      state.tick();
      await state.finishSession();
      await tester.tap(find.text('تمرکز').last);
      await tester.pumpAndSettle();
    }

    await completeAnother();
    // Completion remains banner-free when its next transition qualifies for a popup.
    expect(find.byKey(const ValueKey('campaign-completion')), findsNothing);
    expect(find.byKey(const ValueKey('campaign-popup')), findsNothing);
    await tester.tap(done);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('campaign-popup')), findsOneWidget);
    expect(find.byKey(const ValueKey('campaign-home')), findsNothing);
    expect(tester.getSize(find.byTooltip('بستن تبلیغ')).width,
        greaterThanOrEqualTo(44));
    final popup = tester.getSize(find.byKey(const ValueKey('campaign-popup')));
    expect(popup.height, greaterThan(280));
    expect(popup.width, greaterThanOrEqualTo(340));
    final posterRect =
        tester.getRect(find.byKey(const ValueKey('billboard-popup')));
    print('QA_POPUP_POSTER_CENTER=${posterRect.center.dy}');
    await capture('campaign-popup');
    expect(posterRect.center.dy, lessThan(425));
    tester.view.physicalSize = const Size(320, 640);
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(tester.getRect(find.byTooltip('بستن تبلیغ')).top,
        greaterThanOrEqualTo(0));
    expect(tester.getRect(find.byTooltip('بستن تبلیغ')).bottom, lessThan(640));
    tester.view.physicalSize = const Size(390, 844);
    tester.platformDispatcher.clearTextScaleFactorTestValue();
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('بستن تبلیغ'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('campaign-popup')), findsNothing);
    expect(find.byKey(const ValueKey('campaign-home')), findsNothing);
    await completeAnother();
    expect(find.byKey(const ValueKey('campaign-completion')), findsOneWidget);
    await tester.tap(done);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('campaign-popup')), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
    campaigns.dispose();
    state.dispose();
  });
}
