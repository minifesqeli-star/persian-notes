import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'controller.dart';
import 'campaigns.dart';
import 'design.dart';
import 'models.dart';
import 'routine.dart';
import 'study_pages.dart' show copyRecords, LapSummary, studySubjectIcon;
import 'timeline.dart';

class StudyDay {
  final DateTime date;
  final int seconds;
  const StudyDay(this.date, this.seconds);
}

/// One immutable calculation per render, including at most one provisional
/// active record. Totals, trend, distribution and goals use the same snapshot.
class StudyStatsSnapshot {
  final int total, daysStudied, target, weeklyGoals, completedCount;
  final List<StudyDay> series;
  final Map<String, int> subjects;
  final List<StudyRecord> records;
  const StudyStatsSnapshot(
      {required this.total,
      required this.daysStudied,
      required this.target,
      required this.weeklyGoals,
      required this.completedCount,
      required this.series,
      required this.subjects,
      required this.records});
  factory StudyStatsSnapshot.from(StudyController state, int days) {
    final today = state.today;
    final snapshot = state.displayRecords.toList(growable: false);
    final subjects = <String, int>{};
    final series = <StudyDay>[];
    final weekly = <int>[];
    final length = math.max(days, 7);
    for (int i = 0; i < length; i++) {
      final date =
          DateTime(today.year, today.month, today.day - length + 1 + i);
      int amount = 0;
      for (final r in snapshot) {
        final seconds = r.secondsOn(date);
        amount += seconds;
        if (i >= length - days && seconds > 0)
          subjects.update(r.subject, (v) => v + seconds,
              ifAbsent: () => seconds);
      }
      if (i >= length - 7) weekly.add(amount);
      if (i >= length - days) series.add(StudyDay(date, amount));
    }
    final total = series.fold(0, (a, b) => a + b.seconds);
    final target = state.goalMinutes * 60 * days;
    return StudyStatsSnapshot(
        total: total,
        daysStudied: series.where((d) => d.seconds > 0).length,
        target: target,
        weeklyGoals: weekly.where((s) => s >= state.goalMinutes * 60).length,
        completedCount: state.periodRecords(days).length,
        series: series,
        subjects: subjects,
        records: snapshot);
  }
  int get average => series.isEmpty ? 0 : total ~/ series.length;
}

String _periodLabel(int days) => days == 1 ? 'امروز' : '${fa(days)} روز';

String _exact(int seconds, {bool live = false}) =>
    live ? timeOf(seconds, secondsAlways: true) : durationOf(seconds);

class StatsPage extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback milestones;
  final CampaignCatalog? campaigns;
  const StatsPage(
      {super.key,
      required this.state,
      required this.catalog,
      required this.milestones,
      this.campaigns});
  @override
  State<StatsPage> createState() => _StatsPageState();
}

class _StatsPageState extends State<StatsPage> {
  int days = 7;
  DateTime? selection;
  bool allSubjects = false;
  StudyController get state => widget.state;
  void choosePeriod(int value) => setState(() {
        days = value;
        selection = null;
        allSubjects = false;
      });
  @override
  Widget build(BuildContext context) {
    final data = StudyStatsSnapshot.from(state, days);
    final selected = data.series
            .where((d) => selection != null && dayEquals(d.date, selection!))
            .firstOrNull ??
        data.series.last;
    final entries = data.subjects.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final from = data.series.first.date, to = data.series.last.date;
    final range = days == 1
        ? jalaliLabel(to)
        : '${jalaliLabel(from)} تا ${jalaliLabel(to)}';
    final progress =
        (data.total / math.max(1, data.target)).clamp(0, 1).toDouble();
    final percent = (data.total * 100 / math.max(1, data.target)).round();
    final live = state.session != null;
    return PaddedList(children: [
      _PeriodSwitch(days: days, onSelect: choosePeriod),
      const SizedBox(height: 12),
      Sheet(
        padding: const EdgeInsets.all(14),
        radius: 24,
        border: BorderSide(color: context.c.outlineVariant),
        child:
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 4,
              children: [
                Text('مجموع مطالعه', style: context.t.bodySmall),
                Text(range, style: context.t.bodySmall),
              ]),
          const SizedBox(height: 4),
          Text(_exact(data.total, live: live),
              key: const Key('period-study-total'),
              textDirection: live ? TextDirection.ltr : TextDirection.rtl,
              textAlign: TextAlign.right,
              style:
                  context.t.titleLarge?.copyWith(fontSize: 29, height: 1.35)),
          const SizedBox(height: 9),
          Row(children: [
            Expanded(
                child: Text('هدف · ${durationOf(data.target)}',
                    style: context.t.bodySmall)),
            Text('${fa(percent)}٪',
                style:
                    context.t.titleSmall?.copyWith(color: context.c.primary)),
          ]),
          const SizedBox(height: 6),
          Semantics(
              label: '${fa(percent)} درصد هدف دوره',
              child: LinearProgressIndicator(
                  value: progress,
                  minHeight: 7,
                  borderRadius: BorderRadius.circular(5))),
          const SizedBox(height: 14),
          Row(children: [
            Expanded(
                child: _Metric(
                    label: days == 1 ? 'جلسات ثبت‌شده' : 'میانگین روزانه',
                    value: days == 1
                        ? fa(data.completedCount)
                        : durationOf(data.average))),
            Container(width: 1, height: 40, color: context.c.outlineVariant),
            Expanded(
                child: _Metric(
                    label: days == 1 ? 'درس‌های مطالعه‌شده' : 'روزهای مطالعه',
                    value: days == 1
                        ? fa(entries.length)
                        : '${fa(data.daysStudied)} از ${fa(days)} روز')),
          ]),
          const SizedBox(height: 14),
          const Divider(),
          const SizedBox(height: 7),
          Row(children: [
            Expanded(
                child: Text(days == 1 ? 'توزیع ساعت‌های امروز' : 'روند روزانه',
                    style: context.t.titleSmall)),
            TextButton.icon(
                onPressed: () => showDailyTimeline(context, state),
                icon:
                    const StudyIcon(Icons.calendar_view_week_rounded, size: 17),
                label: const Text('ریتم امروز')),
          ]),
          if (days == 1)
            _TodayBars(state: state, records: data.records)
          else if (days == 7)
            _DailyBars(
                series: data.series,
                selected: selected.date,
                goal: state.goalMinutes * 60,
                onSelect: (d) => setState(() => selection = d))
          else
            _DayCells(
                series: data.series,
                selected: selected.date,
                goal: state.goalMinutes * 60,
                onSelect: (d) => setState(() => selection = d)),
          if (days != 1) ...[
            const SizedBox(height: 9),
            Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                    color: context.c.primaryContainer,
                    borderRadius: BorderRadius.circular(11)),
                child: Row(children: [
                  Expanded(
                      child: Text(jalaliLabel(selected.date),
                          key: const Key('stats-selected-date'),
                          style: context.t.bodySmall
                              ?.copyWith(color: context.c.onPrimaryContainer))),
                  Text(
                      _exact(selected.seconds,
                          live: live && dayEquals(selected.date, to)),
                      textDirection: live && dayEquals(selected.date, to)
                          ? TextDirection.ltr
                          : TextDirection.rtl,
                      style: context.t.titleSmall
                          ?.copyWith(color: context.c.onPrimaryContainer)),
                ])),
          ],
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: Text('هدف هفتگی', style: context.t.bodySmall)),
            SizedBox(
                width: 64,
                child: LinearProgressIndicator(
                    value: (data.weeklyGoals / state.consecutiveGoalDays)
                        .clamp(0, 1)
                        .toDouble(),
                    minHeight: 5,
                    borderRadius: BorderRadius.circular(4))),
            const SizedBox(width: 8),
            Text(
                '${fa(data.weeklyGoals)} از ${fa(state.consecutiveGoalDays)} روز',
                style: context.t.bodySmall),
          ]),
        ]),
      ),
      const SizedBox(height: 16),
      Row(children: [
        Expanded(child: Text('زمان درس‌ها', style: context.t.titleLarge)),
        if (entries.length > 5)
          TextButton(
              onPressed: () => setState(() => allSubjects = !allSubjects),
              child: Text(allSubjects ? 'کمتر' : 'همه')),
      ]),
      const SizedBox(height: 5),
      _SubjectDistribution(
          entries: entries,
          total: data.total,
          state: state,
          catalog: widget.catalog,
          showAll: allSubjects),
      const SizedBox(height: 14),
      Material(
          color: context.c.surfaceContainerLow,
          borderRadius: BorderRadius.circular(20),
          child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Column(children: [
                ListTile(
                    minTileHeight: 54,
                    contentPadding: EdgeInsets.zero,
                    leading: StudyIcon(Icons.timer_outlined,
                        color: context.c.primary),
                    title: Text('سوابق جلسات', style: context.t.titleMedium),
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      Text(fa(data.completedCount), style: context.t.bodySmall),
                      const SizedBox(width: 6),
                      const StudyIcon(Icons.chevron_left_rounded, size: 21),
                    ]),
                    onTap: () => Navigator.push<void>(
                        context,
                        MaterialPageRoute(
                            builder: (_) => _StatsHistory(
                                state: state, initialDays: days)))),
                const Divider(),
                ListTile(
                    minTileHeight: 54,
                    contentPadding: EdgeInsets.zero,
                    leading: StudyIcon(Icons.workspace_premium_outlined,
                        color: context.c.primary),
                    title: Text('دستاوردها', style: context.t.titleMedium),
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      Text(
                          '${fa(milestoneHours.where((h) => state.milestone >= h).length)} از ۴',
                          style: context.t.bodySmall),
                      const SizedBox(width: 6),
                      const StudyIcon(Icons.chevron_left_rounded, size: 21),
                    ]),
                    onTap: widget.milestones),
              ]))),
      CampaignSlot(
          catalog: widget.campaigns,
          placement: 'stats',
          studying: state.session != null),
    ]);
  }
}

class _PeriodSwitch extends StatelessWidget {
  final int days;
  final ValueChanged<int> onSelect;
  const _PeriodSwitch({required this.days, required this.onSelect});
  @override
  Widget build(BuildContext context) => Material(
      color: context.c.surfaceContainerHighest,
      borderRadius: BorderRadius.circular(15),
      child: Padding(
          padding: const EdgeInsets.all(4),
          child: LayoutBuilder(builder: (ctx, dims) {
            final items = [1, 7, 30, 60];
            final cols = ctx.scaled ? 2 : 4;
            return Column(children: [
              for (int i = 0; i < items.length; i += cols) ...[
                if (i > 0) const SizedBox(height: 4),
                Row(children: [
                  for (int j = i;
                      j < math.min(i + cols, items.length);
                      j++) ...[
                    if (j > i) const SizedBox(width: 3),
                    Expanded(
                        child: Semantics(
                            selected: days == items[j],
                            button: true,
                            child: Material(
                                color: days == items[j]
                                    ? ctx.c.primary
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(11),
                                child: InkWell(
                                    key: Key('stats-period-${items[j]}'),
                                    borderRadius: BorderRadius.circular(11),
                                    onTap: () => onSelect(items[j]),
                                    child: ConstrainedBox(
                                        constraints:
                                            const BoxConstraints(minHeight: 44),
                                        child: Center(
                                            child: Padding(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                        horizontal: 3,
                                                        vertical: 7),
                                                child: Text(
                                                    _periodLabel(items[j]),
                                                    textAlign: TextAlign.center,
                                                    style: ctx.t.labelMedium
                                                        ?.copyWith(
                                                            color: days ==
                                                                    items[j]
                                                                ? ctx.c.onPrimary
                                                                : ctx.c.onSurface))))))))),
                  ],
                ]),
              ],
            ]);
          })));
}

class _Metric extends StatelessWidget {
  final String label, value;
  const _Metric({required this.label, required this.value});
  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.symmetric(horizontal: 7),
      child: Column(crossAxisAlignment: CrossAxisAlignment.center, children: [
        Text(value, textAlign: TextAlign.center, style: context.t.titleMedium),
        const SizedBox(height: 2),
        Text(label, textAlign: TextAlign.center, style: context.t.bodySmall),
      ]));
}

/// Week: bars from a true zero baseline, selecting a day gives its exact net
/// study seconds. Goal/scale is expressed as text, not an unexplained color.
class _DailyBars extends StatelessWidget {
  final List<StudyDay> series;
  final DateTime selected;
  final int goal;
  final ValueChanged<DateTime> onSelect;
  const _DailyBars(
      {required this.series,
      required this.selected,
      required this.goal,
      required this.onSelect});
  @override
  Widget build(BuildContext context) {
    final maximum =
        math.max(goal, series.fold(0, (a, b) => math.max(a, b.seconds)));
    final maxHours = math.max(1, (maximum / 3600).ceil());
    final cap = maxHours * 3600;
    const plot = 88.0;
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Expanded(
          child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        for (int i = 0; i < series.length; i++)
          Expanded(
              child: _DayBar(
                  day: series[i],
                  cap: cap,
                  height: plot,
                  selected: dayEquals(series[i].date, selected),
                  onTap: () => onSelect(series[i].date),
                  index: i)),
      ])),
      const SizedBox(width: 6),
      SizedBox(
          width: context.scaled ? 42 : 36,
          height: plot,
          child: Column(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text('${fa(maxHours)}س', style: context.t.labelSmall),
                Text('۰', style: context.t.labelSmall),
              ])),
    ]);
  }
}

class _DayBar extends StatelessWidget {
  final StudyDay day;
  final int cap, index;
  final double height;
  final bool selected;
  final VoidCallback onTap;
  const _DayBar(
      {required this.day,
      required this.cap,
      required this.height,
      required this.selected,
      required this.onTap,
      required this.index});
  @override
  Widget build(BuildContext context) {
    final fill =
        (day.seconds / math.max(1, cap) * height).clamp(0, height).toDouble();
    return Semantics(
        selected: selected,
        button: true,
        label: '${jalaliLabel(day.date)}، ${durationOf(day.seconds)}',
        child: Material(
            type: MaterialType.transparency,
            child: InkWell(
                key: Key('stats-day-$index'),
                onTap: onTap,
                borderRadius: BorderRadius.circular(8),
                child: Column(children: [
                  SizedBox(
                      height: height,
                      child: Align(
                          alignment: Alignment.bottomCenter,
                          child: Container(
                              width: context.scaled ? 12 : 19,
                              height: day.seconds == 0 ? 2 : math.max(3, fill),
                              decoration: BoxDecoration(
                                  color: day.seconds == 0
                                      ? context.c.outlineVariant
                                      : selected
                                          ? context.c.primary
                                          : context.c.primary
                                              .withValues(alpha: .70),
                                  borderRadius: BorderRadius.circular(5))))),
                  const SizedBox(height: 5),
                  Container(
                      padding: const EdgeInsets.symmetric(
                          vertical: 3, horizontal: 2),
                      decoration: BoxDecoration(
                          color: selected
                              ? context.c.primaryContainer
                              : Colors.transparent,
                          borderRadius: BorderRadius.circular(7)),
                      child: Text(fa(jalali(day.date)[2]),
                          style: context.t.labelSmall?.copyWith(
                              color: selected
                                  ? context.c.primary
                                  : context.c.onSurfaceVariant),
                          textAlign: TextAlign.center)),
                ]))));
  }
}

/// Month and 60 days: a compact calendar in real chronological RTL order.
class _DayCells extends StatelessWidget {
  final List<StudyDay> series;
  final DateTime selected;
  final int goal;
  final ValueChanged<DateTime> onSelect;
  const _DayCells(
      {required this.series,
      required this.selected,
      required this.goal,
      required this.onSelect});
  @override
  Widget build(BuildContext context) => Column(children: [
        LayoutBuilder(builder: (ctx, limits) {
          final cols = limits.maxWidth >= 290 && !ctx.scaled ? 10 : 7;
          final size = (limits.maxWidth - (cols - 1) * 4) / cols;
          return Wrap(spacing: 4, runSpacing: 4, children: [
            for (int i = 0; i < series.length; i++)
              Semantics(
                  button: true,
                  selected: dayEquals(series[i].date, selected),
                  label:
                      '${jalaliLabel(series[i].date)}، ${durationOf(series[i].seconds)}',
                  child: Material(
                      color: studyHeatColor(
                          ctx, series[i].seconds / math.max(1, goal)),
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(6),
                          side: BorderSide(
                              color: dayEquals(series[i].date, selected)
                                  ? ctx.c.primary
                                  : ctx.c.outlineVariant,
                              width:
                                  dayEquals(series[i].date, selected) ? 2 : 1)),
                      child: InkWell(
                          key: Key('stats-day-$i'),
                          onTap: () => onSelect(series[i].date),
                          borderRadius: BorderRadius.circular(6),
                          child: SizedBox(
                              width: size,
                              height: size,
                              child: dayEquals(series[i].date, selected)
                                  ? Center(
                                      child: StudyIcon(Icons.check_rounded,
                                          size: math.min(15, size * .48),
                                          color: series[i].seconds >= goal * .67
                                              ? (ctx.isDark
                                                  ? ink
                                                  : Colors.white)
                                              : ctx.c.primary))
                                  : null)))),
          ]);
        }),
        const SizedBox(height: 8),
        Wrap(spacing: 9, runSpacing: 5, children: [
          for (int i = 0; i < 4; i++)
            Row(mainAxisSize: MainAxisSize.min, children: [
              Container(
                  width: 10,
                  height: 10,
                  decoration: BoxDecoration(
                      color: studyHeatPalette(context)[i],
                      border: Border.all(color: context.c.outlineVariant),
                      borderRadius: BorderRadius.circular(2))),
              const SizedBox(width: 4),
              Text(['بدون ثبت', 'کم', 'متوسط', 'هدف'][i],
                  style: context.t.labelSmall),
            ]),
        ]),
      ]);
}

/// The day view uses only exact remembered intervals. Full ten-minute drill
/// down remains available in the named timeline sheet.
class _TodayBars extends StatelessWidget {
  final StudyController state;
  final List<StudyRecord> records;
  const _TodayBars({required this.state, required this.records});
  @override
  Widget build(BuildContext context) {
    final bins = studyTimeline(state.today, records);
    final hours = <int>[];
    for (int i = 0; i < bins.length; i += 6)
      hours.add(bins
          .sublist(i, math.min(i + 6, bins.length))
          .fold(0, (a, b) => a + b.seconds));
    final unknown =
        records.any((r) => r.spans.isEmpty && r.secondsOn(state.today) > 0);
    return Column(children: [
      Semantics(
          label:
              'نمودار ساعت‌های ثبت‌شده؛ برای مقادیر دقیق ریتم امروز را باز کنید',
          child: SizedBox(
              height: 76,
              child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                for (final amount in hours)
                  Expanded(
                      child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 1),
                          child: Container(
                              height: amount == 0
                                  ? 2
                                  : math.max(3.0, amount / 3600 * 76),
                              decoration: BoxDecoration(
                                  color: amount == 0
                                      ? context.c.outlineVariant
                                      : context.c.primary,
                                  borderRadius: BorderRadius.circular(3))))),
              ]))),
      const SizedBox(height: 5),
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
        for (final time in [
          for (final i in [0, 6, 12, 18, hours.length - 1].toSet())
            fa(bins[math.min(i * 6, bins.length - 1)]
                .start
                .hour
                .toString()
                .padLeft(2, '0'))
        ])
          Text(time, style: context.t.labelSmall),
      ]),
      if (unknown)
        Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text('بعضی سوابق ساعت دقیق ندارند.',
                style: context.t.bodySmall)),
    ]);
  }
}

class _SubjectDistribution extends StatelessWidget {
  final List<MapEntry<String, int>> entries;
  final int total;
  final StudyController state;
  final AvatarCatalog catalog;
  final bool showAll;
  const _SubjectDistribution(
      {required this.entries,
      required this.total,
      required this.state,
      required this.catalog,
      required this.showAll});
  Color _color(String name) => subjectColors[
      state.subjects.where((s) => s.name == name).firstOrNull?.color ?? 4];
  @override
  Widget build(BuildContext context) {
    if (entries.isEmpty)
      return Sheet(
          radius: 19,
          padding: const EdgeInsets.all(12),
          child: Row(children: [
            SizedBox(
                width: 58,
                height: 64,
                child: AvatarVisual(
                    avatar: state.avatar, catalog: catalog, pose: 'break')),
            const SizedBox(width: 12),
            Expanded(
                child: Text('هنوز مطالعه‌ای ثبت نشده',
                    style: context.t.bodyMedium)),
          ]));
    final shown = showAll ? entries : entries.take(5);
    return Sheet(
        radius: 20,
        padding: const EdgeInsets.all(12),
        child: Column(children: [
          Semantics(
              label: 'سهم زمان درس‌ها',
              child: ClipRRect(
                  borderRadius: BorderRadius.circular(6),
                  child: SizedBox(
                      height: 11,
                      child: Row(children: [
                        for (final entry in entries)
                          Expanded(
                              flex: math.max(1, entry.value),
                              child: ColoredBox(color: _color(entry.key))),
                      ])))),
          const SizedBox(height: 7),
          for (final entry in shown) ...[
            if (entry != shown.first) const Divider(),
            Padding(
                padding: const EdgeInsets.symmetric(vertical: 7),
                child: Row(children: [
                  Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                          color: _color(entry.key).withValues(alpha: .12),
                          borderRadius: BorderRadius.circular(10)),
                      child: StudyIcon(studySubjectIcon(entry.key),
                          size: 22,
                          color: context.isDark
                              ? Color.lerp(_color(entry.key), Colors.white, .52)
                              : _color(entry.key))),
                  const SizedBox(width: 9),
                  Expanded(child: Text(entry.key, style: context.t.titleSmall)),
                  const SizedBox(width: 8),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(
                        _exact(entry.value,
                            live: state.session?.subject == entry.key),
                        textDirection: state.session?.subject == entry.key
                            ? TextDirection.ltr
                            : TextDirection.rtl,
                        style: context.t.titleSmall),
                    Text(
                        '${fa((entry.value * 100 / math.max(1, total)).round())}٪',
                        style: context.t.bodySmall),
                  ]),
                ])),
          ]
        ]));
  }
}

class _StatsHistory extends StatefulWidget {
  final StudyController state;
  final int initialDays;
  const _StatsHistory({required this.state, required this.initialDays});
  @override
  State<_StatsHistory> createState() => _StatsHistoryState();
}

class _StatsHistoryState extends State<_StatsHistory> {
  late int days = widget.initialDays;
  StudyController get state => widget.state;
  Future<void> detail(StudyRecord r) => showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
              title: Text(r.subject),
              scrollable: true,
              content: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(durationOf(r.elapsedSeconds), style: ctx.t.titleLarge),
                    Text(
                        jalaliLabel(
                            DateTime.fromMillisecondsSinceEpoch(r.endedAt),
                            year: true),
                        style: ctx.t.bodySmall),
                    const SizedBox(height: 8),
                    Text(modeLabel(r.mode), style: ctx.t.bodySmall),
                    if (r.goal.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text(r.goal)
                    ],
                    if (r.lapSeconds.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      LapSummary(r.lapSeconds)
                    ],
                    if (r.pending)
                      Text('در انتظار همگام‌سازی', style: ctx.t.bodySmall),
                    if (r.syncError.isNotEmpty)
                      const Text(
                          'این جلسه به دلیل تداخل سرور فقط روی دستگاه ثبت شده.'),
                  ]),
              actions: [
                TextButton(
                    onPressed: () => Navigator.pop(ctx),
                    child: const Text('بستن'))
              ]));
  @override
  Widget build(BuildContext context) => Scaffold(
          body: SafeArea(
              child: Column(children: [
        ScreenHeader('سوابق جلسات', back: () => Navigator.pop(context)),
        Padding(
            padding: const EdgeInsets.fromLTRB(18, 8, 18, 0),
            child: _PeriodSwitch(
                days: days, onSelect: (n) => setState(() => days = n))),
        Expanded(
            child: AnimatedBuilder(
                animation: state,
                builder: (ctx, _) {
                  final items = state.periodRecords(days).toList()
                    ..sort((a, b) => b.endedAt.compareTo(a.endedAt));
                  return Column(children: [
                    Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 18),
                        child: Row(children: [
                          Expanded(
                              child: Text('${fa(items.length)} جلسه',
                                  style: ctx.t.bodySmall)),
                          TextButton.icon(
                              onPressed: items.isEmpty
                                  ? null
                                  : () => copyRecords(ctx, items),
                              icon: const StudyIcon(
                                  Icons.file_download_outlined,
                                  size: 18),
                              label: const Text('خروجی CSV')),
                        ])),
                    Expanded(
                        child: items.isEmpty
                            ? Center(
                                child: Text('سابقه‌ای در این بازه ثبت نشده',
                                    style: ctx.t.bodySmall))
                            : ListView.builder(
                                padding:
                                    const EdgeInsets.fromLTRB(18, 3, 18, 18),
                                itemCount: items.length,
                                itemBuilder: (ctx, i) {
                                  final r = items[i],
                                      date =
                                          DateTime.fromMillisecondsSinceEpoch(
                                              r.endedAt);
                                  final newDay = i == 0 ||
                                      !dayEquals(
                                          date,
                                          DateTime.fromMillisecondsSinceEpoch(
                                              items[i - 1].endedAt));
                                  return Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        if (newDay) ...[
                                          if (i > 0) const SizedBox(height: 16),
                                          Text(jalaliLabel(date),
                                              style: ctx.t.titleMedium),
                                          const SizedBox(height: 5)
                                        ],
                                        ListTile(
                                            contentPadding: EdgeInsets.zero,
                                            minTileHeight: 52,
                                            leading: StudyIcon(
                                                Icons.timer_outlined,
                                                color: ctx.c.primary),
                                            title: Text(r.subject,
                                                style: ctx.t.titleSmall),
                                            subtitle: r.pending
                                                ? const Text('در انتظار ارسال')
                                                : r.syncError.isNotEmpty
                                                    ? const Text(
                                                        'فقط محلی (تداخل)')
                                                    : Text(modeLabel(r.mode),
                                                        style: ctx.t.bodySmall),
                                            trailing: Text(
                                                durationOf(r.elapsedSeconds),
                                                style: ctx.t.titleSmall),
                                            onTap: () => detail(r)),
                                        const Divider(),
                                      ]);
                                })),
                  ]);
                })),
      ])));
}
