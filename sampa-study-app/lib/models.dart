import 'dart:math' as math;
import 'routine.dart';

int _int(Object? value, [int fallback = 0]) =>
    value is num ? value.toInt() : fallback;
int _bounded(Object? value, int max) => _int(value).clamp(0, max).toInt();
Map<String, dynamic> mapOf(Object? value) =>
    value is Map ? value.map((k, v) => MapEntry(k.toString(), v)) : {};
List<dynamic> listOf(Object? value) => value is List ? value : [];
String textOf(Object? value, [String fallback = '']) =>
    value is String ? value : fallback;
String fa(Object value) {
  const latin = '0123456789';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  return value.toString().split('').map((x) {
    final i = latin.indexOf(x);
    return i < 0 ? x : persian[i];
  }).join();
}

String enDigits(String value) {
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  return value.split('').map((x) {
    final i = persian.indexOf(x);
    final j = arabic.indexOf(x);
    return i >= 0 ? '$i' : (j >= 0 ? '$j' : x);
  }).join();
}

String timeOf(int seconds, {bool secondsAlways = false}) {
  final s = math.max(0, seconds);
  final h = s ~/ 3600;
  final m = s ~/ 60 % 60;
  final sec = s % 60;
  String p(int x) => x.toString().padLeft(2, '0');
  return fa(h > 0 || secondsAlways
      ? '${p(h)}:${p(m)}:${p(sec)}'
      : '${p(m)}:${p(sec)}');
}

String durationOf(int seconds) {
  final min = math.max(0, seconds ~/ 60);
  if (min == 0) return seconds > 0 ? 'کمتر از یک دقیقه' : '۰ دقیقه';
  final h = min ~/ 60;
  final m = min % 60;
  return h == 0
      ? '${fa(m)} دقیقه'
      : (m == 0 ? '${fa(h)} ساعت' : '${fa(h)} ساعت و ${fa(m)} دقیقه');
}

const milestoneHours = [1, 3, 7, 12];
int reachedMilestone(int seconds) {
  int result = 0;
  for (final h in milestoneHours) {
    if (seconds >= h * 3600) result = h;
  }
  return result;
}

String poseName(int seconds, {bool onBreak = false, bool celebrate = false}) {
  final milestone = reachedMilestone(seconds);
  // Persistent achievement artwork for the profile and completion receipt.
  // Seats in a running session use livePose to distinguish a real pause.
  return milestone == 0 ? (onBreak ? 'break' : 'study') : 'm$milestone';
}

// During a live pause the break drawing takes priority. The earned
// milestone remains on the profile, completion screen and next study block.
String livePose(int seconds, {required bool onBreak}) =>
    onBreak ? 'break' : poseName(seconds);

String milestoneDescription(int hours) {
  return switch (hours) {
    1 => 'تکمیل دفتر',
    3 => 'ثبت پیشرفت',
    7 => 'کشش و استراحت',
    12 => 'نشان تداوم',
    _ => 'شروع مسیر',
  };
}

/// Stopwatch parts are derived from cumulative net-time marks, not wall
/// timestamps. A final unmarked tail remains a real final part.
List<int> lapDurations(List<int> marks,int elapsed,{bool includeTail=true}){
  final durations=<int>[];var prior=0;
  for(final mark in marks){
    if(mark<=prior||mark>elapsed)continue;
    durations.add(mark-prior);prior=mark;
  }
  if(includeTail&&elapsed>prior)durations.add(elapsed-prior);
  return durations;
}

class Avatar {
  final int model, hair, skin, outfit, accessory;
  const Avatar(
      {this.model = 0,
      this.hair = 0,
      this.skin = 0,
      this.outfit = 0,
      this.accessory = 0});
  factory Avatar.fromJson(Object? json) {
    final m = mapOf(json);
    return Avatar(
        model: _bounded(m['model'], 5),
        hair: _bounded(m['hair'], 5),
        skin: _bounded(m['skin'], 5),
        outfit: _bounded(m['outfit'], 5),
        accessory: _bounded(m['accessory'], 5));
  }
  Avatar copyWith(
          {int? model, int? hair, int? skin, int? outfit, int? accessory}) =>
      Avatar(
          model: model ?? this.model,
          hair: hair ?? this.hair,
          skin: skin ?? this.skin,
          outfit: outfit ?? this.outfit,
          accessory: accessory ?? this.accessory);
  Map<String, dynamic> toJson() => {
        'model': model,
        'hair': hair,
        'skin': skin,
        'outfit': outfit,
        'accessory': accessory
      };
}

class Subject {
  final String id, name;
  final int color;
  const Subject(this.id, this.name, this.color);
  factory Subject.fromJson(Object? j) {
    final m = mapOf(j);
    return Subject(textOf(m['id']), textOf(m['name']), _bounded(m['color'], 5));
  }
  Map<String, dynamic> toJson() => {'id': id, 'name': name, 'color': color};
}

const defaultSubjects = [
  Subject('bio', 'زیست‌شناسی', 0),
  Subject('chem', 'شیمی', 1),
  Subject('math', 'ریاضی', 2),
  Subject('phys', 'فیزیک', 3),
  Subject('other', 'مطالعه آزاد', 4),
];

class StudySpan {
  final int startMs, endMs;
  const StudySpan(this.startMs, this.endMs);
  factory StudySpan.fromJson(Object? raw) {
    final m = mapOf(raw);
    return StudySpan(_int(m['startMs']), _int(m['endMs']));
  }
  Map<String, dynamic> toJson() => {'startMs': startMs, 'endMs': endMs};
}

class StudyRecord {
  final String id, subject, goal, groupId, syncError;
  final int startedAt, endedAt, elapsedSeconds;
  final bool pending, restored;
  final List<StudySpan> spans;
  final String mode;
  final int roundsCompleted;
  final List<int> lapSeconds;
  const StudyRecord(
      {required this.id,
      required this.subject,
      this.goal = '',
      this.groupId = '',
      required this.startedAt,
      required this.endedAt,
      required this.elapsedSeconds,
      this.pending = false,
      this.restored = false,
      this.spans = const [],
      this.mode = 'timed',
      this.roundsCompleted = 0,
      this.lapSeconds=const [],
      this.syncError = ''});
  factory StudyRecord.fromJson(Object? raw) {
    final m = mapOf(raw);
    return StudyRecord(
        id: textOf(m['id']),
        subject: textOf(m['subject'], 'مطالعه آزاد'),
        goal: textOf(m['goal']),
        groupId: textOf(m['groupId']),
        startedAt: _int(m['startedAt']),
        endedAt: _int(m['endedAt']),
        elapsedSeconds: _bounded(m['elapsedSeconds'], 86400),
        pending: m['pending'] == true,
        restored: m['restored'] == true,
        syncError: textOf(m['syncError']),
        mode: studyModes.contains(m['mode']) ? m['mode'] as String : 'timed',
        roundsCompleted: _bounded(m['roundsCompleted'], 12),
        lapSeconds:listOf(m['lapSeconds']).map((v)=>_bounded(v,86400)).where((v)=>v>0).take(101).toList(),
        spans: listOf(m['spans'])
            .map(StudySpan.fromJson)
            .where((s) => s.endMs > s.startMs)
            .toList());
  }
  Map<String, dynamic> toJson() => {
        'id': id,
        'subject': subject,
        'goal': goal,
        'groupId': groupId,
        'startedAt': startedAt,
        'endedAt': endedAt,
        'elapsedSeconds': elapsedSeconds,
        'pending': pending,
        if (restored) 'restored': true,
        'syncError': syncError,
        'mode': mode,
        'roundsCompleted': roundsCompleted,
        'lapSeconds':lapSeconds,
        'spans': spans.map((s) => s.toJson()).toList()
      };
  Map<String, dynamic> toRemote() => {
        'id': id,
        'subject': subject,
        'startedAt': startedAt,
        'endedAt': endedAt,
        'elapsedSeconds': elapsedSeconds
      };
  StudyRecord withPending(bool value, {String? error}) => StudyRecord(
      id: id,
      subject: subject,
      goal: goal,
      groupId: groupId,
      startedAt: startedAt,
      endedAt: endedAt,
      elapsedSeconds: elapsedSeconds,
      pending: value,
      restored: restored,
      syncError: error ?? syncError,
      mode: mode,
      roundsCompleted: roundsCompleted,
      lapSeconds:lapSeconds,
      spans: spans);
  int secondsOn(DateTime day) {
    if (restored && endedAt > startedAt) {
      // The service only retains start/end and net duration. Match its
      // cumulative split for overnight imports with unknown pause times.
      int through(DateTime edge) =>
          elapsedSeconds * (edge.millisecondsSinceEpoch.clamp(startedAt, endedAt) - startedAt) ~/
          (endedAt - startedAt);
      return through(DateTime(day.year, day.month, day.day + 1)) - through(localDay(day));
    }
    if (spans.isEmpty)
      return dayEquals(DateTime.fromMillisecondsSinceEpoch(endedAt), day)
          ? elapsedSeconds
          : 0;
    return _netSecondsOn(day, spans, elapsedSeconds);
  }
}

// Subtract cumulative whole seconds at each midnight. Rounding each day's
// partial span separately loses a second whenever a session straddles midnight.
int _netSecondsOn(DateTime day, Iterable<StudySpan> spans, int limit) {
  final start = localDay(day).millisecondsSinceEpoch;
  final end = DateTime(day.year, day.month, day.day + 1).millisecondsSinceEpoch;
  var before = 0, through = 0;
  for (final span in spans) {
    before += math.max(0, math.min(start, span.endMs) - span.startMs);
    through += math.max(0, math.min(end, span.endMs) - span.startMs);
  }
  return math.min(limit, through ~/ 1000) - math.min(limit, before ~/ 1000);
}

/// Stores net accumulated milliseconds and a wall-clock anchor. A running
/// timer is recovered after process death or device lock without per-second I/O.
class StudySession {
  final String id, subject, goal, groupId;
  final int startedAt, accumulatedMs, runningSince, targetSeconds;
  final bool running, remoteEligible;
  final List<StudySpan> spans;
  final FocusPlan plan;
  // Cumulative net seconds at explicit stopwatch part boundaries.
  final List<int> lapMarks;
  const StudySession(
      {required this.id,
      required this.subject,
      this.goal = '',
      this.groupId = '',
      required this.startedAt,
      required this.accumulatedMs,
      required this.runningSince,
      required this.targetSeconds,
      required this.running,
      this.remoteEligible = false,
      this.spans = const [],
      this.lapMarks=const [],
      this.plan = const FocusPlan()});
  int get limitMs => (targetSeconds > 0 ? targetSeconds : 86400) * 1000;
  int get stageLimitMs => plan.isPomodoro
      ? math.min(limitMs, plan.stageTargetSeconds * 1000)
      : limitMs;
  int elapsedMsAt(int nowMs, {int monotonicMs = 0}) {
    final delta =
        running ? math.max(math.max(0, nowMs - runningSince), monotonicMs) : 0;
    return (accumulatedMs + delta).clamp(0, stageLimitMs).toInt();
  }

  int secondsOn(DateTime day, int elapsedSeconds) {
    final activeMs = elapsedSeconds * 1000 - accumulatedMs;
    return _netSecondsOn(
        day,
        running && activeMs > 0
            ? spans.followedBy([StudySpan(runningSince, runningSince + activeMs)])
            : spans,
        elapsedSeconds);
  }

  StudySession checkpoint(int nowMs, int ms, {required bool run}) {
    final next = ms.clamp(0, stageLimitMs).toInt();
    final delta = math.max(0, next - accumulatedMs);
    final start = math.max(runningSince, startedAt);
    final updated = [
      ...spans,
      if (running && delta > 0) StudySpan(start, start + delta)
    ];
    return StudySession(
        id: id,
        subject: subject,
        goal: goal,
        groupId: groupId,
        startedAt: startedAt,
        accumulatedMs: next,
        runningSince: nowMs,
        targetSeconds: targetSeconds,
        running: run,
        remoteEligible: remoteEligible,
        plan: plan,
        lapMarks:lapMarks,
        spans: updated);
  }

  StudySession withPlan(FocusPlan next, {int? targetSeconds}) => StudySession(
      id: id,
      subject: subject,
      goal: goal,
      groupId: groupId,
      startedAt: startedAt,
      accumulatedMs: accumulatedMs,
      runningSince: runningSince,
      targetSeconds: targetSeconds ?? this.targetSeconds,
      running: running,
      remoteEligible: remoteEligible,
      spans: spans,
      lapMarks:lapMarks,
      plan: next);
  StudySession withLapMarks(List<int> marks)=>StudySession(
    id:id,subject:subject,goal:goal,groupId:groupId,startedAt:startedAt,
    accumulatedMs:accumulatedMs,runningSince:runningSince,targetSeconds:targetSeconds,
    running:running,remoteEligible:remoteEligible,spans:spans,plan:plan,lapMarks:marks);

  StudySession withoutRemote() => StudySession(
      id: id,
      subject: subject,
      goal: goal,
      groupId: '',
      startedAt: startedAt,
      accumulatedMs: accumulatedMs,
      runningSince: runningSince,
      targetSeconds: targetSeconds,
      running: running,
      remoteEligible: false,
      plan: plan,
      lapMarks:lapMarks,
      spans: spans);
  factory StudySession.fromJson(Object? raw) {
    final m = mapOf(raw);
    return StudySession(
        id: textOf(m['id']),
        subject: textOf(m['subject'], 'مطالعه آزاد'),
        goal: textOf(m['goal']),
        groupId: textOf(m['groupId']),
        startedAt: _int(m['startedAt']),
        accumulatedMs: _bounded(m['accumulatedMs'], 86400000),
        runningSince: _int(m['runningSince']),
        targetSeconds: _bounded(m['targetSeconds'], 86400),
        running: m['running'] == true,
        remoteEligible: m['remoteEligible'] == true,
        lapMarks:(listOf(m['lapMarks']).map((v)=>_bounded(v,86400))
          .where((v)=>v>0).toSet().toList()..sort()).take(100).toList(),
        plan: FocusPlan.fromJson(m['plan'],
            targetSeconds: _bounded(m['targetSeconds'], 86400)),
        spans: listOf(m['spans'])
            .map(StudySpan.fromJson)
            .where((s) => s.endMs > s.startMs)
            .toList());
  }
  Map<String, dynamic> toJson() => {
        'id': id,
        'subject': subject,
        'goal': goal,
        'groupId': groupId,
        'startedAt': startedAt,
        'accumulatedMs': accumulatedMs,
        'runningSince': runningSince,
        'targetSeconds': targetSeconds,
        'running': running,
        'remoteEligible': remoteEligible,
        'plan': plan.toJson(),
        'lapMarks':lapMarks,
        'spans': spans.map((s) => s.toJson()).toList()
      };
}

class RemoteUser {
  final String id, alias;
  final Avatar avatar;
  final int totalSeconds, milestone;
  const RemoteUser(
      {required this.id,
      required this.alias,
      required this.avatar,
      required this.totalSeconds,
      required this.milestone});
  factory RemoteUser.fromJson(Object? raw) {
    final m = mapOf(raw);
    final total = math.max(0, _int(m['totalSeconds']));
    return RemoteUser(
        id: textOf(m['id']),
        alias: textOf(m['alias']),
        avatar: Avatar.fromJson(m['avatar']),
        totalSeconds: total,
        milestone: reachedMilestone(total));
  }
  Map<String, dynamic> toJson() => {
        'id': id,
        'alias': alias,
        'avatar': avatar.toJson(),
        'totalSeconds': totalSeconds,
        'milestone': milestone
      };
}

class Member {
  final String id, alias, status, role;
  final Avatar avatar;
  final int seat, totalSeconds, sessionSeconds, milestone;
  final int? weeklyCappedSeconds, studyDays, weeklyRank;
  const Member(
      {required this.id,
      required this.alias,
      required this.avatar,
      required this.status,
      required this.seat,
      required this.totalSeconds,
      required this.sessionSeconds,
      required this.milestone,
      this.weeklyCappedSeconds,
      this.studyDays,
      this.weeklyRank,
      this.role = 'member'});
  factory Member.fromJson(Object? raw) {
    final m = mapOf(raw);
    final total = math.max(0, _int(m['totalSeconds']));
    final status = textOf(m['status'], 'offline');
    return Member(
        id: textOf(m['id']),
        alias: textOf(m['alias']),
        avatar: Avatar.fromJson(m['avatar']),
        role: groupRole(m['role']),
        status: ['studying', 'break', 'offline'].contains(status)
            ? status
            : 'offline',
        seat: _int(m['seat'], -1),
        totalSeconds: total,
        sessionSeconds: _bounded(m['sessionSeconds'], 86400),
        milestone: reachedMilestone(total),
        weeklyCappedSeconds: m['weeklyCappedSeconds'] is num
            ? _bounded(m['weeklyCappedSeconds'], 75600)
            : null,
        studyDays: m['studyDays'] is num ? _bounded(m['studyDays'], 7) : null,
        weeklyRank:
            m['weeklyRank'] is num ? _bounded(m['weeklyRank'], 20) : null);
  }
  int get visualSeconds =>
      totalSeconds + (status == 'offline' ? 0 : sessionSeconds);
  String get statusLabel => switch (status) {
        'studying' => 'در حال مطالعه',
        'break' => 'استراحت',
        _ => 'آفلاین'
      };
}

String groupRole(Object? value) =>
    const ['owner', 'admin', 'member'].contains(value)
        ? value as String
        : 'member';
String groupRoleLabel(String role) => switch (role) {
      'owner' => 'مالک',
      'admin' => 'مدیر',
      _ => 'عضو',
    };

class GroupPreferences {
  final String name, description, joinPolicy;
  final int theme,
      icon,
      color,
      capacity,
      dailyGoalMinutes,
      roomStyle,
      tableStyle,
      chairStyle;
  final bool memberInvites, competitionEnabled, lightingAuto;
  const GroupPreferences({
    this.name = '',
    this.description = '',
    this.theme = 0,
    this.lightingAuto = true,
    this.roomStyle = 0,
    this.tableStyle = 0,
    this.chairStyle = 0,
    this.icon = 0,
    this.color = 0,
    this.capacity = 6,
    this.joinPolicy = 'invite',
    this.memberInvites = true,
    this.competitionEnabled = true,
    this.dailyGoalMinutes = 180,
  });
  factory GroupPreferences.fromJson(Object? raw) {
    final m = mapOf(raw);
    return GroupPreferences(
      name: textOf(m['name']),
      description: textOf(m['description']),
      theme: _bounded(m['theme'], 2),
      lightingAuto: m['lightingAuto'] != false,
      roomStyle: _bounded(m['roomStyle'], 2),
      tableStyle: _bounded(m['tableStyle'], 2),
      chairStyle: _bounded(m['chairStyle'], 2),
      icon: _bounded(m['icon'], 5),
      color: _bounded(m['color'], 5),
      capacity: _int(m['capacity'], 6).clamp(2, 20).toInt(),
      joinPolicy: m['joinPolicy'] == 'approval' ? 'approval' : 'invite',
      memberInvites: m['memberInvites'] != false,
      competitionEnabled: m['competitionEnabled'] != false,
      dailyGoalMinutes: _int(m['dailyGoalMinutes'], 180).clamp(15, 720).toInt(),
    );
  }
  GroupPreferences copyWith(
          {String? name,
          String? description,
          String? joinPolicy,
          int? theme,
          int? roomStyle,
          int? tableStyle,
          int? chairStyle,
          bool? lightingAuto,
          int? icon,
          int? color,
          int? capacity,
          int? dailyGoalMinutes,
          bool? memberInvites,
          bool? competitionEnabled}) =>
      GroupPreferences(
          name: name ?? this.name,
          description: description ?? this.description,
          joinPolicy: joinPolicy ?? this.joinPolicy,
          theme: theme ?? this.theme,
          lightingAuto: lightingAuto ?? this.lightingAuto,
          roomStyle: roomStyle ?? this.roomStyle,
          tableStyle: tableStyle ?? this.tableStyle,
          chairStyle: chairStyle ?? this.chairStyle,
          icon: icon ?? this.icon,
          color: color ?? this.color,
          capacity: capacity ?? this.capacity,
          dailyGoalMinutes: dailyGoalMinutes ?? this.dailyGoalMinutes,
          memberInvites: memberInvites ?? this.memberInvites,
          competitionEnabled: competitionEnabled ?? this.competitionEnabled);
  Map<String, dynamic> toJson() => {
        'name': name,
        'description': description,
        'theme': theme,
        'lightingAuto': lightingAuto,
        'roomStyle': roomStyle,
        'tableStyle': tableStyle,
        'chairStyle': chairStyle,
        'icon': icon,
        'color': color,
        'capacity': capacity,
        'joinPolicy': joinPolicy,
        'memberInvites': memberInvites,
        'competitionEnabled': competitionEnabled,
        'dailyGoalMinutes': dailyGoalMinutes,
      };
}

class GroupJoinRequest {
  final String id, alias;
  final Avatar avatar;
  const GroupJoinRequest(
      {required this.id, required this.alias, required this.avatar});
  factory GroupJoinRequest.fromJson(Object? raw) {
    final m = mapOf(raw);
    return GroupJoinRequest(
        id: textOf(m['userId'], textOf(m['id'])),
        alias: textOf(m['alias']),
        avatar: Avatar.fromJson(m['avatar']));
  }
}

class PendingGroupJoin {
  final String groupId, name, status;
  const PendingGroupJoin(
      {required this.groupId, required this.name, this.status = 'pending'});
  factory PendingGroupJoin.fromJson(Object? raw) {
    final m = mapOf(raw);
    return PendingGroupJoin(
        groupId: textOf(m['groupId'], textOf(m['id'])),
        name: textOf(m['name'], textOf(m['groupName'])),
        status: m['status'] == 'rejected' ? 'rejected' : 'pending');
  }
}

class GroupJoinResult {
  final StudyGroup? group;
  final PendingGroupJoin? pending;
  const GroupJoinResult({this.group, this.pending});
}

class GroupOverview {
  final List<StudyGroup> groups;
  final List<PendingGroupJoin> pending;
  const GroupOverview({required this.groups, this.pending = const []});
}

class StudyGroup {
  final String id, name, inviteCode, role;
  final List<Member> members;
  final GroupPreferences preferences;
  final List<GroupJoinRequest> pendingRequests;
  const StudyGroup(
      {required this.id,
      required this.name,
      required this.inviteCode,
      required this.members,
      this.role = 'member',
      this.preferences = const GroupPreferences(),
      this.pendingRequests = const []});
  factory StudyGroup.fromJson(Object? raw) {
    final m = mapOf(raw);
    final prefs = GroupPreferences.fromJson({...m, ...mapOf(m['settings'])});
    return StudyGroup(
        id: textOf(m['id']),
        name: textOf(m['name'], prefs.name),
        inviteCode: textOf(m['inviteCode']),
        role: groupRole(m['requesterRole'] ?? m['role'] ?? m['myRole']),
        preferences: prefs,
        members: listOf(m['members'])
            .map(Member.fromJson)
            .where((m) => m.id.isNotEmpty)
            .toList(),
        pendingRequests: listOf(m['pendingRequests'])
            .map(GroupJoinRequest.fromJson)
            .where((r) => r.id.isNotEmpty)
            .toList());
  }
  bool get canManage => role == 'owner' || role == 'admin';
  bool get canInvite =>
      inviteCode.isNotEmpty && (canManage || preferences.memberInvites);
  bool get isOwner => role == 'owner';
  int get activeMembers => members.where((m) => m.status == 'studying').length;
  bool canRemove(Member member, String self) =>
      member.id != self &&
      member.role != 'owner' &&
      (isOwner || (role == 'admin' && member.role == 'member'));
}

String newId() {
  final random = math.Random.secure();
  return List.generate(
      24, (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
}

/// Gregorian -> Jalali calendar: date arithmetic independent of locale/clock.
/// Algorithm uses 33-year cycles for the contemporary Iranian calendar;
/// application records are limited to ordinary modern study dates.
List<int> jalali(DateTime date) {
  final gy = date.year, gm = date.month, gd = date.day;
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  final gy2 = gm > 2 ? gy + 1 : gy;
  var days = 355666 +
      365 * gy +
      (gy2 + 3) ~/ 4 -
      (gy2 + 99) ~/ 100 +
      (gy2 + 399) ~/ 400 +
      gd +
      gdm[gm - 1];
  var jy = -1595 + 33 * (days ~/ 12053);
  days %= 12053;
  jy += 4 * (days ~/ 1461);
  days %= 1461;
  if (days > 365) {
    jy += (days - 1) ~/ 365;
    days = (days - 1) % 365;
  }
  final jm = days < 186 ? 1 + days ~/ 31 : 7 + (days - 186) ~/ 30;
  final jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

const jalaliMonths = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند'
];
String jalaliLabel(DateTime d, {bool year = false}) {
  final j = jalali(d);
  return '${fa(j[2])} ${jalaliMonths[j[1] - 1]}${year ? ' ${fa(j[0])}' : ''}';
}

DateTime localDay(DateTime d) => DateTime(d.year, d.month, d.day);
bool dayEquals(DateTime a, DateTime b) =>
    a.year == b.year && a.month == b.month && a.day == b.day;
