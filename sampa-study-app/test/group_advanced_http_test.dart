import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:study/api.dart';
import 'package:study/models.dart';

void main() {
  test(
      'Flutter API advanced contract with real local HTTP and independent accounts',
      () async {
    final tmp = await Directory.systemTemp.createTemp('study-group-');
    final clock = File('${tmp.path}/clock');
    await clock.writeAsString('1798675200000');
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
    StudyApi? owner, friend, other;
    try {
      final a = await anon.createAccount('مالک', const Avatar());
      final b = await anon.createAccount('داوطلب', const Avatar(model: 2));
      final c = await anon.createAccount('عضو دیگر', const Avatar(model: 1));
      owner = StudyApi(base, token: a['token'] as String);
      friend = StudyApi(base, token: b['token'] as String);
      other = StudyApi(base, token: c['token'] as String);
      final bid = RemoteUser.fromJson(b['user']).id,
          cid = RemoteUser.fromJson(c['user']).id;
      final g = await owner.createGroupSettings(const GroupPreferences(
          name: 'آزمون گروه خصوصی',
          description: 'توضیح',
          theme: 2,
          icon: 3,
          color: 4,
          capacity: 20,
          lightingAuto: false,
          roomStyle: 2,
          tableStyle: 1,
          chairStyle: 2,
          joinPolicy: 'approval',
          memberInvites: false,
          competitionEnabled: false,
          dailyGoalMinutes: 240));
      expect(g.isOwner, isTrue);
      expect(g.preferences.theme, 2);
      expect(g.preferences.capacity, 20);
      expect(g.preferences.lightingAuto, false);
      expect(g.preferences.roomStyle, 2);
      expect(g.preferences.tableStyle, 1);
      expect(g.preferences.chairStyle, 2);
      expect(g.preferences.dailyGoalMinutes, 240);
      final pending = await friend.requestJoin(g.inviteCode);
      expect(pending.group, isNull);
      expect(pending.pending?.groupId, g.id);
      expect((await friend.groupsOverview()).pending.single.groupId, g.id);
      expect((await owner.group(g.id)).pendingRequests.single.id, bid);
      await expectLater(friend.group(g.id), throwsA(isA<StudyApiException>()));
      await owner.answerGroupRequest(g.id, bid, approve: true);
      final member = await friend.group(g.id);
      expect(member.role, 'member');
      expect(member.canInvite, isFalse);
      expect(member.pendingRequests, isEmpty);
      await expectLater(
          friend.updateGroup(g.id, g.preferences.copyWith(name: 'غیرمجاز')),
          throwsA(isA<StudyApiException>()));
      await owner.groupMemberRole(g.id, bid, 'admin');
      expect((await friend.group(g.id)).role, 'admin');
      await other.requestJoin(g.inviteCode);
      await friend.answerGroupRequest(g.id, cid, approve: true);
      expect((await other.group(g.id)).role, 'member');
      await expectLater(
          friend.transferGroup(g.id, cid), throwsA(isA<StudyApiException>()));
      await owner.transferGroup(g.id, bid);
      expect((await friend.group(g.id)).role, 'owner');
      expect((await owner.group(g.id)).role, 'admin');
      await friend.removeGroupMember(g.id, cid);
      await expectLater(other.group(g.id), throwsA(isA<StudyApiException>()));
      final changed = await friend.updateGroup(
          g.id, g.preferences.copyWith(theme: 1, name: 'میز جدید'));
      expect(changed.name, 'میز جدید');
      expect(changed.preferences.theme, 1);
      final old = changed.inviteCode;
      await friend.rotateGroupInvite(g.id);
      expect((await friend.group(g.id)).inviteCode, isNot(old));
    } finally {
      anon.close();
      owner?.close();
      friend?.close();
      other?.close();
      proc.kill();
      await proc.exitCode
          .timeout(const Duration(seconds: 3), onTimeout: () => -1);
      await errors.cancel();
      await tmp.delete(recursive: true);
    }
  }, timeout: const Timeout(Duration(seconds: 45)));
}
