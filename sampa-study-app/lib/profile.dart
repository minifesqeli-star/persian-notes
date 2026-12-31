import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'controller.dart';
import 'design.dart';
import 'models.dart';

class AvatarEditor extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final bool forAccount;
  const AvatarEditor({
    super.key,
    required this.state,
    required this.catalog,
    this.forAccount = false,
  });
  @override
  State<AvatarEditor> createState() => _AvatarEditorState();
}

class _AvatarEditorState extends State<AvatarEditor> {
  late Avatar avatar;
  late TextEditingController alias;
  final form = GlobalKey<FormState>();
  int step = 0, tab = 0;
  bool flipped = false, saving = false;
  StudyController get state => widget.state;
  AvatarCatalog get catalog => widget.catalog;
  @override
  void initState() {
    super.initState();
    avatar = state.avatar;
    alias = TextEditingController(
      text: state.alias == 'مهمان' ? '' : state.alias,
    );
  }

  @override
  void dispose() {
    alias.dispose();
    super.dispose();
  }

  void model(int i) =>
      setState(() => avatar = Avatar(model: i, accessory: avatar.accessory));
  Future<void> save() async {
    if (!(form.currentState?.validate() ?? true)) return;
    if (widget.forAccount && alias.text.trim().isEmpty) {
      notice(context, 'نام مستعار وارد کنید.');
      return;
    }
    setState(() => saving = true);
    try {
      await state.saveProfile(alias.text.trim(), avatar);
      if (mounted) Navigator.pop(context, true);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Widget colorPicker(
    List<Color> values,
    List<String> names,
    int value,
    ValueChanged<int> update,
  ) {
    return Wrap(
      spacing: 8,
      runSpacing: 10,
      children: [
        for (int i = 0; i < values.length; i++)
          Semantics(
            selected: value == i,
            label: names[i],
            button: true,
            child: Tooltip(
              message: names[i],
              child: InkWell(
                onTap: () => update(i),
                customBorder: const CircleBorder(),
                child: SizedBox(
                  width: 48,
                  height: 48,
                  child: Center(
                    child: Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                        color: values[i],
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: value == i
                              ? context.c.primary
                              : context.c.outlineVariant,
                          width: value == i ? 3 : 1,
                        ),
                      ),
                      child: value == i
                          ? StudyIcon(
                              Icons.check_rounded,
                              color:
                                  ThemeData.estimateBrightnessForColor(
                                        values[i],
                                      ) ==
                                      Brightness.dark
                                  ? Colors.white
                                  : ink,
                            )
                          : null,
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget models() {
    return LayoutBuilder(
      builder: (ctx, constraints) {
        final columns = ctx.scaled ? 2 : 3;
        final width = (constraints.maxWidth - (columns - 1) * 10) / columns;
        return Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            for (int i = 0; i < 6; i++)
              SizedBox(
                width: width,
                child: Semantics(
                  selected: avatar.model == i,
                  button: true,
                  label: 'مدل ${fa(i + 1)}',
                  child: Material(
                    color: avatar.model == i
                        ? ctx.c.primaryContainer
                        : ctx.c.surfaceContainerLow,
                    borderRadius: BorderRadius.circular(13),
                    child: InkWell(
                      onTap: () => model(i),
                      borderRadius: BorderRadius.circular(13),
                      child: Container(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(13),
                          border: Border.all(
                            color: avatar.model == i
                                ? ctx.c.primary
                                : ctx.c.outlineVariant,
                            width: avatar.model == i ? 1.7 : 1,
                          ),
                        ),
                        padding: const EdgeInsets.all(8),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            SizedBox(
                              height: 104,
                              child: Stack(
                                children: [
                                  Positioned.fill(
                                    child: AvatarVisual(
                                      avatar: Avatar(model: i),
                                      catalog: catalog,
                                    ),
                                  ),
                                  if (avatar.model == i)
                                    Align(
                                      alignment: AlignmentDirectional.topEnd,
                                      child: Container(
                                        width: 24,
                                        height: 24,
                                        decoration: BoxDecoration(
                                          color: ctx.c.primary,
                                          shape: BoxShape.circle,
                                        ),
                                        child: StudyIcon(
                                          Icons.check_rounded,
                                          size: 17,
                                          color: ctx.c.onPrimary,
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'مدل ${fa(i + 1)}',
                              textAlign: TextAlign.center,
                              style: ctx.t.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }

  Widget optionPage() {
    if (tab == 0) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('رنگ پوست', style: context.t.titleMedium),
          const SizedBox(height: 10),
          if (catalog.supports(avatar.model, 'skin'))
            colorPicker(
              colorsSkin,
              skinNames,
              avatar.skin,
              (v) => setState(() => avatar = avatar.copyWith(skin: v)),
            )
          else
            const Text(
              'رنگ پوست این مدل ثابت است. مدل‌های دیگر را انتخاب کنید.',
            ),
        ],
      );
    }
    if (tab == 1) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('رنگ مو یا پوشش سر', style: context.t.titleMedium),
          const SizedBox(height: 10),
          if (catalog.supports(avatar.model, 'hair'))
            colorPicker(
              colorsHair,
              hairNames,
              avatar.hair,
              (v) => setState(() => avatar = avatar.copyWith(hair: v)),
            )
          else
            const Text('رنگ مو یا پوشش این مدل ثابت است.'),
        ],
      );
    }
    if (tab == 2) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('مدل بدن و ظاهر', style: context.t.titleMedium),
          const SizedBox(height: 10),
          models(),
        ],
      );
    }
    if (tab == 3) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('رنگ لباس', style: context.t.titleMedium),
          const SizedBox(height: 10),
          if (catalog.supports(avatar.model, 'outfit'))
            colorPicker(
              colorsOutfit,
              outfitNames,
              avatar.outfit,
              (v) => setState(() => avatar = avatar.copyWith(outfit: v)),
            )
          else
            const Text('رنگ لباس این مدل ثابت است.'),
        ],
      );
    }
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (int i = 0; i < accessoryNames.length; i++)
          solarChoiceChip(
            label: Text(accessoryNames[i]),
            selected: avatar.accessory == i,
            onSelected: (_) =>
                setState(() => avatar = avatar.copyWith(accessory: i)),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          ScreenHeader(
            step == 0 ? 'کاراکتر من' : 'شخصی‌سازی',
            back: () {
              if (step > 0)
                setState(() => step = 0);
              else
                Navigator.pop(context);
            },
          ),
          Expanded(
            child: Form(
              key: form,
              child: PaddedList(
                children: [
                  if (step == 0) ...[
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'انتخاب مدل اولیه',
                            style: context.t.titleMedium,
                          ),
                        ),
                        Text('مرحله ۱ از ۲', style: context.t.bodySmall),
                      ],
                    ),
                    const SizedBox(height: 12),
                    LinearProgressIndicator(
                      value: .5,
                      borderRadius: BorderRadius.circular(8),
                    ),
                  ],
                  const SizedBox(height: 13),
                  Sheet(
                    color: context.c.surfaceContainerHighest,
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      children: [
                        if (step == 1)
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  'پیش‌نمایش',
                                  style: context.t.bodySmall,
                                ),
                              ),
                              TextButton.icon(
                                onPressed: () =>
                                    setState(() => flipped = !flipped),
                                icon: const StudyIcon(Icons.flip_rounded),
                                label: const Text('قرینه'),
                              ),
                            ],
                          ),
                        SizedBox(
                          height: step == 0 ? 218 : 240,
                          child: AvatarVisual(
                            avatar: avatar,
                            catalog: catalog,
                            flip: flipped,
                            decorative: false,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (step == 0) ...[
                    if (widget.forAccount || !state.profileSet) ...[
                      TextFormField(
                        controller: alias,
                        maxLength: 32,
                        decoration: const InputDecoration(
                          labelText: 'نام مستعار',
                          counterText: '',
                        ),
                        validator: (v) =>
                            widget.forAccount && (v?.trim().isEmpty ?? true)
                            ? 'نام مستعار وارد کنید.'
                            : null,
                      ),
                      const SizedBox(height: 16),
                    ],
                    models(),
                    const SizedBox(height: 20),
                    Primary(
                      'شخصی‌سازی',
                      buttonKey: const Key('customize-avatar'),
                      onPressed: () {
                        if (form.currentState!.validate())
                          setState(() => step = 1);
                      },
                    ),
                    if (!widget.forAccount)
                      TextButton(
                        onPressed: () => Navigator.pop(context, false),
                        child: const Text('بعداً انتخاب می‌کنم'),
                      ),
                  ] else ...[
                    Wrap(
                      spacing: 8,
                      runSpacing: 5,
                      children: [
                        for (int i = 0; i < 5; i++)
                          solarChoiceChip(
                            label: Text(
                              ['چهره', 'مو', 'بدن', 'لباس', 'نشان'][i],
                            ),
                            selected: i == tab,
                            onSelected: (_) => setState(() => tab = i),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    optionPage(),
                    const SizedBox(height: 22),
                    if (!widget.forAccount && state.profileSet)
                      TextFormField(
                        controller: alias,
                        maxLength: 32,
                        decoration: const InputDecoration(
                          labelText: 'نام مستعار',
                          counterText: '',
                        ),
                      ),
                    const SizedBox(height: 12),
                    Primary(
                      'ذخیره کاراکتر',
                      buttonKey: const Key('save-avatar'),
                      onPressed: saving ? null : save,
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

Future<void> showRecoveryCode(BuildContext context, String code) async {
  await showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => AlertDialog(
      title: const Text('کد بازیابی حساب'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'این کد محرمانه را در جای امن نگه دارید. با آن می‌توانید حساب را روی دستگاه دیگر بازیابی کنید.',
            ),
            const SizedBox(height: 16),
            SelectableText(
              code,
              textDirection: TextDirection.ltr,
              style: ctx.t.titleMedium,
            ),
          ],
        ),
      ),
      actions: [
        TextButton.icon(
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: code));
            if (ctx.mounted) notice(ctx, 'کد بازیابی کپی شد.');
          },
          icon: const StudyIcon(Icons.copy_rounded),
          label: const Text('کپی'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('ذخیره کردم'),
        ),
      ],
    ),
  );
}

class AccountScreen extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  const AccountScreen({super.key, required this.state, required this.catalog});
  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  bool busy = false;
  StudyController get state => widget.state;
  Future<void> _service() async {
    final result = await askText(
      context,
      'نشانی سرویس گروه‌ها',
      'نشانی HTTPS',
      initial: state.apiBase,
      max: 200,
      keyboardType: TextInputType.url,
    );
    if (result == null || !mounted) return;
    try {
      await state.setApiBase(result);
      if (mounted) setState(() {});
    } on StudyApiException catch (e) {
      if (mounted) notice(context, e.message);
    }
  }

  Future<void> _create() async {
    if (!state.hasService) {
      await _service();
      if (!state.hasService || !mounted) return;
    }
    final saved = await Navigator.push<bool>(
      context,
      MaterialPageRoute(
        builder: (_) => AvatarEditor(
          state: state,
          catalog: widget.catalog,
          forAccount: true,
        ),
      ),
    );
    if (saved != true || !mounted) return;
    final ok = await confirm(
      context,
      'حساب آنلاین',
      'نام مستعار، کاراکتر و جلسات جدید برای همگام‌سازی و گروه‌ها به سرویس واردشده ارسال می‌شوند. جلسات قبلی مهمان روی دستگاه می‌مانند.',
      action: 'ساخت حساب',
    );
    if (!ok || !mounted) return;
    setState(() => busy = true);
    try {
      final code = await state.createAccount();
      if (mounted && code != null) await showRecoveryCode(context, code);
    } on StudyApiException catch (e) {
      if (mounted) notice(context, e.message);
    } catch (_) {
      if (mounted) notice(context, 'ساخت حساب کامل نشد. دوباره تلاش کنید.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _recover() async {
    if (!state.hasService) {
      await _service();
      if (!state.hasService || !mounted) return;
    }
    final code = await askText(
      context,
      'بازیابی حساب',
      'کد محرمانه',
      max: 256,
      obscure: true,
      action: 'بازیابی',
    );
    if (code == null || !mounted) return;
    setState(() => busy = true);
    try {
      final next = await state.recoverAccount(code);
      if (mounted && next != null) await showRecoveryCode(context, next);
    } on StudyApiException catch (e) {
      if (mounted) notice(context, e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _disconnect({required bool delete}) async {
    if (!await confirm(
          context,
          delete ? 'حذف حساب آنلاین' : 'خروج از حساب آنلاین',
          delete
              ? 'حساب، گروه‌ها و سوابق ابری شما از سرویس حذف می‌شوند. سوابق محلی روی دستگاه باقی می‌مانند.'
              : 'همگام‌سازی متوقف می‌شود. سوابق روی دستگاه می‌مانند؛ برای بازگشت به حساب کد بازیابی نیاز دارید.',
          action: delete ? 'حذف حساب' : 'خروج',
          destructive: true,
        ) ||
        !mounted)
      return;
    setState(() => busy = true);
    try {
      await state.disconnect(delete: delete);
    } on StudyApiException catch (e) {
      if (mounted) notice(context, e.message);
    } catch (_) {
      if (mounted) notice(context, 'عملیات کامل نشد.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          ScreenHeader('حساب آنلاین', back: () => Navigator.pop(context)),
          Expanded(
            child: AnimatedBuilder(
              animation: state,
              builder: (ctx, _) => PaddedList(
                children: [
                  if (busy) const LinearProgressIndicator(),
                  Sheet(
                    child: Row(
                      children: [
                        SizedBox(
                          width: 80,
                          height: 95,
                          child: AvatarVisual(
                            avatar: state.avatar,
                            catalog: widget.catalog,
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(state.alias, style: ctx.t.titleLarge),
                              Text(
                                state.cloudReady
                                    ? 'متصل به حساب آنلاین'
                                    : state.hasAccount
                                    ? 'نیاز به بازیابی'
                                    : 'حساب مهمان · محلی',
                                style: ctx.t.bodySmall,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  if (!state.hasService) ...[
                    const Text(
                      'برای گروه‌های زنده، نشانی سرور خصوصی سمپا Study لازم است. مطالعه شخصی بدون اتصال کار می‌کند.',
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (!state.hasAccount)
                    Secondary(
                      'تنظیم نشانی سرویس',
                      icon: Icons.link_rounded,
                      onPressed: busy ? null : _service,
                    ),
                  if (state.hasService) ...[
                    const SizedBox(height: 8),
                    Text(
                      state.apiBase,
                      textDirection: TextDirection.ltr,
                      style: ctx.t.bodySmall,
                      softWrap: true,
                    ),
                  ],
                  const SizedBox(height: 18),
                  if (!state.cloudReady) ...[
                    if (!state.hasAccount)
                      Primary(
                        'ساخت حساب آنلاین',
                        onPressed: busy ? null : _create,
                      ),
                    const SizedBox(height: 10),
                    Secondary(
                      'بازیابی با کد',
                      onPressed: busy ? null : _recover,
                    ),
                  ] else ...[
                    Text(
                      'سوابق آنلاین: ${durationOf(state.remoteUser?.totalSeconds ?? 0)}',
                      style: ctx.t.titleMedium,
                    ),
                    if (state.pendingCount > 0)
                      Text(
                        '${fa(state.pendingCount)} جلسه در انتظار همگام‌سازی',
                        style: ctx.t.bodySmall,
                      ),
                    if (state.lastSyncError != null)
                      Text(
                        state.lastSyncError!,
                        style: ctx.t.bodySmall?.copyWith(color: ctx.c.error),
                      ),
                    const SizedBox(height: 10),
                    Secondary(
                      'همگام‌سازی',
                      icon: Icons.sync_rounded,
                      onPressed: busy
                          ? null
                          : () async {
                              setState(() => busy = true);
                              await state.sync();
                              if (mounted) setState(() => busy = false);
                            },
                    ),
                    const SizedBox(height: 12),
                    TextButton(
                      onPressed: busy
                          ? null
                          : () async {
                              if (!await confirm(
                                    context,
                                    'کد بازیابی جدید',
                                    'کد قبلی نامعتبر می‌شود. کد جدید را امن نگه دارید.',
                                    action: 'صدور کد',
                                  ) ||
                                  !mounted)
                                return;
                              setState(() => busy = true);
                              try {
                                final result = await state.withApi(
                                  (a) => a.request('POST', 'v1/me/recovery'),
                                );
                                final code = textOf(result['recoveryCode']);
                                if (mounted && code.isNotEmpty)
                                  await showRecoveryCode(context, code);
                              } on StudyApiException catch (e) {
                                if (mounted) notice(context, e.message);
                              } finally {
                                if (mounted) setState(() => busy = false);
                              }
                            },
                      child: const Text('صدور کد بازیابی جدید'),
                    ),
                  ],
                  if (state.hasAccount) ...[
                    const Divider(),
                    TextButton(
                      onPressed: busy ? null : () => _disconnect(delete: false),
                      child: const Text('خروج از حساب آنلاین'),
                    ),
                    if (state.cloudReady)
                      TextButton(
                        onPressed: busy
                            ? null
                            : () => _disconnect(delete: true),
                        child: Text(
                          'حذف حساب آنلاین',
                          style: TextStyle(color: ctx.c.error),
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
