import 'dart:async';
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
import 'package:study/welcome.dart';
import 'package:study/table_atlas.dart';
import 'controller_test.dart' show MemoryStore;

class _LockedStore extends MemoryStore {
  @override
  Future<void> writeToken(String value) async =>
      throw StateError('unavailable');
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late AvatarCatalog catalog;
  setUpAll(() async {
    catalog = await AvatarCatalog.load();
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

  final boundary = GlobalKey();
  Future<StudyController> launch(WidgetTester t,
      {MemoryStore? store,
      bool reduce = true,
      MockClientHandler? handler,
      Size size = const Size(390, 844)}) async {
    t.view.devicePixelRatio = 1;
    t.view.physicalSize = size;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    final state = StudyController(store ?? MemoryStore(),
        observeLifecycle: false,
        automaticTick: false,
        apiFactory: (base, token) => StudyApi(base,
            token: token,
            client: MockClient(handler ??
                (_) async => throw StateError('unexpected network request'))));
    await state.init();
    state.reduceMotion = reduce;
    addTearDown(state.dispose);
    await t.pumpWidget(RepaintBoundary(
        key: boundary, child: StudyApp(state: state, catalog: catalog)));
    await t.pump();
    return state;
  }

  Future<void> frame(WidgetTester t, String label) async {
    expect(t.takeException(), isNull);
    if (!const bool.fromEnvironment('STUDY_ENTRY_CAPTURES')) return;
    await t.runAsync(() async {
      final context = boundary.currentContext!;
      await Future.wait({
        ...catalog.assets.where((a) =>
            a.startsWith('assets/avatars/') ||
            a.startsWith('assets/personal/') && a.endsWith('.webp') ||
            a.startsWith('assets/solar/') && a.endsWith('.png')),
        for (int i = 0; i < 6; i++) 'assets/poses/model${i}_study.webp',
        'assets/poses/model3_m12.webp',
        'assets/poses/model1_break.webp',
        for (final suffix in ['', '-chair-occlusion', '-table-occlusion'])
          'assets/room-dusk$suffix.webp',
        for (final item
            in t.widgetList<RoomAtlasVisual>(find.byType(RoomAtlasVisual))) ...[
          item.spec.image,
          item.spec.selector
        ]
      }.map((name) => precacheImage(AssetImage(name), context)));
      await Future<void>.delayed(const Duration(milliseconds: 150));
    });
    await t.pump(const Duration(milliseconds: 360));
    await t.pump();
    await t.runAsync(() async {
      final target =
          boundary.currentContext!.findRenderObject() as RenderRepaintBoundary;
      final image = await target.toImage(pixelRatio: 2);
      final png = await image.toByteData(format: ui.ImageByteFormat.png);
      await Directory('test-output').create(recursive: true);
      await File('test-output/entry-$label.png')
          .writeAsBytes(png!.buffer.asUint8List());
      image.dispose();
    });
  }

  testWidgets(
      'intro cycles through the original three scenes; both forms open and return',
      (t) async {
    final state = await launch(t, reduce: false);
    for (final title in [
      'وقت تمرکزه',
      'دور یک میز',
      'از اولین ساعت تا نشان طلا'
    ]) {
      expect(find.text(title), findsOneWidget);
      await t.pump(const Duration(seconds: 2));
      await frame(t, title.split(' ').first);
      await t.pump(const Duration(seconds: 7));
      await t.pump(const Duration(milliseconds: 650));
      await t.pump(const Duration(milliseconds: 300));
    }
    expect(find.text('وقت تمرکزه'), findsOneWidget);
    await t.tap(find.byKey(const Key('intro-signup')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('choose-2')));
    await t.pumpAndSettle();
    await frame(t, 'signup');
    t.view.physicalSize = const Size(320, 640);
    await t.pumpAndSettle();
    await frame(t, 'narrow');
    t.view.physicalSize = const Size(390, 844);
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('switch-access')));
    await t.pumpAndSettle();
    await frame(t, 'login');
    await state.setTheme('dark');
    t.view.physicalSize = const Size(1080, 768);
    await t.pumpAndSettle();
    await frame(t, 'wide');
    await t.tap(find.byTooltip('بازگشت'));
    await t.pump();
    await t.pump(const Duration(seconds: 1));
    expect(find.byType(StudyWelcome), findsOneWidget);
    await frame(t, 'tablet');
    await t.pumpWidget(const SizedBox.shrink());
  });
  Future<void> tap(WidgetTester t, String key) async {
    await t.tap(find.byKey(Key(key)));
    await t.pumpAndSettle();
  }

  final secret = 'aB7-_' + 's' * 38;
  http.Response ok() => http.Response.bytes(
      utf8.encode(jsonEncode({
        'user': {
          'id': 'user-a',
          'alias': 'سها',
          'avatar': {'model': 4}
        },
        'token': 'only-in-secure-storage',
        'recoveryCode': secret
      })),
      200);

  testWidgets(
      'reduced motion, swipe and local guest persist without an account',
      (t) async {
    final store = MemoryStore();
    final state = await launch(t, store: store);
    await t.pump(const Duration(seconds: 35));
    expect(find.text('وقت تمرکزه'), findsOneWidget);
    await t.drag(find.byKey(const Key('welcome-pages')), const Offset(310, 0));
    await t.pumpAndSettle();
    expect(find.text('دور یک میز'), findsOneWidget);
    await tap(t, 'intro-guest');
    expect(find.byType(StudyShell), findsOneWidget);
    expect(state.hasAccount, isFalse);
    expect(store.token, isNull);
    final restored =
        StudyController(store, automaticTick: false, observeLifecycle: false);
    await restored.init();
    expect(restored.welcomed, isTrue);
    restored.dispose();
    await t.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
      'a prior local install continues directly; groups and settings share access',
      (t) async {
    await launch(t,
        store: MemoryStore()..value = '{"theme":"light","alias":"سها"}');
    expect(find.byType(StudyShell), findsOneWidget);
    await t.tap(find.text('گروه‌ها').last);
    await t.pumpAndSettle();
    await t.tap(find.text('ساخت یا بازیابی حساب آنلاین'));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('nickname')), findsOneWidget);
    await t.tap(find.byTooltip('بازگشت'));
    await t.pumpAndSettle();
    await t.tap(find.text('بیشتر'));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('معرفی برنامه'), 190,
        scrollable: find.byType(Scrollable).first);
    await t.pumpAndSettle();
    await t.tap(find.text('معرفی برنامه'));
    await t.pumpAndSettle();
    expect(find.byType(StudyWelcome), findsOneWidget);
    expect(find.byKey(const Key('intro-guest')), findsNothing);
    await t.tap(find.text('بازگشت به برنامه'));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('حساب آنلاین'), -190,
        scrollable: find.byType(Scrollable).first);
    await t.pumpAndSettle();
    await t.tap(find.text('حساب آنلاین'));
    await t.pumpAndSettle();
    await tap(t, 'switch-access');
    expect(find.byKey(const Key('access-code')), findsOneWidget);
    await t.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
      'sign-up uses selected original avatar and saves the code only on explicit copy',
      (t) async {
    final store = MemoryStore();
    String? copied;
    final messenger = t.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(SystemChannels.platform, (call) async {
      if (call.method == 'Clipboard.setData') copied = call.arguments['text'];
      return null;
    });
    addTearDown(() =>
        messenger.setMockMethodCallHandler(SystemChannels.platform, null));
    final pending = Completer<http.Response>();
    final sent = <http.Request>[];
    final state = await launch(t, store: store, handler: (request) {
      sent.add(request);
      return pending.future;
    });
    await tap(t, 'intro-signup');
    await tap(t, 'access-submit');
    expect(sent, isEmpty);
    await tap(t, 'choose-4');
    await t.enterText(find.byKey(const Key('nickname')), ' سها ');
    await t.tap(find.byKey(const Key('access-submit')));
    await t.pump();
    await t.tap(find.byKey(const Key('access-submit')));
    await t.pump();
    expect(sent.single.url.path, '/v1/accounts');
    expect(sent.single.headers.containsKey('Authorization'), isFalse);
    final body = jsonDecode(sent.single.body);
    expect(body['alias'], 'سها');
    expect(body['avatar']['model'], 4);
    pending.complete(ok());
    await t.pumpAndSettle();
    expect(find.text('کد بازیابی حساب'), findsOneWidget);
    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    expect(find.text('کد بازیابی حساب'), findsOneWidget);
    expect(store.value, isNot(contains(secret)));
    expect(store.value, isNot(contains('only-in-secure-storage')));
    expect(store.token, 'only-in-secure-storage');
    expect(copied, isNull);
    await t.tap(find.text('کپی'));
    await t.pumpAndSettle();
    expect(copied, secret);
    await t.tap(find.text('ذخیره کردم'));
    await t.pumpAndSettle();
    expect(state.cloudReady, isTrue);
    expect(state.avatar.model, 4);
    expect(find.byType(StudyShell), findsOneWidget);
    await t.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
      'code is hidden, validated and retryable; login never echoes the same code',
      (t) async {
    final sent = <http.Request>[];
    final state = await launch(t, handler: (request) async {
      sent.add(request);
      return sent.length == 1 ? http.Response('{}', 401) : ok();
    });
    await tap(t, 'intro-login');
    final field = find.byKey(const Key('access-code'));
    expect(t.widget<TextField>(field).obscureText, isTrue);
    await t.enterText(field, 'short');
    await tap(t, 'access-submit');
    expect(sent, isEmpty);
    await t.enterText(field, 'z' * 43);
    await tap(t, 'access-submit');
    expect(state.hasAccount, isFalse);
    expect(find.text('کد بازیابی درست نیست.'), findsOneWidget);
    await t.enterText(field, '  $secret  ');
    await tap(t, 'access-submit');
    expect(sent.last.url.path, '/v1/accounts/recover');
    expect(jsonDecode(sent.last.body), {'recoveryCode': secret});
    expect(find.text('کد بازیابی حساب'), findsNothing);
    expect(find.byType(StudyShell), findsOneWidget);
    expect(state.alias, 'سها');
    expect(state.welcomed, isTrue);
    await t.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
      'small phone with large fonts, keyboard, dark landscape and tablet',
      (t) async {
    t.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    final state = await launch(t, size: const Size(320, 640));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('intro-signup')));
    await tap(t, 'intro-signup');
    await t.tap(find.byType(TextField));
    t.view.viewInsets = const FakeViewPadding(bottom: 270);
    addTearDown(t.view.resetViewInsets);
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await t.ensureVisible(find.byKey(const Key('access-submit')));
    await t.pumpAndSettle();
    expect(
        find.byKey(const Key('access-submit')).hitTestable(), findsOneWidget);
    await state.setTheme('dark');
    t.view.resetViewInsets();
    for (final size in [
      const Size(740, 360),
      const Size(1024, 768),
      const Size(768, 1024)
    ]) {
      t.view.physicalSize = size;
      await t.pumpAndSettle();
      expect(t.takeException(), isNull);
    }
    await t.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
      'registration still gives the user the code if secure storage fails',
      (t) async {
    final state =
        await launch(t, store: _LockedStore(), handler: (_) async => ok());
    await tap(t, 'intro-signup');
    await t.enterText(find.byKey(const Key('nickname')), 'سها');
    await tap(t, 'access-submit');
    expect(find.text('کد بازیابی حساب'), findsOneWidget);
    await t.tap(find.text('ذخیره کردم'));
    await t.pumpAndSettle();
    expect(state.hasAccount, isFalse);
    expect(find.byKey(const Key('access-code')), findsOneWidget);
    await t.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
      'failed request does not replace the guest profile or credentials',
      (t) async {
    final store = MemoryStore();
    final state = await launch(t,
        store: store, handler: (_) async => http.Response('{}', 503));
    await tap(t, 'intro-signup');
    await tap(t, 'choose-3');
    await t.enterText(find.byKey(const Key('nickname')), 'سها');
    await tap(t, 'access-submit');
    expect(state.welcomed, isFalse);
    expect(state.alias, 'مهمان');
    expect(state.avatar.model, 0);
    expect(store.token, isNull);
    await t.tap(find.byTooltip('بازگشت'));
    await t.pumpAndSettle();
    await tap(t, 'intro-guest');
    expect(find.byType(StudyShell), findsOneWidget);
    await t.pumpWidget(const SizedBox.shrink());
  });
}
