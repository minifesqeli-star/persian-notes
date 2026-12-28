import 'package:material_ui/material_ui.dart';

// Real counseling website tokens: style.css, experience.css, MobileNav.tsx.
class SampaColors {
  const SampaColors(this.dark);
  final bool dark;
  Color get ink => dark ? const Color(0xfffff8ff) : const Color(0xff33203f);
  Color get accent => dark ? const Color(0xffdbabfa) : const Color(0xff833ca9);
  Color get action => dark ? const Color(0xff8c47b3) : const Color(0xff77329e);
  Color get bg => dark ? const Color(0xff1e1228) : const Color(0xfffaf9fc);
  Color get card => dark ? const Color(0xff2a1c35) : Colors.white;
  Color get soft => dark ? const Color(0xff40294e) : const Color(0xfff1eafa);
  Color get muted => dark ? const Color(0xffc8b7d3) : const Color(0xff70647a);
  Color get line => dark ? const Color(0xff4c3657) : const Color(0xffe9e4ed);
  Color get selected => dark ? const Color(0xff5b3772) : const Color(0xff352044);
  static const lime = Color(0xffdcfa69);
  static const white = Color(0xfffff8ff);
}
