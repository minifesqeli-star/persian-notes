import 'dart:math' as math;

import 'package:flutter/material.dart';

import 'design.dart';
import 'models.dart';
import 'room.dart';

const entryNight = Color(0xff171528);
const entryGold = Color(0xffffd497);

class StudyWordmark extends StatelessWidget {
  const StudyWordmark({super.key});

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'سمپا استادی',
        excludeSemantics: true,
        child: const Row(mainAxisSize: MainAxisSize.min, children: [
          StudySolar('Book', size: 25, color: entryGold),
          SizedBox(width: 8),
          HText('سمپا', size: 26, color: Colors.white),
          SizedBox(width: 7),
          Text('STUDY',
              textDirection: TextDirection.ltr,
              style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: entryGold,
                  letterSpacing: 1.8)),
        ]),
      );
}

// Illustration only. No account, room membership or presence requests.
final _table = StudyGroup.fromJson({
  'id': 'welcome',
  'capacity': 6,
  'theme': 1,
  'lightingAuto': false,
  'members': [
    for (var i = 0; i < 6; i++)
      {
        'id': 'seat-$i',
        'seat': i,
        'status': 'studying',
        'avatar': {'model': i}
      }
  ],
});

/// Fit the existing room as a single camera plane. The character, desk and
/// foreground all keep their original seating anchors during a camera move.
class EntryScene extends StatelessWidget {
  final AvatarCatalog catalog;
  final Avatar avatar;
  final bool group, award, resting, fade, reduceMotion;
  final Animation<double> motion;
  const EntryScene(
      {super.key,
      required this.catalog,
      this.avatar = const Avatar(),
      this.group = false,
      this.award = false,
      this.resting = false,
      this.fade = false,
      this.reduceMotion = false,
      this.motion = const AlwaysStoppedAnimation(0)});

  @override
  Widget build(BuildContext context) {
    final room = group
        ? LiveRoom(
            group: _table,
            userId: '',
            catalog: catalog,
            fresh: true,
            reduceMotion: reduceMotion)
        : PersonalStudyScene(
            avatar: avatar,
            catalog: catalog,
            pose: award
                ? 'm12'
                : resting
                    ? 'break'
                    : 'study',
            reduceMotion: reduceMotion);
    return ExcludeSemantics(child: ClipRect(child: LayoutBuilder(
      builder: (context, box) {
        final w = box.maxWidth;
        // Keep both outside seats in view on tall, narrow phones.
        final h = group ? math.min(box.maxHeight, w * 1.29) : box.maxHeight;
        final art = SizedBox(width: 400, height: 500, child: room);
        return Stack(fit: StackFit.expand, children: [
          Center(
              child: SizedBox(
                  width: w,
                  height: h,
                  child: ClipRect(
                      child: Stack(fit: StackFit.expand, children: [
                    AnimatedBuilder(
                        animation: motion,
                        child: RepaintBoundary(
                            child: FittedBox(
                                fit: BoxFit.cover,
                                alignment: group
                                    ? Alignment.center
                                    : Alignment(-.46, h < 360 ? -.83 : -.28),
                                child: art)),
                        builder: (_, child) => Transform.scale(
                            alignment: group
                                ? Alignment.center
                                : const Alignment(-.27, -.14),
                            scale: (group
                                    ? 1.045
                                    : award
                                        ? 1.30
                                        : 1.075) +
                                (group ? .012 : .032) *
                                    (1 - math.cos(motion.value * 2 * math.pi)),
                            child: child)),
                    if (fade)
                      const DecoratedBox(
                          decoration: BoxDecoration(
                              gradient: LinearGradient(
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                  colors: [
                            entryNight,
                            Color(0x00171528),
                            Color(0x00171528),
                            entryNight
                          ],
                                  stops: [
                            0,
                            .23,
                            .72,
                            1
                          ]))),
                  ])))),
          const DecoratedBox(
              decoration: BoxDecoration(
                  gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [Color(0xb5171528), Color(0x00171528)],
                      stops: [0, .31]))),
          if (fade)
            RepaintBoundary(child: CustomPaint(painter: _Dust(motion, award))),
        ]);
      },
    )));
  }
}

class _Dust extends CustomPainter {
  final Animation<double> time;
  final bool award;
  _Dust(this.time, this.award) : super(repaint: time);

  @override
  void paint(Canvas canvas, Size size) {
    final brush = Paint();
    for (var i = 0; i < (award ? 32 : 19); i++) {
      final phase = (time.value + i * .38197) % 1;
      final pulse = math.sin(phase * math.pi);
      final x = size.width * ((.08 + i * .7549) % 1) +
          7 * math.sin(phase * 2 * math.pi + i);
      final y = size.height * (.32 + .59 * ((i * .535) % 1) - .22 * phase);
      final center = Offset(x, y);
      brush.color = entryGold.withValues(alpha: .74 * pulse * pulse);
      if (award && i % 4 == 0) {
        final r = (5 + i % 5) * pulse;
        canvas.drawPath(
            Path()
              ..moveTo(x, y - r)
              ..quadraticBezierTo(x, y, x + r * .75, y)
              ..quadraticBezierTo(x, y, x, y + r)
              ..quadraticBezierTo(x, y, x - r * .75, y)
              ..quadraticBezierTo(x, y, x, y - r),
            brush);
      } else {
        canvas.drawCircle(center, .75 + i % 3 * .55, brush);
      }
    }
  }

  @override
  bool shouldRepaint(_Dust old) => time != old.time || award != old.award;
}
