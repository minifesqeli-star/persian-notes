import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'models.dart';

// SamPa Note Ocean Blue: source client/src/theme/palettes.ts (default),
// tailwind.config.ts and index.css. Primary/background are exact brand values;
// stronger text/action step comes from Note's own accent-700 for contrast.
const noteBlue = Color(0xff007aff);
const noteBlueAction = Color(0xff0066d6);
const noteBlueDark = Color(0xff61adff);
const indigo = noteBlue;
const navy = Color(0xff0f2032);
const ink = Color(0xff1d1d1f);
const paper = Color(0xfff5f5f7);
const darkPaper = Color(0xff0d1117);
// Semantic color roles remain separate from the chrome palette.
const sage = Color(0xffbbf7d0);
const amber = Color(0xffd97706);
const lavender = Color(0xffddd6fe);
const subjectColors = [
  Color(0xff14532d), // Note highlight green dark, readable on white
  Color(0xff4c1d95), // Note highlight purple dark
  Color(0xff7c2d12), // Note highlight orange dark
  noteBlueAction,
  Color(0xff6e6e73), // Note ink-600
  Color(0xff831843), // Note highlight pink dark
];
const colorsHair = [
  Color(0xff282229),
  Color(0xff593c32),
  Color(0xff8b5742),
  Color(0xffd9a46e),
  Color(0xffb5a4a0),
  Color(0xff272d42),
];
const colorsSkin = [
  Color(0xffb07b56),
  Color(0xfff4cbaa),
  Color(0xffd4a47f),
  Color(0xff9e6648),
  Color(0xff704a35),
  Color(0xffe8b99a),
];
const colorsOutfit = [
  Color(0xff786b94),
  Color(0xff5366a2),
  Color(0xff6d977c),
  Color(0xffc68c4d),
  Color(0xffb584a2),
  Color(0xff59606b),
];
const hairNames = [
  'پیش‌فرض',
  'قهوه‌ای تیره',
  'قهوه‌ای',
  'طلایی',
  'خاکستری',
  'مشکی',
];
const skinNames = ['پیش‌فرض', 'روشن', 'گندمی', 'برنزه', 'تیره', 'گرم'];
const outfitNames = ['پیش‌فرض', 'آبی', 'سبز', 'کهربایی', 'یاسی', 'خاکستری'];
const accessoryNames = ['بدون نشان', 'ستاره', 'ماه', 'قلب', 'برگ', 'نشان ریتم'];

ThemeData studyTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final scheme = ColorScheme.fromSeed(
          seedColor: noteBlue, brightness: brightness)
      .copyWith(
          primary: dark ? noteBlueDark : noteBlueAction,
          onPrimary: dark ? ink : Colors.white,
          primaryContainer:
              dark ? const Color(0xff203349) : const Color(0xffebf4ff),
          onPrimaryContainer:
              dark ? const Color(0xffd1e7ff) : const Color(0xff00448f),
          surface: dark ? darkPaper : paper,
          onSurface: dark ? const Color(0xfff5f5f7) : ink,
          onSurfaceVariant:
              dark ? const Color(0xffd2d2d7) : const Color(0xff6e6e73),
          outline: dark ? const Color(0xff8e9ba8) : const Color(0xff8e8e93),
          outlineVariant:
              dark ? const Color(0xff2e4054) : const Color(0xffdedee2),
          secondary: dark ? sage : const Color(0xff14532d),
          error: dark ? const Color(0xffffb4ab) : const Color(0xffb3261e),
          surfaceContainerHighest:
              dark ? const Color(0xff203349) : const Color(0xffececef),
          surfaceContainerLow: dark ? const Color(0xff172635) : Colors.white);
  final radius = BorderRadius.circular(16);
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    brightness: brightness,
    fontFamily: 'Sahel',
    scaffoldBackgroundColor: scheme.surface,
    visualDensity: VisualDensity.standard,
    textTheme: TextTheme(
      headlineLarge: TextStyle(
        fontFamily: 'Hasti',
        fontSize: 26,
        height: 1.55,
        color: scheme.onSurface,
      ),
      headlineMedium: TextStyle(
        fontFamily: 'Hasti',
        fontSize: 22,
        height: 1.55,
        color: scheme.onSurface,
      ),
      headlineSmall: TextStyle(
        fontFamily: 'Hasti',
        fontSize: 19,
        height: 1.55,
        color: scheme.onSurface,
      ),
      titleLarge: TextStyle(
        fontSize: 19,
        fontWeight: FontWeight.w700,
        height: 1.5,
        color: scheme.onSurface,
      ),
      titleMedium: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w700,
        height: 1.6,
        color: scheme.onSurface,
      ),
      titleSmall: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w700,
        height: 1.6,
        color: scheme.onSurface,
      ),
      bodyLarge: TextStyle(fontSize: 16, height: 1.65, color: scheme.onSurface),
      bodyMedium: TextStyle(
        fontSize: 14,
        height: 1.65,
        color: scheme.onSurface,
      ),
      bodySmall: TextStyle(
        fontSize: 12,
        height: 1.65,
        color: scheme.onSurfaceVariant,
      ),
      labelLarge: const TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w700,
        height: 1.4,
      ),
      labelMedium: const TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w700,
        height: 1.4,
      ),
      labelSmall: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        height: 1.4,
      ),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      centerTitle: false,
      elevation: 0,
      titleSpacing: 6,
      foregroundColor: scheme.onSurface,
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: dark ? noteBlueDark : noteBlue,
      linearTrackColor: scheme.surfaceContainerHighest,
      circularTrackColor: scheme.surfaceContainerHighest,
    ),
    dividerTheme: DividerThemeData(
      color: scheme.outlineVariant,
      space: 1,
      thickness: 1,
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(0, 50),
        backgroundColor: dark ? noteBlueDark : noteBlueAction,
        foregroundColor: dark ? ink : Colors.white,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        shape: RoundedRectangleBorder(borderRadius: radius),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 52),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        shape: RoundedRectangleBorder(borderRadius: radius),
        side: BorderSide(color: scheme.outline),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 12),
      ),
    ),
    iconButtonTheme: IconButtonThemeData(
      style: IconButton.styleFrom(
        minimumSize: const Size(48, 48),
        tapTargetSize: MaterialTapTargetSize.padded,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: scheme.surfaceContainerLow,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      border: OutlineInputBorder(
        borderRadius: radius,
        borderSide: BorderSide(color: scheme.outline),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: radius,
        borderSide: BorderSide(color: scheme.outline),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: radius,
        borderSide: BorderSide(color: scheme.primary, width: 2),
      ),
    ),
    chipTheme: ChipThemeData(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      labelStyle: TextStyle(
        fontFamily: 'Sahel',
        fontWeight: FontWeight.w700,
        color: scheme.onSurface,
        fontSize: 13,
      ),
      side: BorderSide(color: scheme.outlineVariant),
      selectedColor: scheme.primaryContainer,
      showCheckmark: true,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: radius),
    ),
  );
}

extension StudyContext on BuildContext {
  ColorScheme get c => Theme.of(this).colorScheme;
  TextTheme get t => Theme.of(this).textTheme;
  bool get isDark => Theme.of(this).brightness == Brightness.dark;
  bool get scaled => MediaQuery.textScalerOf(this).scale(14) >= 22;
}

/// Note's Ocean Blue accent ramp, used consistently by the progress grid
/// and exact 10-minute activity chart. Text/semantics convey actual time.
List<Color> studyHeatPalette(BuildContext context) => context.isDark
    ? const [
        Color(0xff203349),
        Color(0xff224d7c),
        Color(0xff478bd6),
        noteBlueDark
      ]
    : const [Color(0xffececef), Color(0xffd1e7ff), Color(0xff70b5ff), noteBlue];
Color studyHeatColor(BuildContext context, double ratio) {
  final palette = studyHeatPalette(context);
  return ratio <= 0
      ? palette[0]
      : ratio < .34
          ? palette[1]
          : ratio < .67
              ? palette[2]
              : palette[3];
}

class HText extends StatelessWidget {
  final String text;
  final double? size;
  final Color? color;
  const HText(this.text, {super.key, this.size, this.color});
  @override
  Widget build(BuildContext context) => Text(
        text,
        style: context.t.headlineSmall?.copyWith(fontSize: size, color: color),
      );
}

class ScreenHeader extends StatelessWidget {
  final String title;
  final bool brand;
  final VoidCallback? back, profile, theme;
  final bool? dark;
  const ScreenHeader(
    this.title, {
    super.key,
    this.brand = false,
    this.back,
    this.profile,
    this.theme,
    this.dark,
  });
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.fromSTEB(16, 4, 16, 4),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              if (back != null)
                IconButton(
                  icon: const StudyIcon(Icons.arrow_back_rounded),
                  tooltip: 'بازگشت',
                  onPressed: back,
                ),
              Expanded(
                child: brand
                    ? Wrap(
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 9,
                        children: [
                          HText('سمپا', size: 25),
                          Text(
                            'STUDY',
                            textDirection: TextDirection.ltr,
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 1.8,
                              color: context.c.primary,
                              height: 1.1,
                            ),
                          ),
                        ],
                      )
                    : HText(title),
              ),
              if (theme != null)
                IconButton(
                  tooltip: 'تغییر تم',
                  onPressed: theme,
                  icon: StudySolar(
                    (dark ?? context.isDark) ? 'sun' : 'moon',
                    size: 23,
                    color: context.c.onSurfaceVariant,
                  ),
                ),
              if (profile != null)
                IconButton(
                  tooltip: 'پروفایل',
                  onPressed: profile,
                  icon: StudySolar(
                    'profile',
                    size: 26,
                    color: context.c.onSurfaceVariant,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 3),
        ],
      ),
    );
  }
}

class Sheet extends StatelessWidget {
  final Widget child;
  final Color? color;
  final EdgeInsetsGeometry padding;
  final BorderSide? border;
  final double radius;
  const Sheet({
    super.key,
    required this.child,
    this.color,
    this.padding = const EdgeInsets.all(16),
    this.border,
    this.radius = 17,
  });
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(
          color: color ?? context.c.surfaceContainerLow,
          borderRadius: BorderRadius.circular(radius),
          border: border == null ? null : Border.fromBorderSide(border!),
        ),
        padding: padding,
        child: child,
      );
}

class PaddedList extends StatelessWidget {
  final List<Widget> children;
  final EdgeInsetsGeometry? padding;
  final ScrollController? controller;
  const PaddedList({
    super.key,
    required this.children,
    this.padding,
    this.controller,
  });
  @override
  Widget build(BuildContext context) => ListView(
        controller: controller,
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: padding ?? const EdgeInsetsDirectional.fromSTEB(18, 9, 18, 24),
        children: children,
      );
}

class Primary extends StatelessWidget {
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final Key? buttonKey;
  const Primary(
    this.label, {
    super.key,
    this.icon,
    this.onPressed,
    this.buttonKey,
  });
  @override
  Widget build(BuildContext context) => SizedBox(
        width: double.infinity,
        child: icon == null
            ? FilledButton(
                key: buttonKey,
                onPressed: onPressed,
                child: Text(label, textAlign: TextAlign.center),
              )
            : FilledButton.icon(
                key: buttonKey,
                onPressed: onPressed,
                icon: StudyIcon(icon),
                label: Text(label, textAlign: TextAlign.center),
              ),
      );
}

class Secondary extends StatelessWidget {
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final Key? buttonKey;
  const Secondary(
    this.label, {
    super.key,
    this.icon,
    this.onPressed,
    this.buttonKey,
  });
  @override
  Widget build(BuildContext context) => SizedBox(
        width: double.infinity,
        child: icon == null
            ? OutlinedButton(
                key: buttonKey,
                onPressed: onPressed,
                child: Text(label, textAlign: TextAlign.center),
              )
            : OutlinedButton.icon(
                key: buttonKey,
                onPressed: onPressed,
                icon: StudyIcon(icon),
                label: Text(label, textAlign: TextAlign.center),
              ),
      );
}

class EmptyState extends StatelessWidget {
  final String title;
  final String? message;
  final IconData icon;
  final Widget? action;
  const EmptyState(
    this.title, {
    super.key,
    this.message,
    this.icon = Icons.inbox_outlined,
    this.action,
  });
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 8),
        child: Column(
          children: [
            Container(
              width: 76,
              height: 76,
              decoration: BoxDecoration(
                color: context.c.primaryContainer,
                shape: BoxShape.circle,
              ),
              child: StudyIcon(icon, size: 34, color: context.c.primary),
            ),
            const SizedBox(height: 18),
            Text(title,
                textAlign: TextAlign.center, style: context.t.titleMedium),
            if (message != null) ...[
              const SizedBox(height: 7),
              Text(
                message!,
                textAlign: TextAlign.center,
                style: context.t.bodySmall,
              ),
            ],
            if (action != null) ...[const SizedBox(height: 20), action!],
          ],
        ),
      );
}

void notice(BuildContext context, String message) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
}

Future<bool> confirm(
  BuildContext context,
  String title,
  String description, {
  String action = 'تأیید',
  bool destructive = false,
}) async =>
    await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Text(description),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('انصراف'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: destructive
                ? FilledButton.styleFrom(
                    backgroundColor: ctx.c.error,
                    foregroundColor: ctx.c.onError,
                  )
                : null,
            child: Text(action),
          ),
        ],
      ),
    ) ??
    false;
Future<String?> askText(
  BuildContext context,
  String title,
  String label, {
  String initial = '',
  String action = 'ثبت',
  int max = 50,
  TextInputType? keyboardType,
  bool obscure = false,
}) async {
  final controller = TextEditingController(text: initial);
  final key = GlobalKey<FormState>();
  final result = await showDialog<String>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: Form(
        key: key,
        child: TextFormField(
          controller: controller,
          autofocus: true,
          maxLength: max,
          keyboardType: keyboardType,
          obscureText: obscure,
          textInputAction: TextInputAction.done,
          decoration: InputDecoration(labelText: label, counterText: ''),
          validator: (v) =>
              v == null || v.trim().isEmpty ? 'این فیلد را تکمیل کنید.' : null,
          onFieldSubmitted: (_) {
            if (key.currentState!.validate())
              Navigator.pop(ctx, controller.text.trim());
          },
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('انصراف'),
        ),
        FilledButton(
          onPressed: () {
            if (key.currentState!.validate())
              Navigator.pop(ctx, controller.text.trim());
          },
          child: Text(action),
        ),
      ],
    ),
  );
  controller.dispose();
  return result;
}

/// Verify mask assets for the full model/pose set before presenting a color
/// control. This guarantees the appearance actually carries to every chair.
class AvatarCatalog {
  final Set<String> assets;
  const AvatarCatalog(this.assets);
  static Future<AvatarCatalog> load() async {
    try {
      final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
      return AvatarCatalog(manifest.listAssets().toSet());
    } catch (_) {
      return const AvatarCatalog({});
    }
  }

  bool has(String name) => assets.contains(name);
  String base(Avatar a, String? pose) => pose == null
      ? 'assets/avatars/model${a.model}.webp'
      : 'assets/poses/model${a.model}_$pose.webp';
  String mask(Avatar a, String field, String? pose) =>
      'assets/masks/model${a.model}${pose == null ? '' : '_$pose'}_$field.webp';
  bool supports(int model, String field) {
    final a = Avatar(model: model);
    return has(mask(a, field, null)) &&
        [
          'study',
          'break',
          'm1',
          'm3',
          'm7',
          'm12',
        ].every((p) => has(mask(a, field, p)));
  }
}

class AvatarVisual extends StatelessWidget {
  final Avatar avatar;
  final String? pose;
  final AvatarCatalog catalog;
  final bool flip;
  final bool decorative;
  const AvatarVisual({
    super.key,
    required this.avatar,
    required this.catalog,
    this.pose,
    this.flip = false,
    this.decorative = true,
  });
  @override
  Widget build(BuildContext context) {
    final effectivePose =
        pose != null && !catalog.has(catalog.base(avatar, pose))
            ? 'study'
            : pose;
    final path = catalog.base(avatar, effectivePose);
    return Semantics(
      excludeSemantics: decorative,
      label: decorative ? null : 'کاراکتر مدل ${fa(avatar.model + 1)}',
      child: LayoutBuilder(
        builder: (ctx, constraints) {
          final ratio = effectivePose == null ? 0.50 : 310 / 350;
          final maxW =
              constraints.maxWidth.isFinite ? constraints.maxWidth : 120.0;
          final maxH = constraints.maxHeight.isFinite
              ? constraints.maxHeight
              : maxW / ratio;
          final w = math.min(maxW, maxH * ratio);
          final h = w / ratio;
          Widget image = SizedBox(
            width: w,
            height: h,
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.asset(
                  path,
                  fit: BoxFit.contain,
                  filterQuality: FilterQuality.medium,
                  excludeFromSemantics: true,
                  errorBuilder: (_, __, ___) => StudyIcon(
                    Icons.person_rounded,
                    color: ctx.c.primary,
                    size: math.min(w, h) * .6,
                  ),
                ),
                for (final layer in [
                  ('skin', avatar.skin, colorsSkin),
                  ('hair', avatar.hair, colorsHair),
                  ('outfit', avatar.outfit, colorsOutfit),
                ])
                  if (layer.$2 > 0 && catalog.supports(avatar.model, layer.$1))
                    Opacity(
                      opacity: .26,
                      child: Image.asset(
                        catalog.mask(avatar, layer.$1, effectivePose),
                        fit: BoxFit.contain,
                        color: layer.$3[layer.$2],
                        colorBlendMode: BlendMode.srcIn,
                        excludeFromSemantics: true,
                        filterQuality: FilterQuality.medium,
                        errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                      ),
                    ),
                if (avatar.accessory > 0)
                  CustomPaint(
                    painter: _BadgePainter(
                      avatar.accessory,
                      effectivePose != null,
                    ),
                  ),
              ],
            ),
          );
          if (flip) image = Transform.flip(flipX: true, child: image);
          return Center(child: image);
        },
      ),
    );
  }
}

class RoomIdentityBadge extends StatelessWidget {
  final int accessory;
  const RoomIdentityBadge(this.accessory, {super.key});
  @override
  Widget build(BuildContext context) =>
      CustomPaint(painter: _BadgePainter(accessory, true));
}

class _BadgePainter extends CustomPainter {
  final int accessory;
  final bool seated;
  const _BadgePainter(this.accessory, this.seated);
  @override
  void paint(Canvas canvas, Size size) {
    // A small external identity charm, independent of body/pose geometry.
    // It is placed beside the character instead of hiding facial features.
    final r = math.max(3.0, math.min(size.width, size.height) * .09);
    final pt = Offset(size.width * (.87), size.height * (seated ? .19 : .16));
    canvas.drawCircle(pt, r, Paint()..color = const Color(0xfff9e7bc));
    final p = Paint()
      ..color = const Color(0xff49394c)
      ..style = PaintingStyle.stroke
      ..strokeWidth = math.max(1.0, r * .17)
      ..strokeCap = StrokeCap.round;
    final path = Path();
    if (accessory == 1) {
      for (int i = 0; i < 10; i++) {
        final a = -math.pi / 2 + i * math.pi / 5;
        final rad = i.isEven ? r * .67 : r * .28;
        final x = pt.dx + math.cos(a) * rad, y = pt.dy + math.sin(a) * rad;
        if (i == 0) {
          path.moveTo(x, y);
        } else {
          path.lineTo(x, y);
        }
      }
      path.close();
    } else if (accessory == 2) {
      path.moveTo(pt.dx + r * .25, pt.dy - r * .62);
      path.quadraticBezierTo(
        pt.dx - r * .8,
        pt.dy - r * .45,
        pt.dx - r * .55,
        pt.dy + r * .4,
      );
      path.quadraticBezierTo(
        pt.dx - r * .2,
        pt.dy + r * .8,
        pt.dx + r * .55,
        pt.dy + r * .3,
      );
      path.quadraticBezierTo(
        pt.dx - r * .15,
        pt.dy + r * .22,
        pt.dx + r * .25,
        pt.dy - r * .62,
      );
    } else if (accessory == 3) {
      path.moveTo(pt.dx, pt.dy + r * .6);
      path.cubicTo(
        pt.dx - r,
        pt.dy - r * .05,
        pt.dx - r * .48,
        pt.dy - r * .85,
        pt.dx,
        pt.dy - r * .25,
      );
      path.cubicTo(
        pt.dx + r * .48,
        pt.dy - r * .85,
        pt.dx + r,
        pt.dy - r * .05,
        pt.dx,
        pt.dy + r * .6,
      );
    } else if (accessory == 4) {
      path.moveTo(pt.dx - r * .55, pt.dy + r * .5);
      path.quadraticBezierTo(
        pt.dx - r * .8,
        pt.dy - r * .6,
        pt.dx + r * .67,
        pt.dy - r * .55,
      );
      path.quadraticBezierTo(
        pt.dx + r * .62,
        pt.dy + r * .62,
        pt.dx - r * .55,
        pt.dy + r * .5,
      );
      path.moveTo(pt.dx - r * .55, pt.dy + r * .5);
      path.lineTo(pt.dx + r * .4, pt.dy - r * .3);
    } else {
      path.moveTo(pt.dx - r * .65, pt.dy + .1 * r);
      path.lineTo(pt.dx - r * .28, pt.dy + .1 * r);
      path.lineTo(pt.dx, pt.dy - r * .48);
      path.lineTo(pt.dx + r * .24, pt.dy + r * .45);
      path.lineTo(pt.dx + r * .65, pt.dy + .1 * r);
    }
    canvas.drawPath(path, p);
  }

  @override
  bool shouldRepaint(covariant _BadgePainter old) =>
      old.accessory != accessory || old.seated != seated;
}

final Map<IconData, String> studyIconNames = {
  Icons.add_circle_outline: 'AddCircle',
  Icons.add_rounded: 'Add',
  Icons.admin_panel_settings_outlined: 'ShieldUser',
  Icons.all_inclusive_rounded: 'ClockCircle',
  Icons.arrow_back_rounded: 'ArrowLeft',
  Icons.bolt_outlined: 'Bolt',
  Icons.bolt_rounded: 'Bolt',
  Icons.calendar_view_week_rounded: 'CalendarRange',
  Icons.check_circle_rounded: 'CheckCircle',
  Icons.check_rounded: 'Check',
  Icons.chevron_left_rounded: 'AltArrowLeft',
  Icons.circle_outlined: 'Circle',
  Icons.close_rounded: 'Close',
  Icons.cloud_outlined: 'Cloud',
  Icons.coffee_outlined: 'CupHot',
  Icons.copy_rounded: 'Copy',
  Icons.dark_mode_outlined: 'Moon',
  Icons.delete_outline_rounded: 'TrashBinMinimalistic',
  Icons.do_not_disturb_on_outlined: 'BellOff',
  Icons.eco_outlined: 'Leaf',
  Icons.edit_outlined: 'Pen',
  Icons.emoji_events_outlined: 'CupStar',
  Icons.expand_less: 'AltArrowUp',
  Icons.file_download_outlined: 'DownloadMinimalistic',
  Icons.flag_outlined: 'Flag',
  Icons.flip_rounded: 'FlipHorizontal',
  Icons.functions_rounded: 'CalculatorMinimalistic',
  Icons.groups_outlined: 'UsersGroupRounded',
  Icons.groups_rounded: 'UsersGroupRounded',
  Icons.inbox_outlined: 'Inbox',
  Icons.info_outline: 'InfoCircle',
  Icons.insights_outlined: 'GraphUp',
  Icons.link_rounded: 'Link',
  Icons.lock_outline: 'Lock',
  Icons.lock_outline_rounded: 'Lock',
  Icons.manage_accounts_outlined: 'UserCog',
  Icons.menu_book_outlined: 'Book',
  Icons.more_vert_rounded: 'MenuDotsVertical',
  Icons.pause_circle_outline_rounded: 'PauseCircle',
  Icons.pause_rounded: 'Pause',
  Icons.person_add_alt_1_outlined: 'UserPlusRounded',
  Icons.person_remove_outlined: 'UserMinusRounded',
  Icons.person_rounded: 'UserRounded',
  Icons.play_arrow_rounded: 'Play',
  Icons.refresh_rounded: 'Restart',
  Icons.remove_rounded: 'Minus',
  Icons.schedule_rounded: 'ClockCircle',
  Icons.science_outlined: 'Flask',
  Icons.self_improvement_rounded: 'Meditation',
  Icons.shield_outlined: 'Shield',
  Icons.star_outline_rounded: 'Star',
  Icons.sync_rounded: 'Refresh',
  Icons.timelapse_rounded: 'Repeat',
  Icons.timer_outlined: 'Stopwatch',
  Icons.timer_rounded: 'Stopwatch',
  Icons.tune_rounded: 'Tuning2',
  Icons.vpn_key_rounded: 'KeyMinimalistic',
  Icons.watch_later_outlined: 'WatchRound',
  Icons.workspace_premium_outlined: 'MedalRibbonStar',
  Icons.keyboard_arrow_down_rounded: 'AltArrowDown',
};

/// Uses real Solar BoldDuotone artwork. IconData is only the existing semantic
/// identifier; the actual dual-tone pixel asset is decoded from assets/solar.
class StudyIcon extends StatelessWidget {
  final IconData? icon;
  final double? size;
  final Color? color;
  const StudyIcon(this.icon, {super.key, this.size, this.color});
  @override
  Widget build(BuildContext context) {
    if (icon == null) return SizedBox.square(dimension: size ?? 24);
    final theme = IconTheme.of(context);
    final tint = (color ?? theme.color ?? context.c.onSurface).withValues(
      alpha: (color ?? theme.color ?? context.c.onSurface).a *
          (theme.opacity ?? 1),
    );
    final dimension = size ?? theme.size ?? 24;
    final name = studyIconNames[icon];
    if (name == null) {
      // Future unmapped icons may not silently change meaning.
      return Icon(icon, size: dimension, color: tint);
    }
    Widget visual = StudySolar(name, size: dimension, color: tint);
    if (icon == Icons.arrow_back_rounded &&
        Directionality.of(context) == TextDirection.rtl) {
      visual = Transform.flip(flipX: true, child: visual);
    }
    return visual;
  }
}

class StudySolar extends StatelessWidget {
  final String name;
  final double size;
  final Color color;
  const StudySolar(this.name, {super.key, this.size = 24, required this.color});
  @override
  Widget build(BuildContext context) => Center(
      widthFactor: 1,
      heightFactor: 1,
      child: SizedBox(
          width: size,
          height: size,
          child: Image.asset('assets/solar/$name.png',
              fit: BoxFit.contain,
              color: color,
              colorBlendMode: BlendMode.srcIn,
              excludeFromSemantics: true,
              filterQuality: FilterQuality.medium,
              errorBuilder: (_, __, ___) =>
                  Icon(Icons.circle_outlined, size: size, color: color))));
}

/// Selected radio/chip semantic remains provided by Flutter; the visual
/// checkmark is the Solar check asset, never a double overlay on mode icons.
Widget solarChoiceChip({
  required Widget label,
  required bool selected,
  required ValueChanged<bool>? onSelected,
  Widget? avatar,
  bool showCheckmark = true,
  BorderSide? side,
  Color? backgroundColor,
  Color? selectedColor,
}) =>
    ChoiceChip(
      label: label,
      selected: selected,
      onSelected: onSelected,
      showCheckmark: false,
      avatar: avatar ??
          (selected && showCheckmark
              ? const StudyIcon(Icons.check_rounded, size: 18)
              : null),
      side: side,
      backgroundColor: backgroundColor,
      selectedColor: selectedColor,
    );

class StudyNav extends StatelessWidget {
  final int index;
  final ValueChanged<int> onTap;
  const StudyNav({super.key, required this.index, required this.onTap});
  static const labels = ['خانه', 'گروه‌ها', 'تمرکز', 'آمار', 'بیشتر'];
  static const icons = ['home', 'groups', 'focus', 'stats', 'more'];
  @override
  Widget build(BuildContext context) => SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 7, 12, 8),
          child: Container(
            decoration: BoxDecoration(
              color: context.c.surfaceContainerLow,
              borderRadius: BorderRadius.circular(32),
              border: Border.all(color: context.c.outlineVariant),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(
                    alpha: context.isDark ? .14 : .055,
                  ),
                  blurRadius: 16,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            padding: const EdgeInsets.all(4),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                for (int i = 0; i < labels.length; i++)
                  Expanded(
                    child: Semantics(
                      selected: index == i,
                      button: true,
                      label: labels[i],
                      child: Material(
                        color: index == i
                            ? (context.isDark
                                ? const Color(0xff203349)
                                : const Color(0xffebf4ff))
                            : Colors.transparent,
                        borderRadius: BorderRadius.circular(25),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(25),
                          onTap: () => onTap(i),
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(
                              minHeight: 56,
                              minWidth: 44,
                            ),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                vertical: 7,
                                horizontal: 1,
                              ),
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  StudySolar(
                                    icons[i],
                                    size: 25,
                                    color: index == i
                                        ? context.c.primary
                                        : context.c.onSurfaceVariant,
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    labels[i],
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w700,
                                      color: index == i
                                          ? context.c.primary
                                          : context.c.onSurfaceVariant,
                                      height: 1.4,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      );
}

/// The same seated avatar used at shared seats, composited into the approved
/// personal study room. The desk layer occludes legs; no network or new art is
/// generated while studying. Its scene is decorative; timer/status remain
/// independently accessible.
class PersonalStudyScene extends StatelessWidget {
  final Avatar avatar;
  final AvatarCatalog catalog;
  final String pose;
  final bool reduceMotion;
  const PersonalStudyScene({
    super.key,
    required this.avatar,
    required this.catalog,
    required this.pose,
    required this.reduceMotion,
  });
  @override
  Widget build(BuildContext context) {
    final animate = !(reduceMotion || MediaQuery.disableAnimationsOf(context));
    Widget visual() => AnimatedSwitcher(
          duration: animate ? const Duration(milliseconds: 260) : Duration.zero,
          child: AvatarVisual(
            key: ValueKey('$pose:${avatar.toJson()}'),
            avatar: avatar,
            catalog: catalog,
            pose: pose,
          ),
        );
    if (!catalog.has('assets/personal/room.webp') ||
        !catalog.has('assets/personal/desk-occlusion.webp')) {
      return visual();
    }
    const ratio = .8;
    return LayoutBuilder(
      builder: (ctx, constraints) {
        final width = math.min(
          constraints.maxWidth,
          constraints.maxHeight * ratio,
        );
        final height = width / ratio;
        final spriteHeight = height * .59;
        final spriteWidth = spriteHeight * 310 / 350;
        return Center(
          child: ClipRRect(
            borderRadius: BorderRadius.circular(15),
            child: SizedBox(
              width: width,
              height: height,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  Image.asset(
                    'assets/personal/room.webp',
                    fit: BoxFit.fill,
                    excludeFromSemantics: true,
                  ),
                  Positioned(
                    left: width * .36 - spriteWidth / 2,
                    top: height * .20,
                    width: spriteWidth,
                    height: spriteHeight,
                    child: visual(),
                  ),
                  Image.asset(
                    'assets/personal/desk-occlusion.webp',
                    fit: BoxFit.fill,
                    excludeFromSemantics: true,
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
