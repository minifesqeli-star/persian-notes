import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// Native motion art uses the approved SVG background/geometry and lightweight
/// vector painting, driven by the existing slide clock. No per-frame SVG decode.
class IntroMotionArtwork extends StatelessWidget {
  const IntroMotionArtwork({super.key, required this.slide, required this.dark,
    required this.reduced, required this.progress});
  final int slide;
  final bool dark, reduced;
  final Animation<double> progress;

  @override
  Widget build(BuildContext context) {
    final theme = dark ? 'dark' : 'light';
    final suffix = !reduced && slide != 0 ? '-motion-base' : '';
    return RepaintBoundary(
      key: ValueKey('intro-motion-frame-$slide'),
      child: Stack(fit: StackFit.expand, children: [
        SvgPicture.asset('assets/intro/$slide-$theme$suffix.svg',
          fit: BoxFit.fill, excludeFromSemantics: true),
        if (!reduced)
          CustomPaint(painter: _ScenePainter(slide: slide, dark: dark, progress: progress)),
      ]),
    );
  }
}

class _ScenePainter extends CustomPainter {
  _ScenePainter({required this.slide, required this.dark, required this.progress})
    : super(repaint: progress);
  final int slide;
  final bool dark;
  final Animation<double> progress;
  Color get accent => dark ? const Color(0xffdcfa69) : const Color(0xff77329e);
  Color get background => dark ? const Color(0xff281137) : const Color(0xfff8f4fb);
  static const ink = Color(0xff281137);
  static const white = Color(0xfffff8ff);
  Paint fill(Color c) => Paint()..color = c;
  Paint stroke(Color c, double width) => Paint()
    ..color = c..style = PaintingStyle.stroke..strokeWidth = width
    ..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round;

  @override
  void paint(Canvas canvas, Size size) {
    final t = progress.value;
    canvas.save();
    canvas.scale(size.width / 390, size.height / 844);
    if (slide == 0) {
      _route(canvas, t);
    } else if (slide == 1) {
      _calendar(canvas, t);
    } else {
      _lens(canvas, t);
    }
    canvas.restore();
  }

  // A luminous progress marker follows the exact approved stepped path.
  void _route(Canvas c, double t) {
    final path = Path()..moveTo(0, 596)..lineTo(90, 596)
      ..quadraticBezierTo(104,596,104,582)..lineTo(104,491)
      ..quadraticBezierTo(104,478,118,478)..lineTo(204,478)
      ..quadraticBezierTo(219,478,219,463)..lineTo(219,353)
      ..quadraticBezierTo(219,337,235,337)..lineTo(329,337)
      ..quadraticBezierTo(345,337,345,321)..lineTo(345,288)..lineTo(390,288);
    final metric = path.computeMetrics().first;
    final location = metric.getTangentForOffset(metric.length * t)?.position;
    if (location == null) return;
    final edge = (math.sin(math.pi * t) * 2.5).clamp(0.0,1.0).toDouble();
    c.drawCircle(location, 13, fill(accent.withValues(alpha:.22 * edge)));
    c.drawCircle(location, 7, fill(accent.withValues(alpha:edge)));
    c.drawCircle(location, 3, fill(background.withValues(alpha:edge)));
    for (final (i, p) in const [(0,Offset(104,543)),(1,Offset(219,406)),(2,Offset(345,288))]) {
      final wave = (math.sin(2 * math.pi * t - i * 1.8) + 1) / 2;
      c.drawCircle(p, 23 + 7 * wave, stroke(accent.withValues(alpha:.13 + .24 * (1-wave)),1.6));
    }
  }

  // The calendar plane and binding remain static. The three date cells
  // fill right-to-left, with their check paths actually drawing on.
  void _calendar(Canvas c, double t) {
    for (var i = 0; i < 4; i++) {
      final x = i == 3 ? 224.0 : 224.0 - i * 73;
      final y = i == 3 ? 437.0 : 371.0;
      final amount = Curves.easeOutCubic.transform(((t - .08 - i * .15) / .20).clamp(0.0,1.0).toDouble());
      if (amount <= 0) continue;
      final color = i == 3
        ? (dark ? const Color(0xff9b78c0) : const Color(0xffc5abdb))
        : (dark ? const Color(0xffdcfa69) : const Color(0xffddfa77));
      final center = Offset(x+30.5,y+26.5);
      c.save();
      c.translate(center.dx,center.dy);
      c.scale(.82 + .18*amount);
      c.translate(-center.dx,-center.dy);
      c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x,y,61,53),const Radius.circular(11)),fill(color.withValues(alpha:amount)));
      final mark = Path()..moveTo(x+18,y+26);
      if (i == 3) {mark.lineTo(x+43,y+26);}
      else {mark..lineTo(x+27,y+35)..lineTo(x+43,y+17);}
      final pathMetric = mark.computeMetrics().first;
      c.drawPath(pathMetric.extractPath(0,pathMetric.length * amount),stroke(ink,4));
      c.restore();
    }
  }

  void _chart(Canvas c) {
    final axis = dark ? const Color(0xff9473aa) : const Color(0xff9b83b0);
    final bar = dark ? const Color(0xff65427f) : const Color(0xffb596ce);
    final last = dark ? const Color(0xff9a78bd) : const Color(0xffc5abdb);
    c.drawPath(Path()..moveTo(333,599)..lineTo(57,599)..lineTo(57,308),stroke(axis.withValues(alpha:.65),1.5));
    for (final (x,y) in const [(76.0,505.0),(139.0,448.0),(202.0,477.0),(265.0,386.0)]) {
      c.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x,y,44,599-y),const Radius.circular(9)),fill(x==265?last:bar));
    }
    c.drawPath(Path()..moveTo(57,537)..lineTo(98,481)..lineTo(161,424)
      ..lineTo(224,453)..lineTo(287,362)..lineTo(328,330),stroke(accent,4));
    c.drawCircle(const Offset(224,453),6,fill(accent));
  }

  // The glass moves relative to the stationary chart. Its circular clip
  // magnifies the actual chart about the lens center, not a sliding image.
  void _lens(Canvas c, double t) {
    final w = 2 * math.pi * t;
    final center = Offset(224 + 25 * math.sin(w),422 - 19 * math.sin(w));
    final shadow = dark ? const Color(0xff10091b) : const Color(0xff66427e);
    final handleStart = center + const Offset(54,54);
    c.drawLine(handleStart,center+const Offset(107,107),stroke(shadow.withValues(alpha:.30),26));
    c.drawLine(handleStart,center+const Offset(108,108),stroke(accent,18));
    c.drawLine(center+const Offset(66,66),center+const Offset(102,102),stroke(white.withValues(alpha:.2),3));
    c.save();
    c.clipPath(Path()..addOval(Rect.fromCircle(center:center,radius:76)));
    c.drawCircle(center,76,fill(background.withValues(alpha:.92)));
    c.save();
    c.translate(center.dx,center.dy);
    c.scale(1.37);
    c.translate(-center.dx,-center.dy);
    _chart(c);
    c.restore();
    c.drawArc(Rect.fromCircle(center:center,radius:65),3.57,.82,false,stroke(white.withValues(alpha:.23),5));
    c.restore();
    c.drawCircle(center,77,stroke(shadow.withValues(alpha:.30),12));
    c.drawCircle(center,77,stroke(accent,6));
    c.drawCircle(center,71,stroke(white.withValues(alpha:.32),1.5));
  }

  @override bool shouldRepaint(covariant _ScenePainter old) =>
    old.slide != slide || old.dark != dark || old.progress != progress;
}
