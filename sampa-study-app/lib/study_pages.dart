import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'controller.dart';
import 'campaigns.dart';
import 'design.dart';
import 'models.dart';
import 'room.dart';
import 'routine.dart';

String focusPresetLabel(FocusPlan plan) => switch (plan.mode) {
      'free' => 'آزاد',
      'stopwatch' => 'کرنومتر',
      'pomodoro' => 'پومودورو · ${fa(plan.rounds)} دور',
      'deep' => 'عمیق · ${durationOf(plan.focusSeconds)}',
      _ => durationOf(plan.focusSeconds),
    };
IconData studySubjectIcon(String name) => switch (name) {
      'زیست‌شناسی' => Icons.eco_outlined,
      'شیمی' => Icons.science_outlined,
      'ریاضی' => Icons.functions_rounded,
      'فیزیک' => Icons.bolt_rounded,
      _ => Icons.menu_book_outlined,
    };

class HomePage extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback start, profile;
  final CampaignCatalog? campaigns;
  final ValueChanged<String> quickStart, configureSubject;
  const HomePage({
    super.key,
    required this.state,
    required this.catalog,
    required this.start,
    required this.profile,
    required this.quickStart,
    required this.configureSubject,
    this.campaigns,
  });
  @override
  Widget build(BuildContext context) {
    final done = state.todaySeconds;
    final target = state.goalMinutes * 60;
    final ratio = (done / target).clamp(0, 1).toDouble();
    final today = state.today;
    final studying = state.session != null;
    return PaddedList(
      children: [
        Row(
          children: [
            Expanded(child: HText('امروز', size: 24)),
            Text(jalaliLabel(today), style: context.t.bodySmall),
          ],
        ),
        const SizedBox(height: 8),
        Container(
          decoration: BoxDecoration(
            gradient: LinearGradient(
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
                colors: context.isDark
                    ? const [Color(0xff172635), Color(0xff203349)]
                    : const [Colors.white, Color(0xffebf4ff)]),
            border: Border.all(color: context.c.outlineVariant),
            borderRadius: BorderRadius.circular(25),
          ),
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              LayoutBuilder(
                builder: (ctx, constraints) {
                  final summary = Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'مطالعه خالص امروز',
                        style: TextStyle(
                          color: ctx.c.onSurfaceVariant,
                          fontSize: 13,
                        ),
                      ),
                      const SizedBox(height: 5),
                      Text(
                        studying
                            ? timeOf(done, secondsAlways: true)
                            : durationOf(done),
                        key: const Key('today-study-total'),
                        textDirection:
                            studying ? TextDirection.ltr : TextDirection.rtl,
                        style: TextStyle(
                          color: ctx.c.onSurface,
                          fontSize: 26,
                          height: 1.35,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'هدف · ${durationOf(target)}',
                        style: TextStyle(
                          color: ctx.c.onSurfaceVariant,
                          fontSize: 13,
                        ),
                      ),
                    ],
                  );
                  final art = Semantics(
                    button: true,
                    label: 'ویرایش کاراکتر',
                    child: Tooltip(
                      message: 'ویرایش کاراکتر',
                      child: Material(
                        type: MaterialType.transparency,
                        child: InkWell(
                          onTap: profile,
                          borderRadius: BorderRadius.circular(55),
                          child: SizedBox(
                            width: 102,
                            height: 100,
                            child: Stack(
                              alignment: Alignment.center,
                              children: [
                                Positioned.fill(
                                  child: Container(
                                    decoration: BoxDecoration(
                                      color: ctx.c.primaryContainer,
                                      borderRadius: BorderRadius.circular(55),
                                      border: Border.all(
                                        color: ctx.c.primary
                                            .withValues(alpha: .24),
                                      ),
                                    ),
                                  ),
                                ),
                                Positioned.fill(
                                  child: Padding(
                                    padding: const EdgeInsets.all(4),
                                    child: AvatarVisual(
                                      avatar: state.avatar,
                                      catalog: catalog,
                                      pose: poseName(state.activeVisualSeconds),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                  return ctx.scaled || constraints.maxWidth < 220
                      ? Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            summary,
                            const SizedBox(height: 12),
                            Center(child: art),
                          ],
                        )
                      : Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Expanded(child: summary),
                            const SizedBox(width: 12),
                            art,
                          ],
                        );
                },
              ),
              const SizedBox(height: 7),
              Row(
                children: [
                  Expanded(
                    child: Semantics(
                      label: '${fa((ratio * 100).round())} درصد هدف روزانه',
                      child: LinearProgressIndicator(
                        value: ratio,
                        minHeight: 8,
                        color: context.isDark ? noteBlueDark : noteBlue,
                        backgroundColor: context.c.surfaceContainerHighest,
                        borderRadius: BorderRadius.circular(5),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Text(
                    '${fa((ratio * 100).round())}٪',
                    style: TextStyle(
                      color: context.c.onSurface,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              FilledButton.icon(
                key: const Key('start-home'),
                onPressed: start,
                style: FilledButton.styleFrom(
                  backgroundColor: context.c.primary,
                  foregroundColor: context.c.onPrimary,
                ),
                icon: const StudyIcon(Icons.play_arrow_rounded),
                label: Text(studying ? 'ادامه مطالعه' : 'شروع مطالعه'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(child: Text('درس‌ها', style: context.t.titleLarge)),
            TextButton.icon(
              onPressed: () => manageSubjects(context, state),
              icon: const StudyIcon(Icons.edit_outlined, size: 18),
              label: const Text('مدیریت'),
            ),
          ],
        ),
        Sheet(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
          radius: 22,
          child: Column(
            children: [
              for (int i = 0; i < state.subjects.length; i++) ...[
                if (i > 0) const Divider(),
                Builder(
                  builder: (ctx) {
                    final subject = state.subjects[i];
                    final color = subjectColors[subject.color];
                    final count = state.todaySubjectSeconds(subject.name);
                    final liveSubject = state.session?.subject == subject.name;
                    final totalLabel = liveSubject
                        ? timeOf(count, secondsAlways: true)
                        : durationOf(count);
                    final icon = studySubjectIcon(subject.name);
                    return Material(
                      type: MaterialType.transparency,
                      child: ListTile(
                        minTileHeight: 52,
                        minVerticalPadding: 2,
                        contentPadding: EdgeInsets.zero,
                        leading: Container(
                          width: 42,
                          height: 42,
                          decoration: BoxDecoration(
                            color: color.withValues(
                              alpha: ctx.isDark ? .19 : .12,
                            ),
                            borderRadius: BorderRadius.circular(13),
                          ),
                          child: StudyIcon(
                            icon,
                            size: 23,
                            color: ctx.isDark
                                ? Color.lerp(color, Colors.white, .45)
                                : color,
                          ),
                        ),
                        title: Text(subject.name, style: ctx.t.titleMedium),
                        subtitle:
                            ctx.scaled || MediaQuery.sizeOf(ctx).width < 350
                                ? Text(totalLabel,
                                    key: Key('subject-total-${subject.id}'),
                                    textDirection: liveSubject
                                        ? TextDirection.ltr
                                        : TextDirection.rtl,
                                    style: ctx.t.bodySmall)
                                : null,
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (!ctx.scaled &&
                                MediaQuery.sizeOf(ctx).width >= 350)
                              Text(totalLabel,
                                  key: Key('subject-total-${subject.id}'),
                                  textDirection: liveSubject
                                      ? TextDirection.ltr
                                      : TextDirection.rtl,
                                  style: ctx.t.bodySmall),
                            const SizedBox(width: 4),
                            IconButton(
                              tooltip: liveSubject
                                  ? 'ادامه جلسه فعال · ${subject.name}'
                                  : 'شروع سریع ${focusPresetLabel(state.quickPlanFor(subject.id))} · ${subject.name}',
                              onPressed: studying && !liveSubject
                                  ? null
                                  : () => quickStart(subject.id),
                              style: IconButton.styleFrom(
                                backgroundColor: ctx.c.primaryContainer,
                                foregroundColor: ctx.c.primary,
                              ),
                              icon: liveSubject
                                  ? const StudyIcon(Icons.timer_outlined)
                                  : Transform.flip(
                                      key: ValueKey(
                                          'subject-play-${subject.id}'),
                                      flipX: Directionality.of(ctx) ==
                                          TextDirection.rtl,
                                      child: const StudyIcon(
                                          Icons.play_arrow_rounded),
                                    ),
                            ),
                          ],
                        ),
                        onTap: studying && !liveSubject
                            ? null
                            : () => configureSubject(subject.id),
                      ),
                    );
                  },
                ),
              ],
            ],
          ),
        ),
        CampaignSlot(catalog: campaigns, placement: 'home', studying: studying),
      ],
    );
  }
}

Future<void> manageSubjects(BuildContext context, StudyController state) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: AnimatedBuilder(
          animation: state,
          builder: (ctx, _) => SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              20,
              0,
              20,
              20 + MediaQuery.viewInsetsOf(ctx).bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                HText('مدیریت درس‌ها'),
                const SizedBox(height: 12),
                for (final subject in state.subjects)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: CircleAvatar(
                      radius: 10,
                      backgroundColor: subjectColors[subject.color],
                    ),
                    title: Text(subject.name),
                    trailing: IconButton(
                      tooltip: 'حذف ${subject.name}',
                      onPressed: state.subjects.length <= 1
                          ? null
                          : () async {
                              if (await confirm(
                                ctx,
                                'حذف درس',
                                'درس از شروع سریع حذف می‌شود، اما سوابق مطالعه حفظ می‌شوند.',
                                action: 'حذف',
                                destructive: true,
                              )) await state.removeSubject(subject.id);
                            },
                      icon: StudyIcon(
                        Icons.delete_outline_rounded,
                        color: ctx.c.error,
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                Primary(
                  'افزودن درس',
                  icon: Icons.add_rounded,
                  onPressed: () async {
                    final name = await askText(
                      ctx,
                      'درس جدید',
                      'نام درس',
                      max: 50,
                      action: 'افزودن',
                    );
                    if (name != null)
                      await state.addSubject(
                        name,
                        state.subjects.length % subjectColors.length,
                      );
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );

class FocusSetup extends StatefulWidget {
  final StudyController state;
  final String? initialSubject;
  final String groupId;
  final VoidCallback cancel;
  const FocusSetup({
    super.key,
    required this.state,
    this.initialSubject,
    this.groupId = '',
    required this.cancel,
  });
  @override
  State<FocusSetup> createState() => _FocusSetupState();
}

class _FocusSetupState extends State<FocusSetup> {
  String mode = 'timed';
  bool busy = false;
  int duration = 25,
      deepMinutes = 90,
      pomoFocus = 25,
      pomoRest = 5,
      pomoLongRest = 15,
      pomoRounds = 4,
      pomoLongEvery = 4;
  late String subject;
  final TextEditingController goal = TextEditingController();
  StudyController get state => widget.state;
  @override
  void initState() {
    super.initState();
    subject = widget.initialSubject ??
        (widget.groupId.isEmpty ? state.lastFocusSubjectId : null) ??
        state.subjects.first.id;
    if (!state.subjects.any((s) => s.id == subject))
      subject = state.subjects.first.id;
    loadPreset(state.presetFor(subject));
  }

  @override
  void didUpdateWidget(covariant FocusSetup old) {
    super.didUpdateWidget(old);
    if (old.initialSubject != widget.initialSubject &&
        widget.initialSubject != null) {
      subject = widget.initialSubject!;
      loadPreset(state.presetFor(subject));
    }
  }

  void loadPreset(FocusPlan? saved) {
    if (saved == null) return;
    mode = saved.mode;
    if (mode == 'deep') {
      deepMinutes = (saved.focusSeconds ~/ 60).clamp(5, 720).toInt();
    } else if (mode == 'timed') {
      duration = (saved.focusSeconds ~/ 60).clamp(5, 720).toInt();
    } else if (mode == 'pomodoro') {
      pomoFocus = (saved.focusSeconds ~/ 60).clamp(5, 180).toInt();
      pomoRest = (saved.shortRestSeconds ~/ 60).clamp(1, 60).toInt();
      pomoLongRest = (saved.longRestSeconds ~/ 60).clamp(1, 180).toInt();
      pomoRounds = saved.rounds;
      pomoLongEvery = saved.longEvery;
    }
  }

  Subject get selectedSubject =>
      state.subjects.where((s) => s.id == subject).firstOrNull ??
      state.subjects.first;

  Future<void> chooseSubject() async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(ctx).height * .72,
          ),
          child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 14),
            children: [
              Row(children: [
                IconButton(
                    tooltip: 'بستن انتخاب درس',
                    onPressed: () => Navigator.pop(ctx),
                    icon: const StudyIcon(Icons.close_rounded)),
                const Expanded(child: HText('انتخاب درس'))
              ]),
              const SizedBox(height: 8),
              for (final item in state.subjects) ...[
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  minTileHeight: 52,
                  leading: StudyIcon(
                    studySubjectIcon(item.name),
                    color: ctx.isDark
                        ? Color.lerp(
                            subjectColors[item.color],
                            Colors.white,
                            .45,
                          )
                        : subjectColors[item.color],
                  ),
                  title: Text(item.name, style: ctx.t.titleMedium),
                  subtitle: Text(
                    'امروز · ${durationOf(state.todaySubjectSeconds(item.name))}',
                    style: ctx.t.bodySmall,
                  ),
                  trailing: item.id == subject
                      ? StudyIcon(Icons.check_rounded, color: ctx.c.primary)
                      : null,
                  onTap: () => Navigator.pop(ctx, item.id),
                ),
                const Divider(),
              ],
            ],
          ),
        ),
      ),
    );
    if (choice != null && mounted)
      setState(() {
        subject = choice;
        final saved = state.presetFor(choice);
        if (saved != null) loadPreset(saved);
      });
  }

  Future<void> editGoal() async {
    final value = await askText(
      context,
      'هدف جلسه',
      'هدف مطالعه (اختیاری)',
      max: 100,
      initial: goal.text,
      action: 'ثبت',
    );
    if (value != null && mounted) setState(() => goal.text = value);
  }

  Widget subjectSelector() {
    final item = selectedSubject;
    final color = subjectColors[item.color];
    return Material(
      color: context.c.surfaceContainerLow,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: chooseSubject,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
          child: Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: .14),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: StudyIcon(
                  studySubjectIcon(item.name),
                  size: 23,
                  color: context.isDark
                      ? Color.lerp(color, Colors.white, .45)
                      : color,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.name, style: context.t.titleMedium),
                    Text(
                      'امروز · ${durationOf(state.todaySubjectSeconds(item.name))}',
                      style: context.t.bodySmall,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 6),
              const StudyIcon(Icons.keyboard_arrow_down_rounded, size: 22),
            ],
          ),
        ),
      ),
    );
  }

  static const modeItems = [
    ('timed', Icons.timer_outlined, 'شمارش معکوس'),
    ('free', Icons.all_inclusive_rounded, 'شمارش رو به بالا'),
    ('pomodoro', Icons.timelapse_rounded, 'چرخهٔ مطالعه و استراحت'),
    ('deep', Icons.self_improvement_rounded, 'جلسهٔ بلند با امکان تمدید'),
    ('stopwatch', Icons.watch_later_outlined, 'ثبت زمان هر پارت'),
  ];
  IconData get modeIcon => modeItems.firstWhere((m) => m.$1 == mode).$2;

  Future<void> chooseMode() async {
    final selected = await showModalBottomSheet<String>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (ctx) => SafeArea(
            child: ConstrainedBox(
                constraints: BoxConstraints(
                    maxHeight: MediaQuery.sizeOf(ctx).height * .8),
                child: ListView(
                    shrinkWrap: true,
                    padding: const EdgeInsets.fromLTRB(18, 0, 18, 14),
                    children: [
                      Row(children: [
                        IconButton(
                            tooltip: 'بستن حالت‌ها',
                            onPressed: () => Navigator.pop(ctx),
                            icon: const StudyIcon(Icons.close_rounded)),
                        const Expanded(child: HText('حالت مطالعه'))
                      ]),
                      const SizedBox(height: 8),
                      for (final m in modeItems) ...[
                        Semantics(
                            selected: mode == m.$1,
                            button: true,
                            child: ListTile(
                                key: Key('focus-mode-${m.$1}'),
                                contentPadding:
                                    const EdgeInsets.symmetric(horizontal: 6),
                                minTileHeight: 55,
                                leading: Container(
                                    width: 40,
                                    height: 40,
                                    decoration: BoxDecoration(
                                        color: mode == m.$1
                                            ? ctx.c.primaryContainer
                                            : ctx.c.surfaceContainerHighest,
                                        borderRadius:
                                            BorderRadius.circular(12)),
                                    child: StudyIcon(m.$2,
                                        size: 23,
                                        color: mode == m.$1
                                            ? ctx.c.primary
                                            : ctx.c.onSurfaceVariant)),
                                title: Text(modeLabel(m.$1),
                                    style: ctx.t.titleMedium),
                                subtitle: Text(m.$3, style: ctx.t.bodySmall),
                                trailing: mode == m.$1
                                    ? StudyIcon(Icons.check_rounded,
                                        color: ctx.c.primary)
                                    : null,
                                onTap: () => Navigator.pop(ctx, m.$1))),
                        if (m != modeItems.last) const Divider(),
                      ],
                    ]))));
    if (selected != null && mounted) setState(() => mode = selected);
  }

  Widget modeHeader() => Material(
      type: MaterialType.transparency,
      child: InkWell(
          key: const Key('focus-mode-picker'),
          onTap: chooseMode,
          borderRadius: BorderRadius.circular(11),
          child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 3),
              child: Row(children: [
                StudyIcon(modeIcon, size: 25, color: context.c.primary),
                const SizedBox(width: 9),
                Expanded(
                    child: Text(modeLabel(mode),
                        style: TextStyle(
                            color: context.c.onSurface,
                            fontSize: 17,
                            fontWeight: FontWeight.w700))),
                StudyIcon(Icons.keyboard_arrow_down_rounded,
                    color: context.c.onSurfaceVariant, size: 22),
              ]))));

  Future<void> openFocusOptions() => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
          child: AnimatedBuilder(
              animation: state,
              builder: (ctx, _) => SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Row(children: [
                      IconButton(
                          tooltip: 'بستن تنظیمات جلسه',
                          onPressed: () => Navigator.pop(ctx),
                          icon: const StudyIcon(Icons.close_rounded)),
                      const Expanded(child: HText('تنظیمات جلسه')),
                    ]),
                    SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        title: const Text('نمای آرام'),
                        subtitle: const Text('تصویر ساده‌تر حین تمرکز'),
                        value: state.quietMode,
                        onChanged: state.setQuietMode),
                    const Divider(),
                    ListTile(
                        contentPadding: EdgeInsets.zero,
                        minTileHeight: 50,
                        leading: StudyIcon(Icons.do_not_disturb_on_outlined,
                            color: ctx.c.primary),
                        title: const Text('کاهش اعلان‌های مزاحم'),
                        trailing: const StudyIcon(Icons.chevron_left_rounded),
                        onTap: () async {
                          final ok = await state.openFocusSettings();
                          if (!ok && ctx.mounted)
                            notice(ctx, 'تنظیمات دستگاه در دسترس نبود.');
                        }),
                  ])))));
  @override
  void dispose() {
    goal.dispose();
    super.dispose();
  }

  FocusPlan get plan => FocusPlan(
        mode: mode,
        focusSeconds: (mode == 'deep'
                ? deepMinutes
                : mode == 'pomodoro'
                    ? pomoFocus
                    : duration) *
            60,
        shortRestSeconds: pomoRest * 60,
        longRestSeconds: pomoLongRest * 60,
        rounds: pomoRounds,
        longEvery: pomoLongEvery,
      );
  Future<void> start() async {
    if (busy) return;
    if (mode == 'pomodoro' && pomoFocus * pomoRounds > 1440) {
      notice(context, 'مجموع مطالعه یک جلسه حداکثر ۲۴ ساعت است.');
      return;
    }
    setState(() => busy = true);
    final selected = state.subjects.where((s) => s.id == subject).firstOrNull ??
        state.subjects.first;
    final value = plan;
    final ok = await state.startSession(
      subject: selected.name,
      targetSeconds: value.totalTargetSeconds,
      goal: goal.text.trim(),
      groupId: widget.groupId,
      plan: value,
    );
    if (mounted) {
      setState(() => busy = false);
      if (!ok)
        notice(context, 'جلسه دیگری فعال است یا اتصال گروه برقرار نیست.');
    }
  }

  Future<void> editNumber(
    String title,
    int current,
    int min,
    int max,
    ValueChanged<int> update, {
    String unit = 'دقیقه',
  }) async {
    final result = await askText(
      context,
      title,
      '$unit (${fa(min)} تا ${fa(max)})',
      initial: fa(current),
      max: 3,
      keyboardType: TextInputType.number,
    );
    if (result == null || !mounted) return;
    final value = int.tryParse(enDigits(result));
    if (value == null || value < min || value > max) {
      notice(context, 'مقدار باید بین ${fa(min)} و ${fa(max)} باشد.');
      return;
    }
    setState(() => update(value));
  }

  Widget _startButton({bool inside = false}) => SizedBox(
      width: double.infinity,
      child: FilledButton.icon(
          key: const Key('start-focus'),
          onPressed: busy ? null : start,
          style: inside
              ? FilledButton.styleFrom(
                  backgroundColor: context.c.primary,
                  foregroundColor: context.c.onPrimary)
              : null,
          icon: const StudyIcon(Icons.play_arrow_rounded, size: 23),
          label: const Text('شروع مطالعه')));

  Widget _presetStrip(List<(String, bool, VoidCallback)> options) =>
      LayoutBuilder(builder: (ctx, dims) {
        Widget item((String, bool, VoidCallback) option) => Semantics(
            label: option.$1.contains('/')
                ? option.$1.replaceAll(' / ', ' دقیقه مطالعه و ') +
                    ' دقیقه استراحت'
                : (int.tryParse(enDigits(option.$1)) != null
                    ? '${option.$1} دقیقه'
                    : option.$1),
            button: true,
            selected: option.$2,
            child: Material(
                color: option.$2 ? ctx.c.primary : Colors.transparent,
                borderRadius: BorderRadius.circular(11),
                child: InkWell(
                    onTap: option.$3,
                    borderRadius: BorderRadius.circular(11),
                    child: ConstrainedBox(
                        constraints:
                            const BoxConstraints(minHeight: 44, minWidth: 48),
                        child: Center(
                            widthFactor: 1,
                            child: Padding(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 8, vertical: 6),
                                child: Text(option.$1,
                                    textDirection: TextDirection.ltr,
                                    style: TextStyle(
                                        color: option.$2
                                            ? ctx.c.onPrimary
                                            : ctx.c.onSurface,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 14))))))));
        return Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(
                color: ctx.c.surfaceContainerHighest,
                borderRadius: BorderRadius.circular(14)),
            child: ctx.scaled || dims.maxWidth < 220
                ? Wrap(
                    spacing: 4,
                    runSpacing: 4,
                    alignment: WrapAlignment.center,
                    children: options.map(item).toList())
                : Row(children: [
                    for (int i = 0; i < options.length; i++) ...[
                      if (i > 0) const SizedBox(width: 3),
                      Expanded(child: item(options[i])),
                    ],
                  ]));
      });

  Widget _timeFace(String text, {bool timed = true}) {
    final number = Text(text,
        textDirection: TextDirection.ltr,
        textAlign: TextAlign.center,
        maxLines: 1,
        style: TextStyle(
            color: context.c.onSurface,
            fontSize: context.scaled ? 28 : (timed ? 36 : 32),
            fontWeight: FontWeight.w700,
            height: 1.22));
    if (context.scaled) return FittedBox(fit: BoxFit.scaleDown, child: number);
    return SizedBox(
        width: timed ? 132 : 166,
        height: timed ? 132 : 160,
        child: Stack(alignment: Alignment.center, children: [
          Positioned.fill(
              child: CustomPaint(
                  painter: _FocusClockFace(
                      fill: context.c.primaryContainer,
                      outer: context.c.primary.withValues(alpha: .46),
                      tickColor: context.c.primary.withValues(alpha: .76)))),
          Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: FittedBox(fit: BoxFit.scaleDown, child: number)),
        ]));
  }

  Widget durationContent() {
    final deep = mode == 'deep';
    final minutes = deep ? deepMinutes : duration;
    final values = deep ? [60, 90, 120] : [25, 50, 90];
    void update(int v) {
      if (deep) {
        deepMinutes = v;
      } else {
        duration = v;
      }
    }

    final controls = IconButton.styleFrom(
        backgroundColor: context.c.primaryContainer,
        foregroundColor: context.c.primary,
        disabledForegroundColor: context.c.outline);
    final plus = IconButton(
        onPressed: minutes >= 720
            ? null
            : () => setState(() => update(math.min(720, minutes + 5))),
        icon: const StudyIcon(Icons.add_rounded),
        tooltip: 'افزایش ۵ دقیقه',
        style: controls);
    final minus = IconButton(
        onPressed: minutes <= 5
            ? null
            : () => setState(() => update(math.max(5, minutes - 5))),
        icon: const StudyIcon(Icons.remove_rounded),
        tooltip: 'کاهش ۵ دقیقه',
        style: controls);
    return Column(children: [
      const SizedBox(height: 4),
      if (context.scaled) ...[
        SizedBox(
            width: double.infinity, child: _timeFace(timeOf(minutes * 60))),
        Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [plus, minus]),
      ] else
        Row(children: [
          plus,
          Expanded(child: _timeFace(timeOf(minutes * 60))),
          minus
        ]),
      const SizedBox(height: 9),
      _presetStrip([
        for (final v in values)
          (fa(v), minutes == v, () => setState(() => update(v))),
        (
          'دلخواه',
          !values.contains(minutes),
          () => editNumber('مدت جلسه', minutes, 5, 720, update)
        )
      ]),
    ]);
  }

  Future<void> advancedCycle() => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) =>
          SafeArea(child: StatefulBuilder(builder: (ctx, localSetState) {
            Widget field(String label, int number, int min, int max,
                    ValueChanged<int> update,
                    {String unit = 'دقیقه', bool enabled = true}) =>
                ListTile(
                    contentPadding: EdgeInsets.zero,
                    minTileHeight: 54,
                    title: Text(label, style: ctx.t.titleSmall),
                    trailing: TextButton(
                        onPressed: enabled
                            ? () async {
                                final raw = await askText(ctx, label,
                                    '$unit (${fa(min)} تا ${fa(max)})',
                                    initial: fa(number),
                                    max: 3,
                                    keyboardType: TextInputType.number);
                                if (raw == null || !mounted || !ctx.mounted)
                                  return;
                                final value = int.tryParse(enDigits(raw));
                                if (value == null ||
                                    value < min ||
                                    value > max) {
                                  notice(ctx,
                                      'مقدار باید بین ${fa(min)} و ${fa(max)} باشد.');
                                  return;
                                }
                                setState(() => update(value));
                                localSetState(() {});
                              }
                            : null,
                        child: Text('${fa(number)} $unit')));
            return SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Row(children: [
                    IconButton(
                        tooltip: 'بستن تنظیم چرخه',
                        onPressed: () => Navigator.pop(ctx),
                        icon: const StudyIcon(Icons.close_rounded)),
                    const Expanded(child: HText('تنظیم چرخه')),
                  ]),
                  field(
                      'مطالعه هر دور', pomoFocus, 5, 180, (v) => pomoFocus = v),
                  const Divider(),
                  field('استراحت کوتاه', pomoRest, 1, 60, (v) => pomoRest = v),
                  const Divider(),
                  field('تعداد دور', pomoRounds, 1, 12, (v) => pomoRounds = v,
                      unit: 'دور'),
                  const Divider(),
                  field('استراحت بلند', pomoLongRest, 1, 180,
                      (v) => pomoLongRest = v),
                  const Divider(),
                  field('استراحت بلند بعد از هر', pomoLongEvery, 2, 12,
                      (v) => pomoLongEvery = v,
                      unit: 'دور', enabled: pomoRounds > 2),
                  const SizedBox(height: 9),
                  Primary('تمام', onPressed: () => Navigator.pop(ctx)),
                ]));
          })));

  Widget pomodoroContent() => Column(children: [
        const SizedBox(height: 8),
        Row(children: [
          Expanded(
              child: Column(children: [
            Text('مطالعه', style: context.t.bodySmall),
            Text('${fa(pomoFocus)}',
                style: TextStyle(
                    color: context.c.primary,
                    fontSize: 34,
                    fontWeight: FontWeight.w700,
                    height: 1.2)),
            Text('دقیقه', style: context.t.bodySmall),
          ])),
          Container(width: 1, height: 58, color: context.c.outlineVariant),
          Expanded(
              child: Column(children: [
            Text('استراحت', style: context.t.bodySmall),
            Text('${fa(pomoRest)}',
                style: TextStyle(
                    color: context.c.onSurface,
                    fontSize: 34,
                    fontWeight: FontWeight.w700,
                    height: 1.2)),
            Text('دقیقه', style: context.t.bodySmall),
          ])),
        ]),
        const SizedBox(height: 12),
        _presetStrip([
          (
            '۲۵ / ۵',
            pomoFocus == 25 && pomoRest == 5,
            () => setState(() {
                  pomoFocus = 25;
                  pomoRest = 5;
                })
          ),
          (
            '۵۰ / ۱۰',
            pomoFocus == 50 && pomoRest == 10,
            () => setState(() {
                  pomoFocus = 50;
                  pomoRest = 10;
                })
          ),
        ]),
        const SizedBox(height: 9),
        Row(children: [
          Expanded(
              child: Text(
                  '${fa(pomoRounds)} دور · ${durationOf(pomoFocus * pomoRounds * 60)} خالص',
                  style: context.t.bodySmall)),
          TextButton.icon(
              onPressed: advancedCycle,
              style: TextButton.styleFrom(foregroundColor: context.c.primary),
              icon: const StudyIcon(Icons.tune_rounded, size: 18),
              label: const Text('تنظیم چرخه')),
        ]),
      ]);

  Widget focusWorkspace() => Container(
      padding: const EdgeInsets.fromLTRB(14, 8, 14, 14),
      decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(24),
          color: context.c.surfaceContainerLow,
          border: Border.all(color: context.c.outlineVariant)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        modeHeader(),
        const Divider(),
        if (mode == 'timed' || mode == 'deep')
          durationContent()
        else if (mode == 'pomodoro')
          pomodoroContent()
        else ...[
          const SizedBox(height: 9),
          Center(child: _timeFace('۰۰:۰۰:۰۰', timed: false)),
          const SizedBox(height: 8),
        ],
        if (!context.scaled) ...[
          const SizedBox(height: 14),
          _startButton(inside: true),
        ]
      ]));
  @override
  Widget build(BuildContext context) {
    if (!state.subjects.any((s) => s.id == subject))
      subject = state.subjects.first.id;
    return Column(children: [
      Expanded(
          child: PaddedList(children: [
        if (widget.groupId.isNotEmpty) ...[
          Row(children: [
            StudyIcon(Icons.groups_rounded, color: context.c.primary),
            const SizedBox(width: 8),
            const Expanded(child: Text('جلسه گروهی')),
            TextButton(onPressed: widget.cancel, child: const Text('لغو')),
          ]),
          const SizedBox(height: 6),
        ],
        subjectSelector(),
        if (widget.groupId.isEmpty &&
            state.lastFocusSubjectId != null &&
            (state.lastFocusSubjectId != subject ||
                state.presetFor(subject)?.toJson().toString() !=
                    plan.fresh.toJson().toString()))
          Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton.icon(
                  icon: const StudyIcon(Icons.refresh_rounded, size: 17),
                  label: const Text('جلسه قبلی'),
                  onPressed: () => setState(() {
                        subject = state.lastFocusSubjectId!;
                        loadPreset(state.presetFor(subject));
                        goal.clear();
                      }))),
        const SizedBox(height: 12),
        focusWorkspace(),
        const SizedBox(height: 16),
        Material(
            color: context.c.surfaceContainerLow,
            borderRadius: BorderRadius.circular(19),
            child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Column(children: [
                  ListTile(
                      minTileHeight: 54,
                      contentPadding: EdgeInsets.zero,
                      leading: StudyIcon(Icons.flag_outlined,
                          color: context.c.primary, size: 24),
                      title: Text(goal.text.isEmpty ? 'هدف جلسه' : goal.text,
                          style: context.t.titleMedium),
                      trailing: goal.text.isEmpty
                          ? const StudyIcon(Icons.add_rounded, size: 21)
                          : IconButton(
                              tooltip: 'حذف هدف جلسه',
                              onPressed: () => setState(goal.clear),
                              icon: const StudyIcon(Icons.close_rounded)),
                      onTap: editGoal),
                  const Divider(),
                  ListTile(
                      minTileHeight: 54,
                      contentPadding: EdgeInsets.zero,
                      leading: StudyIcon(Icons.tune_rounded,
                          color: context.c.primary, size: 24),
                      title: Text('تنظیمات جلسه', style: context.t.titleMedium),
                      trailing:
                          const StudyIcon(Icons.chevron_left_rounded, size: 21),
                      onTap: openFocusOptions),
                ]))),
      ])),
      if (context.scaled)
        Padding(
            padding: const EdgeInsets.fromLTRB(18, 6, 18, 8),
            child: _startButton()),
    ]);
  }
}

/// Decorative clock bezel: no fabricated progress or random indicator.
/// During setup the actual duration is the sole time value and the real
/// countdown progress begins only after the user starts.
class _FocusClockFace extends CustomPainter {
  final Color fill, outer, tickColor;
  const _FocusClockFace(
      {required this.fill, required this.outer, required this.tickColor});
  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final radius = math.min(size.width, size.height) / 2 - 5;
    canvas.drawCircle(
        center, radius, Paint()..color = fill.withValues(alpha: .70));
    final outerPaint = Paint()
      ..color = outer
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2;
    canvas.drawCircle(center, radius, outerPaint);
    final tick = Paint()
      ..color = tickColor
      ..strokeWidth = 1.8
      ..strokeCap = StrokeCap.round;
    for (int i = 0; i < 12; i++) {
      final a = i * math.pi / 6 - math.pi / 2;
      final p1 = center + Offset(math.cos(a), math.sin(a)) * (radius - 5);
      final p2 = center +
          Offset(math.cos(a), math.sin(a)) * (radius - (i % 3 == 0 ? 11 : 8));
      canvas.drawLine(p1, p2, tick);
    }
  }

  @override
  bool shouldRepaint(covariant _FocusClockFace oldDelegate) =>
      oldDelegate.fill != fill ||
      oldDelegate.outer != outer ||
      oldDelegate.tickColor != tickColor;
}

class FocusActive extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback back;
  const FocusActive({
    super.key,
    required this.state,
    required this.catalog,
    required this.back,
  });
  Future<void> end(BuildContext context) async {
    if (await confirm(
      context,
      'پایان جلسه',
      'زمان خالص این جلسه ذخیره شود؟',
      action: 'ثبت و پایان',
    )) await state.finishSession();
  }

  @override
  Widget build(BuildContext context) {
    final s = state.session;
    if (s == null) return const SizedBox.shrink();
    final plan = s.plan;
    return Column(
      children: [
        ScreenHeader(s.subject, back: back),
        Expanded(
          child: AnimatedBuilder(
            animation: Listenable.merge([state.seconds, state.restSeconds]),
            builder: (ctx, _) {
              final elapsed = state.seconds.value;
              final resting = plan.resting;
              final shown = resting
                  ? state.restSeconds.value
                  : s.targetSeconds > 0
                      ? math.max(0, s.stageLimitMs ~/ 1000 - elapsed)
                      : elapsed;
              final visualSeconds = state.visibleTotalSeconds + elapsed;
              final pose = poseName(
                visualSeconds,
                onBreak: !s.running || resting,
              );
              final group = state.activeGroup;
              final own =
                  group?.members.where((m) => m.id == state.userId).firstOrNull;
              final local = own == null
                  ? null
                  : Member(
                      id: own.id,
                      alias: state.alias,
                      avatar: state.avatar,
                      status: s.running ? 'studying' : 'break',
                      seat: own.seat,
                      totalSeconds: state.visibleTotalSeconds,
                      sessionSeconds: elapsed,
                      milestone: state.milestone,
                    );
              final timerLabel = resting
                  ? (plan.longBreak ? 'استراحت بلند' : 'استراحت کوتاه')
                  : s.targetSeconds > 0
                      ? 'زمان باقی‌مانده'
                      : 'زمان خالص مطالعه';
              final stageProgress = resting
                  ? 1 - state.restSeconds.value / plan.restDurationSeconds
                  : plan.isPomodoro
                      ? (elapsed - (plan.round - 1) * plan.focusSeconds) /
                          plan.focusSeconds
                      : s.targetSeconds > 0
                          ? elapsed / s.targetSeconds
                          : 0.0;
              return PaddedList(
                children: [
                  if (plan.isPomodoro) ...[
                    Wrap(
                      alignment: WrapAlignment.center,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 9,
                      children: [
                        Text(
                          'دور ${fa(plan.round)} از ${fa(plan.rounds)}',
                          style: ctx.t.titleSmall,
                        ),
                        Text(
                          resting ? 'استراحت · دور کامل شد' : 'مطالعه',
                          style: ctx.t.bodySmall,
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        for (int i = 1; i <= plan.rounds; i++)
                          Semantics(
                            label:
                                'دور ${fa(i)}، ${i < plan.round || resting && i == plan.round ? 'کامل' : i == plan.round ? 'جاری' : 'بعدی'}',
                            child: Container(
                              width: 20,
                              height: 7,
                              decoration: BoxDecoration(
                                color:
                                    i < plan.round || resting && i == plan.round
                                        ? ctx.c.secondary
                                        : i == plan.round
                                            ? ctx.c.primary
                                            : ctx.c.surfaceContainerHighest,
                                borderRadius: BorderRadius.circular(4),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ] else
                    Text(
                      modeLabel(plan.mode),
                      textAlign: TextAlign.center,
                      style: ctx.t.bodySmall,
                    ),
                  const SizedBox(height: 6),
                  Semantics(
                    label: timerLabel,
                    child: Text(
                      timeOf(shown, secondsAlways: true),
                      key: const Key('focus-timer'),
                      textDirection: TextDirection.ltr,
                      textAlign: TextAlign.center,
                      style: ctx.t.titleLarge?.copyWith(
                        fontSize: ctx.scaled ? 30 : 43,
                        letterSpacing: .5,
                        height: 1.25,
                      ),
                    ),
                  ),
                  Text(
                    resting && shown == 0 ? 'آماده دور بعد' : timerLabel,
                    textAlign: TextAlign.center,
                    style: ctx.t.bodySmall,
                  ),
                  const SizedBox(height: 10),
                  if (s.targetSeconds > 0)
                    LinearProgressIndicator(
                      value: stageProgress.clamp(0, 1).toDouble(),
                      borderRadius: BorderRadius.circular(8),
                      minHeight: 6,
                    ),
                  if (plan.isPomodoro) ...[
                    const SizedBox(height: 7),
                    Text(
                      'مطالعه خالص: ${durationOf(elapsed)}',
                      textAlign: TextAlign.center,
                      style: ctx.t.bodySmall,
                    ),
                  ],
                  if (resting && shown > 0)
                    Center(
                      child: TextButton.icon(
                        onPressed: state.sessionBusy ? null : state.togglePause,
                        icon: StudyIcon(
                          plan.restRunning
                              ? Icons.pause_rounded
                              : Icons.play_arrow_rounded,
                        ),
                        label: Text(
                          plan.restRunning ? 'مکث استراحت' : 'ادامه استراحت',
                        ),
                      ),
                    ),
                  if (plan.mode == 'deep' && s.targetSeconds < 43200)
                    Center(
                      child: TextButton.icon(
                        icon: const StudyIcon(Icons.add_rounded),
                        label: const Text('۱۵ دقیقه بیشتر'),
                        onPressed: state.sessionBusy
                            ? null
                            : () async {
                                final ok = await state.extendDeep();
                                if (!ok && ctx.mounted)
                                  notice(ctx, 'مدت به سقف مجاز رسیده است.');
                              },
                      ),
                    ),
                  if (plan.mode == 'stopwatch') ...[
                    const SizedBox(height: 8),
                    Wrap(
                      alignment: WrapAlignment.center,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 9,
                      children: [
                        Text(
                          'پارت ${fa(s.lapMarks.length + 1)} · ${timeOf(math.max(0, elapsed - (s.lapMarks.isEmpty ? 0 : s.lapMarks.last)))}',
                          style: ctx.t.titleSmall,
                          textDirection: TextDirection.rtl,
                        ),
                        TextButton.icon(
                          key: const Key('mark-lap'),
                          icon: const StudyIcon(Icons.flag_outlined),
                          label: const Text('ثبت پارت'),
                          onPressed: s.running &&
                                  !state.sessionBusy &&
                                  elapsed >
                                      (s.lapMarks.isEmpty
                                          ? 0
                                          : s.lapMarks.last) &&
                                  s.lapMarks.length < 100
                              ? () async {
                                  if (!await state.markLap() && ctx.mounted)
                                    notice(ctx, 'پارت جدید هنوز زمانی ندارد.');
                                }
                              : null,
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 12),
                  if (s.groupId.isNotEmpty &&
                      group != null &&
                      !state.quietMode) ...[
                    LiveRoom(
                      group: group,
                      userId: state.userId,
                      catalog: catalog,
                      fresh: state.activeGroupFresh && state.foreground,
                      reduceMotion: state.reduceMotion,
                      localMember: local,
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: Text(group.name, style: ctx.t.titleMedium),
                        ),
                        Text(
                          state.activeGroupFresh
                              ? '${fa(group.activeMembers)} در حال مطالعه'
                              : 'حضور نامشخص',
                          style: ctx.t.bodySmall,
                        ),
                      ],
                    ),
                  ] else if (!state.quietMode) ...[
                    SizedBox(
                      height: math.min(
                        plan.isPomodoro ? 330.0 : 430.0,
                        (MediaQuery.sizeOf(ctx).width - 36) / .8,
                      ),
                      child: PersonalStudyScene(
                        avatar: state.avatar,
                        catalog: catalog,
                        pose: pose,
                        reduceMotion: state.reduceMotion,
                      ),
                    ),
                  ] else
                    SizedBox(
                      height: 160,
                      child: Center(
                        child: StudyIcon(
                          s.running
                              ? Icons.self_improvement_rounded
                              : Icons.pause_circle_outline_rounded,
                          size: 64,
                          color: ctx.c.primary,
                        ),
                      ),
                    ),
                  if (reachedMilestone(visualSeconds) > 0) ...[
                    const SizedBox(height: 12),
                    Wrap(
                      alignment: WrapAlignment.center,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      children: [
                        StudyIcon(
                          Icons.workspace_premium_outlined,
                          color: ctx.c.primary,
                        ),
                        Text(
                          'دستاورد ${fa(reachedMilestone(visualSeconds))} ساعت',
                          style: ctx.t.titleSmall,
                        ),
                      ],
                    ),
                  ],
                  if (s.goal.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Text(
                      s.goal,
                      textAlign: TextAlign.center,
                      style: ctx.t.bodyMedium,
                    ),
                  ],
                  if (s.groupId.isNotEmpty && state.presenceError != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      state.presenceError!,
                      textAlign: TextAlign.center,
                      style: ctx.t.bodySmall?.copyWith(color: ctx.c.error),
                    ),
                  ],
                  const SizedBox(height: 10),
                  Text(
                    resting
                        ? 'زمان استراحت به مطالعه اضافه نمی‌شود'
                        : s.running
                            ? 'در حال مطالعه'
                            : 'مکث · زمان مطالعه متوقف شده',
                    textAlign: TextAlign.center,
                    style: ctx.t.titleSmall?.copyWith(
                      color:
                          s.running ? ctx.c.secondary : ctx.c.onSurfaceVariant,
                    ),
                  ),
                  if (state.storageFailed) ...[
                    const SizedBox(height: 8),
                    Text(
                      'ذخیره‌سازی دستگاه خطا داشت.',
                      style: ctx.t.bodySmall?.copyWith(color: ctx.c.error),
                    ),
                  ],
                ],
              );
            },
          ),
        ),
        SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 8, 18, 14),
            child: LayoutBuilder(
              builder: (ctx, constraints) {
                final first = plan.resting
                    ? Primary(
                        'شروع دور بعد',
                        icon: Icons.play_arrow_rounded,
                        buttonKey: const Key('next-round'),
                        onPressed: state.sessionBusy ? null : state.nextRound,
                      )
                    : Secondary(
                        'پایان',
                        buttonKey: const Key('end-focus'),
                        onPressed: state.sessionBusy ? null : () => end(ctx),
                      );
                final second = plan.resting
                    ? Secondary(
                        'پایان جلسه',
                        onPressed: state.sessionBusy ? null : () => end(ctx),
                      )
                    : Primary(
                        s.running ? 'مکث' : 'ادامه',
                        icon: s.running
                            ? Icons.pause_rounded
                            : Icons.play_arrow_rounded,
                        onPressed: state.sessionBusy ? null : state.togglePause,
                      );
                return ctx.scaled
                    ? Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [second, const SizedBox(height: 8), first],
                      )
                    : Row(
                        children: [
                          Expanded(child: first),
                          const SizedBox(width: 10),
                          Expanded(child: second),
                        ],
                      );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class FocusComplete extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback done;
  final CampaignCatalog? campaigns;
  const FocusComplete({
    super.key,
    required this.state,
    required this.catalog,
    required this.done,
    this.campaigns,
  });
  @override
  Widget build(BuildContext context) {
    final r = state.lastCompleted;
    if (r == null) return const SizedBox.shrink();
    return Column(
      children: [
        ScreenHeader('جلسه ثبت شد', back: done),
        Expanded(
          child: PaddedList(
            children: [
              const SizedBox(height: 8),
              Text(
                durationOf(r.elapsedSeconds),
                textAlign: TextAlign.center,
                style: context.t.headlineLarge?.copyWith(
                  fontFamily: 'Sahel',
                  fontWeight: FontWeight.w700,
                  fontSize: 30,
                ),
              ),
              Text(
                r.subject,
                textAlign: TextAlign.center,
                style: context.t.titleMedium,
              ),
              Text(
                r.mode == 'pomodoro'
                    ? '${modeLabel(r.mode)} · ${fa(r.roundsCompleted)} دور کامل'
                    : modeLabel(r.mode),
                textAlign: TextAlign.center,
                style: context.t.bodySmall,
              ),
              const SizedBox(height: 18),
              Sheet(
                color: context.c.surfaceContainerHighest,
                child: SizedBox(
                  height: 300,
                  child: PersonalStudyScene(
                    avatar: state.avatar,
                    catalog: catalog,
                    pose: poseName(state.visibleTotalSeconds, onBreak: true),
                    reduceMotion: state.reduceMotion,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                state.milestone > 0
                    ? 'دستاورد ${fa(state.milestone)} ساعت'
                    : 'یک قدم جلوتر',
                textAlign: TextAlign.center,
                style: context.t.titleMedium,
              ),
              if (r.pending) ...[
                const SizedBox(height: 8),
                Text(
                  'ثبت محلی · در انتظار همگام‌سازی',
                  textAlign: TextAlign.center,
                  style: context.t.bodySmall,
                ),
              ],
              if (r.goal.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(r.goal, textAlign: TextAlign.center),
              ],
              if (r.lapSeconds.isNotEmpty) ...[
                const SizedBox(height: 14),
                LapSummary(r.lapSeconds),
              ],
              if (campaigns?.popupAvailable(state.records.length) == null)
                CampaignSlot(
                    catalog: campaigns,
                    placement: 'completion',
                    studying: state.session != null),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 15),
          child: Primary(
            'بازگشت به خانه',
            icon: Icons.check_rounded,
            onPressed: done,
          ),
        ),
      ],
    );
  }
}

class LapSummary extends StatelessWidget {
  final List<int> seconds;
  const LapSummary(this.seconds, {super.key});
  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('پارت‌ها', style: context.t.titleMedium),
          const SizedBox(height: 8),
          for (int i = 0; i < seconds.length; i++) ...[
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(
                children: [
                  Expanded(
                    child:
                        Text('پارت ${fa(i + 1)}', style: context.t.bodyMedium),
                  ),
                  Text(
                    timeOf(seconds[i], secondsAlways: true),
                    textDirection: TextDirection.ltr,
                    style: context.t.titleSmall,
                  ),
                ],
              ),
            ),
            const Divider(),
          ],
        ],
      );
}

Future<void> copyRecords(
  BuildContext context,
  List<StudyRecord> records,
) async {
  String esc(String s) {
    final safe = RegExp(r'^[=+\-@]').hasMatch(s) ? "'" + s : s;
    return '"${safe.replaceAll('"', '""')}"';
  }

  final csv = [
    'subject,startedAt,endedAt,elapsedSeconds',
    for (final r in records)
      [
        esc(r.subject),
        DateTime.fromMillisecondsSinceEpoch(
          r.startedAt,
          isUtc: true,
        ).toIso8601String(),
        DateTime.fromMillisecondsSinceEpoch(
          r.endedAt,
          isUtc: true,
        ).toIso8601String(),
        r.elapsedSeconds,
      ].join(','),
  ].join('\n');
  await Clipboard.setData(ClipboardData(text: csv));
  if (context.mounted) notice(context, 'خروجی CSV در کلیپ‌بورد کپی شد.');
}

class MilestonesScreen extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  const MilestonesScreen({
    super.key,
    required this.state,
    required this.catalog,
  });
  @override
  Widget build(BuildContext context) {
    final reached = state.milestone;
    final next = milestoneHours.where((h) => h > reached).firstOrNull;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            ScreenHeader('دستاوردها', back: () => Navigator.pop(context)),
            Expanded(
              child: PaddedList(
                children: [
                  Text(
                    state.hasAccount
                        ? 'مجموع مطالعه حساب آنلاین'
                        : 'مجموع مطالعه خالص',
                    style: context.t.bodySmall,
                  ),
                  Text(
                    durationOf(state.visibleTotalSeconds),
                    style: context.t.titleLarge?.copyWith(fontSize: 28),
                  ),
                  if (next != null) ...[
                    const SizedBox(height: 8),
                    LinearProgressIndicator(
                      value: (state.visibleTotalSeconds / (next * 3600))
                          .clamp(0, 1)
                          .toDouble(),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'هدف بعدی: ${fa(next)} ساعت',
                      style: context.t.bodySmall,
                    ),
                  ],
                  const SizedBox(height: 18),
                  Sheet(
                    color: context.c.surfaceContainerHighest,
                    child: Column(
                      children: [
                        SizedBox(
                          height: 220,
                          child: AvatarVisual(
                            avatar: state.avatar,
                            catalog: catalog,
                            pose: poseName(
                              state.visibleTotalSeconds,
                              onBreak: true,
                            ),
                          ),
                        ),
                        Text(
                          reached == 0
                              ? 'شروع مسیر'
                              : '${fa(reached)} ساعت · ${milestoneDescription(reached)}',
                          style: context.t.titleMedium,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  LayoutBuilder(
                    builder: (ctx, constraints) {
                      final cols = ctx.scaled ? 2 : 4;
                      final width =
                          (constraints.maxWidth - (cols - 1) * 8) / cols;
                      return Wrap(
                        spacing: 8,
                        runSpacing: 10,
                        children: [
                          for (final hour in milestoneHours)
                            SizedBox(
                              width: width,
                              child: Semantics(
                                label:
                                    '${fa(hour)} ساعت، ${reached >= hour ? 'دریافت شده' : 'قفل'}',
                                child: Sheet(
                                  padding: const EdgeInsets.all(6),
                                  border: BorderSide(
                                    color: reached >= hour
                                        ? ctx.c.primary
                                        : ctx.c.outlineVariant,
                                  ),
                                  radius: 13,
                                  child: Column(
                                    children: [
                                      SizedBox(
                                        height: 65,
                                        child: AvatarVisual(
                                          avatar: state.avatar,
                                          catalog: catalog,
                                          pose: 'm$hour',
                                        ),
                                      ),
                                      StudyIcon(
                                        reached >= hour
                                            ? Icons.check_circle_rounded
                                            : Icons.lock_outline_rounded,
                                        size: 18,
                                        color: reached >= hour
                                            ? ctx.c.secondary
                                            : ctx.c.onSurfaceVariant,
                                      ),
                                      Text(
                                        '${fa(hour)} ساعت',
                                        style: ctx.t.bodySmall,
                                        textAlign: TextAlign.center,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                        ],
                      );
                    },
                  ),
                  const SizedBox(height: 14),
                  Text(
                    'دستاوردها با مجموع زمان خالص در چند جلسه به‌دست می‌آیند؛ استراحت بخشی از مسیر مطالعه است.',
                    style: context.t.bodySmall,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
