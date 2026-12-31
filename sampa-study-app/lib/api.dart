import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'models.dart';

class StudyApiException implements Exception {
  final int status;
  final String message, code;
  const StudyApiException(this.status, this.message, [this.code = '']);
  @override
  String toString() => message;
}

/// Restrict service configuration to HTTPS. Explicit emulator/loopback debug
/// use is allowed only in debug builds; no global cleartext bypass.
Uri? parseApiBase(String text, {bool debug = kDebugMode}) {
  final uri = Uri.tryParse(text.trim());
  if (uri == null ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty ||
      uri.hasQuery ||
      uri.hasFragment) return null;
  final allowed = uri.scheme == 'https' ||
      (debug &&
          uri.scheme == 'http' &&
          ['localhost', '127.0.0.1', '10.0.2.2', '::1'].contains(uri.host));
  if (!allowed) return null;
  return uri.replace(path: uri.path.endsWith('/') ? uri.path : '${uri.path}/');
}

class StudyApi {
  final Uri base;
  final http.Client client;
  final String? token;
  StudyApi(this.base, {this.token, http.Client? client})
      : client = client ?? http.Client();
  Future<Map<String, dynamic>> request(String method, String path,
      [Map<String, dynamic>? data]) async {
    // All endpoint paths are app-defined, not user supplied; reject redirect
    // responses so credentials cannot be forwarded to another host.
    final request = http.Request(method, base.resolve(path))
      ..followRedirects = false
      ..headers.addAll({
        'Accept': 'application/json',
        if (data != null) 'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token'
      });
    if (data != null) request.body = jsonEncode(data);
    try {
      final stream =
          await client.send(request).timeout(const Duration(seconds: 10));
      final response = await http.Response.fromStream(stream)
          .timeout(const Duration(seconds: 10));
      if (response.statusCode < 200 || response.statusCode >= 300) {
        final message = switch (response.statusCode) {
          400 => 'اطلاعات واردشده معتبر نیست.',
          401 => 'دسترسی آنلاین پایان یافته است. حساب را بازیابی کنید.',
          403 => 'اجازه دسترسی به این بخش را ندارید.',
          404 => 'مورد درخواستی پیدا نشد.',
          409 => 'این درخواست با اطلاعات موجود تداخل دارد یا ظرفیت تکمیل شده.',
          429 => 'کمی بعد دوباره تلاش کنید.',
          _ => 'اتصال به سرویس در دسترس نیست.',
        };
        String code = '';
        try {
          code = textOf(mapOf(mapOf(
              jsonDecode(utf8.decode(response.bodyBytes)))['error'])['code']);
        } catch (_) {}
        final detailed = switch (code) {
          'group_full' => 'ظرفیت گروه تکمیل است.',
          'capacity_below_members' ||
          'capacity_conflict' =>
            'ظرفیت نمی‌تواند کمتر از تعداد اعضای فعلی باشد.',
          'group_limit' => 'به سقف تعداد گروه‌ها رسیده‌اید.',
          'invite_not_found' => 'کد دعوت معتبر نیست یا تغییر کرده است.',
          'join_request_rejected' =>
            'درخواست قبلی رد شده است؛ فردا دوباره تلاش کنید.',
          'request_limit' => 'سقف درخواست‌های در انتظار تکمیل شده است.',
          'request_not_pending' => 'این درخواست قبلاً تعیین تکلیف شده است.',
          'owner_protected' => 'ابتدا مالکیت گروه را منتقل کنید.',
          _ => message,
        };
        throw StudyApiException(response.statusCode, detailed, code);
      }
      if (response.bodyBytes.isEmpty) return {};
      return mapOf(jsonDecode(utf8.decode(response.bodyBytes)));
    } on StudyApiException {
      rethrow;
    } on TimeoutException {
      throw const StudyApiException(0, 'اتصال طول کشید. دوباره تلاش کنید.');
    } catch (_) {
      throw const StudyApiException(
          0, 'اتصال برقرار نشد. مطالعه آفلاین همچنان ثبت می‌شود.');
    }
  }

  Future<Map<String, dynamic>> createAccount(String alias, Avatar avatar) =>
      request(
          'POST', 'v1/accounts', {'alias': alias, 'avatar': avatar.toJson()});
  Future<Map<String, dynamic>> recover(String code) =>
      request('POST', 'v1/accounts/recover', {'recoveryCode': code});
  Future<Map<String, dynamic>> me() => request('GET', 'v1/me');
  Future<Map<String, dynamic>> historyBefore(int before) =>
      request('GET', 'v1/me/sessions/$before');
  Future<Map<String, dynamic>> updateMe(String alias, Avatar avatar) =>
      request('PATCH', 'v1/me', {'alias': alias, 'avatar': avatar.toJson()});
  Future<Map<String, dynamic>> deleteMe() => request('DELETE', 'v1/me');
  Future<List<StudyGroup>> groups() async =>
      listOf((await request('GET', 'v1/groups'))['groups'])
          .map(StudyGroup.fromJson)
          .toList();
  Future<StudyGroup> createGroup(String name) async => StudyGroup.fromJson(
      (await request('POST', 'v1/groups', {'name': name}))['group']);
  Future<StudyGroup> joinGroup(String invite) async {
    final result = await requestJoin(invite);
    if (result.group == null)
      throw const StudyApiException(
          409, 'درخواست عضویت در انتظار تأیید مدیر است.', 'join_pending');
    return result.group!;
  }

  Future<GroupOverview> groupsOverview() async {
    final r = await request('GET', 'v1/groups');
    return GroupOverview(
        groups: listOf(r['groups'])
            .map(StudyGroup.fromJson)
            .where((g) => g.id.isNotEmpty)
            .toList(),
        pending: listOf(r['pendingJoinRequests'] ??
                r['pendingRequests'] ??
                r['pending'])
            .map(PendingGroupJoin.fromJson)
            .where((g) => g.groupId.isNotEmpty)
            .toList());
  }

  Future<StudyGroup> createGroupSettings(GroupPreferences prefs) async =>
      StudyGroup.fromJson(
          (await request('POST', 'v1/groups', prefs.toJson()))['group']);
  Future<GroupJoinResult> requestJoin(String invite) async {
    final r = await request('POST', 'v1/groups/join', {'inviteCode': invite});
    if (r['pending'] == true)
      return GroupJoinResult(
          pending: PendingGroupJoin.fromJson({...r, ...mapOf(r['request'])}));
    final g = StudyGroup.fromJson(r['group']);
    if (g.id.isEmpty)
      throw const StudyApiException(500, 'پاسخ گروه معتبر نبود.');
    return GroupJoinResult(group: g);
  }

  String _groupPath(String id) => 'v1/groups/${Uri.encodeComponent(id)}';
  Future<StudyGroup> updateGroup(String id, GroupPreferences prefs) async =>
      StudyGroup.fromJson(
          (await request('PATCH', _groupPath(id), prefs.toJson()))['group']);
  Future<void> rotateGroupInvite(String id) async {
    await request('POST', '${_groupPath(id)}/invite/rotate');
  }

  Future<void> answerGroupRequest(String id, String uid,
      {required bool approve}) async {
    await request('POST',
        '${_groupPath(id)}/requests/${Uri.encodeComponent(uid)}/${approve ? 'approve' : 'reject'}');
  }

  Future<void> groupMemberRole(String id, String uid, String role) async {
    await request(
        'POST',
        '${_groupPath(id)}/members/${Uri.encodeComponent(uid)}/role',
        {'role': role});
  }

  Future<void> removeGroupMember(String id, String uid) async {
    await request(
        'DELETE', '${_groupPath(id)}/members/${Uri.encodeComponent(uid)}');
  }

  Future<void> cancelGroupJoin(String id) async {
    await request('POST', '${_groupPath(id)}/request/cancel');
  }

  Future<void> transferGroup(String id, String uid) async {
    await request('POST', '${_groupPath(id)}/transfer', {'userId': uid});
  }

  Future<StudyGroup> group(String id) async => StudyGroup.fromJson(
      (await request('GET', 'v1/groups/${Uri.encodeComponent(id)}'))['group']);
  Future<StudyGroup> presence(String id, String status, int seconds) async =>
      StudyGroup.fromJson((await request(
          'POST',
          'v1/groups/${Uri.encodeComponent(id)}/presence',
          {'status': status, 'sessionSeconds': seconds}))['group']);
  Future<void> leaveGroup(String id) async {
    await request('POST', 'v1/groups/${Uri.encodeComponent(id)}/leave');
  }

  Future<Map<String, dynamic>> record(StudyRecord r) =>
      request('POST', 'v1/sessions', r.toRemote());
  void close() => client.close();
}
