import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'controller.dart';
import 'design.dart';
import 'entry_scene.dart';
import 'models.dart';

Future<void> openStudyAccess(
    BuildContext context, StudyController state, AvatarCatalog catalog,
    {required bool signUp, bool settings = false}) {
  final reduce = state.reduceMotion || MediaQuery.disableAnimationsOf(context);
  return Navigator.push<void>(
      context,
      PageRouteBuilder<void>(
        transitionDuration: Duration(milliseconds: reduce ? 0 : 330),
        reverseTransitionDuration: Duration(milliseconds: reduce ? 0 : 240),
        pageBuilder: (_, __, ___) => StudyAccess(
            state: state, catalog: catalog, signUp: signUp, settings: settings),
        transitionsBuilder: (_, animation, __, child) => FadeTransition(
            opacity: animation.drive(CurveTween(curve: Curves.easeOut)),
            child: child),
      ));
}

class StudyAccess extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final bool signUp, settings;
  const StudyAccess(
      {super.key,
      required this.state,
      required this.catalog,
      required this.signUp,
      required this.settings});
  @override
  State<StudyAccess> createState() => _StudyAccessState();
}

class _StudyAccessState extends State<StudyAccess> {
  StudyController get state => widget.state;
  late bool signUp = widget.signUp;
  late Avatar avatar = state.avatar;
  late final alias =
      TextEditingController(text: state.alias == 'مهمان' ? '' : state.alias);
  final code = TextEditingController();
  bool busy = false, hidden = true;
  String? error;

  @override
  void dispose() {
    alias.dispose();
    code.dispose();
    super.dispose();
  }

  void switchMode() {
    FocusScope.of(context).unfocus();
    setState(() {
      code.clear();
      hidden = true;
      error = null;
      signUp = !signUp;
    });
  }

  Future<void> service() async {
    final result = await askText(context, 'نشانی سرویس', 'نشانی HTTPS',
        initial: state.apiBase, max: 200, keyboardType: TextInputType.url);
    if (!mounted || result == null) return;
    try {
      await state.setApiBase(result);
      if (mounted) setState(() => error = null);
    } on StudyApiException catch (e) {
      if (mounted) setState(() => error = e.message);
    }
  }

  Future<void> submit() async {
    if (busy) return;
    if (!state.hasService) {
      await service();
      return;
    }
    final value = (signUp ? alias : code).text.trim();
    if (signUp &&
        (value.isEmpty || value == 'مهمان' || value.runes.length > 40)) {
      setState(() => error = 'یک نام مستعار معتبر انتخاب کن.');
      return;
    }
    if (!signUp && !RegExp(r'^[A-Za-z0-9_-]{43}$').hasMatch(value)) {
      setState(() => error = 'کد بازیابی ۴۳ کاراکتر است.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      busy = true;
      hidden = true;
      error = null;
    });
    try {
      final recovery = signUp
          ? await state.createAccount(name: value, character: avatar)
          : await state.recoverAccount(value);
      if (!mounted) return;
      code.clear();
      // Login returns the same code. Never display it again unnecessarily.
      if (recovery != null && (signUp || recovery != value)) {
        setState(() => busy = false);
        await showRecoveryCode(context, recovery);
      }
      if (mounted) Navigator.pop(context);
    } on UnsavedStudyAccount catch (e) {
      if (!mounted) return;
      setState(() => busy = false);
      if (signUp) {
        await showRecoveryCode(context, e.recoveryCode);
        if (!mounted) return;
        switchMode();
      }
      setState(() => error = 'ذخیرهٔ حساب روی دستگاه انجام نشد.');
    } on StudyApiException catch (e) {
      if (!mounted) return;
      setState(() => error =
          !signUp && e.status == 401 ? 'کد بازیابی درست نیست.' : e.message);
    } catch (_) {
      if (mounted) setState(() => error = 'ذخیرهٔ حساب روی دستگاه انجام نشد.');
    } finally {
      if (mounted && busy) setState(() => busy = false);
    }
  }

  Widget portrait(int model, double size) {
    final selected = avatar.model == model;
    final radius = BorderRadius.circular(size / 2);
    return Semantics(
        selected: selected,
        button: true,
        label: 'کاراکتر ${fa(model + 1)}',
        child: InkWell(
            key: Key('choose-$model'),
            borderRadius: radius,
            onTap: busy
                ? null
                : () => setState(() => avatar = state.avatar.model == model
                    ? state.avatar
                    : Avatar(model: model, accessory: state.avatar.accessory)),
            child: Container(
                width: size,
                height: size,
                padding: const EdgeInsets.all(2),
                decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(
                        color:
                            selected ? context.c.primary : Colors.transparent,
                        width: 2)),
                child: ClipOval(
                    child: ColoredBox(
                        color: Color(const [
                          0xffe6dcef,
                          0xffffe7ba,
                          0xffd9e7ce,
                          0xffffdfe3,
                          0xfff1decd,
                          0xffd6e7fb
                        ][model]),
                        child: Image.asset('assets/avatars/model$model.webp',
                            fit: BoxFit.cover,
                            alignment: Alignment.topCenter,
                            excludeFromSemantics: true))))));
  }

  Widget form() {
    final api = parseApiBase(state.apiBase);
    final custom = api != null && api.origin != StudyController.serviceOrigin;
    final reduce =
        state.reduceMotion || MediaQuery.disableAnimationsOf(context);
    final heading =
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(signUp ? 'ساخت حساب' : 'خوش برگشتی',
          style: context.t.headlineLarge, textAlign: TextAlign.center),
      const SizedBox(height: 17),
      if (signUp) ...[
        LayoutBuilder(builder: (_, box) {
          final size = (box.maxWidth / 6).clamp(48.0, 62.0);
          return Wrap(alignment: WrapAlignment.spaceEvenly, children: [
            for (int i = 0; i < 6; i++) portrait(i, size),
          ]);
        }),
        const SizedBox(height: 20),
      ],
    ]);
    return SafeArea(
        top: false,
        minimum: MediaQuery.sizeOf(context).width < 340
            ? const EdgeInsets.fromLTRB(16, 0, 16, 12)
            : const EdgeInsets.fromLTRB(22, 0, 22, 12),
        child: Center(
            heightFactor: 1,
            child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (reduce)
                        heading
                      else
                        AnimatedSize(
                            duration: const Duration(milliseconds: 240),
                            alignment: Alignment.topCenter,
                            child: heading),
                      TextField(
                          key: ValueKey(signUp ? 'nickname' : 'access-code'),
                          controller: signUp ? alias : code,
                          readOnly: busy,
                          maxLength: signUp ? 40 : null,
                          textDirection:
                              signUp ? TextDirection.rtl : TextDirection.ltr,
                          textAlign: signUp ? TextAlign.start : TextAlign.left,
                          keyboardType: signUp
                              ? TextInputType.name
                              : TextInputType.visiblePassword,
                          textInputAction: TextInputAction.done,
                          autocorrect: false,
                          enableSuggestions: false,
                          enableIMEPersonalizedLearning: signUp,
                          obscureText: !signUp && hidden,
                          onChanged: (_) {
                            if (error != null) setState(() => error = null);
                          },
                          onSubmitted: (_) => submit(),
                          decoration: InputDecoration(
                            prefixIcon: StudyIcon(
                                signUp
                                    ? Icons.person_rounded
                                    : Icons.vpn_key_rounded,
                                size: 22),
                            labelText: signUp ? 'نام مستعار' : 'کد بازیابی',
                            counterText: '',
                            errorText: error,
                            errorMaxLines: 4,
                            suffixIcon: signUp
                                ? null
                                : IconButton(
                                    tooltip:
                                        hidden ? 'نمایش کد' : 'پنهان کردن کد',
                                    icon: Icon(hidden
                                        ? Icons.visibility_outlined
                                        : Icons.visibility_off_outlined),
                                    onPressed: busy
                                        ? null
                                        : () =>
                                            setState(() => hidden = !hidden)),
                          )),
                      const SizedBox(height: 12),
                      Text(
                          signUp
                              ? 'نام، کاراکتر و مطالعه‌های جدیدت همگام می‌شن.'
                              : 'با ورود، حساب از دستگاه قبلی خارج می‌شه.',
                          textAlign: TextAlign.center,
                          style: context.t.bodySmall),
                      if (custom)
                        Text(state.apiBase,
                            textDirection: TextDirection.ltr,
                            textAlign: TextAlign.center,
                            style: context.t.bodySmall),
                      const SizedBox(height: 20),
                      FilledButton(
                          key: const Key('access-submit'),
                          onPressed: busy ? null : submit,
                          child: busy
                              ? const SizedBox.square(
                                  dimension: 21,
                                  child:
                                      CircularProgressIndicator(strokeWidth: 2))
                              : Text(!state.hasService
                                  ? 'تنظیم نشانی سرویس'
                                  : signUp
                                      ? 'ثبت‌نام'
                                      : 'ورود')),
                      if (!state.hasAccount) ...[
                        const SizedBox(height: 8),
                        TextButton(
                            key: const Key('switch-access'),
                            onPressed: busy ? null : switchMode,
                            child: Text.rich(TextSpan(children: [
                              TextSpan(
                                  text:
                                      signUp ? 'حساب داری؟  ' : 'حساب نداری؟  ',
                                  style: context.t.bodyMedium),
                              TextSpan(
                                  text: signUp ? 'ورود' : 'ثبت‌نام',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700)),
                            ]))),
                      ],
                    ]))));
  }

  Widget illustration({required bool wide}) =>
      Stack(fit: StackFit.expand, children: [
        LayoutBuilder(
            builder: (ctx, box) => box.maxHeight < 228
                ? const ColoredBox(color: entryNight)
                : EntryScene(
                    catalog: widget.catalog,
                    avatar: signUp
                        ? avatar
                        : state.profileSet
                            ? state.avatar
                            : const Avatar(model: 1),
                    resting: !signUp,
                    reduceMotion: state.reduceMotion)),
        SafeArea(
            bottom: false,
            minimum: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Align(
                alignment: Alignment.topCenter,
                child: Row(children: [
                  IconButton.filledTonal(
                      tooltip: 'بازگشت',
                      onPressed: busy ? null : () => Navigator.pop(context),
                      style: IconButton.styleFrom(
                          backgroundColor: entryNight.withValues(alpha: .64),
                          foregroundColor: Colors.white),
                      icon: const Icon(Icons.arrow_back_rounded)),
                  const Expanded(
                      child: Center(
                          heightFactor: 1,
                          child: FittedBox(
                              fit: BoxFit.scaleDown, child: StudyWordmark()))),
                  if ((widget.settings || !state.hasService) &&
                      !state.hasAccount)
                    IconButton.filledTonal(
                        tooltip: 'نشانی سرویس',
                        onPressed: busy ? null : service,
                        style: IconButton.styleFrom(
                            backgroundColor: entryNight.withValues(alpha: .64),
                            foregroundColor: Colors.white),
                        icon: const StudyIcon(Icons.tune_rounded))
                  else
                    const SizedBox(width: 48),
                ]))),
        if (!wide)
          Positioned(
              left: 0,
              right: 0,
              bottom: -1,
              child: Container(
                  height: 29,
                  decoration: BoxDecoration(
                      color: context.c.surface,
                      borderRadius: const BorderRadius.vertical(
                          top: Radius.circular(30))))),
      ]);

  @override
  Widget build(BuildContext context) => PopScope(
      canPop: !busy,
      child: AnnotatedRegion<SystemUiOverlayStyle>(
          value: SystemUiOverlayStyle.light,
          child: Scaffold(body: LayoutBuilder(builder: (_, box) {
            final screen = MediaQuery.sizeOf(context);
            final wide = screen.width >= 700 && screen.width > screen.height;
            final fields = SingleChildScrollView(
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                child: form());
            if (wide) {
              return Row(children: [
                Expanded(child: illustration(wide: true)),
                Expanded(child: SafeArea(bottom: false, child: fields))
              ]);
            }
            final header = (MediaQuery.paddingOf(context).top + 96)
                .clamp(0, box.maxHeight * .5);
            return Column(children: [
              Expanded(child: illustration(wide: false)),
              ConstrainedBox(
                  constraints:
                      BoxConstraints(maxHeight: box.maxHeight - header),
                  child: fields),
            ]);
          }))));
}

Future<void> showRecoveryCode(BuildContext context, String code) async {
  await showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => PopScope(
        canPop: false,
        child: AlertDialog(
            scrollable: true,
            title: const Text('کد بازیابی حساب'),
            content: Column(mainAxisSize: MainAxisSize.min, children: [
              const Text('برای ورود بعدی، این کد رو جای امن نگه دار.'),
              const SizedBox(height: 16),
              SelectableText(code,
                  textDirection: TextDirection.ltr, style: ctx.t.titleMedium),
            ]),
            actions: [
              TextButton.icon(
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: code));
                    if (ctx.mounted) notice(ctx, 'کد بازیابی کپی شد.');
                  },
                  icon: const StudyIcon(Icons.copy_rounded),
                  label: const Text('کپی')),
              FilledButton(
                  onPressed: () => Navigator.pop(ctx),
                  child: const Text('ذخیره کردم')),
            ])),
  );
}
