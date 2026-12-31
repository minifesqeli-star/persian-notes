import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:study/api.dart';
import 'package:study/controller.dart';
import 'package:study/design.dart';
import 'package:study/group_admin.dart';
import 'package:study/models.dart';
import 'package:study/room.dart';
import 'package:study/table_atlas.dart';
import 'controller_test.dart' show MemoryStore;

Map<String, dynamic> user(String id, String alias) => {
      'id': id,
      'alias': alias,
      'avatar': {'model': 0},
      'totalSeconds': 0,
      'milestone': 0
    };
Map<String, dynamic> fixture(
        {String role = 'owner', bool competition = true}) =>
    {
      'id': 'group-a',
      'name': 'میز نمونه',
      'requesterRole': role,
      'inviteCode': role == 'member' ? null : 'TEST-KEY',
      'description': 'تمرکز مشترک',
      'theme': 0,
      'icon': 1,
      'color': 2,
      'capacity': 6,
      'joinPolicy': 'approval',
      'memberInvites': false,
      'competitionEnabled': competition,
      'dailyGoalMinutes': 180,
      'members': [
        {
          ...user('owner1', 'آریا'),
          'role': role == 'owner' ? 'owner' : role,
          'seat': 0,
          'status': 'offline'
        },
        {
          ...user('friend1', 'سارا'),
          'role': role == 'owner' ? 'member' : 'owner',
          'seat': 1,
          'status': 'offline'
        },
        {
          ...user('manager1', 'مدیر دیگر'),
          'role': 'admin',
          'seat': 2,
          'status': 'offline'
        },
      ],
      if (role != 'member')
        'pendingRequests': [
          {
            'id': 'joiner',
            'userId': 'joiner',
            'alias': 'هانا',
            'avatar': {'model': 2}
          }
        ],
    };
Future<StudyController> mockState(
    List<(String, String, Map<String, dynamic>)> calls,
    {String role = 'owner',
    bool competition = true}) async {
  final account = user('owner1', 'آریا');
  final state = StudyController(MemoryStore(),
      observeLifecycle: false,
      automaticTick: false,
      apiFactory: (base, token) =>
          StudyApi(base, token: token, client: MockClient((req) async {
            final body = req.body.isEmpty
                ? <String, dynamic>{}
                : mapOf(jsonDecode(req.body));
            calls.add((req.method, req.url.path, body));
            Object out = {};
            if (req.url.path == '/v1/accounts')
              out = {
                'token': 'apitoken',
                'user': account,
                'recoveryCode': 'safe-code'
              };
            else if (req.url.path == '/v1/me')
              out = {'user': account};
            else if (req.url.path == '/v1/groups' && req.method == 'POST')
              out = {
                'group': {...fixture(), ...body}
              };
            else if (req.url.path == '/v1/groups')
              out = {
                'groups': [fixture(role: role, competition: competition)]
              };
            else if (req.url.path.contains('/v1/groups/'))
              out = {'group': fixture(role: role, competition: competition)};
            return http.Response(jsonEncode(out), 200,
                headers: {'content-type': 'application/json; charset=utf-8'});
          })));
  await state.init();
  await state.setApiBase('https://study.example/');
  await state.saveProfile('آریا', const Avatar());
  await state.createAccount();
  return state;
}

Widget app(Widget child, {Brightness brightness = Brightness.light}) =>
    MaterialApp(
      debugShowCheckedModeBanner: false,
      locale: const Locale('fa'),
      supportedLocales: const [Locale('fa')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      theme: studyTheme(brightness),
      home: child,
    );
void size(WidgetTester t, double width, double scale) {
  t.view.physicalSize = Size(width, 800);
  t.view.devicePixelRatio = 1;
  t.platformDispatcher.textScaleFactorTestValue = scale;
  addTearDown(t.view.resetPhysicalSize);
  addTearDown(t.view.resetDevicePixelRatio);
  addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
}

Future<void> reveal(WidgetTester t, Finder finder) async {
  await t.scrollUntilVisible(finder, 150,
      scrollable: find.byType(Scrollable).first, maxScrolls: 50);
  await t.pumpAndSettle();
  expect(t.takeException(), isNull);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  testWidgets(
      'group create quick and advanced, RTL at 320px 200 percent, real settings payload',
      (t) async {
    size(t, 320, 2);
    final calls = <(String, String, Map<String, dynamic>)>[];
    final state = await mockState(calls);
    final catalog = await AvatarCatalog.load();
    await t.pumpWidget(app(Builder(
        builder: (ctx) => Scaffold(
            body: TextButton(
                onPressed: () => Navigator.push<StudyGroup>(
                    ctx,
                    MaterialPageRoute(
                        builder: (_) =>
                            GroupEditorScreen(state: state, catalog: catalog))),
                child: const Text('ایجاد'))))));
    await t.pumpAndSettle();
    await t.tap(find.text('ایجاد'));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await t.enterText(find.byKey(const Key('group-name')), 'گروه آزمون');
    await t.testTextInput.receiveAction(TextInputAction.done);
    await t.pumpAndSettle();
    await reveal(t, find.byKey(const Key('group-capacity')));
    await t.enterText(find.byKey(const Key('group-capacity')), '۲۰');
    await t.testTextInput.receiveAction(TextInputAction.done);
    await t.pumpAndSettle();
    await reveal(t, find.text('نور خودکار'));
    await t.tap(find.text('نور خودکار'));
    await t.pumpAndSettle();
    await reveal(t, find.text('شب آرام'));
    await t.tap(find.text('شب آرام'));
    await t.pumpAndSettle();
    await reveal(t, find.text('تنظیمات بیشتر'));
    await t.tap(find.text('تنظیمات بیشتر'));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await reveal(t, find.text('سبز جنگلی'));
    await t.tap(find.text('سبز جنگلی'));
    await t.pumpAndSettle();
    await reveal(t, find.text('گردویی'));
    await t.tap(find.text('گردویی'));
    await t.pumpAndSettle();
    await reveal(t, find.text('آبی شب'));
    await t.tap(find.text('آبی شب'));
    await t.pumpAndSettle();
    await reveal(t, find.byKey(const Key('group-description')));
    await t.enterText(
        find.byKey(const Key('group-description')), 'تمرین مشترک');
    await t.testTextInput.receiveAction(TextInputAction.done);
    await t.pumpAndSettle();
    await reveal(t, find.text('ستاره'));
    await t.tap(find.text('ستاره'));
    await t.pumpAndSettle();
    await reveal(t, find.text('یاسی'));
    await t.tap(find.text('یاسی'));
    await t.pumpAndSettle();
    await reveal(t, find.text('تأیید مدیر'));
    await t.tap(find.text('تأیید مدیر'));
    await t.pumpAndSettle();
    await reveal(t, find.text('دعوت توسط اعضا'));
    await t.tap(find.text('دعوت توسط اعضا'));
    await t.pumpAndSettle();
    await reveal(t, find.byKey(const Key('group-goal')));
    await t.enterText(find.byKey(const Key('group-goal')), '۲۴۰');
    await t.testTextInput.receiveAction(TextInputAction.done);
    await t.pumpAndSettle();
    await reveal(t, find.text('رقابت هفتگی'));
    await t.tap(find.text('رقابت هفتگی'));
    await t.pumpAndSettle();
    await reveal(t, find.byKey(const Key('save-group')));
    await t.tap(find.byKey(const Key('save-group')));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    final payload =
        calls.singleWhere((c) => c.$1 == 'POST' && c.$2 == '/v1/groups').$3;
    expect(payload['name'], 'گروه آزمون');
    expect(payload['description'], 'تمرین مشترک');
    expect(payload['icon'], 1);
    expect(payload['color'], 2);
    expect(payload['joinPolicy'], 'approval');
    expect(payload['capacity'], 20);
    expect(payload['lightingAuto'], false);
    expect(payload['theme'], 2);
    expect(payload['roomStyle'], 2);
    expect(payload['tableStyle'], 1);
    expect(payload['chairStyle'], 2);
    expect(payload['memberInvites'], false);
    expect(payload['dailyGoalMinutes'], 240);
    expect(payload['competitionEnabled'], false);
    await t.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      'owner access management 320px at 200 percent, destructive confirmations and approval',
      (t) async {
    size(t, 320, 2);
    final calls = <(String, String, Map<String, dynamic>)>[];
    final state = await mockState(calls);
    final catalog = await AvatarCatalog.load();
    await t.pumpWidget(app(GroupManageScreen(
        state: state,
        catalog: catalog,
        initial: StudyGroup.fromJson(fixture()))));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    await reveal(t, find.text('پذیرش'));
    await t.tap(find.text('پذیرش'));
    await t.pumpAndSettle();
    expect(calls.any((c) => c.$2.endsWith('/requests/joiner/approve')), isTrue);
    await reveal(t, find.byTooltip('دسترسی سارا'));
    await t.tap(find.byTooltip('دسترسی سارا'));
    await t.pumpAndSettle();
    expect(find.text('انتقال مالکیت'), findsOneWidget);
    expect(find.text('اعطای نقش مدیر'), findsOneWidget);
    await t.tap(find.text('اعطای نقش مدیر'));
    await t.pumpAndSettle();
    expect(calls.any((c) => c.$2.endsWith('/members/friend1/role')), isFalse);
    await t.tap(find.widgetWithText(FilledButton, 'اعطای نقش مدیر'));
    await t.pumpAndSettle();
    expect(
        calls
            .singleWhere((c) => c.$2.endsWith('/members/friend1/role'))
            .$3['role'],
        'admin');
    expect(t.takeException(), isNull);
    await t.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  testWidgets(
      'member has no manager UI and disabled competition hidden in actual room',
      (t) async {
    size(t, 390, 1);
    final calls = <(String, String, Map<String, dynamic>)>[];
    final state = await mockState(calls, role: 'member', competition: false);
    final catalog = await AvatarCatalog.load();
    final group =
        StudyGroup.fromJson(fixture(role: 'member', competition: false));
    expect(group.canManage, isFalse);
    expect(group.canInvite, isFalse);
    expect(weeklyRanking(group), isEmpty);
    await t.pumpWidget(app(
        GroupRoomScreen(
            state: state,
            catalog: catalog,
            initial: group,
            studyInGroup: (_) {}),
        brightness: Brightness.dark));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    expect(find.byTooltip('مدیریت گروه'), findsNothing);
    expect(find.text('دعوت'), findsNothing);
    await t.drag(find.byType(Scrollable).first, const Offset(0, -800));
    await t.pumpAndSettle();
    expect(find.text('رقابت هفتگی'), findsNothing);
    expect(t.takeException(), isNull);
    await t.pumpWidget(const SizedBox.shrink());
    state.dispose();
  });
  test('stable multi-table plan for all capacities plus real-hour lighting',
      () {
    for (int capacity = 2; capacity <= 20; capacity++) {
      final group = StudyGroup(
          id: 'g',
          name: 'گروه',
          inviteCode: '',
          members: const [],
          preferences: GroupPreferences(capacity: capacity));
      final tables = groupTablePlans(group);
      expect(tables.length, (capacity + 5) ~/ 6);
      expect(tables.last.configuredSlots, ((capacity - 1) % 6) + 1);
      expect(tables.last.physicalSeats,
          groupLayoutSeats(tables.last.configuredSlots));
      expect(tables.fold<int>(0, (n, t) => n + t.configuredSlots), capacity);
      if (tables.last.physicalSeats > tables.last.configuredSlots)
        expect(tables.last.slotAllowed(tables.last.physicalSeats - 1), isFalse);
    }
    const prefs = GroupPreferences(lightingAuto: true);
    expect(effectiveGroupLighting(prefs, DateTime(2026, 1, 1, 12)), 0);
    expect(effectiveGroupLighting(prefs, DateTime(2026, 1, 1, 18)), 1);
    expect(effectiveGroupLighting(prefs, DateTime(2026, 1, 1, 2)), 2);
    expect(
        effectiveGroupLighting(prefs.copyWith(lightingAuto: false, theme: 1),
            DateTime(2026, 1, 1, 2)),
        1);
    final high = StudyGroup.fromJson({
      'id': 'g',
      'name': 'گروه',
      'capacity': 3,
      'members': [
        {'id': 'high', 'alias': 'الف', 'seat': 19}
      ]
    });
    expect(groupTablePlans(high).map((t) => t.index), [0, 3]);
    expect(groupTablePlans(high).last.slotAllowed(1), isTrue);
  });
  testWidgets(
      'twenty-seat room selects own table and renders actual occupied members at 320px 200 percent',
      (t) async {
    size(t, 320, 2);
    final catalog = await AvatarCatalog.load();
    final group = StudyGroup.fromJson({
      'id': 'large',
      'name': 'کتابخانه',
      'capacity': 20,
      'lightingAuto': false,
      'theme': 0,
      'members': [
        for (int i = 0; i < 20; i++)
          {
            'id': 'u$i',
            'alias': 'عضو $i',
            'seat': i,
            'status': 'studying',
            'avatar': {'model': i % 6}
          }
      ]
    });
    await t.pumpWidget(app(Scaffold(
        body: SingleChildScrollView(
            child: LiveRoom(
                group: group,
                userId: 'u19',
                catalog: catalog,
                fresh: true,
                reduceMotion: true)))));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    expect(find.byType(RoomAtlasVisual), findsNWidgets(2));
    expect(find.byType(AvatarVisual), findsNothing);
    expect(find.text('شما'), findsOneWidget);
    await t.tap(find.text('میز ۱ · ۶ حاضر'));
    await t.pumpAndSettle();
    expect(t.takeException(), isNull);
    expect(find.byType(RoomAtlasVisual), findsNWidgets(5));
    expect(find.byType(AvatarVisual), findsOneWidget);
    expect(find.text('شما'), findsNothing);
    await t.pumpWidget(const SizedBox.shrink());
  });
}
