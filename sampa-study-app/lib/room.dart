import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show listEquals;
import 'package:flutter/services.dart';
import 'api.dart';
import 'controller.dart';
import 'design.dart';
import 'models.dart';
import 'group_admin.dart';

// Seat centers in the original 400 x 500 room. The turntable's (0,0,0)
// is the point of contact with the cushion, even when arms or head move.
class _SeatAnchor {
  final double x, y, scale;
  final TableAngle angle;
  const _SeatAnchor(this.x, this.y, this.scale, this.angle);
  bool get far => angle == TableAngle.front || angle == TableAngle.diagonal;
  bool get flip =>
      x > 200 && angle != TableAngle.rear && angle != TableAngle.front;
  double get top => y - scale * 230;
}

const _sixSeats = [
  _SeatAnchor(94, 249, .406, TableAngle.diagonal),
  _SeatAnchor(196, 238, .39, TableAngle.front),
  _SeatAnchor(300, 240, .405, TableAngle.diagonal),
  _SeatAnchor(342, 324, .444, TableAngle.profile),
  _SeatAnchor(211, 361, .457, TableAngle.rear),
  _SeatAnchor(76, 350, .46, TableAngle.nearSide),
];
const _twoSeats = [
  _SeatAnchor(102, 266, .45, TableAngle.diagonal),
  _SeatAnchor(270, 339, .516, TableAngle.rearDiagonal),
];
const _fourSeats = [
  _SeatAnchor(99, 254, .45, TableAngle.diagonal),
  _SeatAnchor(297, 251, .45, TableAngle.diagonal),
  _SeatAnchor(299, 355, .498, TableAngle.rearDiagonal),
  _SeatAnchor(99, 355, .498, TableAngle.rearDiagonal),
];
List<_SeatAnchor> _seatAnchors(int count) => count == 2
    ? _twoSeats
    : count == 4
        ? _fourSeats
        : _sixSeats;

class RoomTablePlan {
  final int index, configuredSlots, physicalSeats;
  final List<Member> members;
  const RoomTablePlan(
      {required this.index,
      required this.configuredSlots,
      required this.physicalSeats,
      required this.members});
  bool slotAllowed(int slot) =>
      slot < configuredSlots || members.any((m) => m.seat % 6 == slot);
  int get present => members.where((m) => m.status != 'offline').length;
}

List<RoomTablePlan> groupTablePlans(StudyGroup group) {
  final capacity = group.preferences.capacity.clamp(2, 20).toInt();
  final indices = <int>{
    for (int i = 0; i < (capacity + 5) ~/ 6; i++) i,
    for (final m in group.members)
      if (m.seat >= 0 && m.seat < 20) m.seat ~/ 6
  }.toList()
    ..sort();
  return [
    for (final index in indices)
      (() {
        final members = group.members
            .where((m) => m.seat >= 0 && m.seat < 20 && m.seat ~/ 6 == index)
            .toList()
          ..sort((a, b) => a.seat.compareTo(b.seat));
        final configured = (capacity - index * 6).clamp(0, 6).toInt();
        var slots = configured;
        for (final m in members) {
          if (m.seat % 6 + 1 > slots) slots = m.seat % 6 + 1;
        }
        return RoomTablePlan(
            index: index,
            configuredSlots: configured,
            physicalSeats: groupLayoutSeats(slots),
            members: members);
      })()
  ];
}

/// The original masks stop at the edge of the tabletop. The front post and
/// armrests are closer to the camera than the knees in the back row.
class _BackFurniture extends CustomClipper<Path> {
  final int chairs;
  const _BackFurniture(this.chairs);

  @override
  Path getClip(Size size) {
    final path = Path();
    if (chairs == 2) {
      path
        ..moveTo(131, 301)
        ..lineTo(171, 301)
        ..lineTo(170, 366)
        ..cubicTo(169, 382, 132, 382, 131, 366)
        ..close()
        ..moveTo(56, 240)
        ..quadraticBezierTo(56, 246, 85, 256)
        ..quadraticBezierTo(99, 260, 100, 274)
        ..lineTo(102, 303)
        ..lineTo(92, 303)
        ..lineTo(90, 275)
        ..quadraticBezierTo(90, 267, 83, 265)
        ..quadraticBezierTo(53, 254, 56, 240)
        ..close();
    } else if (chairs == 4) {
      path
        ..moveTo(58, 237)
        ..quadraticBezierTo(58, 230, 82, 246)
        ..quadraticBezierTo(92, 249, 92, 273)
        ..lineTo(93, 297)
        ..lineTo(84, 297)
        ..lineTo(83, 260)
        ..quadraticBezierTo(84, 255, 75, 251)
        ..quadraticBezierTo(56, 243, 58, 237)
        ..close()
        ..moveTo(338, 229)
        ..quadraticBezierTo(339, 234, 320, 244)
        ..quadraticBezierTo(312, 246, 312, 254)
        ..lineTo(310, 281)
        ..lineTo(303, 282)
        ..lineTo(304, 252)
        ..quadraticBezierTo(304, 242, 311, 240)
        ..quadraticBezierTo(337, 224, 338, 229)
        ..close();
    }
    return path.transform(
        Matrix4.diagonal3Values(size.width / 400, size.height / 500, 1)
            .storage);
  }

  @override
  bool shouldReclip(_BackFurniture oldClipper) => oldClipper.chairs != chairs;
}

/// Camera-space contact shadows follow the seat, never the pose's silhouette.
class _ContactShadows extends CustomPainter {
  final List<_SeatAnchor> seats;
  const _ContactShadows(this.seats);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 400, size.height / 500);
    final paint = Paint();
    void spot(double x, double y, double rx, double ry, int color) {
      canvas.save();
      canvas.translate(x, y);
      canvas.scale(rx, ry);
      paint.shader =
          RadialGradient(colors: [Color(color), const Color(0x001d0c10)])
              .createShader(const Rect.fromLTWH(-1, -1, 2, 2));
      canvas.drawCircle(Offset.zero, 1, paint);
      canvas.restore();
    }

    for (final a in seats) {
      final s = a.scale;
      spot(a.x, a.y + 3, 86 * s, 36 * s, 0x97210909);
      final dx = s * (a.flip ? -1 : 1);
      if (a.angle == TableAngle.diagonal) {
        spot(a.x + 67 * dx, a.y + 122 * s, 64 * s, 27 * s, 0x7d210909);
      } else if (a.angle == TableAngle.profile ||
          a.angle == TableAngle.nearSide) {
        spot(
            a.x + 94 * dx,
            a.y + (a.angle == TableAngle.profile ? 106 : 86) * s,
            54 * s,
            28 * s,
            0x9c210909);
      } else if (a.angle == TableAngle.rearDiagonal) {
        spot(a.x + 70 * dx, a.y + 78 * s, 57 * s, 26 * s, 0x75210909);
      }
    }
  }

  @override
  bool shouldRepaint(_ContactShadows oldDelegate) =>
      !listEquals(seats, oldDelegate.seats);
}

/// The baked chair masks include pieces of the tabletop and even the
/// background between the armrests. Keep those behind the reader, and
/// reveal only the curved backrest and front rail over their lap.
class _FrontFurniture extends CustomClipper<Path> {
  final int chairs;
  const _FrontFurniture(this.chairs);
  @override
  Path getClip(Size size) {
    final path = Path();
    if (chairs == 2) {
      path
        ..moveTo(199, 335)
        ..quadraticBezierTo(207, 309, 231, 323)
        ..lineTo(263, 330)
        ..cubicTo(274, 285, 310, 290, 324, 266)
        ..lineTo(350, 248)
        ..lineTo(365, 440)
        ..lineTo(195, 440)
        ..close();
    } else if (chairs == 4) {
      // The four-seat cutout includes the empty cushion and excludes part
      // of the pink chair's front leg. Trace the visible rails on the room
      // itself, keeping the shoes behind the post and over the cushion.
      path
        ..moveTo(30, 308)
        ..cubicTo(32, 283, 77, 291, 81, 326)
        ..cubicTo(101, 328, 117, 338, 106, 380)
        ..lineTo(96, 423)
        ..lineTo(21, 423)
        ..close()
        ..moveTo(249, 404)
        ..lineTo(258, 351)
        ..quadraticBezierTo(259, 338, 273, 340)
        ..lineTo(301, 351)
        ..cubicTo(304, 318, 339, 283, 359, 299)
        ..lineTo(385, 326)
        ..lineTo(389, 434)
        ..lineTo(303, 434)
        ..lineTo(300, 363)
        ..lineTo(269, 350)
        ..quadraticBezierTo(266, 348, 265, 355)
        ..lineTo(257, 404)
        ..close();
    } else {
      path.addRect(const Rect.fromLTWH(0, 0, 400, 500));
    }
    return path.transform(
        Matrix4.diagonal3Values(size.width / 400, size.height / 500, 1)
            .storage);
  }

  @override
  bool shouldReclip(_FrontFurniture oldClipper) => chairs != oldClipper.chairs;
}

/// Private room layout follows real capacity and stable global seats. Large
/// groups use up to 4 distinct tables; no dummy figures or phantom presence.
class LiveRoom extends StatefulWidget {
  final StudyGroup group;
  final String userId;
  final AvatarCatalog catalog;
  final bool fresh, reduceMotion;
  final Member? localMember;
  const LiveRoom(
      {super.key,
      required this.group,
      required this.userId,
      required this.catalog,
      required this.fresh,
      required this.reduceMotion,
      this.localMember});
  @override
  State<LiveRoom> createState() => _LiveRoomState();
}

class _LiveRoomState extends State<LiveRoom> with WidgetsBindingObserver {
  int? selectedTable;
  bool overview = false;
  Timer? _lightTimer;
  late int light;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    light = effectiveGroupLighting(widget.group.preferences, DateTime.now());
    _lightTimer =
        Timer.periodic(const Duration(minutes: 1), (_) => _refreshLight());
  }

  void _refreshLight() {
    final next =
        effectiveGroupLighting(widget.group.preferences, DateTime.now());
    if (mounted && next != light) setState(() => light = next);
  }

  @override
  void didUpdateWidget(covariant LiveRoom old) {
    super.didUpdateWidget(old);
    if (old.group.id != widget.group.id) {
      selectedTable = null;
      overview = false;
    }
    light = effectiveGroupLighting(widget.group.preferences, DateTime.now());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refreshLight();
  }

  @override
  void dispose() {
    _lightTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final groups = groupTablePlans(widget.group);
    final own = widget.localMember ??
        widget.group.members.where((m) => m.id == widget.userId).firstOrNull;
    final ownTable =
        own == null || own.seat < 0 ? groups.first.index : own.seat ~/ 6;
    final current = groups.firstWhere(
        (t) => t.index == (selectedTable ?? ownTable),
        orElse: () => groups.first);
    final canOverview =
        groups.length > 1 && widget.catalog.has(groupHallAsset(groups.length));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (groups.length > 1) ...[
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final table in groups)
            GroupChoice(
                label:
                    'میز ${fa(table.index + 1)} · ${widget.fresh ? '${fa(table.present)} حاضر' : '${fa(table.members.length)} عضو'}',
                selected: !overview && table.index == current.index,
                onSelected: () => setState(() {
                      selectedTable = table.index;
                      overview = false;
                    })),
          if (canOverview)
            GroupChoice(
                label: 'نمای کتابخانه',
                selected: overview,
                onSelected: () => setState(() => overview = true)),
        ]),
        const SizedBox(height: 10),
      ],
      if (overview && canOverview)
        ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: AspectRatio(
                aspectRatio: .8,
                child: Semantics(
                    image: true,
                    label:
                        'چیدمان ${fa(groups.length)} میز؛ وضعیت هر میز در انتخابگر بالا',
                    child: groupHallArtwork(groups.length, light,
                        fit: BoxFit.cover))))
      else
        _tableScene(context, current),
    ]);
  }

  Widget _tableScene(BuildContext context, RoomTablePlan table) {
    final occupied = <int, Member>{};
    if (widget.fresh) {
      for (final m in table.members) {
        if (m.status != 'offline') occupied[m.seat % 6] = m;
      }
    }
    final own = widget.localMember;
    if (own != null &&
        own.id == widget.userId &&
        own.seat >= 0 &&
        own.seat < 20 &&
        own.seat ~/ 6 == table.index) occupied[own.seat % 6] = own;
    final chairs = actualRoomLayout(widget.catalog, table.physicalSeats),
        anchors = _seatAnchors(chairs),
        prefs = widget.group.preferences;
    return Semantics(
        label: widget.fresh
            ? 'میز ${fa(table.index + 1)}، ${fa(occupied.length)} عضو حاضر. فهرست اعضا در ادامه است.'
            : 'میز مطالعه؛ وضعیت حضور تأیید نشده است.',
        image: true,
        child: ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: AspectRatio(
                aspectRatio: .8,
                child: LayoutBuilder(builder: (ctx, constraints) {
                  final w = constraints.maxWidth, h = constraints.maxHeight;
                  final animate = !(widget.reduceMotion ||
                      MediaQuery.disableAnimationsOf(ctx));
                  Widget room() => RoomArtwork(
                      catalog: widget.catalog,
                      preferences: prefs,
                      chairs: chairs,
                      light: light,
                      fit: BoxFit.fill);
                  Widget seat(int i) {
                    final member = occupied[i];
                    if (member == null) return const SizedBox.shrink();
                    final anchor = anchors[i];
                    final pose = livePose(member.visualSeconds,
                        onBreak: member.status == 'break');
                    final unit = anchor.scale * w / 400;
                    // The rear middle chair looks straight at the camera.
                    // Keep the exact, full-resolution original in this seat.
                    if (anchor.angle == TableAngle.front ||
                        !widget.catalog.has(
                            'assets/table/m${member.avatar.model}_$pose.webp')) {
                      return Positioned.fill(
                          key: ValueKey(member.id),
                          child: SeatedAvatar(
                              avatar: member.avatar,
                              catalog: widget.catalog,
                              pose: pose,
                              cushion: Offset(
                                  w * anchor.x / 400, h * anchor.y / 500),
                              height: 350 * unit,
                              faceRight: anchor.x < 200,
                              animate: animate));
                    }
                    final size = 416 * unit;
                    return Positioned(
                      key: ValueKey(member.id),
                      left: w * anchor.x / 400 - size / 2,
                      top: h * anchor.y / 500 - 262 * unit,
                      width: size,
                      height: size,
                      child: AnimatedSwitcher(
                        duration: animate
                            ? const Duration(milliseconds: 220)
                            : Duration.zero,
                        switchInCurve: Curves.easeOut,
                        switchOutCurve: Curves.easeIn,
                        child: AvatarVisual(
                          key: ValueKey(
                              (member.avatar.model, pose, anchor.angle)),
                          avatar: member.avatar,
                          catalog: widget.catalog,
                          pose: pose,
                          tableAngle: anchor.angle,
                          flip: anchor.flip,
                        ),
                      ),
                    );
                  }

                  Widget row({required bool far}) {
                    final people = Stack(fit: StackFit.expand, children: [
                      for (int i = 0; i < anchors.length; i++)
                        if (anchors[i].far == far) seat(i),
                    ]);
                    if (!far && chairs == 4) {
                      return Stack(fit: StackFit.expand, children: [
                        people,
                        ClipPath(
                            clipper: _FrontFurniture(chairs), child: room()),
                      ]);
                    }
                    // A decoded avatar may arrive before the matching desk
                    // or chair. Never paint its legs over missing furniture.
                    final piece = far ? 'table' : 'chair';
                    final asset = groupRoomAsset(
                        widget.catalog, light, '-$piece-occlusion', chairs);
                    return Image.asset(asset,
                        fit: BoxFit.fill,
                        excludeFromSemantics: true,
                        filterQuality: FilterQuality.medium,
                        gaplessPlayback: true,
                        errorBuilder: (_, __, ___) => people,
                        frameBuilder: (context, layer, frame, _) {
                          final cover = Stack(fit: StackFit.expand, children: [
                            layer,
                            roomStyleLayer(
                                widget.catalog,
                                light,
                                chairs,
                                '-$piece-front-tint',
                                far ? prefs.tableStyle : prefs.chairStyle,
                                far ? tableStyleColors : chairStyleColors)
                          ]);
                          return Stack(fit: StackFit.expand, children: [
                            Opacity(
                                opacity: frame == null ? 0 : 1, child: people),
                            if (far)
                              cover
                            else
                              ClipPath(
                                  clipper: _FrontFurniture(chairs),
                                  child: cover),
                          ]);
                        });
                  }

                  Widget ownTag(int i) {
                    final anchor = anchors[i], x = w * anchor.x / 400;
                    const width = 48.0;
                    return Positioned(
                        top: h * anchor.top / 500 - 16,
                        left:
                            (x - width / 2).clamp(2, w - width - 2).toDouble(),
                        width: width,
                        child: ExcludeSemantics(
                            child: Container(
                                padding: const EdgeInsets.symmetric(
                                    vertical: 3, horizontal: 4),
                                decoration: BoxDecoration(
                                    color: navy,
                                    borderRadius: BorderRadius.circular(11)),
                                child: const Text('شما',
                                    textAlign: TextAlign.center,
                                    textScaler: TextScaler.noScaling,
                                    style: TextStyle(
                                        fontFamily: 'Sahel',
                                        color: Colors.white,
                                        fontSize: 10,
                                        fontWeight: FontWeight.w700)))));
                  }

                  Widget locked(int i) {
                    final anchor = anchors[i];
                    return Positioned(
                        left: (w * anchor.x / 400 - 11)
                            .clamp(2, w - 24)
                            .toDouble(),
                        top: h * (anchor.y - anchor.scale * 54) / 500,
                        child: Semantics(
                            label: 'صندلی خارج از ظرفیت گروه',
                            child: Container(
                                width: 22,
                                height: 22,
                                decoration: BoxDecoration(
                                    color: navy.withValues(alpha: .88),
                                    shape: BoxShape.circle),
                                child: const Icon(Icons.lock_outline,
                                    size: 13, color: Colors.white))));
                  }

                  return Stack(fit: StackFit.expand, children: [
                    ColoredBox(color: ctx.c.surfaceContainerHighest),
                    room(),
                    Positioned.fill(
                        child: IgnorePointer(
                            child: CustomPaint(
                                painter: _ContactShadows([
                      for (int i = 0; i < anchors.length; i++)
                        if (occupied.containsKey(i)) anchors[i]
                    ])))),
                    row(far: true),
                    if (chairs != 6)
                      ClipPath(clipper: _BackFurniture(chairs), child: room()),
                    row(far: false),
                    for (final entry in occupied.entries)
                      if (entry.key < anchors.length &&
                          entry.value.id == widget.userId)
                        ownTag(entry.key),
                    for (int i = 0; i < anchors.length; i++)
                      if (!table.slotAllowed(i)) locked(i),
                  ]);
                }))));
  }
}

class GroupPreview extends StatelessWidget {
  final StudyGroup group;
  final AvatarCatalog catalog;
  final StudyController state;
  final bool fresh;
  final bool compact;
  const GroupPreview(
      {super.key,
      required this.group,
      required this.catalog,
      required this.state,
      required this.fresh,
      this.compact = false});
  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Wrap(
          spacing: 16,
          runSpacing: 4,
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
                fresh
                    ? '${fa(group.activeMembers)} در حال مطالعه'
                    : 'وضعیت حضور نامشخص',
                style: context.t.titleSmall?.copyWith(
                    color: fresh
                        ? context.c.secondary
                        : context.c.onSurfaceVariant)),
            Text(
                fresh
                    ? '${fa(group.members.where((m) => m.status == 'break').length)} استراحت · ${fa(group.members.where((m) => m.status == 'offline').length)} آفلاین'
                    : 'آخرین داده دریافت‌شده',
                style: context.t.bodySmall),
          ]),
      const SizedBox(height: 10),
      if (compact)
        ClipRRect(
            borderRadius: BorderRadius.circular(17),
            child: AspectRatio(
                aspectRatio: 1.55,
                child: group.preferences.capacity > 6 &&
                        catalog
                            .has(groupHallAsset(groupTablePlans(group).length))
                    ? groupHallArtwork(
                        groupTablePlans(group).length,
                        effectiveGroupLighting(
                            group.preferences, DateTime.now()),
                        fit: BoxFit.cover,
                        alignment: const Alignment(0, .3))
                    : RoomArtwork(
                        catalog: catalog,
                        preferences: group.preferences,
                        chairs: groupLayoutSeats(
                            group.preferences.capacity.clamp(2, 6).toInt()),
                        light: effectiveGroupLighting(
                            group.preferences, DateTime.now()))))
      else
        ListenableBuilder(
            listenable: Listenable.merge([state, state.seconds]),
            builder: (_, __) => LiveRoom(
                group: group,
                userId: state.userId,
                catalog: catalog,
                fresh: fresh,
                localMember: state.liveMember(group),
                reduceMotion: state.reduceMotion)),
    ]);
  }
}

class MemberRoster extends StatelessWidget {
  final StudyGroup group;
  final StudyController state;
  final AvatarCatalog catalog;
  final bool fresh;
  const MemberRoster(
      {super.key,
      required this.group,
      required this.state,
      required this.catalog,
      required this.fresh});
  @override
  Widget build(BuildContext context) {
    final members = group.members.toList()
      ..sort((a, b) => a.seat.compareTo(b.seat));
    return LayoutBuilder(builder: (ctx, constraints) {
      final cols = constraints.maxWidth >= 330 && !ctx.scaled ? 2 : 1;
      final width = (constraints.maxWidth - (cols - 1) * 12) / cols;
      return Wrap(spacing: 12, runSpacing: 4, children: [
        for (final member in members)
          SizedBox(
              width: width,
              child: InkWell(
                  borderRadius: BorderRadius.circular(11),
                  onTap: () =>
                      showMember(ctx, member, group, state, fresh, catalog),
                  child: ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 50),
                      child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Row(children: [
                            Container(
                                width: 40,
                                height: 40,
                                decoration: BoxDecoration(
                                    color: ctx.c.surfaceContainerHighest,
                                    borderRadius: BorderRadius.circular(12)),
                                child: Padding(
                                    padding: const EdgeInsets.all(3),
                                    child: AvatarVisual(
                                        avatar: member.avatar,
                                        catalog: catalog))),
                            const SizedBox(width: 8),
                            Expanded(
                                child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                  Text(
                                      member.id == state.userId
                                          ? '${member.alias} (شما)'
                                          : member.alias,
                                      style: ctx.t.titleSmall,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis),
                                  Text(
                                      '${fresh ? member.statusLabel : 'نامشخص'}${member.role == 'member' ? '' : ' · ${groupRoleLabel(member.role)}'}${group.preferences.capacity > 6 && member.seat >= 0 ? ' · میز ${fa(member.seat ~/ 6 + 1)}' : ''}',
                                      style: ctx.t.bodySmall?.copyWith(
                                          color: fresh &&
                                                  member.status == 'studying'
                                              ? ctx.c.secondary
                                              : ctx.c.onSurfaceVariant)),
                                ])),
                            if (member.milestone > 0)
                              Tooltip(
                                  message:
                                      'دستاورد ${fa(member.milestone)} ساعت',
                                  child: Padding(
                                      padding: const EdgeInsetsDirectional.only(
                                          start: 3),
                                      child: Icon(
                                          Icons.workspace_premium_outlined,
                                          size: 20,
                                          color: ctx.c.primary))),
                          ]))))),
      ]);
    });
  }
}

Future<void> showMember(BuildContext context, Member saved, StudyGroup group,
        StudyController state, bool fresh, AvatarCatalog catalog) =>
    showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        builder: (ctx) => ListenableBuilder(
            listenable: Listenable.merge([state, state.seconds]),
            builder: (ctx, _) {
              final own = saved.id == state.userId;
              final member = own ? state.liveMember(group) ?? saved : saved;
              return SafeArea(
                  child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        SizedBox(
                            height: 190,
                            child: AvatarVisual(
                                avatar: member.avatar,
                                catalog: catalog,
                                pose: livePose(member.visualSeconds,
                                    onBreak: member.status == 'break'))),
                        HText(own ? '${member.alias} (شما)' : member.alias),
                        Text(
                            '${fresh ? member.statusLabel : 'وضعیت حضور نامشخص'} · ${groupRoleLabel(member.role)}',
                            style: ctx.t.bodyMedium),
                        const SizedBox(height: 14),
                        if (member.milestone > 0)
                          Sheet(
                              child: Row(children: [
                            Icon(Icons.workspace_premium_outlined,
                                color: ctx.c.primary),
                            const SizedBox(width: 12),
                            Expanded(
                                child: Text(
                                    'دستاورد ${fa(member.milestone)} ساعت · ${milestoneDescription(member.milestone)}'))
                          ])),
                        if (fresh &&
                            member.status != 'offline' &&
                            member.sessionSeconds > 0) ...[
                          const SizedBox(height: 12),
                          Text(
                              'این جلسه: ${timeOf(member.sessionSeconds, secondsAlways: true)}')
                        ],
                        const SizedBox(height: 16),
                        Secondary('بستن', onPressed: () => Navigator.pop(ctx)),
                      ])));
            }));

class GroupsPage extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback onlineAccount;
  final ValueChanged<String> studyInGroup;
  const GroupsPage(
      {super.key,
      required this.state,
      required this.catalog,
      required this.onlineAccount,
      required this.studyInGroup});
  @override
  State<GroupsPage> createState() => _GroupsPageState();
}

class _GroupsPageState extends State<GroupsPage> {
  List<StudyGroup> groups = [];
  List<PendingGroupJoin> pending = [];
  bool loading = false, fresh = false, joinTab = false;
  String? error;
  Timer? poll;
  String lastUser = '';
  StudyController get state => widget.state;
  @override
  void initState() {
    super.initState();
    _changed();
    widget.state.addListener(_changed);
    poll = Timer.periodic(const Duration(seconds: 15), (_) {
      if (state.foreground &&
          mounted &&
          ModalRoute.of(context)?.isCurrent == true &&
          state.cloudReady) unawaited(_reload(silent: true));
    });
  }

  void _changed() {
    if (lastUser != state.userId) {
      lastUser = state.userId;
      groups = [];
      pending = [];
      fresh = false;
      if (state.cloudReady) unawaited(_reload());
    }
  }

  Future<void> _reload({bool silent = false}) async {
    if (!state.cloudReady || loading) return;
    if (mounted) setState(() => loading = true);
    try {
      final result = await state.withApi((api) => api.groupsOverview());
      if (mounted)
        setState(() {
          groups = result.groups;
          pending = result.pending;
          fresh = true;
          error = null;
        });
    } on StudyApiException catch (e) {
      if (mounted)
        setState(() {
          error = e.message;
          fresh = false;
        });
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _open(StudyGroup group) async {
    await Navigator.of(context).push(MaterialPageRoute<void>(
        builder: (_) => GroupRoomScreen(
            state: state,
            catalog: widget.catalog,
            initial: group,
            studyInGroup: widget.studyInGroup)));
    if (mounted) unawaited(_reload());
  }

  Future<void> _create() async {
    final group = await Navigator.push<StudyGroup>(
        context,
        MaterialPageRoute(
            builder: (_) =>
                GroupEditorScreen(state: state, catalog: widget.catalog)));
    if (mounted && group != null) await _open(group);
  }

  Future<void> _join() async {
    final invite = await askText(context, 'پیوستن به میز', 'کد دعوت',
        max: 80, action: 'پیوستن');
    if (invite == null || !mounted) return;
    setState(() => loading = true);
    try {
      final result = await state.withApi((api) => api.requestJoin(invite));
      if (!mounted) return;
      setState(() => loading = false);
      if (result.group != null) {
        await _open(result.group!);
      } else if (result.pending != null) {
        notice(context, 'درخواست عضویت ارسال شد.');
        setState(() => joinTab = true);
        await _reload();
      }
    } on StudyApiException catch (e) {
      if (mounted) notice(context, e.message);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _cancel(PendingGroupJoin request) async {
    if (!await confirm(
            context, 'لغو درخواست', 'درخواست عضویت در ${request.name} لغو شود؟',
            action: 'لغو درخواست', destructive: true) ||
        !mounted) return;
    setState(() => loading = true);
    try {
      await state.withApi((api) => api.cancelGroupJoin(request.groupId));
      if (mounted) {
        notice(context, 'درخواست لغو شد.');
        setState(() => loading = false);
        await _reload();
      }
    } on StudyApiException catch (e) {
      if (mounted) notice(context, e.message);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  void dispose() {
    poll?.cancel();
    state.removeListener(_changed);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!state.cloudReady)
      return PaddedList(children: [
        ClipRRect(
            borderRadius: BorderRadius.circular(24),
            child: AspectRatio(
                aspectRatio: 1.0,
                child: Image.asset('assets/room.webp',
                    alignment: const Alignment(0, .35),
                    fit: BoxFit.cover,
                    excludeFromSemantics: true))),
        const SizedBox(height: 18),
        HText('با هم درس بخونیم', size: 23),
        const SizedBox(height: 6),
        Text(
            state.hasAccount
                ? 'حساب آنلاین را بازیابی کنید. تایمر شخصی در دسترس است.'
                : 'میز مطالعهٔ خصوصی با دوستانت؛ حساب آنلاین اختیاری است.',
            style: context.t.bodyMedium),
        const SizedBox(height: 16),
        Primary(
            state.hasAccount
                ? 'تنظیم حساب آنلاین'
                : 'ساخت یا بازیابی حساب آنلاین',
            icon: Icons.groups_outlined,
            onPressed: widget.onlineAccount),
      ]);
    return RefreshIndicator(
        onRefresh: _reload,
        child: PaddedList(children: [
          Wrap(spacing: 8, children: [
            GroupChoice(
                label: 'میزهای من',
                selected: !joinTab,
                onSelected: () => setState(() => joinTab = false)),
            GroupChoice(
                label: 'پیوستن',
                selected: joinTab,
                onSelected: () => setState(() => joinTab = true))
          ]),
          const SizedBox(height: 12),
          if (error != null)
            Sheet(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  Text(error!, style: context.t.bodyMedium),
                  TextButton(
                      onPressed: loading ? null : _reload,
                      child: const Text('تلاش مجدد')),
                ])),
          if (loading) const LinearProgressIndicator(),
          if (joinTab) ...[
            EmptyState('میز دوستان',
                icon: Icons.vpn_key_rounded,
                message: 'با کد دعوت گروه خصوصی وارد شوید.',
                action: Primary('وارد کردن کد دعوت',
                    onPressed: loading ? null : _join)),
            if (pending.isNotEmpty) ...[
              Text('درخواست‌های عضویت', style: context.t.titleMedium),
              const SizedBox(height: 8),
              for (final req in pending) ...[
                ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                        req.status == 'pending'
                            ? Icons.schedule_rounded
                            : Icons.info_outline,
                        color: context.c.onSurfaceVariant),
                    title: Text(req.name.isEmpty ? 'گروه خصوصی' : req.name),
                    subtitle: Text(req.status == 'pending'
                        ? 'در انتظار تأیید مدیر'
                        : 'رد شده'),
                    trailing: req.status == 'pending'
                        ? IconButton(
                            tooltip: 'لغو درخواست ${req.name}',
                            onPressed:
                                loading || !fresh ? null : () => _cancel(req),
                            icon: const Icon(Icons.close_rounded))
                        : null),
                const Divider()
              ],
            ],
          ] else ...[
            if (groups.isEmpty && !loading)
              EmptyState('هنوز گروهی نداری',
                  icon: Icons.groups_outlined,
                  message: 'یک میز خصوصی بساز یا به گروه دوستت بپیوند.',
                  action: Primary('ساخت گروه خصوصی',
                      icon: Icons.add_rounded,
                      onPressed: loading ? null : _create))
            else
              for (final group in groups) ...[
                GroupPreview(
                    group: group,
                    catalog: widget.catalog,
                    state: state,
                    fresh: fresh,
                    compact: true),
                const SizedBox(height: 12),
                Row(children: [
                  GroupEmblem(preferences: group.preferences),
                  const SizedBox(width: 12),
                  Expanded(
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                        Text(group.name, style: context.t.titleLarge),
                        Text(
                            '${fa(group.members.length)} از ${fa(group.preferences.capacity)} صندلی · ${groupRoleLabel(group.role)}',
                            style: context.t.bodySmall)
                      ]))
                ]),
                if (group.preferences.description.isNotEmpty)
                  Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text(group.preferences.description,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: context.t.bodySmall)),
                const SizedBox(height: 12),
                Primary('ورود به اتاق', onPressed: () => _open(group)),
                const SizedBox(height: 22),
                const Divider(),
                const SizedBox(height: 12),
              ],
            if (groups.isNotEmpty)
              ListTile(
                  contentPadding: EdgeInsets.zero,
                  minTileHeight: 54,
                  leading:
                      Icon(Icons.add_circle_outline, color: context.c.primary),
                  title: const Text('ساخت گروه خصوصی'),
                  trailing: const Icon(Icons.chevron_left_rounded),
                  onTap: loading ? null : _create),
            const Divider(),
            ListTile(
                contentPadding: EdgeInsets.zero,
                minTileHeight: 54,
                leading: Icon(Icons.link_rounded, color: context.c.primary),
                title: const Text('ورود با کد دعوت'),
                trailing: const Icon(Icons.chevron_left_rounded),
                onTap: loading ? null : _join),
          ],
          if (state.pendingCount > 0) ...[
            const SizedBox(height: 10),
            Text('${fa(state.pendingCount)} جلسه در انتظار همگام‌سازی',
                style: context.t.bodySmall)
          ],
        ]));
  }
}

class GroupRoomScreen extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final StudyGroup initial;
  final ValueChanged<String> studyInGroup;
  const GroupRoomScreen(
      {super.key,
      required this.state,
      required this.catalog,
      required this.initial,
      required this.studyInGroup});
  @override
  State<GroupRoomScreen> createState() => _GroupRoomScreenState();
}

class _GroupRoomScreenState extends State<GroupRoomScreen> {
  late StudyGroup group;
  bool fresh = false, loading = false;
  Timer? timer;
  String? error;
  StudyController get state => widget.state;
  @override
  void initState() {
    super.initState();
    group = widget.initial;
    state.addListener(_lifecycleChanged);
    unawaited(_refresh());
    timer = Timer.periodic(const Duration(seconds: 12), (_) {
      if (state.foreground &&
          mounted &&
          ModalRoute.of(context)?.isCurrent == true)
        unawaited(_refresh(silent: true));
    });
  }

  Future<void> _refresh({bool silent = false}) async {
    if (loading) return;
    loading = true;
    if (mounted && !silent) setState(() {});
    try {
      final result = await state.fetchGroup(group.id);
      if (mounted)
        setState(() {
          group = result;
          fresh = true;
          error = null;
        });
    } on StudyApiException catch (e) {
      if (mounted)
        setState(() {
          fresh = false;
          error = e.message;
        });
    } finally {
      loading = false;
      if (mounted && !silent) setState(() {});
    }
  }

  Future<void> _invite() async {
    if (!fresh || !group.canInvite) return;
    await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
                title: const Text('دعوت به گروه'),
                content: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text('کد را فقط برای افراد موردنظر ارسال کنید.',
                      style: ctx.t.bodySmall),
                  const SizedBox(height: 12),
                  SelectableText(group.inviteCode,
                      textDirection: TextDirection.ltr,
                      style: ctx.t.titleLarge),
                ]),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: const Text('بستن')),
                  FilledButton.icon(
                      onPressed: () async {
                        await Clipboard.setData(
                            ClipboardData(text: group.inviteCode));
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (mounted) notice(context, 'کد دعوت کپی شد.');
                      },
                      icon: const Icon(Icons.copy_rounded),
                      label: const Text('کپی'))
                ]));
  }

  Future<void> _leave() async {
    if (!await confirm(
            context,
            'خروج از گروه',
            group.isOwner
                ? 'صندلی شما آزاد می‌شود. در صورت وجود عضو دیگر، مالکیت منتقل خواهد شد.'
                : 'صندلی شما آزاد و حضور شما از این گروه حذف می‌شود.',
            action: 'خروج',
            destructive: true) ||
        !mounted) return;
    try {
      await state.leaveGroup(group.id);
      if (mounted) Navigator.pop(context);
    } on StudyApiException catch (e) {
      if (mounted) notice(context, e.message);
    }
  }

  void _lifecycleChanged() {
    if (!mounted) return;
    if (!state.foreground) {
      setState(() => fresh = false);
    } else if (!fresh && !loading) unawaited(_refresh(silent: true));
  }

  @override
  void dispose() {
    timer?.cancel();
    state.removeListener(_lifecycleChanged);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
          body: SafeArea(
              child: Column(children: [
        ScreenHeader(group.name, back: () => Navigator.pop(context)),
        Expanded(
            child: RefreshIndicator(
                onRefresh: _refresh,
                child: PaddedList(children: [
                  if (error != null) ...[
                    Text(error!,
                        style: context.t.bodySmall
                            ?.copyWith(color: context.c.error)),
                    const SizedBox(height: 8)
                  ],
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    GroupEmblem(preferences: group.preferences),
                    const SizedBox(width: 12),
                    Expanded(
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                          Text(
                              '${fa(group.members.length)} از ${fa(group.preferences.capacity)} صندلی · ${groupRoleLabel(group.role)}',
                              style: context.t.titleSmall),
                          Text(
                              'هدف روزانه: ${durationOf(group.preferences.dailyGoalMinutes * 60)}',
                              style: context.t.bodySmall),
                          if (group.preferences.description.isNotEmpty)
                            Text(group.preferences.description,
                                style: context.t.bodySmall),
                        ])),
                    if (fresh && group.canManage)
                      IconButton(
                          tooltip: 'مدیریت گروه',
                          icon: const Icon(Icons.tune_rounded),
                          onPressed: () async {
                            await Navigator.push<void>(
                                context,
                                MaterialPageRoute(
                                    builder: (_) => GroupManageScreen(
                                        state: state,
                                        catalog: widget.catalog,
                                        initial: group)));
                            if (mounted) await _refresh();
                          }),
                  ]),
                  const SizedBox(height: 14),
                  GroupPreview(
                      group: group,
                      catalog: widget.catalog,
                      state: state,
                      fresh: fresh && state.foreground),
                  const SizedBox(height: 16),
                  Row(children: [
                    Expanded(child: Text('اعضا', style: context.t.titleMedium)),
                    if (fresh && group.canInvite)
                      TextButton.icon(
                          onPressed: _invite,
                          icon: const Icon(Icons.person_add_alt_1_outlined),
                          label: const Text('دعوت'))
                  ]),
                  MemberRoster(
                      group: group,
                      state: state,
                      catalog: widget.catalog,
                      fresh: fresh && state.foreground),
                  const SizedBox(height: 16),
                  const Divider(),
                  if (group.preferences.competitionEnabled)
                    ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(Icons.emoji_events_outlined,
                            color: context.c.primary),
                        title: const Text('رقابت هفتگی'),
                        subtitle: const Text('روزهای فعال و زمان سقف‌دار'),
                        trailing: const Icon(Icons.chevron_left_rounded),
                        onTap: fresh
                            ? () => showWeeklyCompetition(context, group,
                                state.userId, widget.catalog, fresh)
                            : null),
                  const Divider(),
                  TextButton(
                      onPressed: _leave,
                      child: Text('خروج از گروه',
                          style: TextStyle(color: context.c.error))),
                ]))),
        SafeArea(
            top: false,
            child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 6, 18, 12),
                child: Primary(
                    state.session?.groupId == group.id
                        ? 'ادامه جلسه گروهی'
                        : 'شروع مطالعه با گروه',
                    icon: Icons.play_arrow_rounded,
                    onPressed: !fresh && !state.cloudReady
                        ? null
                        : () {
                            if (state.session != null &&
                                state.session?.groupId != group.id) {
                              notice(context, 'ابتدا جلسه فعال را پایان دهید.');
                              return;
                            }
                            Navigator.pop(context);
                            widget.studyInGroup(group.id);
                          }))),
      ])));
}

/// Private, healthy ranking: first consistency, then capped time, never raw
/// all-time hours. Missing server fields are not treated as zeros.
List<Member> weeklyRanking(StudyGroup group) {
  if (!group.preferences.competitionEnabled) return [];
  return group.members
      .where((m) => m.studyDays != null && m.weeklyCappedSeconds != null)
      .toList()
    ..sort((a, b) {
      final day = b.studyDays!.compareTo(a.studyDays!);
      if (day != 0) return day;
      final time = b.weeklyCappedSeconds!.compareTo(a.weeklyCappedSeconds!);
      if (time != 0) return time;
      return a.seat.compareTo(b.seat);
    });
}

Future<void> showWeeklyCompetition(BuildContext context, StudyGroup group,
    String self, AvatarCatalog catalog, bool fresh) {
  final ranked = weeklyRanking(group);
  return showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
          child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
              child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    HText('رقابت هفتگی'),
                    const SizedBox(height: 5),
                    Text('روز فعال: حداقل ۱۰ دقیقه · سقف امتیاز روزانه: ۳ ساعت',
                        style: ctx.t.bodySmall),
                    if (!fresh)
                      Text('آخرین اطلاعات دریافت‌شده', style: ctx.t.bodySmall),
                    const SizedBox(height: 14),
                    if (ranked.isEmpty ||
                        ranked.every((m) =>
                            m.studyDays == 0 && m.weeklyCappedSeconds == 0))
                      const EmptyState('هنوز فعالیت هفته ثبت نشده',
                          icon: Icons.emoji_events_outlined)
                    else
                      for (int i = 0; i < ranked.length; i++) ...[
                        Builder(builder: (ctx) {
                          final m = ranked[i];
                          final rank = ranked.indexWhere((x) =>
                                  x.studyDays == m.studyDays &&
                                  x.weeklyCappedSeconds ==
                                      m.weeklyCappedSeconds) +
                              1;
                          return ListTile(
                              contentPadding: EdgeInsets.zero,
                              leading: SizedBox(
                                  width: 44,
                                  height: 44,
                                  child: AvatarVisual(
                                      avatar: m.avatar, catalog: catalog)),
                              title: Text(
                                  '${fa(rank)}. ${m.alias}${m.id == self ? ' (شما)' : ''}'),
                              subtitle: Text(
                                  '${fa(m.studyDays!)} روز فعال · ${durationOf(m.weeklyCappedSeconds!)}'));
                        }),
                        const Divider(),
                      ],
                    const SizedBox(height: 12),
                    Secondary('بستن', onPressed: () => Navigator.pop(ctx)),
                  ]))));
}
