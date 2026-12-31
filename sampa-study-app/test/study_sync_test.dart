import 'dart:async';
import 'dart:convert';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:study/design.dart';
import 'package:study/main.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:study/api.dart';
import 'package:study/controller.dart';
import 'package:study/models.dart';
import 'controller_test.dart' show MemoryStore;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('live, paused, restored and saved net time match across midnight',
      () async {
    final day = DateTime(2026, 12, 31);
    var now = DateTime(2026, 12, 31, 23, 59, 58, 450).millisecondsSinceEpoch;
    final store = MemoryStore();
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    var state = make();
    await state.init();
    await state.startSession(subject: 'شیمی', targetSeconds: 0);
    now += 1400;
    await state.togglePause();
    now += 1300;
    expect(state.todaySeconds, 0);
    expect(state.periodSeconds(7), 1);
    await state.togglePause();
    now += 2800;
    state.tick();
    expect(state.seconds.value, 4);
    expect(state.secondsOn(day), 1);
    expect(state.todaySeconds, 3);
    expect(state.subjectTotals(7), {'شیمی': 4});
    expect(state.records, isEmpty);
    state.dispose();
    state = make();
    await state.init();
    expect(state.todaySeconds, 3);
    await state.finishSession();
    expect(state.totalSeconds, 4);
    expect(state.todaySeconds, 3);
    expect(state.periodSeconds(7), 4);
    expect(state.subjectTotals(7), {'شیمی': 4});
    state.dispose();
  });

  testWidgets('a fractional resume ticks on its own second boundary',
      (tester) async {
    var now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final state =
        StudyController(MemoryStore(), now: () => now, observeLifecycle: false);
    await state.init();
    await state.startSession(subject: 'زیست', targetSeconds: 0);
    now += 750;
    await state.togglePause();
    now += 10000;
    await state.togglePause();
    now += 249;
    await tester.pump(const Duration(milliseconds: 249));
    expect(state.seconds.value, 0);
    now++;
    await tester.pump(const Duration(milliseconds: 1));
    expect(state.seconds.value, 1);
    state.dispose();
  });

  for (final failure in [false, true]) {
    testWidgets(
        failure
            ? 'an unacknowledged session retries under its original id'
            : 'session finished while fetching profile is drained without a second sync tap',
        (tester) async {
      var now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
      final block = Completer<void>();
      final sent = <String>[];
      var total = 0;
      Map<String, dynamic> user() =>
          {'id': 'one', 'alias': 'سرو', 'totalSeconds': total};
      final state = StudyController(MemoryStore(),
          now: () => now,
          observeLifecycle: false,
          automaticTick: false,
          apiFactory: (base, token) =>
              StudyApi(base, token: token, client: MockClient((request) async {
                http.Response reply(Object body, int code) =>
                    http.Response.bytes(utf8.encode(jsonEncode(body)), code);
                if (request.url.path == '/v1/accounts')
                  return reply({'token': 'token', 'user': user()}, 201);
                if (request.url.path == '/v1/me') {
                  if (!failure) await block.future;
                  return reply({'user': user()}, 200);
                }
                final payload = mapOf(jsonDecode(request.body));
                sent.add(payload['id'] as String);
                if (failure && sent.length == 1) return reply({}, 503);
                total += payload['elapsedSeconds'] as int;
                return reply({'totalSeconds': total}, 200);
              })));
      await state.init();
      await state.setApiBase('https://study.invalid');
      await state.saveProfile('سرو', const Avatar());
      await state.createAccount();
      final pass = failure ? Future<void>.value() : state.sync();
      await state.startSession(subject: 'شیمی', targetSeconds: 0);
      now += 12500;
      final record = await state.finishSession();
      await tester.pump();
      expect(state.pendingCount, 1);
      expect(state.visibleTotalSeconds, 12);
      expect(state.lastCompleted!.pending, isTrue);
      tester.view.physicalSize = const Size(420, 1050);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
          StudyApp(state: state, catalog: await AvatarCatalog.load()));
      await tester.pumpAndSettle();
      expect(find.text('جلسه ثبت شد'), findsOneWidget);
      expect(find.textContaining('در انتظار همگام‌سازی'), findsOneWidget);
      if (failure) {
        await tester.pump(const Duration(seconds: 5));
      } else {
        block.complete();
        await pass;
      }
      expect(sent, List.filled(failure ? 2 : 1, record!.id));
      expect(state.pendingCount, 0);
      expect(state.lastCompleted!.pending, isFalse);
      await tester.pump();
      expect(find.textContaining('در انتظار همگام‌سازی'), findsNothing);
      expect(find.text('جلسه ثبت شد'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
      expect(state.lastSyncError, isNull);
      expect(state.remoteUser!.totalSeconds, 12);
      expect(state.visibleTotalSeconds, 12);
      state.dispose();
    });
  }

  test('live rest takes priority without revoking an achievement', () {
    for (final h in milestoneHours) {
      expect(livePose(h * 3600, onBreak: false), 'm$h');
      expect(livePose(h * 3600, onBreak: true), 'break');
      expect(poseName(h * 3600), 'm$h');
    }
  });
}
