import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:study/design.dart';
import 'package:study/group_admin.dart';
import 'package:study/models.dart';
import 'package:study/room.dart';
import 'group_admin_test.dart' show app, fixture, mockState, size;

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
  Future<void> capture(WidgetTester t, GlobalKey boundary, String name,
      List<String> assets) async {
    await t.runAsync(() async {
      final ctx = boundary.currentContext!;
      await Future.wait(assets.map((a) => precacheImage(AssetImage(a), ctx)));
    });
    await t.pump(const Duration(milliseconds: 500));
    expect(t.takeException(), isNull);
    await t.runAsync(() async {
      final image = await (boundary.currentContext!.findRenderObject()
              as RenderRepaintBoundary)
          .toImage(pixelRatio: 2);
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      final d = Directory('test-output');
      await d.create(recursive: true);
      await File('${d.path}/$name.png')
          .writeAsBytes(bytes!.buffer.asUint8List());
      image.dispose();
    });
  }

  testWidgets(
      'render group create and advanced settings visual QA, synthetic fixture',
      (t) async {
    size(t, 390, 1);
    final calls = <(String, String, Map<String, dynamic>)>[];
    final state = await mockState(calls);
    final catalog = await AvatarCatalog.load();
    final key = GlobalKey();
    await t.pumpWidget(RepaintBoundary(
        key: key,
        child: app(GroupEditorScreen(state: state, catalog: catalog))));
    await t.pumpAndSettle();
    await t.enterText(find.byKey(const Key('group-name')), 'میز نمونه آزمایشی');
    await t.testTextInput.receiveAction(TextInputAction.done);
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('نور خودکار'), 180,
        scrollable: find.byType(Scrollable).first);
    await t.tap(find.text('نور خودکار'));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('غروب آرام'), 180,
        scrollable: find.byType(Scrollable).first);
    await t.tap(find.text('غروب آرام'));
    await t.pumpAndSettle();
    await capture(t, key, 'group-create-fixture', ['assets/room-dusk.webp']);
    await t.scrollUntilVisible(find.text('تنظیمات بیشتر'), 180,
        scrollable: find.byType(Scrollable).first);
    await t.tap(find.text('تنظیمات بیشتر'));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('روش ورود با کد دعوت'), 180,
        scrollable: find.byType(Scrollable).first);
    await t.pumpAndSettle();
    await capture(t, key, 'group-advanced-fixture', ['assets/room-dusk.webp']);
    await t.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets('render group manager and settings, synthetic fixture, 390 dark',
      (t) async {
    size(t, 390, 1);
    final calls = <(String, String, Map<String, dynamic>)>[];
    final state = await mockState(calls);
    final catalog = await AvatarCatalog.load();
    final key = GlobalKey();
    await t.pumpWidget(RepaintBoundary(
        key: key,
        child: app(
            GroupManageScreen(
                state: state,
                catalog: catalog,
                initial: StudyGroup.fromJson(fixture())),
            brightness: Brightness.dark)));
    await t.pumpAndSettle();
    await capture(t, key, 'group-manage-fixture',
        ['assets/avatars/model0.webp', 'assets/avatars/model2.webp']);
    await t.tap(find.text('تنظیمات گروه'));
    await t.pumpAndSettle();
    await capture(t, key, 'group-settings-fixture', ['assets/room.webp']);
    await t.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      'render authentic 2, 4 and 20 seat layouts with selected style and hall preview',
      (t) async {
    size(t, 390, 1);
    final catalog = await AvatarCatalog.load();
    final key = GlobalKey();
    for (final capacity in [2, 4, 20]) {
      final light = capacity == 4 ? 1 : 0;
      final group = StudyGroup.fromJson({
        'id': 'room$capacity',
        'name': 'نمونه آزمایشی $capacity نفره',
        'capacity': capacity,
        'lightingAuto': false,
        'theme': light,
        'roomStyle': 1,
        'tableStyle': 2,
        'chairStyle': 1,
        'members': [
          for (int i = 0; i < capacity; i++)
            {
              'id': 'u$i',
              'alias': 'عضو $i',
              'seat': i,
              'status': i % 4 == 3 ? 'offline' : 'studying',
              'avatar': {'model': i % 6}
            }
        ]
      });
      await t.pumpWidget(RepaintBoundary(
          key: key,
          child: app(Scaffold(
              body: SafeArea(
                  child: Column(children: [
            ScreenHeader(group.name),
            Expanded(
                child: PaddedList(children: [
              LiveRoom(
                  group: group,
                  userId: 'u${capacity - 1}',
                  catalog: catalog,
                  fresh: true,
                  reduceMotion: true),
            ]))
          ]))))));
      await t.pumpAndSettle();
      final chairs = groupLayoutSeats(capacity == 20 ? 2 : capacity);
      if (groupThemeAvailable(catalog, light, chairs)) {
        final paths = [
          for (final suffix in [
            '',
            '-table-occlusion',
            '-chair-occlusion',
            '-room-tint',
            '-table-tint',
            '-chair-tint',
            '-table-front-tint',
            '-chair-front-tint'
          ])
            groupRoomAsset(catalog, light, suffix, chairs),
          for (int i = 0; i < 6; i++) 'assets/poses/model${i}_study.webp'
        ].where(catalog.has).toList();
        await capture(t, key, 'group-${capacity}-seat-fixture', paths);
      }
      if (capacity == 20 && catalog.has(groupHallAsset(4))) {
        await t.tap(find.text('نمای کتابخانه'));
        await t.pumpAndSettle();
        await capture(t, key, 'group-20-hall-fixture', [groupHallAsset(4)]);
      }
      await t.pumpWidget(const SizedBox.shrink());
    }
  });
}
