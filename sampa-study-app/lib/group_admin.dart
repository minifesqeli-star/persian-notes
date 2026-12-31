import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'controller.dart';
import 'design.dart';
import 'models.dart';

const groupThemes = ['روز روشن', 'غروب آرام', 'شب آرام'];
const groupIconNames = ['کتاب', 'ستاره', 'برگ', 'ماه', 'فنجان', 'ریتم'];
const groupIcons = [
  Icons.menu_book_outlined,
  Icons.star_outline_rounded,
  Icons.eco_outlined,
  Icons.dark_mode_outlined,
  Icons.coffee_outlined,
  Icons.bolt_outlined,
];
const groupColorNames = [
  'آبی نیلی',
  'سبز',
  'یاسی',
  'کهربایی',
  'خاکستری',
  'زرشکی',
];
const groupColors = [
  Color(0xff435bcf),
  Color(0xff347658),
  Color(0xff8a5da4),
  Color(0xffb36b22),
  Color(0xff66748f),
  Color(0xff9a4264),
];
const roomStyleNames = ['چوب و نور طبیعی', 'خاکی آرام', 'سبز جنگلی'];
const tableStyleNames = ['چوب طبیعی', 'گردویی', 'دارچینی'];
const chairStyleNames = ['رنگ اصلی', 'سبز زیتونی', 'آبی شب'];
const roomStyleColors = [Colors.white, Color(0xffbead95), Color(0xff8ebba6)];
const tableStyleColors = [Colors.white, Color(0xff92674d), Color(0xffc48d68)];
const chairStyleColors = [Colors.white, Color(0xff9db273), Color(0xff7c91c5)];
int effectiveGroupLighting(GroupPreferences prefs, DateTime localNow) {
  if (!prefs.lightingAuto) return prefs.theme;
  final h = localNow.hour;
  return h >= 6 && h < 17
      ? 0
      : h >= 17 && h < 20
      ? 1
      : 2;
}

int groupLayoutSeats(int slots) => slots <= 2
    ? 2
    : slots <= 4
    ? 4
    : 6;
String _themeBase(int theme, [int chairs = 6]) {
  final base = chairs == 2
      ? 'assets/room-2'
      : chairs == 4
      ? 'assets/room-4'
      : 'assets/room';
  return '$base${theme == 1
      ? '-dusk'
      : theme == 2
      ? '-night'
      : ''}';
}

bool groupThemeAvailable(AvatarCatalog catalog, int theme, [int chairs = 6]) {
  final base = _themeBase(theme, chairs);
  return [
    '',
    '-table-occlusion',
    '-chair-occlusion',
  ].every((suffix) => catalog.has('$base$suffix.webp'));
}

int actualRoomLayout(AvatarCatalog catalog, int chairs) =>
    groupThemeAvailable(catalog, 0, chairs) ? chairs : 6;
String groupRoomAsset(
  AvatarCatalog catalog,
  int theme, [
  String suffix = '',
  int chairs = 6,
]) {
  final actual = actualRoomLayout(catalog, chairs);
  final base = groupThemeAvailable(catalog, theme, actual)
      ? _themeBase(theme, actual)
      : _themeBase(0, actual);
  return '$base$suffix.webp';
}

String groupHallAsset(int tables) =>
    'assets/room-hall${tables.clamp(2, 4)}.webp';
Widget groupHallArtwork(
  int tables,
  int light, {
  BoxFit fit = BoxFit.cover,
  Alignment alignment = Alignment.center,
}) {
  final layer = roomArtworkLayer(
    groupHallAsset(tables),
    fit: fit,
    alignment: alignment,
  );
  return light == 0
      ? layer
      : ColorFiltered(
          colorFilter: ColorFilter.mode(
            light == 1 ? const Color(0xffffdfc4) : const Color(0xff9caacf),
            BlendMode.modulate,
          ),
          child: layer,
        );
}

Widget roomArtworkLayer(
  String path, {
  BoxFit fit = BoxFit.fill,
  Alignment alignment = Alignment.center,
}) => Image.asset(
  path,
  fit: fit,
  alignment: alignment,
  excludeFromSemantics: true,
  filterQuality: FilterQuality.medium,
  errorBuilder: (_, __, ___) => const SizedBox.shrink(),
);
Widget roomStyleLayer(
  AvatarCatalog catalog,
  int light,
  int chairs,
  String suffix,
  int style,
  List<Color> colors, {
  BoxFit fit = BoxFit.fill,
  Alignment alignment = Alignment.center,
}) {
  if (style == 0) return const SizedBox.shrink();
  final path = groupRoomAsset(catalog, light, suffix, chairs);
  if (!catalog.has(path)) return const SizedBox.shrink();
  return Opacity(
    opacity: .34,
    child: ColorFiltered(
      colorFilter: ColorFilter.mode(colors[style], BlendMode.modulate),
      child: roomArtworkLayer(path, fit: fit, alignment: alignment),
    ),
  );
}

class RoomArtwork extends StatelessWidget {
  final AvatarCatalog catalog;
  final GroupPreferences preferences;
  final int chairs, light;
  final BoxFit fit;
  final Alignment alignment;
  const RoomArtwork({
    super.key,
    required this.catalog,
    required this.preferences,
    required this.chairs,
    required this.light,
    this.fit = BoxFit.cover,
    this.alignment = const Alignment(0, .27),
  });
  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      roomArtworkLayer(
        groupRoomAsset(catalog, light, '', chairs),
        fit: fit,
        alignment: alignment,
      ),
      roomStyleLayer(
        catalog,
        light,
        chairs,
        '-room-tint',
        preferences.roomStyle,
        roomStyleColors,
        fit: fit,
        alignment: alignment,
      ),
      roomStyleLayer(
        catalog,
        light,
        chairs,
        '-table-tint',
        preferences.tableStyle,
        tableStyleColors,
        fit: fit,
        alignment: alignment,
      ),
      roomStyleLayer(
        catalog,
        light,
        chairs,
        '-chair-tint',
        preferences.chairStyle,
        chairStyleColors,
        fit: fit,
        alignment: alignment,
      ),
    ],
  );
}

/// A text/shape selection control with explicit Persian typography. The
/// standard Material chip label inherited a non-Persian fallback in 3.50.
class GroupChoice extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback? onSelected;
  final Widget? avatar;
  const GroupChoice({
    super.key,
    required this.label,
    required this.selected,
    this.onSelected,
    this.avatar,
  });
  @override
  Widget build(BuildContext context) {
    final color = selected ? context.c.onPrimaryContainer : context.c.onSurface;
    return Semantics(
      selected: selected,
      child: OutlinedButton(
        onPressed: onSelected,
        style: OutlinedButton.styleFrom(
          backgroundColor: selected
              ? context.c.primaryContainer
              : context.c.surface,
          foregroundColor: color,
          disabledForegroundColor: context.c.onSurfaceVariant,
          minimumSize: const Size(0, 48),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          side: BorderSide(
            color: selected ? context.c.primary : context.c.outlineVariant,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(13),
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (selected) ...[
              const StudyIcon(Icons.check_rounded, size: 18),
              const SizedBox(width: 5),
            ],
            if (avatar != null) ...[avatar!, const SizedBox(width: 6)],
            Flexible(
              child: Text(
                label,
                style: TextStyle(
                  fontFamily: 'Sahel',
                  fontWeight: FontWeight.w700,
                  fontSize: 14,
                  color: onSelected == null
                      ? context.c.onSurfaceVariant
                      : color,
                  height: 1.55,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class GroupEmblem extends StatelessWidget {
  final GroupPreferences preferences;
  final double size;
  const GroupEmblem({super.key, required this.preferences, this.size = 46});
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: groupColors[preferences.color.clamp(0, 5).toInt()],
        borderRadius: BorderRadius.circular(size * .28),
      ),
      child: StudyIcon(
        groupIcons[preferences.icon.clamp(0, 5).toInt()],
        color: Colors.white,
        size: size * .54,
      ),
    ),
  );
}

/// The same editor serves creation and changes. Only the name is required for
/// quick creation; all additional controls are optional and real API fields.
class GroupEditorScreen extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final StudyGroup? initial;
  const GroupEditorScreen({
    super.key,
    required this.state,
    required this.catalog,
    this.initial,
  });
  @override
  State<GroupEditorScreen> createState() => _GroupEditorScreenState();
}

class _GroupEditorScreenState extends State<GroupEditorScreen> {
  final form = GlobalKey<FormState>();
  late final TextEditingController name, description, goal, capacity;
  late GroupPreferences prefs;
  bool advanced = false, saving = false;
  String? error;
  bool get editing => widget.initial != null;
  @override
  void initState() {
    super.initState();
    prefs = widget.initial?.preferences ?? const GroupPreferences();
    if (editing) prefs = prefs.copyWith(name: widget.initial!.name);
    name = TextEditingController(text: prefs.name);
    description = TextEditingController(text: prefs.description);
    goal = TextEditingController(text: fa(prefs.dailyGoalMinutes));
    capacity = TextEditingController(text: fa(prefs.capacity));
    advanced = editing;
    name.addListener(_nameChanged);
  }

  void _nameChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    name.removeListener(_nameChanged);
    name.dispose();
    description.dispose();
    goal.dispose();
    capacity.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!form.currentState!.validate() || saving) return;
    final min = int.tryParse(enDigits(goal.text.trim()));
    if (min == null || min < 15 || min > 720) {
      setState(() {
        advanced = true;
        error = 'هدف روزانه باید ۱۵ تا ۷۲۰ دقیقه باشد.';
      });
      return;
    }
    final next = prefs.copyWith(
      name: name.text.trim(),
      description: description.text.trim(),
      dailyGoalMinutes: min,
    );
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final result = await widget.state.withApi(
        (api) => editing
            ? api.updateGroup(widget.initial!.id, next)
            : api.createGroupSettings(next),
      );
      if (result.id.isEmpty)
        throw const StudyApiException(500, 'پاسخ گروه کامل نبود.');
      if (mounted) Navigator.pop(context, result);
    } on StudyApiException catch (e) {
      if (mounted) setState(() => error = e.message);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Widget _section(String label) => Padding(
    padding: const EdgeInsets.only(top: 18, bottom: 9),
    child: Text(label, style: context.t.titleMedium),
  );
  Widget _options({
    required List<String> labels,
    required int selected,
    required ValueChanged<int> choose,
    List<bool>? enabled,
    List<IconData>? icons,
    List<Color>? colors,
  }) => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: [
      for (int i = 0; i < labels.length; i++)
        GroupChoice(
          selected: i == selected,
          label: labels[i],
          avatar: icons != null
              ? StudyIcon(icons[i], size: 18)
              : colors != null
              ? Container(
                  width: 18,
                  height: 18,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: colors[i],
                    border: Border.all(color: context.c.outlineVariant),
                  ),
                )
              : null,
          onSelected: !saving && (enabled == null || enabled[i])
              ? () => choose(i)
              : null,
        ),
    ],
  );
  int get _minimumCapacity {
    var result = 2;
    for (final member in widget.initial?.members ?? const <Member>[]) {
      if (member.seat + 1 > result) result = member.seat + 1;
    }
    return result.clamp(2, 20).toInt();
  }

  int get _previewChairs =>
      groupLayoutSeats(prefs.capacity.clamp(2, 6).toInt());
  int get _light => effectiveGroupLighting(prefs, DateTime.now());
  Widget _themePreview({bool overview = false}) {
    final tables = (prefs.capacity + 5) ~/ 6;
    final hall =
        overview && tables > 1 && widget.catalog.has(groupHallAsset(tables));
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: AspectRatio(
        aspectRatio: 1.55,
        child: Semantics(
          image: true,
          label: hall
              ? 'نمای چیدمان ${fa(tables)} میز'
              : 'پیش‌نمایش اتاق ${groupThemes[_light]}',
          child: hall
              ? groupHallArtwork(
                  tables,
                  _light,
                  alignment: const Alignment(0, .27),
                )
              : RoomArtwork(
                  catalog: widget.catalog,
                  preferences: prefs,
                  chairs: _previewChairs,
                  light: _light,
                ),
        ),
      ),
    );
  }

  void _stepCapacity(int delta) {
    final next = (prefs.capacity + delta).clamp(_minimumCapacity, 20).toInt();
    capacity.text = fa(next);
    setState(() => prefs = prefs.copyWith(capacity: next));
  }

  Widget _capacityField() => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text('ظرفیت گروه', style: context.t.titleSmall),
      const SizedBox(height: 8),
      Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          IconButton.outlined(
            tooltip: 'افزودن ظرفیت',
            onPressed: saving || prefs.capacity >= 20
                ? null
                : () => _stepCapacity(1),
            icon: const StudyIcon(Icons.add_rounded),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Semantics(
              label: 'ظرفیت گروه، نفر',
              child: TextFormField(
                key: const Key('group-capacity'),
                controller: capacity,
                enabled: !saving,
                maxLength: 2,
                keyboardType: TextInputType.number,
                textAlign: TextAlign.center,
                textInputAction: TextInputAction.done,
                decoration: const InputDecoration(
                  counterText: '',
                  suffixText: 'نفر',
                ),
                validator: (value) {
                  final n = int.tryParse(enDigits(value ?? ''));
                  return n == null || n < _minimumCapacity || n > 20
                      ? '${fa(_minimumCapacity)} تا ۲۰ نفر'
                      : null;
                },
                onChanged: (value) {
                  final n = int.tryParse(enDigits(value));
                  if (n != null && n >= _minimumCapacity && n <= 20)
                    setState(() => prefs = prefs.copyWith(capacity: n));
                },
              ),
            ),
          ),
          const SizedBox(width: 8),
          IconButton.outlined(
            tooltip: 'کم کردن ظرفیت',
            onPressed: saving || prefs.capacity <= _minimumCapacity
                ? null
                : () => _stepCapacity(-1),
            icon: const StudyIcon(Icons.remove_rounded),
          ),
        ],
      ),
      const SizedBox(height: 6),
      Text('${fa(_minimumCapacity)} تا ۲۰ نفر', style: context.t.bodySmall),
    ],
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          ScreenHeader(
            editing ? 'تنظیمات گروه' : 'ساخت گروه',
            back: saving ? null : () => Navigator.pop(context),
          ),
          Expanded(
            child: Form(
              key: form,
              child: PaddedList(
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      GroupEmblem(preferences: prefs, size: 58),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              name.text.trim().isEmpty
                                  ? 'میز خصوصی'
                                  : name.text.trim(),
                              style: context.t.titleLarge,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                            Text(
                              'فقط اعضای دعوت‌شده · ${fa(prefs.capacity)} صندلی',
                              style: context.t.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  TextFormField(
                    key: const Key('group-name'),
                    controller: name,
                    enabled: !saving,
                    maxLength: 60,
                    textInputAction: TextInputAction.done,
                    decoration: const InputDecoration(
                      labelText: 'نام گروه',
                      counterText: '',
                    ),
                    validator: (v) => v == null || v.trim().isEmpty
                        ? 'نام گروه را وارد کنید.'
                        : null,
                  ),
                  const SizedBox(height: 16),
                  _capacityField(),
                  if (prefs.capacity > 6)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text(
                        '${fa((prefs.capacity + 5) ~/ 6)} میز در کتابخانه',
                        style: context.t.bodySmall,
                      ),
                    ),
                  _section('فضای اتاق'),
                  _themePreview(overview: true),
                  const SizedBox(height: 8),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('نور خودکار'),
                    subtitle: Text(
                      prefs.lightingAuto
                          ? 'با ساعت دستگاه · ${groupThemes[_light]}'
                          : 'انتخاب دستی نور اتاق',
                    ),
                    value: prefs.lightingAuto,
                    onChanged: saving
                        ? null
                        : (v) => setState(
                            () => prefs = prefs.copyWith(lightingAuto: v),
                          ),
                  ),
                  if (!prefs.lightingAuto)
                    _options(
                      labels: groupThemes,
                      selected: prefs.theme,
                      enabled: [
                        true,
                        groupThemeAvailable(widget.catalog, 1, _previewChairs),
                        groupThemeAvailable(widget.catalog, 2, _previewChairs),
                      ],
                      choose: (i) =>
                          setState(() => prefs = prefs.copyWith(theme: i)),
                    ),
                  const SizedBox(height: 20),
                  if (!editing) ...[
                    OutlinedButton.icon(
                      onPressed: saving
                          ? null
                          : () => setState(() => advanced = !advanced),
                      icon: StudyIcon(
                        advanced ? Icons.expand_less : Icons.tune_rounded,
                      ),
                      label: Text(
                        advanced ? 'بستن تنظیمات بیشتر' : 'تنظیمات بیشتر',
                      ),
                    ),
                  ],
                  if (advanced) ...[
                    _section('چیدمان و رنگ'),
                    Text('دیوار و دکور', style: context.t.titleSmall),
                    const SizedBox(height: 8),
                    _options(
                      labels: roomStyleNames,
                      colors: roomStyleColors,
                      selected: prefs.roomStyle,
                      choose: (i) =>
                          setState(() => prefs = prefs.copyWith(roomStyle: i)),
                    ),
                    const SizedBox(height: 14),
                    Text('سطح میز', style: context.t.titleSmall),
                    const SizedBox(height: 8),
                    _options(
                      labels: tableStyleNames,
                      colors: tableStyleColors,
                      selected: prefs.tableStyle,
                      choose: (i) =>
                          setState(() => prefs = prefs.copyWith(tableStyle: i)),
                    ),
                    const SizedBox(height: 14),
                    Text('صندلی‌ها', style: context.t.titleSmall),
                    const SizedBox(height: 8),
                    _options(
                      labels: chairStyleNames,
                      colors: chairStyleColors,
                      selected: prefs.chairStyle,
                      choose: (i) =>
                          setState(() => prefs = prefs.copyWith(chairStyle: i)),
                    ),
                    const SizedBox(height: 12),
                    _themePreview(),
                    _section('هویت گروه'),
                    TextFormField(
                      key: const Key('group-description'),
                      controller: description,
                      enabled: !saving,
                      maxLength: 300,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'درباره گروه (اختیاری)',
                        alignLabelWithHint: true,
                      ),
                    ),
                    const SizedBox(height: 11),
                    Text('نشان', style: context.t.titleSmall),
                    const SizedBox(height: 8),
                    _options(
                      labels: groupIconNames,
                      icons: groupIcons,
                      selected: prefs.icon,
                      choose: (i) =>
                          setState(() => prefs = prefs.copyWith(icon: i)),
                    ),
                    const SizedBox(height: 15),
                    Text('رنگ نشان', style: context.t.titleSmall),
                    const SizedBox(height: 8),
                    _options(
                      labels: groupColorNames,
                      colors: groupColors,
                      selected: prefs.color,
                      choose: (i) =>
                          setState(() => prefs = prefs.copyWith(color: i)),
                    ),
                    _section('عضویت'),
                    Text('روش ورود با کد دعوت', style: context.t.titleSmall),
                    const SizedBox(height: 8),
                    _options(
                      labels: const ['ورود مستقیم', 'تأیید مدیر'],
                      selected: prefs.joinPolicy == 'approval' ? 1 : 0,
                      choose: (i) => setState(
                        () => prefs = prefs.copyWith(
                          joinPolicy: i == 1 ? 'approval' : 'invite',
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('دعوت توسط اعضا'),
                      subtitle: const Text(
                        'اعضای عادی هم کد دعوت را می‌بینند.',
                      ),
                      value: prefs.memberInvites,
                      onChanged: saving
                          ? null
                          : (v) => setState(
                              () => prefs = prefs.copyWith(memberInvites: v),
                            ),
                    ),
                    if (editing &&
                        widget.initial!.preferences.memberInvites &&
                        !prefs.memberInvites)
                      Text(
                        'با ذخیره، کد دعوت قبلی تغییر می‌کند.',
                        style: context.t.bodySmall,
                      ),
                    const Divider(),
                    _section('هدف و رقابت'),
                    TextFormField(
                      key: const Key('group-goal'),
                      controller: goal,
                      enabled: !saving,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'هدف روزانه (دقیقه)',
                        helperText: '۱۵ تا ۷۲۰ دقیقه',
                      ),
                      validator: (v) {
                        final n = int.tryParse(enDigits(v ?? ''));
                        return n == null || n < 15 || n > 720
                            ? '۱۵ تا ۷۲۰ دقیقه وارد کنید.'
                            : null;
                      },
                    ),
                    const SizedBox(height: 10),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('رقابت هفتگی'),
                      subtitle: const Text(
                        'رتبه و امتیاز مطالعه فقط بین اعضای گروه',
                      ),
                      value: prefs.competitionEnabled,
                      onChanged: saving
                          ? null
                          : (v) => setState(
                              () =>
                                  prefs = prefs.copyWith(competitionEnabled: v),
                            ),
                    ),
                  ],
                  const SizedBox(height: 15),
                  if (error != null) ...[
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        error!,
                        style: TextStyle(color: context.c.error),
                      ),
                    ),
                    const SizedBox(height: 10),
                  ],
                  if (saving) const LinearProgressIndicator(),
                  const SizedBox(height: 8),
                  Primary(
                    editing ? 'ذخیره تنظیمات' : 'ساخت گروه خصوصی',
                    buttonKey: const Key('save-group'),
                    icon: editing ? Icons.check_rounded : Icons.add_rounded,
                    onPressed: saving ? null : _save,
                  ),
                  const SizedBox(height: 14),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Owner/admin tools always use a fresh server role. Mutating a stale cached
/// roster is impossible; the server also independently verifies each action.
class GroupManageScreen extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final StudyGroup initial;
  const GroupManageScreen({
    super.key,
    required this.state,
    required this.catalog,
    required this.initial,
  });
  @override
  State<GroupManageScreen> createState() => _GroupManageScreenState();
}

class _GroupManageScreenState extends State<GroupManageScreen> {
  late StudyGroup group;
  bool fresh = false, loading = false, busy = false;
  String? error;
  bool get enabled => fresh && !busy && !loading && group.canManage;
  @override
  void initState() {
    super.initState();
    group = widget.initial;
    unawaited(_refresh());
  }

  Future<void> _refresh() async {
    if (loading) return;
    setState(() {
      loading = true;
      fresh = false;
    });
    try {
      final g = await widget.state.fetchGroup(group.id);
      if (mounted)
        setState(() {
          group = g;
          fresh = true;
          error = null;
        });
    } on StudyApiException catch (e) {
      if (mounted) setState(() => error = e.message);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _mutate(
    Future<void> Function(StudyApi) op,
    String success,
  ) async {
    if (!enabled) return;
    setState(() => busy = true);
    try {
      await widget.state.withApi(op);
      if (mounted) {
        notice(context, success);
        await _refresh();
      }
    } on StudyApiException catch (e) {
      if (mounted) {
        notice(context, e.message);
        await _refresh();
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _edit() async {
    if (!enabled) return;
    final next = await Navigator.push<StudyGroup>(
      context,
      MaterialPageRoute(
        builder: (_) => GroupEditorScreen(
          state: widget.state,
          catalog: widget.catalog,
          initial: group,
        ),
      ),
    );
    if (mounted && next != null) {
      setState(() => group = next);
      await _refresh();
    }
  }

  Future<void> _rotate() async {
    if (!enabled) return;
    if (!await confirm(
          context,
          'تغییر کد دعوت',
          'کد قبلی دیگر قابل استفاده نخواهد بود.',
          action: 'تغییر کد',
          destructive: true,
        ) ||
        !mounted)
      return;
    await _mutate(
      (api) => api.rotateGroupInvite(group.id),
      'کد دعوت تغییر کرد.',
    );
  }

  Future<void> _request(GroupJoinRequest req, bool approve) async {
    if (!enabled) return;
    if (!approve &&
        (!await confirm(
              context,
              'رد درخواست',
              'درخواست ${req.alias} رد شود؟',
              action: 'رد درخواست',
              destructive: true,
            ) ||
            !mounted))
      return;
    await _mutate(
      (api) => api.answerGroupRequest(group.id, req.id, approve: approve),
      approve ? 'عضو پذیرفته شد.' : 'درخواست رد شد.',
    );
  }

  Future<void> _memberActions(Member member) async {
    if (!enabled || member.id == widget.state.userId || member.role == 'owner')
      return;
    final actions = <String, String>{};
    if (group.isOwner) {
      actions[member.role == 'admin' ? 'demote' : 'promote'] =
          member.role == 'admin' ? 'تبدیل به عضو' : 'اعطای نقش مدیر';
      actions['transfer'] = 'انتقال مالکیت';
    }
    if (group.canRemove(member, widget.state.userId))
      actions['remove'] = 'حذف از گروه';
    if (actions.isEmpty) return;
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(18, 0, 18, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(member.alias, style: ctx.t.titleLarge),
              Text(groupRoleLabel(member.role), style: ctx.t.bodySmall),
              const SizedBox(height: 14),
              for (final entry in actions.entries)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: StudyIcon(
                    entry.key == 'remove'
                        ? Icons.person_remove_outlined
                        : entry.key == 'transfer'
                        ? Icons.admin_panel_settings_outlined
                        : Icons.manage_accounts_outlined,
                    color: entry.key == 'remove' ? ctx.c.error : ctx.c.primary,
                  ),
                  title: Text(entry.value),
                  onTap: () => Navigator.pop(ctx, entry.key),
                ),
              Secondary('انصراف', onPressed: () => Navigator.pop(ctx)),
            ],
          ),
        ),
      ),
    );
    if (!mounted || choice == null) return;
    final label = actions[choice]!;
    final detail = switch (choice) {
      'transfer' =>
        'مالکیت گروه به ${member.alias} منتقل می‌شود و دسترسی مالک فعلی تغییر می‌کند.',
      'remove' =>
        '${member.alias} از گروه خارج و صندلی او آزاد می‌شود. کد دعوت نیز تغییر می‌کند.',
      'promote' =>
        '${member.alias} اجازه مدیریت تنظیمات و اعضای عادی را خواهد داشت.',
      _ => 'دسترسی مدیریت ${member.alias} حذف می‌شود.',
    };
    if (!await confirm(
          context,
          label,
          detail,
          action: label,
          destructive: choice == 'remove' || choice == 'transfer',
        ) ||
        !mounted)
      return;
    await _mutate(
      (api) => switch (choice) {
        'transfer' => api.transferGroup(group.id, member.id),
        'remove' => api.removeGroupMember(group.id, member.id),
        'promote' => api.groupMemberRole(group.id, member.id, 'admin'),
        _ => api.groupMemberRole(group.id, member.id, 'member'),
      },
      'تغییر ثبت شد.',
    );
  }

  Widget _memberRow(Member member) {
    final self = member.id == widget.state.userId;
    final actionable =
        !self &&
        member.role != 'owner' &&
        (group.isOwner || group.canRemove(member, widget.state.userId));
    return ListTile(
      contentPadding: EdgeInsets.zero,
      minTileHeight: 62,
      leading: SizedBox(
        width: 44,
        height: 44,
        child: AvatarVisual(avatar: member.avatar, catalog: widget.catalog),
      ),
      title: Text('${member.alias}${self ? ' (شما)' : ''}'),
      subtitle: Text(groupRoleLabel(member.role)),
      trailing: actionable
          ? IconButton(
              tooltip: 'دسترسی ${member.alias}',
              icon: const StudyIcon(Icons.more_vert_rounded),
              onPressed: enabled ? () => _memberActions(member) : null,
            )
          : null,
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          ScreenHeader('مدیریت گروه', back: () => Navigator.pop(context)),
          Expanded(
            child: RefreshIndicator(
              onRefresh: _refresh,
              child: PaddedList(
                children: [
                  Row(
                    children: [
                      GroupEmblem(preferences: group.preferences, size: 54),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(group.name, style: context.t.titleLarge),
                            Text(
                              '${fa(group.members.length)} از ${fa(group.preferences.capacity)} صندلی · ${groupRoleLabel(group.role)}',
                              style: context.t.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  if (loading || busy) const LinearProgressIndicator(),
                  if (error != null) ...[
                    Text(error!, style: TextStyle(color: context.c.error)),
                    TextButton(
                      onPressed: loading ? null : _refresh,
                      child: const Text('تلاش مجدد'),
                    ),
                  ],
                  if (fresh && !group.canManage) ...[
                    const EmptyState(
                      'دسترسی مدیریت ندارید',
                      icon: Icons.lock_outline,
                    ),
                    Secondary(
                      'بازگشت',
                      onPressed: () => Navigator.pop(context),
                    ),
                  ] else if (fresh && group.canManage) ...[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: StudyIcon(
                        Icons.tune_rounded,
                        color: context.c.primary,
                      ),
                      title: const Text('تنظیمات گروه'),
                      subtitle: const Text('ظاهر، عضویت و هدف'),
                      trailing: const StudyIcon(Icons.chevron_left_rounded),
                      onTap: enabled ? _edit : null,
                    ),
                    const Divider(),
                    const SizedBox(height: 16),
                    Text('دعوت', style: context.t.titleMedium),
                    const SizedBox(height: 8),
                    if (group.canInvite)
                      Sheet(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            SelectableText(
                              group.inviteCode,
                              textDirection: TextDirection.ltr,
                              textAlign: TextAlign.center,
                              style: context.t.titleLarge,
                            ),
                            const SizedBox(height: 6),
                            Wrap(
                              alignment: WrapAlignment.center,
                              spacing: 4,
                              children: [
                                TextButton.icon(
                                  onPressed: enabled
                                      ? () async {
                                          await Clipboard.setData(
                                            ClipboardData(
                                              text: group.inviteCode,
                                            ),
                                          );
                                          if (mounted)
                                            notice(context, 'کد دعوت کپی شد.');
                                        }
                                      : null,
                                  icon: const StudyIcon(Icons.copy_rounded),
                                  label: const Text('کپی'),
                                ),
                                TextButton.icon(
                                  onPressed: enabled ? _rotate : null,
                                  icon: const StudyIcon(Icons.refresh_rounded),
                                  label: const Text('تغییر کد'),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    const SizedBox(height: 20),
                    Text(
                      'درخواست‌های عضویت (${fa(group.pendingRequests.length)})',
                      style: context.t.titleMedium,
                    ),
                    if (group.pendingRequests.isEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        child: Text(
                          'درخواستی نیست',
                          style: context.t.bodySmall,
                        ),
                      ),
                    for (final req in group.pendingRequests) ...[
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          SizedBox(
                            width: 44,
                            height: 44,
                            child: AvatarVisual(
                              avatar: req.avatar,
                              catalog: widget.catalog,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(req.alias, style: context.t.titleSmall),
                          ),
                        ],
                      ),
                      Wrap(
                        spacing: 10,
                        children: [
                          TextButton.icon(
                            onPressed: enabled
                                ? () => _request(req, true)
                                : null,
                            icon: const StudyIcon(Icons.check_rounded),
                            label: const Text('پذیرش'),
                          ),
                          TextButton.icon(
                            onPressed: enabled
                                ? () => _request(req, false)
                                : null,
                            icon: const StudyIcon(Icons.close_rounded),
                            label: const Text('رد درخواست'),
                          ),
                        ],
                      ),
                      const Divider(),
                    ],
                    const SizedBox(height: 18),
                    Text('اعضا و دسترسی‌ها', style: context.t.titleMedium),
                    for (final member in group.members) ...[
                      _memberRow(member),
                      const Divider(),
                    ],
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
