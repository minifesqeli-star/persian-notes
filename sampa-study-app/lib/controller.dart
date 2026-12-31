import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/widgets.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api.dart';
import 'models.dart';
import 'routine.dart';

abstract class StudyStore {
  Future<String?> read();
  Future<void> write(String value);
  Future<String?> readToken();
  Future<void> writeToken(String value);
  Future<void> clearToken();
}

class AndroidStudyStore implements StudyStore {
  final SharedPreferences prefs;
  final FlutterSecureStorage secrets;
  AndroidStudyStore(this.prefs, {this.secrets = const FlutterSecureStorage()});
  static const _state = 'sampa-study.state.v1';
  static const _token = 'sampa-study.account-token.v1';
  @override
  Future<String?> read() async => prefs.getString(_state);
  @override
  Future<void> write(String value) async {
    if (!await prefs.setString(_state, value))
      throw StateError('Storage write failed');
  }

  @override
  Future<String?> readToken() => secrets.read(key: _token);
  @override
  Future<void> writeToken(String value) =>
      secrets.write(key: _token, value: value);
  @override
  Future<void> clearToken() => secrets.delete(key: _token);
}

typedef ApiFactory = StudyApi Function(Uri base, String? token);

class StudyController extends ChangeNotifier with WidgetsBindingObserver {
  final StudyStore store;
  final int Function() _now;
  final bool _useStopwatch;
  final ApiFactory _apiFactory;
  final bool observeLifecycle;
  final bool automaticTick;
  StudyController(this.store,
      {int Function()? now,
      ApiFactory? apiFactory,
      this.observeLifecycle = true,
      this.automaticTick = true})
      : _useStopwatch = now == null,
        _now = now ?? (() => DateTime.now().millisecondsSinceEpoch),
        _apiFactory =
            apiFactory ?? ((base, token) => StudyApi(base, token: token));
  final ValueNotifier<int> seconds = ValueNotifier(0);
  final ValueNotifier<int> restSeconds = ValueNotifier(0);
  final Stopwatch _segment = Stopwatch();
  Timer? _timer;
  Future<void> _writes = Future.value();
  Future<void> _presenceQueue = Future.value();
  Future<void> _nativeQueue = Future.value();
  int _nativeRevision = 0;
  bool _nativeMightBeRunning = false, _disconnecting = false;
  Future<void>? _syncing;
  Timer? _retry;
  int _retrySeconds = 5, _historyTotal = 0;
  bool _syncAgain = false;
  bool _disposed = false, _finishing = false, _writingSession = false;
  bool foreground = true,
      reduceMotion = false,
      quietMode = false,
      profileSet = false;
  bool backgroundPresence = false, _nativeHeartbeat = false;
  static const _focusService =
      MethodChannel('ir.sampastudy.study/focus_service');
  bool syncProfilePending = false,
      storageFailed = false,
      onlineAuthExpired = false;
  String theme = 'system', alias = 'مهمان';
  Avatar avatar = const Avatar();
  int goalMinutes = 180;
  int consecutiveGoalDays = 5;
  List<Subject> subjects = [...defaultSubjects];
  List<StudyRecord> records = [];
  StudySession? session;
  // The sync queue replaces immutable records after an acknowledgement.
  // Always resolve the receipt from that same list, never a pending copy.
  String? _lastCompletedId;
  StudyRecord? get lastCompleted => _lastCompletedId == null
      ? null
      : records.where((r) => r.id == _lastCompletedId).firstOrNull;
  RemoteUser? remoteUser;
  String? _token;
  String apiBase = const String.fromEnvironment('STUDY_API_BASE');
  String? lastSyncError;
  String? presenceError;
  StudyGroup? activeGroup;
  bool activeGroupFresh = false;
  int _lastPresenceAt = 0, _lastGroupFetch = 0, _lastReportedMilestone = -1;
  bool _groupFetching = false;
  bool get cloudReady =>
      _token != null &&
      remoteUser != null &&
      parseApiBase(apiBase) != null &&
      !onlineAuthExpired;
  bool get hasAccount => remoteUser != null;
  bool get hasService => parseApiBase(apiBase) != null;
  bool get sessionBusy => _writingSession || _finishing;
  int get totalSeconds => records.fold(0, (a, r) => a + r.elapsedSeconds);
  // The online character uses the same achievement baseline as the group.
  // Guest history is deliberately private; only pending post-consent sessions
  // can be added optimistically and they reconcile once accepted.
  int get visibleTotalSeconds => remoteUser == null
      ? totalSeconds
      : remoteUser!.totalSeconds +
          records
              .where((r) => r.pending)
              .fold(0, (a, r) => a + r.elapsedSeconds);
  DateTime get today => DateTime.fromMillisecondsSinceEpoch(_now());
  int get todaySeconds => secondsOn(today);
  int get milestone => reachedMilestone(activeVisualSeconds);
  int get activeVisualSeconds => visibleTotalSeconds + seconds.value;
  int get pendingCount => records.where((r) => r.pending).length;
  int get conflictedCount =>
      records.where((r) => r.syncError.isNotEmpty).length;
  String get userId => remoteUser?.id ?? '';
  Member? liveMember(StudyGroup group) {
    final s = session;
    if (s == null || s.groupId != group.id || !hasAccount) return null;
    final own = group.members.where((m) => m.id == userId).firstOrNull;
    if (own == null) return null;
    return Member(
        id: own.id,
        alias: alias,
        avatar: avatar,
        role: own.role,
        status: s.running ? 'studying' : 'break',
        seat: own.seat,
        totalSeconds: visibleTotalSeconds,
        sessionSeconds: seconds.value,
        milestone: milestone);
  }

  // Only completed records are persisted/uploaded. Add the open session
  // once to live summaries using the same clock as the focus screen.
  int secondsOn(DateTime day, {String? subject}) {
    final open = session;
    var total = open != null && (subject == null || subject == open.subject)
        ? open.secondsOn(day, seconds.value)
        : 0;
    final from = localDay(day).millisecondsSinceEpoch;
    final until =
        DateTime(day.year, day.month, day.day + 1).millisecondsSinceEpoch;
    for (final r in records) {
      if (r.endedAt < from || r.startedAt >= until) continue;
      if (subject == null || subject == r.subject) total += r.secondsOn(day);
    }
    return total;
  }

  List<StudyRecord> periodRecords(int days) {
    final now = today;
    final from = DateTime(now.year, now.month, now.day - days + 1);
    return records
        .where((r) => r.endedAt >= from.millisecondsSinceEpoch)
        .toList();
  }

  int periodSeconds(int days) {
    final now = today;
    var n = 0;
    for (var i = 0; i < days; i++) {
      n += secondsOn(DateTime(now.year, now.month, now.day - i));
    }
    return n;
  }

  Map<String, int> subjectTotals(int days) {
    final now = today;
    final out = <String, int>{};
    for (final r in periodRecords(days)) {
      var amount = 0;
      for (var i = 0; i < days; i++) {
        amount += r.secondsOn(DateTime(now.year, now.month, now.day - i));
      }
      if (amount > 0)
        out.update(r.subject, (v) => v + amount, ifAbsent: () => amount);
    }
    final open = session;
    if (open != null) {
      var live = 0;
      for (var i = 0; i < days; i++) {
        live += open.secondsOn(
            DateTime(now.year, now.month, now.day - i), seconds.value);
      }
      if (live > 0) out[open.subject] = (out[open.subject] ?? 0) + live;
    }
    return out;
  }

  Future<void> init() async {
    try {
      final raw = await store.read();
      if (raw != null) {
        final m = mapOf(jsonDecode(raw));
        theme = ['system', 'light', 'dark'].contains(m['theme'])
            ? m['theme'] as String
            : 'system';
        alias = textOf(m['alias'], 'مهمان');
        avatar = Avatar.fromJson(m['avatar']);
        profileSet = m['profileSet'] == true;
        reduceMotion = m['reduceMotion'] == true;
        quietMode = m['quietMode'] == true;
        backgroundPresence = m['backgroundPresence'] == true;
        goalMinutes = (m['goalMinutes'] is int ? m['goalMinutes'] as int : 180)
            .clamp(5, 720)
            .toInt();
        consecutiveGoalDays = (m['goalDays'] is int ? m['goalDays'] as int : 5)
            .clamp(1, 7)
            .toInt();
        if (m.containsKey('apiBase')) apiBase = textOf(m['apiBase']);
        final savedSubjects = listOf(m['subjects'])
            .map(Subject.fromJson)
            .where((s) => s.id.isNotEmpty && s.name.isNotEmpty)
            .toList();
        if (savedSubjects.isNotEmpty) subjects = savedSubjects;
        final ids = <String>{};
        records = listOf(m['records'])
            .map(StudyRecord.fromJson)
            .where((r) =>
                r.id.isNotEmpty &&
                r.startedAt > 0 &&
                r.endedAt >= r.startedAt &&
                r.elapsedSeconds > 0 &&
                ids.add(r.id))
            .toList();
        records.sort((a, b) => b.endedAt.compareTo(a.endedAt));
        if (m['session'] != null) {
          final saved = StudySession.fromJson(m['session']);
          if (saved.id.isNotEmpty &&
              saved.startedAt > 0 &&
              !records.any((r) => r.id == saved.id)) session = saved;
        }
        if (m['remoteUser'] != null && hasService) {
          final u = RemoteUser.fromJson(m['remoteUser']);
          if (u.id.isNotEmpty) {
            // A temporarily unavailable keystore must not erase the outbox.
            remoteUser = u;
            if (m['historyTotal'] is int) _historyTotal = m['historyTotal'];
            onlineAuthExpired = true;
            final token = await store.readToken();
            if (token != null && token.isNotEmpty) {
              _token = token;
              onlineAuthExpired = false;
            }
          }
        }
        syncProfilePending = m['syncProfilePending'] == true;
      }
    } catch (_) {
      storageFailed = true;
    }
    if (!hasAccount) {
      _detachHistory();
      session = session?.withoutRemote();
    }
    if (session != null) {
      final s = session!;
      final now = _now();
      final elapsed = s.elapsedMsAt(now);
      session = s.checkpoint(now, elapsed, run: s.running && !s.plan.resting);
      if (s.plan.resting) {
        session = session!.withPlan(s.plan.restCheckpoint(now));
        restSeconds.value = _restRemaining();
      }
      if (s.running && !s.plan.resting) {
        _segment
          ..reset()
          ..start();
      }
      seconds.value = elapsed ~/ 1000;
      if (elapsed >= s.stageLimitMs && !s.plan.resting)
        await _stageFinished();
      else
        await persist();
    }
    if (observeLifecycle) WidgetsBinding.instance.addObserver(this);
    // An explicitly connected account may reconcile its own pending events.
    if (cloudReady) unawaited(sync());
    if (backgroundPresence && session?.groupId.isNotEmpty == true)
      unawaited(_updateNative());
    _changed();
  }

  Map<String, dynamic> _snapshot() => {
        'theme': theme,
        'alias': alias,
        'avatar': avatar.toJson(),
        'profileSet': profileSet,
        'reduceMotion': reduceMotion,
        'quietMode': quietMode,
        'backgroundPresence': backgroundPresence,
        'goalMinutes': goalMinutes,
        'goalDays': consecutiveGoalDays,
        'apiBase': apiBase,
        'subjects': subjects.map((s) => s.toJson()).toList(),
        'records': records.map((r) => r.toJson()).toList(),
        'session': session?.toJson(),
        'remoteUser': remoteUser?.toJson(),
        'historyTotal': _historyTotal,
        'syncProfilePending': syncProfilePending
      };
  Future<void> persist() {
    final json = jsonEncode(_snapshot());
    final result = _writes.then((_) => store.write(json));
    _writes = result.then((_) {
      if (storageFailed) {
        storageFailed = false;
        _changed();
      }
    }, onError: (Object error, StackTrace stack) {
      storageFailed = true;
      _changed();
    });
    return _writes;
  }

  void _changed() {
    if (_disposed) return;
    _scheduleTick();
    notifyListeners();
  }

  // A periodic timer started at application launch can lag by a whole
  // second after a start, pause or restore. Re-arm on the net clock edge.
  void _scheduleTick() {
    if (!automaticTick || _disposed) return;
    _timer?.cancel();
    final s = session;
    if (s == null) return;
    final rest = s.plan.resting && s.plan.restRunning && restSeconds.value > 0;
    if (!s.running && !rest && s.groupId.isEmpty) return;
    final ms = rest ? s.plan.restElapsedAt(_now()) : _elapsedMs();
    final behind = rest
        ? restSeconds.value != s.plan.restDurationSeconds - ms ~/ 1000
        : seconds.value != ms ~/ 1000;
    _timer = Timer(Duration(milliseconds: behind ? 1 : 1000 - ms % 1000), tick);
  }

  int _elapsedMs([int? now]) =>
      session?.elapsedMsAt(now ?? _now(),
          monotonicMs: _useStopwatch ? _segment.elapsedMilliseconds : 0) ??
      0;
  int _restRemaining() {
    final plan = session?.plan;
    if (plan == null || !plan.resting) return 0;
    return math.max(
        0,
        (plan.restDurationSeconds * 1000 - plan.restElapsedAt(_now()) + 999) ~/
            1000);
  }

  void tick() {
    final s = session;
    if (s != null) {
      final elapsed = _elapsedMs();
      if (seconds.value != elapsed ~/ 1000) seconds.value = elapsed ~/ 1000;
      if (s.plan.resting) {
        final remaining = _restRemaining();
        if (restSeconds.value != remaining) restSeconds.value = remaining;
      } else if (elapsed >= s.stageLimitMs && s.running && !sessionBusy) {
        unawaited(_stageFinished());
        return;
      }
      if (foreground && s.groupId.isNotEmpty && cloudReady) {
        final currentMilestone =
            reachedMilestone((remoteUser?.totalSeconds ?? 0) + seconds.value);
        if (currentMilestone != _lastReportedMilestone ||
            (!_nativeHeartbeat && _now() - _lastPresenceAt >= 30000)) {
          _lastReportedMilestone = currentMilestone;
          unawaited(_postPresence(s.groupId, s.running ? 'studying' : 'break'));
        }
        if (_now() - _lastGroupFetch >= 12000) unawaited(refreshActiveGroup());
      }
    }
    _scheduleTick();
  }

  Future<bool> startSession(
      {required String subject,
      required int targetSeconds,
      String goal = '',
      String groupId = '',
      FocusPlan? plan}) async {
    if (session != null || sessionBusy || _disconnecting) return false;
    _writingSession = true;
    final now = _now();
    if (groupId.isNotEmpty && !cloudReady) {
      _writingSession = false;
      return false;
    }
    _lastCompletedId = null;
    final configured = plan == null
        ? FocusPlan.fromJson(null, targetSeconds: targetSeconds)
        : FocusPlan.fromJson(plan.toJson(), targetSeconds: targetSeconds);
    _lastReportedMilestone = reachedMilestone(remoteUser?.totalSeconds ?? 0);
    session = StudySession(
        id: newId(),
        subject: subject,
        goal: goal,
        groupId: groupId,
        startedAt: now,
        accumulatedMs: 0,
        runningSince: now,
        targetSeconds:
            (plan == null ? targetSeconds : configured.totalTargetSeconds)
                .clamp(0, 86400)
                .toInt(),
        running: true,
        remoteEligible: cloudReady,
        plan: configured.copyWith(
            round: 1,
            resting: false,
            restRunning: false,
            restStartedAt: 0,
            restAccumulatedMs: 0));
    seconds.value = 0;
    restSeconds.value = 0;
    _segment
      ..reset()
      ..start();
    await persist();
    _writingSession = false;
    _changed();
    if (groupId.isNotEmpty) {
      unawaited(_postPresence(groupId, 'studying'));
      unawaited(_updateNative());
    }
    return true;
  }

  Future<void> togglePause() async {
    final s = session;
    if (s == null || sessionBusy) return;
    _writingSession = true;
    final now = _now();
    final ms = _elapsedMs(now);
    if (s.plan.resting) {
      if (_restRemaining() > 0) {
        session = s
            .withPlan(s.plan.restCheckpoint(now, running: !s.plan.restRunning));
        restSeconds.value = _restRemaining();
        await persist();
      }
      _writingSession = false;
      _changed();
      if (s.groupId.isNotEmpty) unawaited(_updateNative());
      return;
    }
    if (ms >= s.stageLimitMs) {
      _writingSession = false;
      await _stageFinished();
      return;
    }
    session = s.checkpoint(now, ms, run: !s.running);
    _segment.stop();
    _segment.reset();
    if (!s.running) _segment.start();
    seconds.value = ms ~/ 1000;
    await persist();
    _writingSession = false;
    _changed();
    if (s.groupId.isNotEmpty) {
      unawaited(_postPresence(s.groupId, s.running ? 'break' : 'studying'));
      unawaited(_updateNative());
    }
  }

  Future<void> _stageFinished() async {
    final current = session;
    if (current == null || sessionBusy || current.plan.resting) return;
    if (!current.plan.hasNextRound) {
      await finishSession();
      return;
    }
    _writingSession = true;
    final now = _now();
    final ms = _elapsedMs(now);
    final completed = current.checkpoint(now, ms, run: false);
    final actualEnd = completed.spans.isEmpty
        ? now
        : math.min(now, completed.spans.last.endMs);
    _segment.stop();
    _segment.reset();
    session = completed.withPlan(completed.plan.beginRest(actualEnd));
    seconds.value = ms ~/ 1000;
    restSeconds.value = _restRemaining();
    await persist();
    _writingSession = false;
    _changed();
    if (current.groupId.isNotEmpty) {
      unawaited(_postPresence(current.groupId, 'break'));
      unawaited(_updateNative());
    }
  }

  /// Next focus round is always a conscious tap, never an automatic restart
  /// while the user is away. Rest can be completed or skipped without adding
  /// a single second to recorded focus time.
  Future<void> nextRound() async {
    final current = session;
    if (current == null ||
        sessionBusy ||
        !current.plan.resting ||
        !current.plan.hasNextRound) return;
    _writingSession = true;
    final now = _now();
    session = current
        .withPlan(current.plan.nextRound())
        .checkpoint(now, current.accumulatedMs, run: true);
    _segment
      ..reset()
      ..start();
    restSeconds.value = 0;
    await persist();
    _writingSession = false;
    _changed();
    if (current.groupId.isNotEmpty) {
      unawaited(_postPresence(current.groupId, 'studying'));
      unawaited(_updateNative());
    }
  }

  Future<bool> extendDeep({int minutes = 15}) async {
    final current = session;
    if (current == null ||
        sessionBusy ||
        current.plan.mode != 'deep' ||
        minutes <= 0) return false;
    final next = math.min(43200, current.targetSeconds + minutes * 60);
    if (next == current.targetSeconds) return false;
    _writingSession = true;
    session = current.withPlan(current.plan.copyWith(focusSeconds: next),
        targetSeconds: next);
    await persist();
    _writingSession = false;
    _changed();
    if (current.groupId.isNotEmpty) unawaited(_updateNative());
    return true;
  }

  Future<bool> markLap() async {
    final current = session;
    if (current == null ||
        sessionBusy ||
        current.plan.mode != 'stopwatch' ||
        !current.running ||
        current.lapMarks.length >= 100) return false;
    final now = _now();
    final ms = _elapsedMs(now), elapsed = ms ~/ 1000;
    final prior = current.lapMarks.isEmpty ? 0 : current.lapMarks.last;
    if (elapsed <= prior) return false;
    _writingSession = true;
    session = current
        .checkpoint(now, ms, run: true)
        .withLapMarks([...current.lapMarks, elapsed]);
    _segment
      ..reset()
      ..start();
    seconds.value = elapsed;
    await persist();
    _writingSession = false;
    _changed();
    return true;
  }

  Future<StudyRecord?> finishSession() async {
    final s = session;
    if (s == null || _finishing || _writingSession) return null;
    _finishing = true;
    final now = _now();
    final elapsedMs = _elapsedMs(now);
    final finished = s.checkpoint(now, elapsedMs, run: false);
    _segment.stop();
    _segment.reset();
    session = null;
    seconds.value = 0;
    restSeconds.value = 0;
    StudyRecord? record;
    if (elapsedMs >= 1000 && !records.any((r) => r.id == s.id)) {
      final spanEnd = finished.spans.isEmpty ? now : finished.spans.last.endMs;
      final end = math.max(
          s.startedAt + (elapsedMs ~/ 1000) * 1000, math.min(now, spanEnd));
      record = StudyRecord(
          id: s.id,
          subject: s.subject,
          goal: s.goal,
          groupId: s.groupId,
          startedAt: s.startedAt,
          endedAt: end,
          elapsedSeconds: elapsedMs ~/ 1000,
          mode: s.plan.mode,
          roundsCompleted: s.plan.isPomodoro
              ? math.min(
                  s.plan.rounds, elapsedMs ~/ 1000 ~/ s.plan.focusSeconds)
              : 0,
          lapSeconds: s.plan.mode == 'stopwatch'
              ? lapDurations(s.lapMarks, elapsedMs ~/ 1000)
              : const [],
          pending: s.remoteEligible && hasAccount,
          spans: finished.spans);
      records.insert(0, record);
      _lastCompletedId = record.id;
    }
    // Remove active state and record completion in the same serialized snapshot.
    await persist();
    activeGroup = null;
    activeGroupFresh = false;
    await _stopNative();
    // Queue offline for the old session before allowing another session to
    // start, so an old completion cannot mark the new same-group timer offline.
    if (s.groupId.isNotEmpty) unawaited(_postPresence(s.groupId, 'offline'));
    _finishing = false;
    _changed();
    if (record?.pending == true) unawaited(sync());
    return record;
  }

  void dismissCompletion() {
    _lastCompletedId = null;
    _changed();
  }

  Future<void> setTheme(String value) async {
    theme = value;
    _changed();
    await persist();
  }

  Future<void> setReduceMotion(bool value) async {
    reduceMotion = value;
    _changed();
    await persist();
  }

  Future<void> setQuietMode(bool value) async {
    quietMode = value;
    _changed();
    await persist();
  }

  Future<bool> openFocusSettings() async {
    try {
      return await _focusService.invokeMethod<bool>('openFocusSettings') ??
          false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }

  Future<bool> setBackgroundPresence(bool value) async {
    if (!value) {
      backgroundPresence = false;
      await _stopNative();
      await persist();
      _changed();
      return true;
    }
    try {
      final granted =
          await _focusService.invokeMethod<bool>('requestPermission') ?? false;
      if (!granted) return false;
      backgroundPresence = true;
      await persist();
      await _updateNative();
      _changed();
      return true;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }

  bool get _nativeDesired =>
      !_disposed &&
      !_disconnecting &&
      backgroundPresence &&
      cloudReady &&
      session?.groupId.isNotEmpty == true;
  Future<void> _updateNative() {
    if (!_nativeDesired) return _stopNative();
    final revision = ++_nativeRevision;
    final work = _nativeQueue.then((_) async {
      if (revision != _nativeRevision || !_nativeDesired) return;
      try {
        final available = await _focusService
                .invokeMethod<bool>('availability')
                .timeout(const Duration(seconds: 3), onTimeout: () => false) ??
            false;
        if (!available || revision != _nativeRevision || !_nativeDesired) {
          _nativeHeartbeat = false;
          return;
        }
        final current = session!;
        // Check the revision again after asynchronous permission/availability.
        // A pending update can never resurrect a stopped session or old token.
        _nativeMightBeRunning = true;
        final sampledAt = _now();
        final elapsedMs = _elapsedMs(sampledAt);
        final restMs = current.plan.resting
            ? current.plan.restDurationSeconds * 1000 -
                current.plan.restElapsedAt(sampledAt)
            : 0;
        final ok = await _focusService.invokeMethod<bool>('update', {
          'groupId': current.groupId,
          'baseUrl': apiBase,
          'token': _token,
          'status': current.running ? 'studying' : 'break',
          'elapsedSeconds': elapsedMs ~/ 1000,
          'sampledAtMs': sampledAt,
          'elapsedMs': elapsedMs,
          'restRemainingMs': restMs,
          'restRunning': current.plan.resting && current.plan.restRunning,
          'countDown': current.targetSeconds > 0,
          'targetSeconds':
              current.plan.resting ? 0 : current.stageLimitMs ~/ 1000,
          'nextRestSeconds': current.running && current.plan.hasNextRound
              ? current.plan.restDurationSeconds
              : 0,
          'restRemainingSeconds':
              current.plan.resting && current.plan.restRunning
                  ? (restMs + 999) ~/ 1000
                  : 0,
          'startedAtMs': current.startedAt,
        }).timeout(const Duration(seconds: 3), onTimeout: () => false);
        _nativeHeartbeat =
            ok == true && revision == _nativeRevision && _nativeDesired;
      } on PlatformException {
        _nativeHeartbeat = false;
      } on MissingPluginException {
        _nativeHeartbeat = false;
      }
    });
    _nativeQueue = work.catchError((Object _) {
      _nativeHeartbeat = false;
    });
    return _nativeQueue;
  }

  Future<void> _stopNative() {
    ++_nativeRevision;
    final work = _nativeQueue.then((_) async {
      if (_nativeHeartbeat || backgroundPresence || _nativeMightBeRunning) {
        try {
          await _focusService
              .invokeMethod<bool>('stop')
              .timeout(const Duration(seconds: 3), onTimeout: () => false);
        } on PlatformException {
        } on MissingPluginException {}
      }
      _nativeHeartbeat = false;
      _nativeMightBeRunning = false;
    });
    _nativeQueue = work.catchError((Object _) {
      _nativeHeartbeat = false;
    });
    return _nativeQueue;
  }

  Future<void> setGoal(int minutes, int days) async {
    goalMinutes = minutes.clamp(5, 720).toInt();
    consecutiveGoalDays = days.clamp(1, 7).toInt();
    _changed();
    await persist();
  }

  Future<void> addSubject(String name, int color) async {
    final clean = name.trim();
    if (clean.isEmpty ||
        clean.length > 50 ||
        subjects.any((s) => s.name == clean)) return;
    subjects.add(Subject(newId(), clean, color.clamp(0, 5).toInt()));
    await persist();
    _changed();
  }

  Future<void> removeSubject(String id) async {
    if (subjects.length <= 1) return;
    subjects.removeWhere((s) => s.id == id);
    await persist();
    _changed();
  }

  Future<void> saveProfile(String newAlias, Avatar next) async {
    alias = newAlias.trim().isEmpty ? 'مهمان' : newAlias.trim();
    avatar = next;
    profileSet = true;
    syncProfilePending = hasAccount;
    await persist();
    _changed();
    if (cloudReady) unawaited(sync());
  }

  Future<void> setApiBase(String text) async {
    if (hasAccount)
      throw const StudyApiException(
          409, 'برای تغییر نشانی ابتدا از حساب آنلاین خارج شوید.');
    final uri = parseApiBase(text);
    if (text.trim().isNotEmpty && uri == null)
      throw const StudyApiException(400, 'نشانی HTTPS معتبر وارد کنید.');
    apiBase = uri?.toString() ?? '';
    await persist();
    _changed();
  }

  Future<T> withApi<T>(Future<T> Function(StudyApi) action,
      {bool auth = true}) async {
    final base = parseApiBase(apiBase);
    if (base == null)
      throw const StudyApiException(
          0, 'هنوز نشانی سرویس گروه‌ها تنظیم نشده است.');
    if (auth && !cloudReady)
      throw const StudyApiException(
          401, 'ابتدا حساب آنلاین ایجاد یا بازیابی کنید.');
    final client = _apiFactory(base, auth ? _token : null);
    try {
      return await action(client);
    } on StudyApiException catch (e) {
      if (auth && e.status == 401) {
        onlineAuthExpired = true;
        unawaited(_stopNative());
        _changed();
      }
      rethrow;
    } finally {
      client.close();
    }
  }

  RemoteUser _parseUser(Map<String, dynamic> r) =>
      RemoteUser.fromJson(r['user'] ?? r);
  Future<String?> createAccount() async {
    if (hasAccount)
      throw const StudyApiException(409, 'حساب آنلاین از قبل وجود دارد.');
    if (alias.trim().isEmpty || alias == 'مهمان')
      throw const StudyApiException(400, 'نام مستعار انتخاب کنید.');
    final r = await withApi((a) => a.createAccount(alias, avatar), auth: false);
    return _acceptAccount(r);
  }

  Future<String?> recoverAccount(String code) async {
    if (cloudReady)
      throw const StudyApiException(409, 'ابتدا از حساب فعلی خارج شوید.');
    final r = await withApi((a) => a.recover(code.trim()), auth: false);
    return _acceptAccount(r);
  }

  Future<String?> _acceptAccount(Map<String, dynamic> r) async {
    final user = _parseUser(r);
    final token = textOf(r['token']);
    if (user.id.isEmpty || token.isEmpty)
      throw const StudyApiException(0, 'پاسخ سرویس معتبر نبود.');
    final previous = _syncing;
    if (previous != null) await previous;
    final sameAccount = user.id == userId;
    await store.writeToken(token);
    _token = token;
    if (!sameAccount) {
      _detachHistory();
      session = session?.withoutRemote();
    }
    remoteUser = user;
    alias = user.alias;
    avatar = user.avatar;
    profileSet = true;
    onlineAuthExpired = false;
    syncProfilePending = false;
    lastSyncError = null;
    await persist();
    _changed();
    if (pendingCount > 0 || _historyTotal != user.totalSeconds)
      unawaited(sync());
    final recovery = textOf(r['recoveryCode']);
    return recovery.isEmpty ? null : recovery;
  }

  void _detachHistory() {
    _historyTotal = 0;
    records = [
      for (final r in records)
        if (!r.restored) r.pending ? r.withPending(false) : r
    ];
  }

  // Local entries are richer and always win. Import only missing times
  // after recovery or an unfamiliar online total, never as new uploads.
  Future<void> _restoreHistory(RemoteUser user) async {
    final imported = <String, StudyRecord>{};
    var before = 0, sum = 0;
    do {
      final page = await withApi((a) => a.historyBefore(before));
      final rows = listOf(page['sessions']);
      for (final item in rows) {
        final r = StudyRecord.fromJson(item);
        if (r.id.isEmpty ||
            r.elapsedSeconds < 1 ||
            r.startedAt < 1 ||
            r.endedAt - r.startedAt < r.elapsedSeconds * 1000 ||
            (before != 0 && r.startedAt >= before) ||
            imported.containsKey(r.id)) {
          throw const StudyApiException(0, 'زمان جلسه نامعتبر است.');
        }
        imported[r.id] = StudyRecord(
            id: r.id,
            subject: 'مطالعهٔ بازیابی‌شده',
            startedAt: r.startedAt,
            endedAt: r.endedAt,
            elapsedSeconds: r.elapsedSeconds,
            restored: true);
        sum += r.elapsedSeconds;
      }
      final next = page['nextBefore'];
      if (next == null) break;
      if (rows.isEmpty ||
          next is! int ||
          next != imported.values.last.startedAt) {
        throw const StudyApiException(0, 'تاریخچه ناقص است.');
      }
      before = next;
    } while (!_disposed && !_disconnecting && cloudReady);
    if (_disposed || _disconnecting || userId != user.id || !cloudReady) return;
    if (sum != user.totalSeconds) {
      throw const StudyApiException(0, 'تاریخچه در حال به‌روزرسانی است.');
    }
    for (final r in records) {
      imported.remove(r.id);
    }
    records.addAll(imported.values);
    records.sort((a, b) => b.endedAt.compareTo(a.endedAt));
    _historyTotal = sum;
  }

  Future<void> disconnect({bool delete = false}) async {
    if (_disconnecting) return;
    _disconnecting = true;
    _retry?.cancel();
    try {
      final s = session;
      await _stopNative();
      if (s?.groupId.isNotEmpty == true && cloudReady)
        await _postPresence(s!.groupId, 'offline');
      // Let in-flight writes settle before unlinking, to avoid mixing account data.
      final syncing = _syncing;
      if (syncing != null) await syncing;
      if (delete) await withApi((a) => a.deleteMe());
      await store.clearToken();
      _token = null;
      remoteUser = null;
      onlineAuthExpired = false;
      syncProfilePending = false;
      lastSyncError = null;
      activeGroup = null;
      activeGroupFresh = false;
      _detachHistory();
      if (session != null) session = session!.withoutRemote();
      await persist();
      _changed();
    } finally {
      _disconnecting = false;
      if (_nativeDesired) unawaited(_updateNative());
    }
  }

  Future<void> sync() {
    if (!cloudReady || _disconnecting || _disposed) return Future.value();
    final existing = _syncing;
    if (existing != null) {
      // A completion can arrive after this pass took its pending snapshot.
      _syncAgain = true;
      return existing;
    }
    _retry?.cancel();
    return _syncing = _drainSync();
  }

  Future<void> _drainSync() async {
    try {
      do {
        _syncAgain = false;
        final retry = await _syncInner();
        if (retry) {
          if (foreground &&
              cloudReady &&
              !_disposed &&
              !_disconnecting &&
              (syncProfilePending ||
                  pendingCount > 0 ||
                  _historyTotal != remoteUser?.totalSeconds)) {
            _retry = Timer(Duration(seconds: _retrySeconds), () {
              if (foreground) unawaited(sync());
            });
            _retrySeconds = math.min(300, _retrySeconds * 2);
          }
          break;
        }
        _retrySeconds = 5;
      } while (_syncAgain &&
          !_disposed &&
          cloudReady &&
          !_disconnecting &&
          (syncProfilePending || pendingCount > 0));
    } finally {
      _syncing = null;
    }
  }

  Future<bool> _syncInner() async {
    var retry = false;
    try {
      for (final record in records.where((r) => r.pending).toList().reversed) {
        if (!cloudReady) break;
        Map<String, dynamic> r;
        try {
          r = await withApi((a) => a.record(record));
        } on StudyApiException catch (e) {
          if ([
            'overlapping_session',
            'idempotency_conflict',
            'pre_account_session'
          ].contains(e.code)) {
            records = records
                .map((x) =>
                    x.id == record.id ? x.withPending(false, error: e.code) : x)
                .toList();
            await persist();
            continue;
          }
          rethrow;
        }
        final total = r['totalSeconds'];
        if (total is! int || total < record.elapsedSeconds) {
          throw const StudyApiException(0, 'ثبت زمان تأیید نشد.');
        }
        if (_historyTotal + record.elapsedSeconds == total)
          _historyTotal = total;
        if (remoteUser != null) {
          final user = remoteUser!;
          remoteUser = RemoteUser(
              id: user.id,
              alias: user.alias,
              avatar: user.avatar,
              totalSeconds: total,
              milestone: reachedMilestone(total));
        }
        records = records
            .map((x) => x.id == record.id ? x.withPending(false) : x)
            .toList();
        await persist();
      }
      if (syncProfilePending) {
        final snapshotAlias = alias;
        final snapshotAvatar = avatar;
        final r =
            await withApi((a) => a.updateMe(snapshotAlias, snapshotAvatar));
        final u = _parseUser(r);
        if (u.id == userId) remoteUser = u;
        if (alias == snapshotAlias && identical(avatar, snapshotAvatar))
          syncProfilePending = false;
      }
      if (cloudReady) {
        final r = await withApi((a) => a.me());
        final user = _parseUser(r);
        if (user.id == userId) {
          remoteUser = user;
          // Previous API versions still support uploads, but not readback.
          if (r['sessionHistory'] == true &&
              _historyTotal != user.totalSeconds) {
            await _restoreHistory(user);
          }
        }
      }
      lastSyncError = null;
    } on StudyApiException catch (e) {
      retry = e.status == 0 ||
          e.status == 408 ||
          e.status == 429 ||
          e.status >= 500 ||
          e.code == 'future_session';
      lastSyncError =
          e.code == 'future_session' ? 'ساعت دستگاه را بررسی کنید.' : e.message;
    } catch (_) {
      lastSyncError = 'همگام‌سازی انجام نشد. اطلاعات روی دستگاه محفوظ است.';
    }
    await persist();
    _changed();
    return retry;
  }

  Future<StudyGroup> fetchGroup(String id) => withApi((a) => a.group(id));
  Future<List<StudyGroup>> fetchGroups() => withApi((a) => a.groups());
  Future<StudyGroup> createGroup(String name) =>
      withApi((a) => a.createGroup(name));
  Future<StudyGroup> joinGroup(String invite) =>
      withApi((a) => a.joinGroup(invite));
  Future<void> leaveGroup(String id) async {
    if (session?.groupId == id) {
      throw const StudyApiException(
          409, 'پیش از خروج، جلسهٔ گروهی را پایان دهید.');
    }
    await withApi((a) => a.leaveGroup(id));
  }

  Future<void> _postPresence(String id, String status) {
    _lastPresenceAt = _now();
    final sessionId = session?.id;
    final queued = _presenceQueue.then((_) async {
      if (!cloudReady) return;
      // Superseded queued heartbeats must not revive a finished session.
      if (status != 'offline' &&
          (_disconnecting ||
              session?.groupId != id ||
              session?.id != sessionId ||
              (session?.running == true ? 'studying' : 'break') != status))
        return;
      try {
        // Measure at transmission time, not when this heartbeat was queued.
        final net = status == 'offline' ? 0 : _elapsedMs() ~/ 1000;
        final group = await withApi((a) => a.presence(id, status, net));
        if (session?.id != sessionId) return;
        if (session?.groupId == id) {
          activeGroup = group;
          activeGroupFresh = true;
        }
        presenceError = null;
      } on StudyApiException catch (e) {
        presenceError = e.message;
        activeGroupFresh = false;
      } catch (_) {
        presenceError = 'حضور زنده تأیید نشد.';
        activeGroupFresh = false;
      }
      _changed();
    });
    _presenceQueue = queued.catchError((Object _) {});
    return _presenceQueue;
  }

  Future<void> refreshActiveGroup() async {
    final id = session?.groupId ?? '';
    final sessionId = session?.id;
    if (id.isEmpty || !cloudReady || _groupFetching) return;
    _groupFetching = true;
    _lastGroupFetch = _now();
    try {
      final group = await fetchGroup(id);
      if (session?.id == sessionId && session?.groupId == id) {
        activeGroup = group;
        activeGroupFresh = true;
      }
    } catch (_) {
      activeGroupFresh = false;
    } finally {
      _groupFetching = false;
      _changed();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    foreground = state == AppLifecycleState.resumed;
    final s = session;
    if (s != null) {
      final now = _now();
      final ms = _elapsedMs(now);
      session = s.checkpoint(now, ms, run: s.running && !s.plan.resting);
      if (s.plan.resting) {
        session = session!.withPlan(s.plan.restCheckpoint(now));
        restSeconds.value = _restRemaining();
      }
      _segment
        ..stop()
        ..reset();
      if (s.running && !s.plan.resting) _segment.start();
      seconds.value = ms ~/ 1000;
      unawaited(persist());
    }
    if (foreground) {
      tick();
      if (cloudReady) {
        unawaited(sync());
        if (session?.groupId.isNotEmpty == true) {
          unawaited(_postPresence(
              session!.groupId, session!.running ? 'studying' : 'break'));
          unawaited(_updateNative());
        }
      }
    } else {
      // No fictitious background online presence. The server expires the last
      // heartbeat after 95 seconds; local net study remains recorded.
      activeGroupFresh = false;
    }
    _changed();
  }

  @override
  void dispose() {
    _disposed = true;
    _timer?.cancel();
    _retry?.cancel();
    _segment.stop();
    if (observeLifecycle) WidgetsBinding.instance.removeObserver(this);
    seconds.dispose();
    restSeconds.dispose();
    super.dispose();
  }
}
