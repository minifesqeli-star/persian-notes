import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:study/design.dart';
import 'package:study/models.dart';
import 'package:study/table_atlas.dart';
import 'package:study/room.dart';
import 'package:study/group_admin.dart';
import 'package:flutter/services.dart';
import 'group_admin_test.dart' show app, size;

void main() {
  testWidgets(
      'actual default and customized material preview, approved production selectors',
      (t) async {
    t.view.physicalSize = const Size(390, 1440);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.resetPhysicalSize);
    addTearDown(t.view.resetDevicePixelRatio);
    final cases = <String, String>{
      '0/diagonal-right': 'm1',
      '1/diagonal-left': 'm12',
      '2/near-side-left': 'm7',
      '3/rear-diagonal-left': 'm3',
      '4/rear-center': 'study',
      '5/diagonal-right': 'm7',
    };
    final boundary = GlobalKey();
    Widget cell(RoomAtlasSpec spec, String pose, Avatar a) {
      final frame = spec.frame(pose);
      return SizedBox(
          width: 170,
          height: 190,
          child: Center(
              child: SizedBox(
                  width: 170,
                  height: 170 / frame.aspect,
                  child: RoomAtlasVisual(
                      spec: spec,
                      frame: frame,
                      avatar: a,
                      previewUnapprovedSelectors: true))));
    }

    await t.pumpWidget(MaterialApp(
        theme: studyTheme(Brightness.light),
        home: Scaffold(
            body: RepaintBoundary(
                key: boundary,
                child: ListView(children: [
                  for (final entry in cases.entries)
                    Row(
                        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                        children: [
                          cell(roomAtlases[entry.key]!, entry.value,
                              Avatar(model: int.parse(entry.key[0]))),
                          cell(
                              roomAtlases[entry.key]!,
                              entry.value,
                              Avatar(
                                  model: int.parse(entry.key[0]),
                                  hair: 3,
                                  skin: 4,
                                  outfit: 2))
                        ])
                ])))));
    await t.pumpAndSettle();
    await t.runAsync(() async {
      await Future.wait([
        for (final key in cases.keys) ...[
          roomAtlases[key]!.image,
          roomAtlases[key]!.selector
        ]
      ].map(
          (path) => precacheImage(AssetImage(path), boundary.currentContext!)));
      await Future<void>.delayed(const Duration(milliseconds: 300));
    });
    await t.pump(const Duration(milliseconds: 500));
    expect(t.takeException(), isNull);
    expect(find.byType(RoomAtlasVisual), findsNWidgets(12));
    expect(roomAtlasReady, isTrue);
    await t.runAsync(() async {
      final img = await (boundary.currentContext!.findRenderObject()
              as RenderRepaintBoundary)
          .toImage(pixelRatio: 1.5);
      final b = await img.toByteData(format: ui.ImageByteFormat.png);
      await Directory('test-output').create(recursive: true);
      await File('test-output/true-material-preview.png')
          .writeAsBytes(b!.buffer.asUint8List());
      img.dispose();
    });
  });
  testWidgets('actual shared-room candidate material preview day and night',
      (t) async {
    size(t, 390, 1);
    final font = FontLoader('Sahel');
    font.addFont(rootBundle.load('assets/fonts/Sahel.ttf'));
    font.addFont(rootBundle.load('assets/fonts/Sahel-Bold.ttf'));
    await font.load();
    final catalog = await AvatarCatalog.load(), boundary = GlobalKey();
    for (final light in [0, 2]) {
      final group = StudyGroup.fromJson({
        'id': 'custom-$light',
        'name': 'میز نمونه',
        'capacity': 6,
        'theme': light,
        'lightingAuto': false,
        'members': [
          for (int i = 0; i < 6; i++)
            {
              'id': 'u$i',
              'alias': 'عضو $i',
              'seat': i,
              'avatar': {'model': i, 'hair': 3, 'skin': 4, 'outfit': 2},
              'status': i == 3 ? 'break' : 'studying',
              'totalSeconds': [0, 10800, 3600, 0, 25200, 43200][i]
            }
        ]
      });
      await t.pumpWidget(app(Scaffold(
          body: ListView(children: [
        RepaintBoundary(
            key: boundary,
            child: LiveRoom(
                group: group,
                userId: 'u0',
                catalog: catalog,
                fresh: true,
                reduceMotion: true,
                previewUnapprovedSelectors: true))
      ]))));
      await t.pumpAndSettle();
      final visuals =
          t.widgetList<RoomAtlasVisual>(find.byType(RoomAtlasVisual)).toList();
      expect(visuals.length, 5);
      expect(visuals.every((v) => v.previewUnapprovedSelectors), isTrue);
      await t.runAsync(() async {
        await Future.wait([
          for (final suffix in ['', '-table-occlusion', '-chair-occlusion'])
            groupRoomAsset(catalog, light, suffix, 6),
          for (final v in visuals) ...[v.spec.image, v.spec.selector],
          'assets/poses/model1_m3.webp'
        ].map((path) =>
            precacheImage(AssetImage(path), boundary.currentContext!)));
        await Future<void>.delayed(const Duration(milliseconds: 200));
      });
      await t.pump(const Duration(milliseconds: 350));
      expect(t.takeException(), isNull);
      await t.runAsync(() async {
        final img = await (boundary.currentContext!.findRenderObject()
                as RenderRepaintBoundary)
            .toImage(pixelRatio: 1.5);
        final b = await img.toByteData(format: ui.ImageByteFormat.png);
        await Directory('test-output').create(recursive: true);
        await File('test-output/true-custom-room-$light.png')
            .writeAsBytes(b!.buffer.asUint8List());
        img.dispose();
      });
      await t.pumpWidget(const SizedBox.shrink());
    }
  });
}
