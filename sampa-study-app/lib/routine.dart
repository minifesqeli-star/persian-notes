import 'dart:math' as math;

const studyModes = ['timed', 'free', 'pomodoro', 'deep', 'stopwatch'];
String modeLabel(String mode) => switch (mode) {
  'free' => 'آزاد',
  'pomodoro' => 'پومودورو',
  'deep' => 'تمرکز عمیق',
  'stopwatch' => 'کرنومتر',
  _ => 'زمان‌دار',
};

/// A focus plan is local, independent of group membership. The timer never
/// auto-starts the next focus round after a break; net study and break time
/// remain separate. Rest countdowns and the current round survive restart.
class FocusPlan {
  final String mode;
  final int focusSeconds, shortRestSeconds, longRestSeconds, rounds, longEvery;
  final int round, restStartedAt, restAccumulatedMs;
  final bool resting, restRunning;
  const FocusPlan({
    this.mode = 'timed',
    this.focusSeconds = 1500,
    this.shortRestSeconds = 300,
    this.longRestSeconds = 900,
    this.rounds = 4,
    this.longEvery = 4,
    this.round = 1,
    this.resting = false,
    this.restStartedAt = 0,
    this.restAccumulatedMs = 0,
    this.restRunning = false,
  });
  bool get isPomodoro => mode == 'pomodoro';
  bool get isCountUp => mode == 'free' || mode == 'stopwatch';
  int get totalTargetSeconds => isCountUp
      ? 0
      : isPomodoro
      ? focusSeconds * rounds
      : focusSeconds;
  int get stageTargetSeconds =>
      isPomodoro ? focusSeconds * round : totalTargetSeconds;
  bool get hasNextRound => isPomodoro && round < rounds;
  int get restDurationSeconds =>
      round % longEvery == 0 ? longRestSeconds : shortRestSeconds;
  bool get longBreak => round % longEvery == 0;
  int restElapsedAt(int nowMs) {
    if (!resting) return 0;
    final delta = restRunning ? math.max(0, nowMs - restStartedAt) : 0;
    return (restAccumulatedMs + delta)
        .clamp(0, restDurationSeconds * 1000)
        .toInt();
  }

  FocusPlan copyWith({
    String? mode,
    int? focusSeconds,
    int? shortRestSeconds,
    int? longRestSeconds,
    int? rounds,
    int? longEvery,
    int? round,
    bool? resting,
    bool? restRunning,
    int? restStartedAt,
    int? restAccumulatedMs,
  }) => FocusPlan(
    mode: mode ?? this.mode,
    focusSeconds: focusSeconds ?? this.focusSeconds,
    shortRestSeconds: shortRestSeconds ?? this.shortRestSeconds,
    longRestSeconds: longRestSeconds ?? this.longRestSeconds,
    rounds: rounds ?? this.rounds,
    longEvery: longEvery ?? this.longEvery,
    round: round ?? this.round,
    resting: resting ?? this.resting,
    restRunning: restRunning ?? this.restRunning,
    restStartedAt: restStartedAt ?? this.restStartedAt,
    restAccumulatedMs: restAccumulatedMs ?? this.restAccumulatedMs,
  );

  /// A repeatable configuration never carries elapsed time, lap marks,
  /// active round, or rest-running state from the previous session.
  FocusPlan get fresh => copyWith(
    round: 1,
    resting: false,
    restRunning: false,
    restStartedAt: 0,
    restAccumulatedMs: 0,
  );

  FocusPlan beginRest(int at) => copyWith(
    resting: true,
    restRunning: true,
    restStartedAt: at,
    restAccumulatedMs: 0,
  );
  FocusPlan restCheckpoint(int now, {bool? running}) => copyWith(
    restStartedAt: now,
    restAccumulatedMs: restElapsedAt(now),
    restRunning: running ?? restRunning,
  );
  FocusPlan nextRound() => copyWith(
    round: math.min(round + 1, rounds),
    resting: false,
    restRunning: false,
    restStartedAt: 0,
    restAccumulatedMs: 0,
  );
  factory FocusPlan.fromJson(Object? raw, {int targetSeconds = 1500}) {
    if (raw is! Map)
      return FocusPlan(
        mode: targetSeconds <= 0 ? 'free' : 'timed',
        focusSeconds: targetSeconds.clamp(60, 43200).toInt(),
      );
    int read(String key, int fallback, int low, int high) =>
        (raw[key] is num ? (raw[key] as num).toInt() : fallback)
            .clamp(low, high)
            .toInt();
    final rounds = read('rounds', 4, 1, 12);
    final mode = studyModes.contains(raw['mode'])
        ? raw['mode'] as String
        : 'timed';
    final focus = read(
      'focusSeconds',
      1500,
      60,
      mode == 'pomodoro' ? math.min(10800, 86400 ~/ rounds) : 43200,
    );
    final round = read('round', 1, 1, rounds);
    return FocusPlan(
      mode: mode,
      focusSeconds: focus,
      shortRestSeconds: read('shortRestSeconds', 300, 60, 3600),
      longRestSeconds: read('longRestSeconds', 900, 60, 10800),
      rounds: rounds,
      longEvery: read('longEvery', 4, 2, 12),
      round: round,
      resting: mode == 'pomodoro' && round < rounds && raw['resting'] == true,
      restStartedAt: read('restStartedAt', 0, 0, 4102444800000),
      restAccumulatedMs: read('restAccumulatedMs', 0, 0, 10800000),
      restRunning: raw['restRunning'] == true,
    );
  }
  Map<String, dynamic> toJson() => {
    'mode': mode,
    'focusSeconds': focusSeconds,
    'shortRestSeconds': shortRestSeconds,
    'longRestSeconds': longRestSeconds,
    'rounds': rounds,
    'longEvery': longEvery,
    'round': round,
    'resting': resting,
    'restStartedAt': restStartedAt,
    'restAccumulatedMs': restAccumulatedMs,
    'restRunning': restRunning,
  };
}
