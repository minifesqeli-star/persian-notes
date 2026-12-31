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

/// Registration succeeded remotely. Let the user save their code even if
/// secure storage fails locally. Never include it in the error message.
class UnsavedStudyAccount implements Exception {
  final String recoveryCode;
  const UnsavedStudyAccount(this.recoveryCode);
}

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
  final ApiFactory _apiFactory;
  final bool observeLifecycle;
  final bool automaticTick;
  StudyController(
    this.store, {
    int Function()? now,
    ApiFactory? apiFactory,
    this.observeLifecycle = true,
    this.automaticTick = true,
  })  : _now = now ?? (() => DateTime.now().millisecondsSinceEpoch),
        _apiFactory =
            apiFactory ?? ((base, token) => StudyApi(base, token: token));
  final ValueNotifier<int> seconds = ValueNotifier(0);
  final ValueNotifier<int> restSeconds = ValueNotifier(0);
  final Stopwatch _segment = Stopwatch();
  Timer? _timer;
  DateTime? _lastDisplayDay;
  Future<void> _writes = Future.value();
  Future<void> _presenceQueue = Future.value();
  Future<void> _nativeQueue = Future.value();
  int _nativeRevision = 0;
  bool _nativeMightBeRunning = false, _disconnecting = false;
  Future<void>? _syncing;
  bool _disposed = false, _finishing = false, _writingSession = false;
  bool welcomed = false;
  bool foreground = true,
      reduceMotion = false,
      quietMode = false,
      profileSet = false;
  bool backgroundPresence = false, _nativeHeartbeat = false;
  static const _focusService = MethodChannel(
    'ir.sampastudy.study/focus_service',
  );
  bool syncProfilePending = false,
      storageFailed = false,
      onlineAuthExpired = false;
  String theme = 'system', alias = 'مهمان';
  Avatar avatar = const Avatar();
  int goalMinutes = 180;
  int consecutiveGoalDays = 5;
  List<Subject> subjects = [...defaultSubjects];
  final Map<String, FocusPlan> _focusPresets = {};
  String? _lastFocusSubjectId;
  String? get lastFocusSubjectId =>
      subjects.any((s) => s.id == _lastFocusSubjectId)
          ? _lastFocusSubjectId
          : null;
  FocusPlan? presetFor(String subjectId) =>
      subjects.any((s) => s.id == subjectId)
          ? _focusPresets[subjectId]?.fresh
          : null;
  FocusPlan quickPlanFor(String subjectId) =>
      presetFor(subjectId) ?? const FocusPlan();
  int todaySubjectSeconds(String subject) {
    final day = DateTime.fromMillisecondsSinceEpoch(_now());
    return displayRecords
        .where((r) => r.subject == subject)
        .fold(0, (a, r) => a + r.secondsOn(day));
  }

  DateTime get today => DateTime.fromMillisecondsSinceEpoch(_now());
  List<StudyRecord> records = [];
  StudySession? session;
  StudyRecord? lastCompleted;
  RemoteUser? remoteUser;
  String? _token;
  static const serviceOrigin = 'https://focus.sampastudy.ir';
  String apiBase = const String.fromEnvironment('STUDY_API_BASE',
      defaultValue: serviceOrigin);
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

  /// Read-only, local projection of a running or paused session. It uses
  /// exactly the same net spans and integer seconds as final completion
  /// without inserting history, scheduling sync, or writing to storage.
  StudyRecord? get liveStudyRecord {
    final s = session;
    if (s == null || records.any((r) => r.id == s.id)) return null;
    final elapsedMs = _elapsedMs();
    if (elapsedMs < 1000) return null;
    return _sessionRecord(s, _now(), elapsedMs, pending: false);
  }

  /// Real completed records plus an optional in-memory study projection.
  /// Only use for time displays. History, export, and sync use [records].
  Iterable<StudyRecord> get displayRecords sync* {
    yield* records;
    final live = liveStudyRecord;
    if (live != null) yield live;
  }

  // The online character uses the same achievement baseline as the group.
  // Guest history is deliberately private; only pending post-consent sessions
  // can be added optimistically and they reconcile once accepted.
  int get visibleTotalSeconds => remoteUser == null
      ? totalSeconds
      : remoteUser!.totalSeconds +
          records
              .where((r) => r.pending)
              .fold(0, (a, r) => a + r.elapsedSeconds);
  int get todaySeconds =>
      secondsOn(DateTime.fromMillisecondsSinceEpoch(_now()));
  int get milestone => reachedMilestone(visibleTotalSeconds);
  int get activeVisualSeconds => visibleTotalSeconds + seconds.value;
  int get pendingCount => records.where((r) => r.pending).length;
  int get conflictedCount =>
      records.where((r) => r.syncError.isNotEmpty).length;
  String get userId => remoteUser?.id ?? '';
  int secondsOn(DateTime day) =>
      displayRecords.fold(0, (a, r) => a + r.secondsOn(day));
  List<StudyRecord> periodRecords(int days) {
    final now = DateTime.fromMillisecondsSinceEpoch(_now());
    final from = DateTime(now.year, now.month, now.day - days + 1);
    return records
        .where((r) => r.endedAt >= from.millisecondsSinceEpoch)
        .toList();
  }

  int periodSeconds(int days) {
    final now = DateTime.fromMillisecondsSinceEpoch(_now());
    var n = 0;
    for (final record in displayRecords) {
      for (var i = 0; i < days; i++) {
        n += record.secondsOn(DateTime(now.year, now.month, now.day - i));
      }
    }
    return n;
  }

  Map<String, int> subjectTotals(int days) {
    final now = DateTime.fromMillisecondsSinceEpoch(_now());
    final out = <String, int>{};
    for (final r in displayRecords) {
      var amount = 0;
      for (var i = 0; i < days; i++) {
        amount += r.secondsOn(DateTime(now.year, now.month, now.day - i));
      }
      if (amount > 0)
        out.update(r.subject, (v) => v + amount, ifAbsent: () => amount);
    }
    return out;
  }

  Future<void> init() async {
    try {
      final raw = await store.read();
      if (raw != null) {
        final m = mapOf(jsonDecode(raw));
        // Existing installations predate onboarding, including local guests.
        welcomed = m['welcomed'] != false;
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
        final rawPresets = mapOf(m['focusPresets']);
        for (final item in subjects) {
          final rawPreset = rawPresets[item.id];
          if (rawPreset is Map)
            _focusPresets[item.id] = FocusPlan.fromJson(rawPreset).fresh;
        }
        final savedLast = textOf(m['lastFocusSubjectId']);
        if (_focusPresets.containsKey(savedLast))
          _lastFocusSubjectId = savedLast;
        final ids = <String>{};
        records = listOf(m['records'])
            .map(StudyRecord.fromJson)
            .where(
              (r) =>
                  r.id.isNotEmpty &&
                  r.startedAt > 0 &&
                  r.endedAt >= r.startedAt &&
                  r.elapsedSeconds > 0 &&
                  ids.add(r.id),
            )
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
          final token = await store.readToken();
          if (u.id.isNotEmpty && token != null && token.isNotEmpty) {
            remoteUser = u;
            _token = token;
          }
        }
        syncProfilePending = m['syncProfilePending'] == true;
      }
    } catch (_) {
      storageFailed = true;
    }
    if (!cloudReady) {
      records = records.map((r) => r.withPending(false)).toList();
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
    _lastDisplayDay = localDay(today);
    if (observeLifecycle) WidgetsBinding.instance.addObserver(this);
    if (automaticTick)
      _timer = Timer.periodic(const Duration(seconds: 1), (_) => tick());
    // An explicitly connected account may reconcile its own pending events.
    if (cloudReady) unawaited(sync());
    if (backgroundPresence && session?.groupId.isNotEmpty == true)
      unawaited(_updateNative());
    _changed();
  }

  Map<String, dynamic> _snapshot() => {
        'welcomed': welcomed,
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
        'focusPresets': {
          for (final e in _focusPresets.entries) e.key: e.value.fresh.toJson(),
        },
        'lastFocusSubjectId': lastFocusSubjectId,
        'records': records.map((r) => r.toJson()).toList(),
        'session': session?.toJson(),
        'remoteUser': remoteUser?.toJson(),
        'syncProfilePending': syncProfilePending,
      };
  Future<void> persist() {
    final json = jsonEncode(_snapshot());
    final result = _writes.then((_) => store.write(json));
    _writes = result.then(
      (_) {
        if (storageFailed) {
          storageFailed = false;
          _changed();
        }
      },
      onError: (Object error, StackTrace stack) {
        storageFailed = true;
        _changed();
      },
    );
    return _writes;
  }

  void _changed() {
    if (!_disposed) notifyListeners();
  }

  int _elapsedMs() =>
      session?.elapsedMsAt(_now(), monotonicMs: _segment.elapsedMilliseconds) ??
      0;
  int _restRemaining() {
    final plan = session?.plan;
    if (plan == null || !plan.resting) return 0;
    return math.max(
      0,
      (plan.restDurationSeconds * 1000 - plan.restElapsedAt(_now()) + 999) ~/
          1000,
    );
  }

  void tick() {
    final day = localDay(today);
    if (_lastDisplayDay != day) {
      _lastDisplayDay = day;
      _changed();
    }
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
        final currentMilestone = reachedMilestone(
          (remoteUser?.totalSeconds ?? 0) + seconds.value,
        );
        if (currentMilestone != _lastReportedMilestone ||
            (!_nativeHeartbeat && _now() - _lastPresenceAt >= 30000)) {
          _lastReportedMilestone = currentMilestone;
          unawaited(
            _postPresence(
              s.groupId,
              s.running ? 'studying' : 'break',
              seconds.value,
            ),
          );
        }
        if (_now() - _lastGroupFetch >= 12000) unawaited(refreshActiveGroup());
      }
    }
  }

  Future<bool> startSession({
    required String subject,
    required int targetSeconds,
    String goal = '',
    String groupId = '',
    FocusPlan? plan,
  }) async {
    if (session != null || sessionBusy || _disconnecting) return false;
    _writingSession = true;
    final now = _now();
    if (groupId.isNotEmpty && !cloudReady) {
      _writingSession = false;
      return false;
    }
    lastCompleted = null;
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
        restAccumulatedMs: 0,
      ),
    );
    if (groupId.isEmpty) {
      final match = subjects.where((s) => s.name == subject).firstOrNull;
      if (match != null) {
        _focusPresets[match.id] = configured.fresh;
        _lastFocusSubjectId = match.id;
      }
    }
    seconds.value = 0;
    restSeconds.value = 0;
    _segment
      ..reset()
      ..start();
    await persist();
    _writingSession = false;
    _changed();
    if (groupId.isNotEmpty) {
      unawaited(_postPresence(groupId, 'studying', 0));
      unawaited(_updateNative());
    }
    return true;
  }

  Future<void> togglePause() async {
    final s = session;
    if (s == null || sessionBusy) return;
    _writingSession = true;
    final ms = _elapsedMs();
    final now = _now();
    if (s.plan.resting) {
      if (_restRemaining() > 0) {
        session = s.withPlan(
          s.plan.restCheckpoint(now, running: !s.plan.restRunning),
        );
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
      unawaited(
        _postPresence(
          s.groupId,
          s.running ? 'break' : 'studying',
          seconds.value,
        ),
      );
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
    final ms = _elapsedMs();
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
      unawaited(_postPresence(current.groupId, 'break', seconds.value));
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
      unawaited(_postPresence(current.groupId, 'studying', seconds.value));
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
    session = current.withPlan(
      current.plan.copyWith(focusSeconds: next),
      targetSeconds: next,
    );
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
    final ms = _elapsedMs(), elapsed = ms ~/ 1000;
    final prior = current.lapMarks.isEmpty ? 0 : current.lapMarks.last;
    if (elapsed <= prior) return false;
    _writingSession = true;
    session = current.checkpoint(_now(), ms, run: true).withLapMarks([
      ...current.lapMarks,
      elapsed,
    ]);
    _segment
      ..reset()
      ..start();
    seconds.value = elapsed;
    await persist();
    _writingSession = false;
    _changed();
    return true;
  }

  StudyRecord _sessionRecord(StudySession s, int now, int elapsedMs,
      {required bool pending}) {
    final finished = s.checkpoint(now, elapsedMs, run: false);
    final spanEnd = finished.spans.isEmpty ? now : finished.spans.last.endMs;
    final end = math.max(
      s.startedAt + (elapsedMs ~/ 1000) * 1000,
      math.min(now, spanEnd),
    );
    return StudyRecord(
      id: s.id,
      subject: s.subject,
      goal: s.goal,
      groupId: s.groupId,
      startedAt: s.startedAt,
      endedAt: end,
      elapsedSeconds: elapsedMs ~/ 1000,
      mode: s.plan.mode,
      roundsCompleted: s.plan.isPomodoro
          ? math.min(s.plan.rounds, elapsedMs ~/ 1000 ~/ s.plan.focusSeconds)
          : 0,
      lapSeconds: s.plan.mode == 'stopwatch'
          ? lapDurations(s.lapMarks, elapsedMs ~/ 1000)
          : const [],
      pending: pending,
      spans: finished.spans,
    );
  }

  Future<StudyRecord?> finishSession() async {
    final s = session;
    if (s == null || _finishing || _writingSession) return null;
    _finishing = true;
    final now = _now();
    final elapsedMs = _elapsedMs();
    _segment.stop();
    _segment.reset();
    session = null;
    StudyRecord? record;
    if (elapsedMs >= 1000 && !records.any((r) => r.id == s.id)) {
      record = _sessionRecord(
        s,
        now,
        elapsedMs,
        pending: s.remoteEligible && cloudReady,
      );
      records.insert(0, record);
      lastCompleted = record;
    }
    // Listeners must see the completed record before the live counter clears.
    seconds.value = 0;
    restSeconds.value = 0;
    // Remove active state and record completion in the same serialized snapshot.
    await persist();
    activeGroup = null;
    activeGroupFresh = false;
    await _stopNative();
    // Queue offline for the old session before allowing another session to
    // start, so an old completion cannot mark the new same-group timer offline.
    if (s.groupId.isNotEmpty) unawaited(_postPresence(s.groupId, 'offline', 0));
    _finishing = false;
    _changed();
    if (record?.pending == true) unawaited(sync());
    return record;
  }

  void dismissCompletion() {
    lastCompleted = null;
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
        final ok = await _focusService.invokeMethod<bool>('update', {
          'groupId': current.groupId,
          'baseUrl': apiBase,
          'token': _token,
          'status': current.running ? 'studying' : 'break',
          'elapsedSeconds': _elapsedMs() ~/ 1000,
          'targetSeconds':
              current.plan.resting ? 0 : current.stageLimitMs ~/ 1000,
          'nextRestSeconds': current.running && current.plan.hasNextRound
              ? current.plan.restDurationSeconds
              : 0,
          'restRemainingSeconds':
              current.plan.resting && current.plan.restRunning
                  ? _restRemaining()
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
    _focusPresets.remove(id);
    if (_lastFocusSubjectId == id) _lastFocusSubjectId = null;
    await persist();
    _changed();
  }

  Future<void> completeWelcome() async {
    if (welcomed) return;
    welcomed = true;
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
        409,
        'برای تغییر نشانی ابتدا از حساب آنلاین خارج شوید.',
      );
    final uri = parseApiBase(text);
    if (text.trim().isNotEmpty && uri == null)
      throw const StudyApiException(400, 'نشانی HTTPS معتبر وارد کنید.');
    apiBase = uri?.toString() ?? '';
    await persist();
    _changed();
  }

  Future<T> withApi<T>(
    Future<T> Function(StudyApi) action, {
    bool auth = true,
  }) async {
    final base = parseApiBase(apiBase);
    if (base == null)
      throw const StudyApiException(
        0,
        'هنوز نشانی سرویس گروه‌ها تنظیم نشده است.',
      );
    if (auth && !cloudReady)
      throw const StudyApiException(
        401,
        'ابتدا حساب آنلاین ایجاد یا بازیابی کنید.',
      );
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
  Future<String?> createAccount({String? name, Avatar? character}) async {
    if (hasAccount)
      throw const StudyApiException(409, 'حساب آنلاین از قبل وجود دارد.');
    final requested = (name ?? alias).trim();
    if (requested.isEmpty || requested == 'مهمان')
      throw const StudyApiException(400, 'نام مستعار انتخاب کنید.');
    final r = await withApi(
        (a) => a.createAccount(requested, character ?? avatar),
        auth: false);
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
    final recovery = textOf(r['recoveryCode']);
    try {
      await store.writeToken(token);
    } catch (_) {
      if (recovery.isNotEmpty) throw UnsavedStudyAccount(recovery);
      rethrow;
    }
    _token = token;
    welcomed = true;
    // A code can belong to a different account after an expired session.
    // Never submit the previous account's pending records as this user.
    if (remoteUser != null && user.id != remoteUser!.id) {
      records = records.map((r) => r.withPending(false)).toList();
      activeGroup = null;
      activeGroupFresh = false;
    }
    remoteUser = user;
    alias = user.alias;
    avatar = user.avatar;
    profileSet = true;
    onlineAuthExpired = false;
    syncProfilePending = false;
    // Do not upload existing guest records or an already-running guest timer.
    if (session != null) session = session!.withoutRemote();
    await persist();
    _changed();
    return recovery.isEmpty ? null : recovery;
  }

  Future<void> disconnect({bool delete = false}) async {
    if (_disconnecting) return;
    _disconnecting = true;
    try {
      final s = session;
      await _stopNative();
      if (s?.groupId.isNotEmpty == true && cloudReady)
        await _postPresence(s!.groupId, 'offline', 0);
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
      records = records.map((r) => r.withPending(false)).toList();
      if (session != null) session = session!.withoutRemote();
      await persist();
      _changed();
    } finally {
      _disconnecting = false;
      if (_nativeDesired) unawaited(_updateNative());
    }
  }

  Future<void> sync() {
    if (!cloudReady || _disconnecting) return Future.value();
    final existing = _syncing;
    if (existing != null) return existing;
    final work = _syncInner();
    _syncing = work;
    return work.whenComplete(() => _syncing = null);
  }

  Future<void> _syncInner() async {
    try {
      if (syncProfilePending) {
        final snapshotAlias = alias;
        final snapshotAvatar = avatar;
        final r = await withApi(
          (a) => a.updateMe(snapshotAlias, snapshotAvatar),
        );
        final u = _parseUser(r);
        if (u.id == userId) remoteUser = u;
        if (alias == snapshotAlias && identical(avatar, snapshotAvatar))
          syncProfilePending = false;
      }
      for (final record in records.where((r) => r.pending).toList().reversed) {
        if (!cloudReady) break;
        Map<String, dynamic> r;
        try {
          r = await withApi((a) => a.record(record));
        } on StudyApiException catch (e) {
          if ([
            'overlapping_session',
            'idempotency_conflict',
            'pre_account_session',
            'future_session',
          ].contains(e.code)) {
            records = records
                .map(
                  (x) => x.id == record.id
                      ? x.withPending(false, error: e.code)
                      : x,
                )
                .toList();
            await persist();
            continue;
          }
          rethrow;
        }
        final total = r['totalSeconds'];
        if (total is num && remoteUser != null) {
          final user = remoteUser!;
          remoteUser = RemoteUser(
            id: user.id,
            alias: user.alias,
            avatar: user.avatar,
            totalSeconds: total.toInt(),
            milestone: reachedMilestone(total.toInt()),
          );
        }
        records = records
            .map((x) => x.id == record.id ? x.withPending(false) : x)
            .toList();
        await persist();
      }
      if (cloudReady) {
        final r = await withApi((a) => a.me());
        final user = _parseUser(r);
        if (user.id == userId) remoteUser = user;
      }
      lastSyncError = null;
    } on StudyApiException catch (e) {
      lastSyncError = e.message;
    } catch (_) {
      lastSyncError = 'همگام‌سازی انجام نشد. اطلاعات روی دستگاه محفوظ است.';
    }
    await persist();
    _changed();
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
        409,
        'پیش از خروج، جلسهٔ گروهی را پایان دهید.',
      );
    }
    await withApi((a) => a.leaveGroup(id));
  }

  Future<void> _postPresence(String id, String status, int elapsed) {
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
        final group = await withApi((a) => a.presence(id, status, elapsed));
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
    if (id.isEmpty || !cloudReady || _groupFetching) return;
    _groupFetching = true;
    _lastGroupFetch = _now();
    try {
      final group = await fetchGroup(id);
      if (session?.groupId == id) {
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
      final ms = _elapsedMs();
      final now = _now();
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
          unawaited(
            _postPresence(
              session!.groupId,
              session!.running ? 'studying' : 'break',
              seconds.value,
            ),
          );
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
    _segment.stop();
    if (observeLifecycle) WidgetsBinding.instance.removeObserver(this);
    seconds.dispose();
    restSeconds.dispose();
    super.dispose();
  }
}
