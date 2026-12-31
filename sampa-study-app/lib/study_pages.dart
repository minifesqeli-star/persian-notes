import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'controller.dart';
import 'design.dart';
import 'models.dart';
import 'room.dart';
import 'routine.dart';

class HomePage extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback start, profile;
  final ValueChanged<String> quickStart, configureSubject;
  const HomePage(
      {super.key,
      required this.state,
      required this.catalog,
      required this.start,
      required this.profile,
      required this.quickStart,
      required this.configureSubject});
  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: state.seconds, builder: (context, _) => _summary(context));

  Widget _summary(BuildContext context) {
    final done = state.todaySeconds;
    final target = state.goalMinutes * 60;
    final ratio = (done / target).clamp(0, 1).toDouble();
    final today = state.today;
    final studying = state.session != null;
    return PaddedList(children: [
      Row(children: [
        Expanded(child: HText('امروز', size: 24)),
        Text(jalaliLabel(today), style: context.t.bodySmall)
      ]),
      const SizedBox(height: 8),
      Container(
        decoration: BoxDecoration(
          gradient: const LinearGradient(
              begin: Alignment.topRight,
              end: Alignment.bottomLeft,
              colors: [Color(0xff28334f), Color(0xff454064)]),
          borderRadius: BorderRadius.circular(25),
        ),
        padding: const EdgeInsets.all(14),
        child:
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          LayoutBuilder(builder: (ctx, constraints) {
            final summary =
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('مطالعه خالص امروز',
                  style: TextStyle(color: Color(0xffe2dcf1), fontSize: 13)),
              const SizedBox(height: 5),
              Text(timeOf(done, secondsAlways: true),
                  textDirection: TextDirection.ltr,
                  style: const TextStyle(
                      color: Colors.white,
                      fontSize: 26,
                      height: 1.35,
                      fontWeight: FontWeight.w700)),
              const SizedBox(height: 6),
              Text('هدف · ${durationOf(target)}',
                  style:
                      const TextStyle(color: Color(0xffe2dcf1), fontSize: 13)),
            ]);
            // Crop the same seated scene to the head, hands and desktop.
            // Keeping the desk in view also anchors the small home portrait.
            final portrait = PersonalStudyScene(
                avatar: state.avatar,
                catalog: catalog,
                pose: livePose(state.activeVisualSeconds,
                    onBreak: state.session?.running == false),
                reduceMotion: state.reduceMotion);
            final art = Semantics(
                button: true,
                label: 'ویرایش کاراکتر',
                child: Tooltip(
                    message: 'ویرایش کاراکتر',
                    child: Material(
                        color: const Color(0xff5d5277),
                        shape: const CircleBorder(
                            side: BorderSide(color: Color(0xff796889))),
                        clipBehavior: Clip.antiAlias,
                        child: InkWell(
                            onTap: profile,
                            customBorder: const CircleBorder(),
                            child: SizedBox.square(
                                dimension: 100,
                                child: Padding(
                                    padding: const EdgeInsets.all(4),
                                    child: ClipOval(
                                        child: FractionallySizedBox(
                                            widthFactor: 1.55,
                                            heightFactor: 1.94,
                                            alignment:
                                                const Alignment(-.60, -.40),
                                            child: portrait))))))));
            return ctx.scaled || constraints.maxWidth < 258
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                        summary,
                        const SizedBox(height: 12),
                        Center(child: art)
                      ])
                : Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                    Expanded(child: summary),
                    const SizedBox(width: 12),
                    art
                  ]);
          }),
          const SizedBox(height: 7),
          Row(children: [
            Expanded(
                child: Semantics(
                    label: '${fa((ratio * 100).round())} درصد هدف روزانه',
                    child: LinearProgressIndicator(
                        value: ratio,
                        minHeight: 8,
                        color: sage,
                        backgroundColor: const Color(0xff6d6686),
                        borderRadius: BorderRadius.circular(5)))),
            const SizedBox(width: 10),
            Text('${fa((ratio * 100).round())}٪',
                style: const TextStyle(
                    color: Colors.white, fontWeight: FontWeight.w700)),
          ]),
          const SizedBox(height: 8),
          FilledButton.icon(
              key: const Key('start-home'),
              onPressed: start,
              style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xffcce9d6),
                  foregroundColor: const Color(0xff203a35)),
              icon: const Icon(Icons.play_arrow_rounded),
              label: Text(studying ? 'ادامه مطالعه' : 'شروع مطالعه')),
        ]),
      ),
      const SizedBox(height: 12),
      Row(children: [
        Expanded(child: Text('درس‌ها', style: context.t.titleLarge)),
        TextButton.icon(
            onPressed: () => manageSubjects(context, state),
            icon: const Icon(Icons.edit_outlined, size: 18),
            label: const Text('مدیریت'))
      ]),
      Sheet(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
        radius: 22,
        child: Column(children: [
          for (int i = 0; i < state.subjects.length; i++) ...[
            if (i > 0) const Divider(),
            Builder(builder: (ctx) {
              final subject = state.subjects[i];
              final color = subjectColors[subject.color];
              final count = state.secondsOn(today, subject: subject.name);
              final icon = switch (subject.name) {
                'زیست‌شناسی' => Icons.eco_outlined,
                'شیمی' => Icons.science_outlined,
                'ریاضی' => Icons.functions_rounded,
                'فیزیک' => Icons.bolt_rounded,
                _ => Icons.menu_book_outlined
              };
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
                                  alpha: ctx.isDark ? .19 : .12),
                              borderRadius: BorderRadius.circular(13)),
                          child: Icon(icon,
                              size: 23,
                              color: ctx.isDark
                                  ? Color.lerp(color, Colors.white, .45)
                                  : color)),
                      title: Text(subject.name, style: ctx.t.titleMedium),
                      subtitle: ctx.scaled || MediaQuery.sizeOf(ctx).width < 350
                          ? Text(timeOf(count, secondsAlways: true),
                              textDirection: TextDirection.ltr,
                              style: ctx.t.bodySmall)
                          : null,
                      trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                        if (!ctx.scaled && MediaQuery.sizeOf(ctx).width >= 350)
                          Text(timeOf(count, secondsAlways: true),
                              textDirection: TextDirection.ltr,
                              style: ctx.t.bodySmall),
                        const SizedBox(width: 4),
                        IconButton(
                            tooltip: 'شروع سریع ۲۵ دقیقه · ${subject.name}',
                            onPressed: () => quickStart(subject.id),
                            style: IconButton.styleFrom(
                                backgroundColor: ctx.isDark
                                    ? const Color(0xff303b52)
                                    : const Color(0xffeeedf6),
                                foregroundColor: ctx.c.primary),
                            icon: const Icon(Icons.play_arrow_rounded)),
                      ]),
                      onTap: () => configureSubject(subject.id)));
            })
          ]
        ]),
      ),
    ]);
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
                        20, 0, 20, 20 + MediaQuery.viewInsetsOf(ctx).bottom),
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      HText('مدیریت درس‌ها'),
                      const SizedBox(height: 12),
                      for (final subject in state.subjects)
                        ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: CircleAvatar(
                                radius: 10,
                                backgroundColor: subjectColors[subject.color]),
                            title: Text(subject.name),
                            trailing: IconButton(
                                tooltip: 'حذف ${subject.name}',
                                onPressed: state.subjects.length <= 1
                                    ? null
                                    : () async {
                                        if (await confirm(ctx, 'حذف درس',
                                            'درس از شروع سریع حذف می‌شود، اما سوابق مطالعه حفظ می‌شوند.',
                                            action: 'حذف', destructive: true))
                                          await state.removeSubject(subject.id);
                                      },
                                icon: Icon(Icons.delete_outline_rounded,
                                    color: ctx.c.error))),
                      const SizedBox(height: 12),
                      Primary('افزودن درس', icon: Icons.add_rounded,
                          onPressed: () async {
                        final name = await askText(ctx, 'درس جدید', 'نام درس',
                            max: 50, action: 'افزودن');
                        if (name != null)
                          await state.addSubject(name,
                              state.subjects.length % subjectColors.length);
                      }),
                    ])))));

class FocusSetup extends StatefulWidget {
  final StudyController state;
  final String? initialSubject;
  final String groupId;
  final VoidCallback cancel;
  const FocusSetup(
      {super.key,
      required this.state,
      this.initialSubject,
      this.groupId = '',
      required this.cancel});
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
    subject = widget.initialSubject ?? state.subjects.first.id;
  }

  @override
  void didUpdateWidget(covariant FocusSetup old) {
    super.didUpdateWidget(old);
    if (old.initialSubject != widget.initialSubject &&
        widget.initialSubject != null) subject = widget.initialSubject!;
  }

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
      longEvery: pomoLongEvery);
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
        plan: value);
    if (mounted) {
      setState(() => busy = false);
      if (!ok)
        notice(context, 'جلسه دیگری فعال است یا اتصال گروه برقرار نیست.');
    }
  }

  Future<void> editNumber(
      String title, int current, int min, int max, ValueChanged<int> update,
      {String unit = 'دقیقه'}) async {
    final result = await askText(
        context, title, '$unit (${fa(min)} تا ${fa(max)})',
        initial: fa(current), max: 3, keyboardType: TextInputType.number);
    if (result == null || !mounted) return;
    final value = int.tryParse(enDigits(result));
    if (value == null || value < min || value > max) {
      notice(context, 'مقدار باید بین ${fa(min)} و ${fa(max)} باشد.');
      return;
    }
    setState(() => update(value));
  }

  Widget durationCard() {
    final deep = mode == 'deep';
    final minutes = deep ? deepMinutes : duration;
    final values = deep ? [60, 90, 120] : [25, 50, 90];
    void update(int v) {
      if (deep)
        deepMinutes = v;
      else
        duration = v;
    }

    return Sheet(
        color:
            context.isDark ? const Color(0xff343447) : const Color(0xffe9e9f8),
        radius: 22,
        child: Column(children: [
          Text(deep ? 'مدت تمرکز عمیق' : 'مدت جلسه',
              style: context.t.titleSmall),
          const SizedBox(height: 2),
          Row(children: [
            IconButton.filledTonal(
                onPressed: minutes >= 720
                    ? null
                    : () => setState(() => update(math.min(720, minutes + 5))),
                icon: const Icon(Icons.add_rounded),
                tooltip: 'افزایش ۵ دقیقه'),
            Expanded(
                child: Text(timeOf(minutes * 60),
                    textDirection: TextDirection.ltr,
                    textAlign: TextAlign.center,
                    style: context.t.titleLarge?.copyWith(
                        fontSize: context.scaled ? 27 : 42,
                        fontWeight: FontWeight.w700))),
            IconButton.filledTonal(
                onPressed: minutes <= 5
                    ? null
                    : () => setState(() => update(math.max(5, minutes - 5))),
                icon: const Icon(Icons.remove_rounded),
                tooltip: 'کاهش ۵ دقیقه'),
          ]),
          const SizedBox(height: 6),
          Wrap(
              spacing: 6,
              runSpacing: 5,
              alignment: WrapAlignment.center,
              children: [
                for (final min in values)
                  ChoiceChip(
                      label: Text('${fa(min)} دقیقه'),
                      selected: minutes == min,
                      onSelected: (_) => setState(() => update(min))),
                ActionChip(
                    label: const Text('دلخواه'),
                    onPressed: () =>
                        editNumber('مدت جلسه', minutes, 5, 720, update)),
              ]),
          if (deep) ...[
            const SizedBox(height: 8),
            Text('امکان افزودن ۱۵ دقیقه در حین جلسه',
                style: context.t.bodySmall, textAlign: TextAlign.center)
          ],
        ]));
  }

  Widget setting(
          String label, int number, int min, int max, ValueChanged<int> update,
          {String unit = 'دقیقه', bool enabled = true}) =>
      Material(
          type: MaterialType.transparency,
          child: ListTile(
            contentPadding: EdgeInsets.zero,
            minTileHeight: 54,
            title: Text(label, style: context.t.titleSmall),
            trailing: TextButton(
                onPressed: enabled
                    ? () =>
                        editNumber(label, number, min, max, update, unit: unit)
                    : null,
                child:
                    Text('${fa(number)} $unit', textAlign: TextAlign.center)),
            onTap: enabled
                ? () => editNumber(label, number, min, max, update, unit: unit)
                : null,
          ));
  Widget pomodoroCard() => Sheet(
      color: context.c.surfaceContainerLow,
      border: BorderSide(color: context.c.outlineVariant),
      padding: const EdgeInsets.fromLTRB(13, 10, 13, 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('چرخه مطالعه و استراحت', style: context.t.titleMedium),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          ChoiceChip(
              label: const Text('۲۵ / ۵'),
              selected: pomoFocus == 25 && pomoRest == 5,
              onSelected: (_) => setState(() {
                    pomoFocus = 25;
                    pomoRest = 5;
                  })),
          ChoiceChip(
              label: const Text('۵۰ / ۱۰'),
              selected: pomoFocus == 50 && pomoRest == 10,
              onSelected: (_) => setState(() {
                    pomoFocus = 50;
                    pomoRest = 10;
                  })),
        ]),
        const Divider(),
        setting('مطالعه هر دور', pomoFocus, 5, 180, (v) => pomoFocus = v),
        const Divider(),
        setting('استراحت کوتاه', pomoRest, 1, 60, (v) => pomoRest = v),
        const Divider(),
        setting('تعداد دور', pomoRounds, 1, 12, (v) => pomoRounds = v,
            unit: 'دور'),
        const Divider(),
        setting('استراحت بلند', pomoLongRest, 1, 180, (v) => pomoLongRest = v),
        const Divider(),
        setting('استراحت بلند بعد از هر', pomoLongEvery, 2, 12,
            (v) => pomoLongEvery = v,
            unit: 'دور', enabled: pomoRounds > 2),
        const SizedBox(height: 8),
        Text('زمان خالص برنامه: ${durationOf(pomoFocus * pomoRounds * 60)}',
            style: context.t.bodySmall),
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
            Icon(Icons.groups_rounded, color: context.c.primary),
            const SizedBox(width: 8),
            const Expanded(child: Text('جلسه گروهی')),
            TextButton(onPressed: widget.cancel, child: const Text('لغو'))
          ]),
          const SizedBox(height: 6),
        ],
        Wrap(
            spacing: 7,
            runSpacing: 6,
            alignment: WrapAlignment.center,
            children: [
              for (final item in [
                ('timed', Icons.timer_outlined),
                ('free', Icons.all_inclusive_rounded),
                ('pomodoro', Icons.timelapse_rounded),
                ('deep', Icons.self_improvement_rounded),
                ('stopwatch', Icons.watch_later_outlined)
              ])
                ChoiceChip(
                    label: Text(modeLabel(item.$1)),
                    avatar: Icon(item.$2,
                        size: 20,
                        color: mode == item.$1
                            ? context.c.primary
                            : context.c.onSurfaceVariant),
                    showCheckmark: false,
                    side: BorderSide(
                        color: mode == item.$1
                            ? context.c.primary
                            : context.c.outlineVariant,
                        width: mode == item.$1 ? 1.6 : 1),
                    backgroundColor: context.c.surfaceContainerLow,
                    selectedColor: context.c.primaryContainer,
                    selected: mode == item.$1,
                    onSelected: (_) => setState(() => mode = item.$1)),
            ]),
        const SizedBox(height: 16),
        if (mode == 'timed' || mode == 'deep')
          durationCard()
        else if (mode == 'pomodoro')
          pomodoroCard()
        else
          Sheet(
              color: context.c.surfaceContainerHighest,
              child: Column(children: [
                Text(
                    mode == 'stopwatch'
                        ? 'کرنومتر'
                        : 'مطالعه بدون محدودیت زمانی',
                    style: context.t.titleSmall),
                const SizedBox(height: 8),
                Text('۰۰:۰۰:۰۰',
                    textDirection: TextDirection.ltr,
                    style: context.t.titleLarge
                        ?.copyWith(fontSize: context.scaled ? 29 : 40)),
                Text('زمان خالص تا پایان دستی ثبت می‌شود.',
                    textAlign: TextAlign.center, style: context.t.bodySmall),
              ])),
        const SizedBox(height: 16),
        Text('درس', style: context.t.titleMedium),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
            initialValue: subject,
            isExpanded: true,
            decoration: const InputDecoration(),
            items: state.subjects
                .map((s) => DropdownMenuItem(
                    value: s.id,
                    child: Text(s.name, overflow: TextOverflow.ellipsis)))
                .toList(),
            onChanged: (v) {
              if (v != null) setState(() => subject = v);
            }),
        const SizedBox(height: 18),
        TextField(
            controller: goal,
            maxLength: 100,
            decoration: const InputDecoration(
                labelText: 'هدف جلسه (اختیاری)', counterText: ''),
            maxLines: 2,
            minLines: 1),
        const SizedBox(height: 12),
        SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('نمای آرام'),
            subtitle: const Text('تصویر ساده‌تر حین تمرکز'),
            value: state.quietMode,
            onChanged: state.setQuietMode),
        ListTile(
            contentPadding: EdgeInsets.zero,
            minTileHeight: 48,
            leading: Icon(Icons.do_not_disturb_on_outlined,
                color: context.c.primary),
            title: const Text('کاهش اعلان‌های مزاحم'),
            trailing: const Icon(Icons.chevron_left_rounded),
            onTap: () async {
              final ok = await state.openFocusSettings();
              if (!ok && context.mounted)
                notice(context, 'تنظیمات دستگاه در دسترس نبود.');
            }),
        const SizedBox(height: 10),
      ])),
      Padding(
          padding: const EdgeInsets.fromLTRB(18, 6, 18, 8),
          child: Primary('شروع',
              icon: Icons.play_arrow_rounded,
              buttonKey: const Key('start-focus'),
              onPressed: busy ? null : start)),
    ]);
  }
}

class FocusActive extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback back;
  const FocusActive(
      {super.key,
      required this.state,
      required this.catalog,
      required this.back});
  Future<void> end(BuildContext context) async {
    if (await confirm(context, 'پایان جلسه', 'زمان خالص این جلسه ذخیره شود؟',
        action: 'ثبت و پایان')) await state.finishSession();
  }

  @override
  Widget build(BuildContext context) {
    final s = state.session;
    if (s == null) return const SizedBox.shrink();
    final plan = s.plan;
    return Column(children: [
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
                final visualSeconds = state.activeVisualSeconds;
                final pose =
                    livePose(visualSeconds, onBreak: !s.running || resting);
                final group = state.activeGroup;
                final local = group == null ? null : state.liveMember(group);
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
                return PaddedList(children: [
                  if (plan.isPomodoro) ...[
                    Wrap(
                        alignment: WrapAlignment.center,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 9,
                        children: [
                          Text('دور ${fa(plan.round)} از ${fa(plan.rounds)}',
                              style: ctx.t.titleSmall),
                          Text(resting ? 'استراحت · دور کامل شد' : 'مطالعه',
                              style: ctx.t.bodySmall),
                        ]),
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
                                        color: i < plan.round ||
                                                resting && i == plan.round
                                            ? ctx.c.secondary
                                            : i == plan.round
                                                ? ctx.c.primary
                                                : ctx.c.surfaceContainerHighest,
                                        borderRadius:
                                            BorderRadius.circular(4))))
                        ]),
                  ] else
                    Text(modeLabel(plan.mode),
                        textAlign: TextAlign.center, style: ctx.t.bodySmall),
                  const SizedBox(height: 6),
                  Semantics(
                      label: timerLabel,
                      child: Text(timeOf(shown, secondsAlways: true),
                          key: const Key('focus-timer'),
                          textDirection: TextDirection.ltr,
                          textAlign: TextAlign.center,
                          style: ctx.t.titleLarge?.copyWith(
                              fontSize: ctx.scaled ? 30 : 43,
                              letterSpacing: .5,
                              height: 1.25))),
                  Text(resting && shown == 0 ? 'آماده دور بعد' : timerLabel,
                      textAlign: TextAlign.center, style: ctx.t.bodySmall),
                  const SizedBox(height: 10),
                  if (s.targetSeconds > 0)
                    LinearProgressIndicator(
                        value: stageProgress.clamp(0, 1).toDouble(),
                        borderRadius: BorderRadius.circular(8),
                        minHeight: 6),
                  if (plan.isPomodoro) ...[
                    const SizedBox(height: 7),
                    Text('مطالعه خالص: ${timeOf(elapsed, secondsAlways: true)}',
                        textAlign: TextAlign.center, style: ctx.t.bodySmall),
                  ],
                  if (resting && shown > 0)
                    Center(
                        child: TextButton.icon(
                            onPressed:
                                state.sessionBusy ? null : state.togglePause,
                            icon: Icon(plan.restRunning
                                ? Icons.pause_rounded
                                : Icons.play_arrow_rounded),
                            label: Text(plan.restRunning
                                ? 'مکث استراحت'
                                : 'ادامه استراحت'))),
                  if (plan.mode == 'deep' && s.targetSeconds < 43200)
                    Center(
                        child: TextButton.icon(
                            icon: const Icon(Icons.add_rounded),
                            label: const Text('۱۵ دقیقه بیشتر'),
                            onPressed: state.sessionBusy
                                ? null
                                : () async {
                                    final ok = await state.extendDeep();
                                    if (!ok && ctx.mounted)
                                      notice(ctx, 'مدت به سقف مجاز رسیده است.');
                                  })),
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
                              textDirection: TextDirection.rtl),
                          TextButton.icon(
                              key: const Key('mark-lap'),
                              icon: const Icon(Icons.flag_outlined),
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
                                        notice(
                                            ctx, 'پارت جدید هنوز زمانی ندارد.');
                                    }
                                  : null),
                        ]),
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
                        localMember: local),
                    const SizedBox(height: 12),
                    Row(children: [
                      Expanded(
                          child: Text(group.name, style: ctx.t.titleMedium)),
                      Text(
                          state.activeGroupFresh
                              ? '${fa(group.activeMembers)} در حال مطالعه'
                              : 'حضور نامشخص',
                          style: ctx.t.bodySmall)
                    ]),
                  ] else if (!state.quietMode) ...[
                    SizedBox(
                        height: math.min(plan.isPomodoro ? 330.0 : 430.0,
                            (MediaQuery.sizeOf(ctx).width - 36) / .8),
                        child: PersonalStudyScene(
                            avatar: state.avatar,
                            catalog: catalog,
                            pose: pose,
                            reduceMotion: state.reduceMotion)),
                  ] else
                    SizedBox(
                        height: 160,
                        child: Center(
                            child: Icon(
                                s.running
                                    ? Icons.self_improvement_rounded
                                    : Icons.pause_circle_outline_rounded,
                                size: 64,
                                color: ctx.c.primary))),
                  if (reachedMilestone(visualSeconds) > 0) ...[
                    const SizedBox(height: 12),
                    Wrap(
                        alignment: WrapAlignment.center,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 6,
                        children: [
                          Icon(Icons.workspace_premium_outlined,
                              color: ctx.c.primary),
                          Text(
                              'دستاورد ${fa(reachedMilestone(visualSeconds))} ساعت',
                              style: ctx.t.titleSmall),
                        ]),
                  ],
                  if (s.goal.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Text(s.goal,
                        textAlign: TextAlign.center, style: ctx.t.bodyMedium)
                  ],
                  if (s.groupId.isNotEmpty && state.presenceError != null) ...[
                    const SizedBox(height: 8),
                    Text(state.presenceError!,
                        textAlign: TextAlign.center,
                        style: ctx.t.bodySmall?.copyWith(color: ctx.c.error)),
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
                          color: s.running
                              ? ctx.c.secondary
                              : ctx.c.onSurfaceVariant)),
                  if (state.storageFailed) ...[
                    const SizedBox(height: 8),
                    Text('ذخیره‌سازی دستگاه خطا داشت.',
                        style: ctx.t.bodySmall?.copyWith(color: ctx.c.error))
                  ],
                ]);
              })),
      SafeArea(
          top: false,
          child: Padding(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 14),
              child: LayoutBuilder(builder: (ctx, constraints) {
                final first = plan.resting
                    ? Primary('شروع دور بعد',
                        icon: Icons.play_arrow_rounded,
                        buttonKey: const Key('next-round'),
                        onPressed: state.sessionBusy ? null : state.nextRound)
                    : Secondary('پایان',
                        buttonKey: const Key('end-focus'),
                        onPressed: state.sessionBusy ? null : () => end(ctx));
                final second = plan.resting
                    ? Secondary('پایان جلسه',
                        onPressed: state.sessionBusy ? null : () => end(ctx))
                    : Primary(s.running ? 'مکث' : 'ادامه',
                        icon: s.running
                            ? Icons.pause_rounded
                            : Icons.play_arrow_rounded,
                        onPressed:
                            state.sessionBusy ? null : state.togglePause);
                return ctx.scaled
                    ? Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [second, const SizedBox(height: 8), first])
                    : Row(children: [
                        Expanded(child: first),
                        const SizedBox(width: 10),
                        Expanded(child: second)
                      ]);
              }))),
    ]);
  }
}

class FocusComplete extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback done;
  const FocusComplete(
      {super.key,
      required this.state,
      required this.catalog,
      required this.done});
  @override
  Widget build(BuildContext context) {
    final r = state.lastCompleted;
    if (r == null) return const SizedBox.shrink();
    return Column(children: [
      ScreenHeader('جلسه ثبت شد', back: done),
      Expanded(
          child: PaddedList(children: [
        const SizedBox(height: 8),
        Text(timeOf(r.elapsedSeconds, secondsAlways: true),
            textDirection: TextDirection.ltr,
            textAlign: TextAlign.center,
            style: context.t.headlineLarge?.copyWith(
                fontFamily: 'Sahel',
                fontWeight: FontWeight.w700,
                fontSize: 30)),
        Text(r.subject,
            textAlign: TextAlign.center, style: context.t.titleMedium),
        Text(
            r.mode == 'pomodoro'
                ? '${modeLabel(r.mode)} · ${fa(r.roundsCompleted)} دور کامل'
                : modeLabel(r.mode),
            textAlign: TextAlign.center,
            style: context.t.bodySmall),
        const SizedBox(height: 18),
        Sheet(
            color: context.c.surfaceContainerHighest,
            child: SizedBox(
                height: 300,
                child: PersonalStudyScene(
                    avatar: state.avatar,
                    catalog: catalog,
                    pose: poseName(state.visibleTotalSeconds, onBreak: true),
                    reduceMotion: state.reduceMotion))),
        const SizedBox(height: 16),
        Text(
            state.milestone > 0
                ? 'دستاورد ${fa(state.milestone)} ساعت'
                : 'یک قدم جلوتر',
            textAlign: TextAlign.center,
            style: context.t.titleMedium),
        if (r.pending || r.syncError.isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
              r.pending
                  ? 'ثبت محلی · در انتظار همگام‌سازی'
                  : 'ثبت محلی · تداخل زمانی',
              textAlign: TextAlign.center,
              style: context.t.bodySmall)
        ],
        if (r.goal.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(r.goal, textAlign: TextAlign.center)
        ],
        if (r.lapSeconds.isNotEmpty) ...[
          const SizedBox(height: 14),
          LapSummary(r.lapSeconds)
        ],
      ])),
      Padding(
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 15),
          child: Primary('بازگشت به خانه',
              icon: Icons.check_rounded, onPressed: done)),
    ]);
  }
}

class LapSummary extends StatelessWidget {
  final List<int> seconds;
  const LapSummary(this.seconds, {super.key});
  @override
  Widget build(BuildContext context) =>
      Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('پارت‌ها', style: context.t.titleMedium),
        const SizedBox(height: 8),
        for (int i = 0; i < seconds.length; i++) ...[
          Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Row(children: [
                Expanded(
                    child:
                        Text('پارت ${fa(i + 1)}', style: context.t.bodyMedium)),
                Text(timeOf(seconds[i], secondsAlways: true),
                    textDirection: TextDirection.ltr,
                    style: context.t.titleSmall),
              ])),
          const Divider(),
        ],
      ]);
}

class StatsPage extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback milestones;
  const StatsPage(
      {super.key,
      required this.state,
      required this.catalog,
      required this.milestones});
  @override
  State<StatsPage> createState() => _StatsPageState();
}

class _StatsPageState extends State<StatsPage> {
  int days = 7;
  StudyController get state => widget.state;
  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: state.seconds, builder: (context, _) => _summary(context));

  Widget _summary(BuildContext context) {
    final now = state.today;
    final total = state.periodSeconds(days);
    final target = state.goalMinutes * 60 * days;
    final progress = (total / target).clamp(0, 1).toDouble();
    final bySubject = state.subjectTotals(days).entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final period = state.periodRecords(days);
    final weekDone =
        List.generate(7, (i) => DateTime(now.year, now.month, now.day - i))
            .where((d) => state.secondsOn(d) >= state.goalMinutes * 60)
            .length;
    return PaddedList(children: [
      Wrap(spacing: 8, runSpacing: 6, children: [
        for (final n in [7, 30, 60])
          ChoiceChip(
              label: Text('${fa(n)} روز'),
              selected: days == n,
              onSelected: (_) => setState(() => days = n))
      ]),
      const SizedBox(height: 16),
      Sheet(
        color: navy,
        radius: 24,
        padding: const EdgeInsets.all(16),
        child:
            Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
            Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  Text('مجموع مطالعه',
                      style: context.t.bodySmall
                          ?.copyWith(color: const Color(0xffe6e9fa))),
                  Text(timeOf(total, secondsAlways: true),
                      textDirection: TextDirection.ltr,
                      style: context.t.titleLarge
                          ?.copyWith(color: Colors.white, fontSize: 26)),
                  Text('هدف دوره: ${durationOf(target)}',
                      style: context.t.bodySmall
                          ?.copyWith(color: const Color(0xffe6e9fa))),
                ])),
            const SizedBox(width: 8),
            SizedBox(
                width: 52,
                height: 52,
                child: Stack(alignment: Alignment.center, children: [
                  SizedBox.expand(
                      child: CircularProgressIndicator(
                          value: progress,
                          color: sage,
                          backgroundColor: const Color(0xff68748d),
                          strokeWidth: 5,
                          strokeCap: StrokeCap.round)),
                  Text('${fa((progress * 100).round())}٪',
                      style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                          fontSize: 12))
                ]))
          ]),
          const SizedBox(height: 20),
          Text('روند مطالعه',
              style: context.t.titleSmall?.copyWith(color: Colors.white)),
          const SizedBox(height: 9),
          LayoutBuilder(builder: (ctx, constraints) {
            final cols = days == 7 ? 7 : 10;
            final cell = (constraints.maxWidth - (cols - 1) * 5) / cols;
            return Wrap(spacing: 5, runSpacing: 5, children: [
              for (int i = 0; i < days; i++)
                Builder(builder: (ctx) {
                  final day =
                      DateTime(now.year, now.month, now.day - days + 1 + i);
                  final seconds = state.secondsOn(day);
                  final ratio = seconds / (state.goalMinutes * 60);
                  final color = seconds == 0
                      ? const Color(0xff505c75)
                      : ratio < .34
                          ? const Color(0xff798a80)
                          : ratio < .67
                              ? const Color(0xff9fbaa6)
                              : sage;
                  return Semantics(
                      label: '${jalaliLabel(day)}، ${durationOf(seconds)}',
                      child: Container(
                          width: cell,
                          height: cell,
                          decoration: BoxDecoration(
                              color: color,
                              borderRadius: BorderRadius.circular(5),
                              border:
                                  Border.all(color: const Color(0xff68748d)))));
                }),
            ]);
          }),
          const SizedBox(height: 10),
          Wrap(spacing: 12, runSpacing: 5, children: [
            for (final pair in [
              ('بدون ثبت', const Color(0xff505c75)),
              ('کم', const Color(0xff798a80)),
              ('متوسط', const Color(0xff9fbaa6)),
              ('هدف', sage)
            ])
              Row(mainAxisSize: MainAxisSize.min, children: [
                Container(
                    width: 10,
                    height: 10,
                    decoration: BoxDecoration(
                        color: pair.$2,
                        borderRadius: BorderRadius.circular(2))),
                const SizedBox(width: 4),
                Text(pair.$1,
                    style:
                        const TextStyle(color: Color(0xffe6e9fa), fontSize: 10))
              ])
          ]),
        ]),
      ),
      const SizedBox(height: 18),
      Row(children: [
        Expanded(child: Text('ریتم هفتگی', style: context.t.titleMedium)),
        Text('${fa(weekDone)} از ${fa(state.consecutiveGoalDays)} روز هدف',
            style: context.t.bodySmall)
      ]),
      const SizedBox(height: 10),
      LinearProgressIndicator(
          value: (weekDone / state.consecutiveGoalDays).clamp(0, 1).toDouble(),
          borderRadius: BorderRadius.circular(8)),
      const SizedBox(height: 22),
      ListTile(
          contentPadding: EdgeInsets.zero,
          leading: Icon(Icons.workspace_premium_outlined,
              color: context.c.primary, size: 30),
          title: const Text('دستاوردها'),
          subtitle: Text(
              '${fa(milestoneHours.where((h) => state.milestone >= h).length)} از ۴ نشان'),
          trailing: const Icon(Icons.chevron_left_rounded),
          onTap: widget.milestones),
      const Divider(),
      const SizedBox(height: 16),
      Text('زمان درس‌ها', style: context.t.titleMedium),
      const SizedBox(height: 10),
      if (bySubject.isEmpty)
        Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Row(children: [
              Icon(Icons.insights_outlined,
                  size: 23, color: context.c.onSurfaceVariant),
              const SizedBox(width: 8),
              Expanded(
                  child: Text('هنوز مطالعه‌ای ثبت نشده',
                      style: context.t.bodySmall))
            ]))
      else
        for (final entry in bySubject) ...[
          Row(children: [
            Expanded(child: Text(entry.key, style: context.t.bodyMedium)),
            Text(timeOf(entry.value, secondsAlways: true),
                textDirection: TextDirection.ltr, style: context.t.bodySmall)
          ]),
          const SizedBox(height: 7),
          LinearProgressIndicator(
              value: (entry.value / math.max(1, total)).clamp(0, 1).toDouble(),
              color: subjectColors[
                  (state.subjects.indexWhere((s) => s.name == entry.key) +
                          subjectColors.length) %
                      subjectColors.length],
              borderRadius: BorderRadius.circular(4)),
          const SizedBox(height: 13),
        ],
      const SizedBox(height: 18),
      Row(children: [
        Expanded(child: Text('سوابق جلسات', style: context.t.titleMedium)),
        TextButton.icon(
            onPressed:
                period.isEmpty ? null : () => copyRecords(context, period),
            icon: const Icon(Icons.copy_rounded, size: 18),
            label: const Text('CSV'))
      ]),
      if (period.isEmpty)
        Text('سابقه‌ای در این بازه ثبت نشده.', style: context.t.bodySmall),
      for (final record in period) ...[
        ListTile(
            contentPadding: EdgeInsets.zero,
            leading: Icon(Icons.timer_outlined, color: context.c.primary),
            title: Text(record.subject),
            subtitle: Text(
                '${jalaliLabel(DateTime.fromMillisecondsSinceEpoch(record.endedAt))}${record.pending ? ' · در انتظار ارسال' : record.syncError.isNotEmpty ? ' · فقط محلی (تداخل)' : ''}'),
            trailing: Text(timeOf(record.elapsedSeconds, secondsAlways: true),
                textDirection: TextDirection.ltr, style: context.t.bodySmall),
            onTap: () => showDialog<void>(
                context: context,
                builder: (ctx) => AlertDialog(
                        title: Text(record.subject),
                        scrollable: true,
                        content: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                  timeOf(record.elapsedSeconds,
                                      secondsAlways: true),
                                  textDirection: TextDirection.ltr),
                              Text(jalaliLabel(
                                  DateTime.fromMillisecondsSinceEpoch(
                                      record.endedAt),
                                  year: true)),
                              if (record.goal.isNotEmpty) Text(record.goal),
                              if (record.lapSeconds.isNotEmpty) ...[
                                const SizedBox(height: 10),
                                LapSummary(record.lapSeconds)
                              ],
                              if (record.syncError.isNotEmpty)
                                const Text(
                                    'این جلسه به دلیل تداخل سرور فقط روی دستگاه ثبت شده.'),
                            ]),
                        actions: [
                          TextButton(
                              onPressed: () => Navigator.pop(ctx),
                              child: const Text('بستن'))
                        ]))),
        const Divider(),
      ],
    ]);
  }
}

Future<void> copyRecords(
    BuildContext context, List<StudyRecord> records) async {
  String esc(String s) {
    final safe = RegExp(r'^[=+\-@]').hasMatch(s) ? "'" + s : s;
    return '"${safe.replaceAll('"', '""')}"';
  }

  final csv = [
    'subject,startedAt,endedAt,elapsedSeconds',
    for (final r in records)
      [
        esc(r.subject),
        DateTime.fromMillisecondsSinceEpoch(r.startedAt, isUtc: true)
            .toIso8601String(),
        DateTime.fromMillisecondsSinceEpoch(r.endedAt, isUtc: true)
            .toIso8601String(),
        r.elapsedSeconds
      ].join(',')
  ].join('\n');
  await Clipboard.setData(ClipboardData(text: csv));
  if (context.mounted) notice(context, 'خروجی CSV در کلیپ‌بورد کپی شد.');
}

class MilestonesScreen extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  const MilestonesScreen(
      {super.key, required this.state, required this.catalog});
  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: Listenable.merge([state, state.seconds]),
      builder: (context, _) => _summary(context));

  Widget _summary(BuildContext context) {
    final reached = state.milestone;
    final next = milestoneHours.where((h) => h > reached).firstOrNull;
    return Scaffold(
        body: SafeArea(
            child: Column(children: [
      ScreenHeader('دستاوردها', back: () => Navigator.pop(context)),
      Expanded(
          child: PaddedList(children: [
        Text(
            state.hasAccount ? 'مجموع مطالعه حساب آنلاین' : 'مجموع مطالعه خالص',
            style: context.t.bodySmall),
        Text(timeOf(state.activeVisualSeconds, secondsAlways: true),
            textDirection: TextDirection.ltr,
            style: context.t.titleLarge?.copyWith(fontSize: 28)),
        if (next != null) ...[
          const SizedBox(height: 8),
          LinearProgressIndicator(
              value: (state.activeVisualSeconds / (next * 3600))
                  .clamp(0, 1)
                  .toDouble(),
              borderRadius: BorderRadius.circular(6)),
          const SizedBox(height: 6),
          Text('هدف بعدی: ${fa(next)} ساعت', style: context.t.bodySmall)
        ],
        const SizedBox(height: 18),
        Sheet(
            color: context.c.surfaceContainerHighest,
            child: Column(children: [
              SizedBox(
                  height: 220,
                  child: AvatarVisual(
                      avatar: state.avatar,
                      catalog: catalog,
                      pose:
                          poseName(state.activeVisualSeconds, onBreak: true))),
              Text(
                  reached == 0
                      ? 'شروع مسیر'
                      : '${fa(reached)} ساعت · ${milestoneDescription(reached)}',
                  style: context.t.titleMedium),
            ])),
        const SizedBox(height: 18),
        LayoutBuilder(builder: (ctx, constraints) {
          final cols = ctx.scaled ? 2 : 4;
          final width = (constraints.maxWidth - (cols - 1) * 8) / cols;
          return Wrap(spacing: 8, runSpacing: 10, children: [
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
                                  : ctx.c.outlineVariant),
                          radius: 13,
                          child: Column(children: [
                            SizedBox(
                                height: 65,
                                child: AvatarVisual(
                                    avatar: state.avatar,
                                    catalog: catalog,
                                    pose: 'm$hour')),
                            Icon(
                                reached >= hour
                                    ? Icons.check_circle_rounded
                                    : Icons.lock_outline_rounded,
                                size: 18,
                                color: reached >= hour
                                    ? ctx.c.secondary
                                    : ctx.c.onSurfaceVariant),
                            Text('${fa(hour)} ساعت',
                                style: ctx.t.bodySmall,
                                textAlign: TextAlign.center),
                          ]))))
          ]);
        }),
        const SizedBox(height: 14),
        Text(
            'دستاوردها با مجموع زمان خالص در چند جلسه به‌دست می‌آیند؛ استراحت بخشی از مسیر مطالعه است.',
            style: context.t.bodySmall),
      ])),
    ])));
  }
}
