import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:study/api.dart';
import 'package:study/controller.dart';
import 'controller_test.dart' show MemoryStore;
import 'package:study/models.dart';

void main() {
  test(
      'actual Flutter API client follows private room and persistent avatar milestones across two identities',
      () async {
    final tmp = await Directory.systemTemp.createTemp('sampa-contract-');
    final clock = File('${tmp.path}/clock');
    var now = 1798675200000;
    await clock.writeAsString('$now');
    final proc = await Process.start('python3', [
      'test/fixtures/study_http_fixture.py',
      '${tmp.path}/study.sqlite3',
      clock.path
    ]);
    final errors = proc.stderr.transform(utf8.decoder).listen((_) {});
    final port = await proc.stdout
        .transform(utf8.decoder)
        .transform(const LineSplitter())
        .first
        .timeout(const Duration(seconds: 10));
    final base = Uri.parse('http://127.0.0.1:$port/');
    final anon = StudyApi(base);
    StudyApi? a, b, outsider;
    try {
      // Exercise the same entry paths as the forms against the real loopback API.
      final store = MemoryStore();
      final first =
          StudyController(store, automaticTick: false, observeLifecycle: false);
      await first.init();
      await first.setApiBase(base.toString());
      final code = await first.createAccount(
          name: '  ماهان ', character: const Avatar(model: 3));
      expect(code, matches(RegExp(r'^[A-Za-z0-9_-]{43}$')));
      expect(store.value, isNot(contains(code!)));
      expect(first.welcomed, isTrue);
      final original = first.userId;
      await first.disconnect();
      expect(store.token, isNull);
      first.dispose();
      final again =
          StudyController(store, automaticTick: false, observeLifecycle: false);
      await again.init();
      expect(again.welcomed, isTrue);
      expect(again.hasAccount, isFalse);
      await again.recoverAccount(code);
      expect(again.userId, original);
      expect(again.cloudReady, isTrue);
      expect(again.avatar.model, 3);
      expect(again.alias, 'ماهان');
      await again.disconnect(delete: true);
      again.dispose();
      final av =
          const Avatar(model: 5, hair: 2, skin: 1, outfit: 4, accessory: 3);
      final ar = await anon.createAccount('سرو', av);
      final br = await anon.createAccount('نیلوفر', const Avatar(model: 2));
      final cr = await anon.createAccount('فرد غیرعضو', const Avatar(model: 4));
      final id = RemoteUser.fromJson(ar['user']).id;
      a = StudyApi(base, token: ar['token'] as String);
      b = StudyApi(base, token: br['token'] as String);
      outsider = StudyApi(base, token: cr['token'] as String);
      final room = await a.createGroup('اتاق خصوصی تست');
      await b.joinGroup(room.inviteCode);
      await expectLater(
          outsider.group(room.id), throwsA(isA<StudyApiException>()));
      final next = av.copyWith(outfit: 3);
      await a.updateMe('سرو جدید', next);
      final steps = [3600, 7200, 14400, 18000];
      final levels = [1, 3, 7, 12];
      int seat = -1;
      for (int i = 0; i < steps.length; i++) {
        final start = now;
        now += steps[i] * 1000;
        await clock.writeAsString('$now');
        await a.presence(room.id, 'studying', steps[i]);
        var member =
            (await b.group(room.id)).members.singleWhere((m) => m.id == id);
        expect(member.status, 'studying');
        expect(poseName(member.visualSeconds), 'm${levels[i]}');
        expect(member.avatar.toJson(), next.toJson());
        if (seat < 0) seat = member.seat;
        expect(member.seat, seat);
        final record = StudyRecord(
            id: 'session-${i + 1}',
            subject: 'زیست‌شناسی',
            startedAt: start,
            endedAt: now,
            elapsedSeconds: steps[i]);
        final recorded = await a.record(record);
        expect(recorded['milestone'], levels[i]);
        final retry = await a.record(record);
        expect(retry['totalSeconds'], recorded['totalSeconds']);
        member =
            (await b.group(room.id)).members.singleWhere((m) => m.id == id);
        expect(member.milestone, levels[i]);
        expect(poseName(member.visualSeconds), 'm${levels[i]}');
      }
      await a.presence(room.id, 'break', 0);
      var stored =
          (await b.group(room.id)).members.singleWhere((m) => m.id == id);
      expect(stored.status, 'break');
      expect(poseName(stored.visualSeconds, onBreak: true), 'm12');
      now += 100000;
      await clock.writeAsString('$now');
      stored = (await b.group(room.id)).members.singleWhere((m) => m.id == id);
      expect(stored.status, 'offline');
      expect(stored.milestone, 12);
      expect(stored.avatar.toJson(), next.toJson());
      await a.leaveGroup(room.id);
      expect((await b.group(room.id)).members.any((m) => m.id == id), isFalse);
    } finally {
      anon.close();
      a?.close();
      b?.close();
      outsider?.close();
      proc.kill();
      await proc.exitCode
          .timeout(const Duration(seconds: 3), onTimeout: () => -1);
      await errors.cancel();
      await tmp.delete(recursive: true);
    }
  }, timeout: const Timeout(Duration(seconds: 45)));
}
