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
import 'package:study/table_atlas.dart';
import 'group_admin_test.dart' show app, size;

const _dirs2 = ['diagonal-left', 'rear-diagonal-right'];
const _dirs4 = [
  'diagonal-left',
  'diagonal-right',
  'rear-diagonal-right',
  'rear-diagonal-left'
];
const _dirs6 = [
  'diagonal-left',
  null,
  'diagonal-right',
  'profile-right',
  'rear-center',
  'near-side-left'
];
String? directionFor(int count, int slot) => (count == 2
    ? _dirs2
    : count == 4
        ? _dirs4
        : _dirs6)[slot];

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    final font = FontLoader('Sahel');
    font.addFont(rootBundle.load('assets/fonts/Sahel.ttf'));
    font.addFont(rootBundle.load('assets/fonts/Sahel-Bold.ttf'));
    await font.load();
  });
  test(
      'seven exact independent directions, complete source cell bounds, true front',
      () {
    expect(roomAtlasDirection(TableAngle.diagonal, false), 'diagonal-left');
    expect(roomAtlasDirection(TableAngle.diagonal, true), 'diagonal-right');
    expect(roomAtlasDirection(TableAngle.profile, true), 'profile-right');
    expect(roomAtlasDirection(TableAngle.nearSide, false), 'near-side-left');
    expect(roomAtlasDirection(TableAngle.rearDiagonal, false),
        'rear-diagonal-left');
    expect(roomAtlasDirection(TableAngle.rearDiagonal, true),
        'rear-diagonal-right');
    expect(roomAtlasDirection(TableAngle.rear, false), 'rear-center');
    expect(roomAtlasDirection(TableAngle.front, false), isNull);
    for (final atlas in roomAtlases.values) {
      expect(atlas.frames.length, 6);
      for (final frame in atlas.frames) {
        expect(frame.sourceRect.left, greaterThanOrEqualTo(0));
        expect(frame.sourceRect.top, greaterThanOrEqualTo(0));
        expect(
            frame.sourceRect.right, lessThanOrEqualTo(atlas.sourceSize.width));
        expect(frame.sourceRect.bottom,
            lessThanOrEqualTo(atlas.sourceSize.height));
        expect(frame.pelvis.dx, inInclusiveRange(0, 1));
        expect(frame.pelvis.dy, inInclusiveRange(0, 1));
        expect(frame.feet.dy, greaterThan(frame.pelvis.dy));
      }
    }
    expect(
        roomAtlasReady,
        roomAtlases.length == 42 &&
            roomAtlases.values.every((a) => a.selectorApproved));
  });
  testWidgets(
      'true room all physical chairs, capacities 2/4/6/8/12/20, day/night, exact generated direction',
      (t) async {
    size(t, 390, 1);
    final catalog = await AvatarCatalog.load(), boundary = GlobalKey();
    Future<void> capture(String name) async {
      await t.runAsync(() async {
        final image = await (boundary.currentContext!.findRenderObject()
                as RenderRepaintBoundary)
            .toImage(pixelRatio: 1.5);
        final b = await image.toByteData(format: ui.ImageByteFormat.png);
        await Directory('test-output').create(recursive: true);
        await File('test-output/$name.png')
            .writeAsBytes(b!.buffer.asUint8List());
        image.dispose();
      });
    }

    for (final capacity in [2, 4, 6, 8, 12, 20]) {
      for (final light in [0, 2]) {
        final members = <Map<String, Object?>>[];
        int expectedFront = 0;
        for (int i = 0; i < capacity; i++) {
          final slots = (capacity - (i ~/ 6) * 6).clamp(0, 6);
          final physical = groupLayoutSeats(slots);
          final direction = directionFor(physical, i % 6);
          final avail = [
            for (int m = 0; m < 6; m++)
              if (direction == null || roomAtlases.containsKey('$m/$direction'))
                m
          ];
          expect(avail, isNotEmpty, reason: 'available art for $direction');
          final model = avail.contains(i % 6) ? i % 6 : avail[i % avail.length];
          members.add({
            'id': 'u$i',
            'alias': 'عضو $i',
            'seat': i,
            'status': i % 6 == 3 ? 'break' : 'studying',
            'avatar': {'model': model},
            'totalSeconds': [43200, 10800, 3600, 0, 25200, 0][i % 6]
          });
        }
        final group = StudyGroup.fromJson({
          'id': 'true-$capacity-$light',
          'name': 'میز مطالعه',
          'capacity': capacity,
          'theme': light,
          'lightingAuto': false,
          'members': members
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
                  reduceMotion: true))
        ]))));
        await t.pumpAndSettle();
        for (final table in groupTablePlans(group)) {
          if (table.index > 0) {
            await t.tap(find.text(
                'میز ${fa(table.index + 1)} · ${fa(table.present)} حاضر'));
            await t.pumpAndSettle();
          }
          final chairs = actualRoomLayout(catalog, table.physicalSeats);
          final expected = <RoomAtlasSpec>[];
          expectedFront = 0;
          for (final member in table.members) {
            final direction = directionFor(chairs, member.seat % 6);
            if (direction == null) {
              expectedFront++;
              continue;
            }
            expected.add(roomAtlases['${member.avatar.model}/$direction']!);
          }
          final paths = [
            for (final suffix in ['', '-table-occlusion', '-chair-occlusion'])
              groupRoomAsset(catalog, light, suffix, chairs),
            for (final spec in expected) spec.image,
            for (final m in table.members)
              catalog.base(m.avatar,
                  poseName(m.visualSeconds, onBreak: m.status == 'break')),
          ].where(catalog.has).toSet();
          await t.runAsync(() async {
            await Future.wait(paths.map((path) =>
                precacheImage(AssetImage(path), boundary.currentContext!)));
            await Future<void>.delayed(const Duration(milliseconds: 90));
          });
          await t.pump(const Duration(milliseconds: 400));
          expect(t.takeException(), isNull);
          expect(find.byType(AvatarVisual), findsNWidgets(expectedFront));
          final visuals = t
              .widgetList<RoomAtlasVisual>(find.byType(RoomAtlasVisual))
              .toList();
          expect(visuals.length, expected.length);
          for (final spec in expected)
            expect(visuals.any((v) => v.spec == spec), isTrue);
          await capture('true-room-$capacity-$light-${table.index}');
        }
        await t.pumpWidget(const SizedBox.shrink());
      }
    }
  });
  testWidgets(
      'all six poses at all actual primary table seat angles; no substitute angle',
      (t) async {
    size(t, 390, 1);
    final catalog = await AvatarCatalog.load(), boundary = GlobalKey();
    expect(roomAtlases.length, 42);
    for (final chairs in [2, 4, 6]) {
      for (int shift = 0; shift < 6; shift++) {
        final group = StudyGroup.fromJson({
          'id': 'pose-$chairs-$shift',
          'name': 'میز نمونه',
          'capacity': chairs,
          'theme': shift.isEven ? 0 : 2,
          'lightingAuto': false,
          'members': [
            for (int i = 0; i < chairs; i++)
              {
                'id': 'u$i',
                'alias': 'عضو $i',
                'seat': i,
                'avatar': {'model': (i + shift) % 6},
                'status': (i + shift) % 6 == 1 ? 'break' : 'studying',
                'totalSeconds': [
                  0,
                  0,
                  3600,
                  10800,
                  25200,
                  43200
                ][(i + shift) % 6]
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
                  reduceMotion: true))
        ]))));
        await t.pumpAndSettle();
        final expected = <RoomAtlasSpec, RoomAtlasFrame>{};
        for (final m in group.members) {
          final direction = directionFor(chairs, m.seat);
          if (direction == null) continue;
          final spec = roomAtlases['${m.avatar.model}/$direction']!;
          expected[spec] = spec
              .frame(poseName(m.visualSeconds, onBreak: m.status == 'break'));
        }
        await t.runAsync(() async {
          await Future.wait(expected.keys.map((spec) =>
              precacheImage(AssetImage(spec.image), boundary.currentContext!)));
          await Future<void>.delayed(const Duration(milliseconds: 110));
        });
        await t.pump(const Duration(milliseconds: 400));
        expect(t.takeException(), isNull);
        final actual = t
            .widgetList<RoomAtlasVisual>(find.byType(RoomAtlasVisual))
            .toList();
        expect(actual.length, expected.length);
        for (final entry in expected.entries) {
          expect(
              actual.any((v) => v.spec == entry.key && v.frame == entry.value),
              isTrue);
        }
        if (chairs == 6) {
          await t.runAsync(() async {
            final image = await (boundary.currentContext!.findRenderObject()
                    as RenderRepaintBoundary)
                .toImage(pixelRatio: 1.5);
            final b = await image.toByteData(format: ui.ImageByteFormat.png);
            await Directory('test-output').create(recursive: true);
            await File('test-output/true-room-pose-matrix-$shift.png')
                .writeAsBytes(b!.buffer.asUint8List());
            image.dispose();
          });
        }
        await t.pumpWidget(const SizedBox.shrink());
      }
    }
  });
}
