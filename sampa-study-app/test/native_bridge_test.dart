import 'dart:async';
import 'dart:convert';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:study/api.dart';
import 'package:study/controller.dart';
import 'package:study/models.dart';
import 'package:study/routine.dart';
import 'controller_test.dart' show MemoryStore;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('ir.sampastudy.study/focus_service');
  test(
      'native foreground updates respect stage cap and cannot revive an ended session',
      () async {
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    Completer<bool>? delayedAvailability;
    Completer<void>? availabilitySeen;
    final updates = <Map<String, dynamic>>[];
    int stopCount = 0;
    messenger.setMockMethodCallHandler(channel, (call) async {
      if (call.method == 'requestPermission') return true;
      if (call.method == 'availability') {
        availabilitySeen?.complete();
        return delayedAvailability == null
            ? true
            : await delayedAvailability.future;
      }
      if (call.method == 'update') {
        updates.add(mapOf(call.arguments));
        return true;
      }
      if (call.method == 'stop') {
        stopCount++;
        return true;
      }
      return false;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    final user = {
      'id': 'a',
      'alias': 'آریا',
      'avatar': {'model': 0},
      'totalSeconds': 0
    };
    final group = {
      'id': 'g',
      'name': 'ریتم',
      'members': [
        {
          'id': 'a',
          'alias': 'آریا',
          'seat': 0,
          'status': 'studying',
          'avatar': {'model': 0},
          'totalSeconds': 0,
          'sessionSeconds': 0
        }
      ]
    };
    final state = StudyController(MemoryStore(),
        now: () => now,
        observeLifecycle: false,
        automaticTick: false,
        apiFactory: (base, token) =>
            StudyApi(base, token: token, client: MockClient((request) async {
              final path = request.url.path;
              return http.Response(
                  jsonEncode(path == '/v1/accounts'
                      ? {'token': 'token', 'user': user}
                      : path.startsWith('/v1/groups/')
                          ? {'group': group}
                          : {'user': user}),
                  200,
                  headers: {'content-type': 'application/json; charset=utf-8'});
            })));
    await state.init();
    await state.setApiBase('https://study.invalid/');
    await state.saveProfile('آریا', const Avatar());
    await state.createAccount();
    expect(await state.setBackgroundPresence(true), isTrue);
    delayedAvailability = Completer<bool>();
    availabilitySeen = Completer<void>();
    const plan = FocusPlan(
        mode: 'pomodoro', focusSeconds: 60, shortRestSeconds: 60, rounds: 2);
    await state.startSession(
        subject: 'زیست', targetSeconds: 120, plan: plan, groupId: 'g');
    await availabilitySeen.future.timeout(const Duration(seconds: 2));
    final finished = state.finishSession();
    await Future<void>.delayed(Duration.zero);
    delayedAvailability.complete(true);
    await finished;
    expect(updates, isEmpty,
        reason: 'stale async availability must not start a finished session');
    expect(stopCount, greaterThan(0));
    delayedAvailability = null;
    availabilitySeen = null;
    Future<void> waitUpdates(int count) async {
      for (int i = 0; i < 100 && updates.length < count; i++)
        await Future<void>.delayed(const Duration(milliseconds: 5));
      expect(updates.length, greaterThanOrEqualTo(count));
    }

    await state.startSession(
        subject: 'زیست', targetSeconds: 120, plan: plan, groupId: 'g');
    await waitUpdates(1);
    expect(updates[0]['targetSeconds'], 60);
    expect(updates[0]['nextRestSeconds'], 60);
    expect(updates[0]['status'], 'studying');
    expect(updates[0]['sampledAtMs'], now);
    expect(updates[0]['elapsedMs'], 0);
    expect(updates[0]['countDown'], isTrue);
    now += 60350;
    state.tick();
    await waitUpdates(2);
    expect(updates[1]['targetSeconds'], 0);
    expect(updates[1]['restRemainingSeconds'], 60);
    expect(updates[1]['restRemainingMs'], 59650);
    expect(updates[1]['restRunning'], isTrue);
    expect(updates[1]['elapsedMs'], 60000);
    expect(updates[1]['status'], 'break');
    expect(updates[1]['elapsedSeconds'], 60);
    await state.nextRound();
    await waitUpdates(3);
    expect(updates[2]['targetSeconds'], 120);
    expect(updates[2]['status'], 'studying');
    await state.finishSession();
    await state.disconnect();
    state.dispose();
  });
}
