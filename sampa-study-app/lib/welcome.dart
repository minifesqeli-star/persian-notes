import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'access.dart';
import 'controller.dart';
import 'design.dart';
import 'entry_scene.dart';
import 'models.dart';

const _stories = [
  ('وقت تمرکزه', 'با تایمر یا پومودورو، زمان هر درس رو ثبت کن.'),
  ('دور یک میز', 'با دوستات توی گروه خصوصی درس بخون.'),
  ('از اولین ساعت تا نشان طلا', 'با ۱، ۳، ۷ و ۱۲ ساعت مطالعه، نشان بگیر.'),
];

class StudyWelcome extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final bool replay;
  const StudyWelcome(
      {super.key,
      required this.state,
      required this.catalog,
      this.replay = false});

  @override
  State<StudyWelcome> createState() => _StudyWelcomeState();
}

class _StudyWelcomeState extends State<StudyWelcome>
    with SingleTickerProviderStateMixin {
  static const _start = 300;
  final pages = PageController(initialPage: _start);
  late final AnimationController time =
      AnimationController(vsync: this, duration: const Duration(seconds: 8))
        ..addStatusListener((status) {
          if (status == AnimationStatus.completed && pages.hasClients)
            go(page + 1);
        });
  int page = _start;
  int get current => page % _stories.length;
  bool reduce = false;
  bool playing = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    reduce = widget.state.reduceMotion ||
        MediaQuery.disableAnimationsOf(context) ||
        MediaQuery.accessibleNavigationOf(context);
    playing = !reduce && (ModalRoute.isCurrentOf(context) ?? true);
    if (!playing) {
      time.stop();
    } else if (!time.isAnimating) {
      time.forward(from: 0);
    }
  }

  void go(int target) {
    if (target == page || target < 0) return;
    if (reduce) {
      pages.jumpToPage(target);
    } else {
      pages.animateToPage(target,
          duration: const Duration(milliseconds: 560),
          curve: Curves.easeInOutCubic);
    }
  }

  @override
  void dispose() {
    time.dispose();
    pages.dispose();
    super.dispose();
  }

  Widget scenes() => NotificationListener<ScrollNotification>(
      onNotification: (event) {
        if (event is ScrollStartNotification) time.stop();
        if (event is ScrollEndNotification && playing) time.forward(from: 0);
        return false;
      },
      child: PageView.builder(
        key: const Key('welcome-pages'),
        controller: pages,
        onPageChanged: (value) => setState(() => page = value),
        itemBuilder: (_, index) {
          final scene = index % _stories.length;
          return EntryScene(
              catalog: widget.catalog,
              motion: time,
              reduceMotion: reduce,
              group: scene == 1,
              award: scene == 2,
              fade: true,
              avatar: Avatar(model: scene == 2 ? 3 : 0));
        },
      ));

  Widget indicators() =>
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        for (int i = 0; i < _stories.length; i++)
          Semantics(
              button: true,
              selected: current == i,
              label: 'پیش‌نمایش ${fa(i + 1)}، ${_stories[i].$1}',
              child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => go(page + i - current),
                  child: SizedBox(
                      width: 48,
                      height: 48,
                      child: Center(
                          child: ClipRRect(
                              borderRadius: BorderRadius.circular(4),
                              child: SizedBox(
                                  width: 39,
                                  height: 4,
                                  child: i != current
                                      ? const ColoredBox(
                                          color: Color(0x4dffffff))
                                      : AnimatedBuilder(
                                          animation: time,
                                          builder: (_, __) =>
                                              LinearProgressIndicator(
                                                  value: reduce
                                                      ? 1
                                                      : .12 + .88 * time.value,
                                                  color: entryGold,
                                                  backgroundColor:
                                                      Colors.white30)))))))),
      ]);

  Widget controls(BuildContext context) {
    final story = _stories[current];
    final primary = FilledButton.styleFrom(
        backgroundColor: entryGold,
        foregroundColor: entryNight,
        minimumSize: const Size(0, 54));
    return SafeArea(
        top: false,
        minimum: const EdgeInsets.fromLTRB(24, 0, 24, 12),
        child: Center(
            heightFactor: 1,
            child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 415),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  AnimatedSwitcher(
                      duration: Duration(milliseconds: reduce ? 0 : 240),
                      child: Column(key: ValueKey(current), children: [
                        Text(story.$1,
                            textAlign: TextAlign.center,
                            style: context.t.headlineLarge
                                ?.copyWith(color: Colors.white, fontSize: 27)),
                        const SizedBox(height: 4),
                        Text(story.$2,
                            textAlign: TextAlign.center,
                            style: context.t.bodyMedium
                                ?.copyWith(color: const Color(0xffe6deef))),
                      ])),
                  indicators(),
                  const SizedBox(height: 6),
                  if (widget.replay)
                    SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                            style: primary,
                            onPressed: () => Navigator.pop(context),
                            child: const Text('بازگشت به برنامه')))
                  else ...[
                    Row(children: [
                      Expanded(
                          flex: 3,
                          child: FilledButton(
                              key: const Key('intro-signup'),
                              style: primary,
                              onPressed: () => openStudyAccess(
                                  context, widget.state, widget.catalog,
                                  signUp: true),
                              child: const Text('ثبت‌نام'))),
                      const SizedBox(width: 12),
                      Expanded(
                          flex: 2,
                          child: OutlinedButton(
                              key: const Key('intro-login'),
                              style: OutlinedButton.styleFrom(
                                  foregroundColor: Colors.white,
                                  side: const BorderSide(color: Colors.white54),
                                  minimumSize: const Size(0, 54)),
                              onPressed: () => openStudyAccess(
                                  context, widget.state, widget.catalog,
                                  signUp: false),
                              child: const Text('ورود'))),
                    ]),
                    const SizedBox(height: 6),
                    TextButton(
                        key: const Key('intro-guest'),
                        style: TextButton.styleFrom(
                            foregroundColor: const Color(0xffe6deef)),
                        onPressed: widget.state.completeWelcome,
                        child: const Text('ادامه به‌عنوان مهمان')),
                  ],
                ]))));
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
          backgroundColor: entryNight,
          body: LayoutBuilder(builder: (ctx, box) {
            final wide = box.maxWidth >= 700 && box.maxWidth > box.maxHeight;
            final art = Stack(fit: StackFit.expand, children: [
              scenes(),
              const IgnorePointer(
                  child: SafeArea(
                      bottom: false,
                      minimum: EdgeInsets.only(top: 18),
                      child: Align(
                          alignment: Alignment.topCenter,
                          child: StudyWordmark()))),
            ]);
            final footer = SingleChildScrollView(child: controls(ctx));
            if (wide) {
              return Row(children: [
                Expanded(child: art),
                Expanded(child: SafeArea(bottom: false, child: footer))
              ]);
            }
            return Column(children: [
              Expanded(child: art),
              ConstrainedBox(
                  constraints: BoxConstraints(maxHeight: box.maxHeight * .74),
                  child: footer),
            ]);
          })));
}
