import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:study/api.dart';
import 'package:study/controller.dart';
import 'package:study/models.dart';
import 'package:study/room.dart';

class MemoryStore implements StudyStore {
  String? value, token;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String value) async {
    this.value = value;
  }

  @override
  Future<String?> readToken() async => token;
  @override
  Future<void> writeToken(String value) async {
    token = value;
  }

  @override
  Future<void> clearToken() async {
    token = null;
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('milestones are exact cumulative thresholds and persisted pose', () {
    expect(reachedMilestone(3599), 0);
    expect(reachedMilestone(3600), 1);
    expect(reachedMilestone(10800), 3);
    expect(reachedMilestone(25200), 7);
    expect(reachedMilestone(43200), 12);
    expect(poseName(43200, onBreak: true), 'm12');
    expect(poseName(59, onBreak: true), 'break');
    final m = Member.fromJson({
      'id': 'x',
      'avatar': {'model': 4, 'outfit': 2},
      'seat': 4,
      'status': 'studying',
      'totalSeconds': 10700,
      'sessionSeconds': 100
    });
    expect(m.visualSeconds, 10800);
    expect(poseName(m.visualSeconds), 'm3');
    expect(m.avatar.outfit, 2);
  });
  test('Jalali dates and Persian input', () {
    expect(jalali(DateTime(2026, 3, 21)), [1405, 1, 1]);
    expect(jalali(DateTime(2026, 12, 31)), [1405, 10, 10]);
    expect(enDigits('۳٠۵'), '305');
    expect(fa(123), '۱۲۳');
  });
  test('HTTPS required in release and redirect auth not forwarded', () async {
    expect(parseApiBase('https://study.example/api')?.toString(),
        'https://study.example/api/');
    expect(parseApiBase('http://study.example', debug: false), isNull);
    expect(parseApiBase('https://user:pass@example.com'), isNull);
    expect(parseApiBase('http://10.0.2.2:8080', debug: true), isNotNull);
    final api = StudyApi(Uri.parse('https://study.example/'), token: 'secret',
        client: MockClient((request) async {
      expect(request.url.host, 'study.example');
      expect(request.headers['Authorization'], 'Bearer secret');
      expect(request.followRedirects, isFalse);
      return http.Response('', 302,
          headers: {'location': 'https://other.example/'});
    }));
    await expectLater(api.me(), throwsA(isA<StudyApiException>()));
    api.close();
  });
  test(
      'timer survives pauses, process loss, completion cap and persists one record',
      () async {
    final store = MemoryStore();
    int now = DateTime(2026, 12, 31, 9).millisecondsSinceEpoch;
    StudyController make() => StudyController(store,
        now: () => now, observeLifecycle: false, automaticTick: false);
    var s = make();
    await s.init();
    expect(await s.startSession(subject: 'زیست‌شناسی', targetSeconds: 25 * 60),
        isTrue);
    now += 600000;
    s.tick();
    expect(s.seconds.value, 600);
    await s.togglePause();
    now += 360000;
    s.tick();
    expect(s.seconds.value, 600);
    s.dispose();
    s = make();
    await s.init();
    expect(s.session?.running, isFalse);
    expect(s.seconds.value, 600);
    await s.togglePause();
    now += 1200000;
    s.dispose();
    s = make();
    await s.init();
    expect(s.session, isNull);
    expect(s.records.length, 1);
    expect(s.records.first.elapsedSeconds, 1500);
    expect(s.todaySeconds, 1500);
    expect(await s.finishSession(), isNull);
    s.dispose();
    s = make();
    await s.init();
    expect(s.records.length, 1);
    expect(s.totalSeconds, 1500);
    s.dispose();
  });
  test('cross-midnight session is split without double-counting pause',
      () async {
    int now = DateTime(2026, 12, 31, 23, 55).millisecondsSinceEpoch;
    final state = StudyController(MemoryStore(),
        now: () => now, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.startSession(subject: 'زیست', targetSeconds: 0);
    now += 600000;
    await state.togglePause();
    now += 600000;
    await state.togglePause();
    now += 300000;
    await state.finishSession();
    expect(state.totalSeconds, 900);
    expect(state.secondsOn(DateTime(2026, 12, 31)), 300);
    expect(state.secondsOn(DateTime(2027, 1, 1)), 600);
    state.dispose();
  });
  test('profile, subjects, user theme and appearance persist', () async {
    final store = MemoryStore();
    var state =
        StudyController(store, observeLifecycle: false, automaticTick: false);
    await state.init();
    await state.saveProfile('آریا',
        const Avatar(model: 4, hair: 2, skin: 3, outfit: 5, accessory: 3));
    await state.setTheme('dark');
    await state.setGoal(120, 4);
    await state.addSubject('تاریخ', 2);
    state.dispose();
    state =
        StudyController(store, observeLifecycle: false, automaticTick: false);
    await state.init();
    expect(state.alias, 'آریا');
    expect(state.avatar.toJson(),
        {'model': 4, 'hair': 2, 'skin': 3, 'outfit': 5, 'accessory': 3});
    expect(state.theme, 'dark');
    expect(state.goalMinutes, 120);
    expect(state.consecutiveGoalDays, 4);
    expect(state.subjects.last.name, 'تاریخ');
    state.dispose();
  });
  test(
      'only opt-in new sessions upload; appearance and group requests are authentic',
      () async {
    final store = MemoryStore();
    int now = DateTime(2026, 12, 31, 10).millisecondsSinceEpoch;
    final requests = <String>[];
    final sessions = <String>[];
    var remoteTotal = 0;
    Map<String, dynamic> user() => {
          'id': 'user1',
          'alias': 'آریا',
          'avatar': {'model': 3, 'accessory': 2},
          'totalSeconds': remoteTotal,
          'milestone': reachedMilestone(remoteTotal)
        };
    Map<String, dynamic> group() => {
          'id': 'group1',
          'name': 'ریتم',
          'inviteCode': 'CODE',
          'members': [
            {
              'id': 'user1',
              'alias': 'آریا',
              'avatar': {'model': 3, 'accessory': 2},
              'seat': 2,
              'status': 'studying',
              'totalSeconds': remoteTotal,
              'sessionSeconds': 100
            }
          ]
        };
    final state = StudyController(store,
        now: () => now,
        observeLifecycle: false,
        automaticTick: false,
        apiFactory: (base, token) =>
            StudyApi(base, token: token, client: MockClient((request) async {
              requests.add('${request.method} ${request.url.path}');
              Map<String, dynamic> payload = {};
              if (request.body.isNotEmpty)
                payload = mapOf(jsonDecode(request.body));
              Object result = {};
              if (request.url.path == '/v1/accounts') {
                expect(payload['alias'], 'آریا');
                expect(payload['avatar']['model'], 3);
                result = {
                  'token': 'apitoken',
                  'user': user(),
                  'recoveryCode': 'safe-code'
                };
              } else {
                expect(request.headers['Authorization'], 'Bearer apitoken');
                if (request.url.path == '/v1/me')
                  result = {'user': user()};
                else if (request.url.path == '/v1/sessions') {
                  sessions.add(payload['id'] as String);
                  remoteTotal += payload['elapsedSeconds'] as int;
                  result = {
                    'totalSeconds': remoteTotal,
                    'milestone': reachedMilestone(remoteTotal)
                  };
                } else if (request.url.path == '/v1/groups')
                  result = {
                    'groups': [group()]
                  };
                else if (request.url.path.startsWith('/v1/groups/'))
                  result = {'group': group()};
              }
              return http.Response(jsonEncode(result), 200,
                  headers: {'content-type': 'application/json; charset=utf-8'});
            })));
    await state.init();
    await state.startSession(subject: 'مهمان', targetSeconds: 0);
    now += 60000;
    await state.finishSession();
    expect(requests, isEmpty);
    await state.setApiBase('https://study.example/');
    await state.saveProfile('آریا', const Avatar(model: 3, accessory: 2));
    expect(await state.createAccount(), 'safe-code');
    expect(store.token, 'apitoken');
    expect((await state.fetchGroups()).single.members.single.avatar.model, 3);
    await state.startSession(
        subject: 'زیست', targetSeconds: 0, groupId: 'group1');
    now += 3600000;
    final completed = await state.finishSession();
    await state.sync();
    expect(sessions, [completed!.id]);
    expect(state.pendingCount, 0);
    expect(state.remoteUser?.totalSeconds, 3600);
    expect(state.milestone, 1);
    expect(requests.any((r) => r == 'POST /v1/groups/group1/presence'), isTrue);
    await state.disconnect();
    expect(store.token, isNull);
    expect(state.records.length, 2);
    state.dispose();
  });
  test(
      'weekly competition ranks consistency before capped time; absent data omitted',
      () {
    Member m(String id, int days, int seconds, int seat) => Member.fromJson({
          'id': id,
          'seat': seat,
          'studyDays': days,
          'weeklyCappedSeconds': seconds
        });
    final group = StudyGroup(id: 'g', name: 'g', inviteCode: '', members: [
      m('long', 1, 10800, 0),
      m('consistent', 3, 1800, 2),
      m('tie', 3, 1800, 3),
      Member.fromJson({'id': 'unknown', 'seat': 4})
    ]);
    expect(
        weeklyRanking(group).map((m) => m.id), ['consistent', 'tie', 'long']);
    expect(m('cap', 12, 999999, 0).studyDays, 7);
    expect(m('cap', 12, 999999, 0).weeklyCappedSeconds, 75600);
  });
}
