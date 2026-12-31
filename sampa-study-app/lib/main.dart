import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart'
    show
        GlobalMaterialLocalizations,
        GlobalWidgetsLocalizations,
        GlobalCupertinoLocalizations;
import 'package:shared_preferences/shared_preferences.dart';
import 'controller.dart';
import 'design.dart';
import 'profile.dart';
import 'room.dart';
import 'settings.dart';
import 'study_pages.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final state = StudyController(AndroidStudyStore(prefs));
  await state.init();
  final catalog = await AvatarCatalog.load();
  runApp(StudyApp(state: state, catalog: catalog));
}

class StudyApp extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  const StudyApp({super.key, required this.state, required this.catalog});
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
      animation: state,
      builder: (context, _) => MaterialApp(
            title: 'SamPa Study',
            debugShowCheckedModeBanner: false,
            theme: studyTheme(Brightness.light),
            darkTheme: studyTheme(Brightness.dark),
            themeMode: switch (state.theme) {
              'light' => ThemeMode.light,
              'dark' => ThemeMode.dark,
              _ => ThemeMode.system
            },
            locale: const Locale('fa'),
            supportedLocales: const [Locale('fa'), Locale('en')],
            localizationsDelegates: const [
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate
            ],
            home: StudyShell(state: state, catalog: catalog),
          ));
}

class StudyShell extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  const StudyShell({super.key, required this.state, required this.catalog});
  @override
  State<StudyShell> createState() => _StudyShellState();
}

class _StudyShellState extends State<StudyShell> {
  int page = 0, setupVersion = 0;
  String? selectedSubject;
  String groupId = '';
  StudyController get state => widget.state;
  AvatarCatalog get catalog => widget.catalog;
  @override
  void initState() {
    super.initState();
    if (state.session != null || state.lastCompleted != null) page = 2;
  }

  void go(int value) {
    if (page == value) return;
    setState(() => page = value);
  }

  void start({String? subject, String group = ''}) => setState(() {
        if (state.session == null) {
          selectedSubject = subject;
          groupId = group;
          setupVersion++;
        }
        state.dismissCompletion();
        page = 2;
      });
  void finish() {
    state.dismissCompletion();
    setState(() {
      groupId = '';
      selectedSubject = null;
      page = 0;
      setupVersion++;
    });
  }

  Future<void> quickStart(String id) async {
    if (state.session != null) {
      go(2);
      return;
    }
    final selected = state.subjects.where((s) => s.id == id).firstOrNull ??
        state.subjects.first;
    final started = await state.startSession(
        subject: selected.name, targetSeconds: 25 * 60);
    if (!mounted) return;
    if (started) {
      setState(() {
        selectedSubject = id;
        groupId = '';
        page = 2;
      });
    } else
      notice(context, 'جلسه دیگری فعال است.');
  }

  Future<void> profile() async {
    await Navigator.push<bool>(
        context,
        MaterialPageRoute(
            builder: (_) => AvatarEditor(state: state, catalog: catalog)));
  }

  Future<void> account() async {
    await Navigator.push<void>(
        context,
        MaterialPageRoute(
            builder: (_) => AccountScreen(state: state, catalog: catalog)));
  }

  Future<void> milestones() async {
    await Navigator.push<void>(
        context,
        MaterialPageRoute(
            builder: (_) => MilestonesScreen(state: state, catalog: catalog)));
  }

  void theme() {
    state.setTheme(
        Theme.of(context).brightness == Brightness.dark ? 'light' : 'dark');
  }

  @override
  Widget build(BuildContext context) {
    final full =
        page == 2 && (state.session != null || state.lastCompleted != null);
    if (full)
      return Scaffold(
          body: SafeArea(
              child: state.session != null
                  ? FocusActive(
                      state: state, catalog: catalog, back: () => go(0))
                  : FocusComplete(
                      state: state, catalog: catalog, done: finish)));
    final body = switch (page) {
      0 => HomePage(
          state: state,
          catalog: catalog,
          start: () => start(),
          profile: profile,
          quickStart: quickStart,
          configureSubject: (id) => start(subject: id)),
      1 => GroupsPage(
          state: state,
          catalog: catalog,
          onlineAccount: account,
          studyInGroup: (id) => start(group: id)),
      2 => FocusSetup(
          key: ValueKey(setupVersion),
          state: state,
          initialSubject: selectedSubject,
          groupId: groupId,
          cancel: finish),
      3 => StatsPage(state: state, catalog: catalog, milestones: milestones),
      _ => SettingsPage(
          state: state,
          catalog: catalog,
          profile: profile,
          account: account,
          milestones: milestones),
    };
    return Scaffold(
        body: SafeArea(
            child: Column(children: [
          ScreenHeader(['', 'گروه‌ها', 'تمرکز', 'آمار', 'بیشتر'][page],
              brand: page == 0, profile: profile, theme: theme),
          if (state.storageFailed)
            Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 18, vertical: 5),
                child: Text('ذخیره‌سازی روی دستگاه خطا داشت.',
                    style:
                        context.t.bodySmall?.copyWith(color: context.c.error))),
          if (state.session != null && page != 2)
            Material(
                color: context.c.primaryContainer,
                child: InkWell(
                    onTap: () => go(2),
                    child: Padding(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 18, vertical: 11),
                        child: Row(children: [
                          Icon(Icons.timer_rounded, color: context.c.primary),
                          const SizedBox(width: 9),
                          Expanded(
                              child: Text(
                                  'جلسه ${state.session!.running ? 'فعال' : 'در مکث'} · ${state.session!.subject}',
                                  style: context.t.titleSmall)),
                          const Icon(Icons.chevron_left_rounded),
                        ])))),
          Expanded(child: body),
        ])),
        bottomNavigationBar: StudyNav(index: page, onTap: go));
  }
}
