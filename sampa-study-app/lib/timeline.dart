import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'controller.dart';
import 'design.dart';
import 'models.dart';

String _clock(DateTime date) => fa(
    '${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}');

/// One hour per accessible touch target; each of its six cells is one
/// actual 10-minute interval. No random activity or inferred historic cells.
Future<void> showDailyTimeline(
    BuildContext context, StudyController state) async {
  final liveUpdates = Listenable.merge([state, state.seconds]);
  Color tileColor(BuildContext ctx, StudyTimeBin bin) =>
      studyHeatColor(ctx, bin.milliseconds / 600000);

  Future<void> inspect(BuildContext ctx, List<StudyTimeBin> hour) async {
    await showDialog<void>(
        context: ctx,
        builder: (dialog) => ListenableBuilder(
              listenable: liveUpdates,
              builder: (_, __) {
                final currentBins =
                    studyTimeline(hour.first.start, state.displayRecords)
                        .where((b) =>
                            !b.start.isBefore(hour.first.start) &&
                            b.start.isBefore(hour.last.end))
                        .toList();
                return AlertDialog(
                    title: Text(_clock(hour.first.start),
                        textDirection: TextDirection.ltr),
                    scrollable: true,
                    content: Column(mainAxisSize: MainAxisSize.min, children: [
                      for (final bin in currentBins) ...[
                        Row(children: [
                          Expanded(
                              child: Text(_clock(bin.start),
                                  textDirection: TextDirection.ltr)),
                          const SizedBox(width: 8),
                          Flexible(
                              child: Text(durationOf(bin.seconds),
                                  style: dialog.t.bodyMedium)),
                        ]),
                        const SizedBox(height: 8)
                      ],
                    ]),
                    actions: [
                      TextButton(
                          onPressed: () => Navigator.pop(dialog),
                          child: const Text('بستن'))
                    ]);
              },
            ));
  }

  await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => ListenableBuilder(
            listenable: liveUpdates,
            builder: (ctx, _) {
              final day = state.today;
              final snapshot = state.displayRecords.toList();
              final bins = studyTimeline(day, snapshot);
              final hasUnknown =
                  snapshot.any((r) => r.spans.isEmpty && r.secondsOn(day) > 0);
              final hours = <List<StudyTimeBin>>[
                for (var i = 0; i < bins.length; i += 6)
                  bins.sublist(i, math.min(i + 6, bins.length))
              ];
              final palette = studyHeatPalette(ctx);
              return SafeArea(
                  child: ConstrainedBox(
                      constraints: BoxConstraints(
                          maxHeight: MediaQuery.sizeOf(ctx).height * .80),
                      child: ListView(
                          shrinkWrap: true,
                          padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
                          children: [
                            Row(children: [
                              IconButton(
                                  tooltip: 'بستن نمودار',
                                  onPressed: () => Navigator.pop(ctx),
                                  icon: const StudyIcon(Icons.close_rounded)),
                              const Expanded(child: HText('ریتم امروز')),
                              Text(jalaliLabel(day), style: ctx.t.bodySmall),
                            ]),
                            const SizedBox(height: 4),
                            Text(
                                'بازه‌های ۱۰ دقیقه‌ای · ${durationOf(bins.fold(0, (a, b) => a + b.milliseconds) ~/ 1000)} ثبت زمان‌دار',
                                style: ctx.t.bodySmall),
                            if (hasUnknown)
                              Text('سوابق بدون ساعت دقیق در این نمودار نیستند.',
                                  style: ctx.t.bodySmall),
                            const SizedBox(height: 12),
                            LayoutBuilder(builder: (c, dims) {
                              final cols =
                                  c.scaled || dims.maxWidth < 276 ? 3 : 6;
                              return Column(children: [
                                for (var start = 0;
                                    start < hours.length;
                                    start += cols) ...[
                                  Row(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        for (var j = start;
                                            j <
                                                math.min(
                                                    start + cols, hours.length);
                                            j++)
                                          Expanded(
                                              child: Padding(
                                                  padding: const EdgeInsets
                                                      .symmetric(horizontal: 2),
                                                  child: _DailyHour(
                                                      hour: hours[j],
                                                      tileColor: (bin) =>
                                                          tileColor(c, bin),
                                                      inspect: () => inspect(
                                                          ctx, hours[j])))),
                                        for (var j = math.min(
                                                start + cols, hours.length);
                                            j < start + cols;
                                            j++)
                                          const Expanded(child: SizedBox()),
                                      ]),
                                  const SizedBox(height: 7),
                                ],
                              ]);
                            }),
                            const SizedBox(height: 5),
                            Wrap(spacing: 10, runSpacing: 4, children: [
                              for (final pair in [
                                ('بدون ثبت', palette[0]),
                                ('کم', palette[1]),
                                ('متوسط', palette[2]),
                                ('زیاد', palette[3])
                              ])
                                Row(mainAxisSize: MainAxisSize.min, children: [
                                  Container(
                                      width: 11,
                                      height: 11,
                                      decoration: BoxDecoration(
                                          color: pair.$2,
                                          borderRadius:
                                              BorderRadius.circular(2))),
                                  const SizedBox(width: 4),
                                  Text(pair.$1, style: ctx.t.bodySmall)
                                ]),
                            ]),
                          ])));
            },
          ));
}

class _DailyHour extends StatelessWidget {
  final List<StudyTimeBin> hour;
  final Color Function(StudyTimeBin) tileColor;
  final VoidCallback inspect;
  const _DailyHour(
      {required this.hour, required this.tileColor, required this.inspect});
  @override
  Widget build(BuildContext context) => Semantics(
      button: true,
      label:
          '${_clock(hour.first.start)}، ${durationOf(hour.fold(0, (a, b) => a + b.milliseconds) ~/ 1000)}',
      child: Material(
          type: MaterialType.transparency,
          child: InkWell(
              onTap: inspect,
              borderRadius: BorderRadius.circular(9),
              child: Padding(
                  padding: const EdgeInsets.all(3),
                  child: Column(children: [
                    Text(_clock(hour.first.start),
                        style: context.t.labelSmall,
                        textDirection: TextDirection.ltr),
                    const SizedBox(height: 3),
                    for (int i = 0; i < 6; i += 2)
                      Padding(
                          padding: const EdgeInsets.only(bottom: 2),
                          child: Row(children: [
                            for (int j = i; j < i + 2; j++)
                              Expanded(
                                  child: Container(
                                      height: 13,
                                      margin: const EdgeInsets.symmetric(
                                          horizontal: 1),
                                      decoration: BoxDecoration(
                                          borderRadius:
                                              BorderRadius.circular(3),
                                          color: j < hour.length
                                              ? tileColor(hour[j])
                                              : context
                                                  .c.surfaceContainerHighest)))
                          ])),
                  ])))));
}
