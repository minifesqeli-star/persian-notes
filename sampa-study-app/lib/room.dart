import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'controller.dart';
import 'design.dart';
import 'models.dart';
import 'group_admin.dart';
import 'table_atlas.dart';

/// Art coordinate space is 400×500 for every real room backdrop. Seating
/// registers on the chair cushion, not the sprite center or cropped bounds.
class _SeatAnchor {
  final double x, y, scale;
  final TableAngle angle;
  const _SeatAnchor(this.x, this.y, this.scale, this.angle);
  bool get far => angle == TableAngle.front || angle == TableAngle.diagonal;
  bool get flip =>
      x > 200 && angle != TableAngle.front && angle != TableAngle.rear;
  String? get direction => roomAtlasDirection(angle, flip);
}

const _sixSeats = [
  _SeatAnchor(94, 249, .406, TableAngle.diagonal),
  _SeatAnchor(196, 238, .390, TableAngle.front),
  _SeatAnchor(300, 240, .405, TableAngle.diagonal),
  // Side chairs are offset just away from the table's wood posts. The
  // complete generated pose stays intact, even when knees extend inward.
  _SeatAnchor(349, 324, .430, TableAngle.profile),
  _SeatAnchor(211, 361, .457, TableAngle.rear),
  _SeatAnchor(62, 350, .420, TableAngle.nearSide),
];
const _twoSeats = [
  _SeatAnchor(102, 266, .45, TableAngle.diagonal),
  _SeatAnchor(270, 339, .50, TableAngle.rearDiagonal),
];
const _fourSeats = [
  _SeatAnchor(99, 254, .45, TableAngle.diagonal),
  _SeatAnchor(297, 251, .45, TableAngle.diagonal),
  _SeatAnchor(303, 355, .485, TableAngle.rearDiagonal),
  _SeatAnchor(95, 355, .485, TableAngle.rearDiagonal),
];
List<_SeatAnchor> _seatAnchors(int count) => count == 2
    ? _twoSeats
    : count == 4
        ? _fourSeats
        : _sixSeats;

class RoomTablePlan {
  final int index, configuredSlots, physicalSeats;
  final List<Member> members;
  const RoomTablePlan({
    required this.index,
    required this.configuredSlots,
    required this.physicalSeats,
    required this.members,
  });
  bool slotAllowed(int slot) =>
      slot < configuredSlots || members.any((m) => m.seat % 6 == slot);
  int get present => members.where((m) => m.status != 'offline').length;
}

List<RoomTablePlan> groupTablePlans(StudyGroup group) {
  final capacity = group.preferences.capacity.clamp(2, 20).toInt();
  final indices = <int>{
    for (int i = 0; i < (capacity + 5) ~/ 6; i++) i,
    for (final m in group.members)
      if (m.seat >= 0 && m.seat < 20) m.seat ~/ 6,
  }.toList()
    ..sort();
  return [
    for (final index in indices)
      (() {
        final members = group.members
            .where(
              (m) => m.seat >= 0 && m.seat < 20 && m.seat ~/ 6 == index,
            )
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
          members: members,
        );
      })(),
  ];
}

/// Private room layout follows real capacity and stable global seats. Large
/// groups use up to 4 distinct tables; no dummy figures or phantom presence.
class LiveRoom extends StatefulWidget {
  final StudyGroup group;
  final String userId;
  final AvatarCatalog catalog;
  final bool fresh, reduceMotion;
  final bool previewUnapprovedSelectors;
  final Member? localMember;
  const LiveRoom({
    super.key,
    required this.group,
    required this.userId,
    required this.catalog,
    required this.fresh,
    required this.reduceMotion,
    this.previewUnapprovedSelectors = false,
    this.localMember,
  });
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
    _lightTimer = Timer.periodic(
      const Duration(minutes: 1),
      (_) => _refreshLight(),
    );
  }

  void _refreshLight() {
    final next = effectiveGroupLighting(
      widget.group.preferences,
      DateTime.now(),
    );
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
      orElse: () => groups.first,
    );
    final canOverview =
        groups.length > 1 && widget.catalog.has(groupHallAsset(groups.length));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (groups.length > 1) ...[
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final table in groups)
                GroupChoice(
                  label:
                      'میز ${fa(table.index + 1)} · ${widget.fresh ? '${fa(table.present)} حاضر' : '${fa(table.members.length)} عضو'}',
                  selected: !overview && table.index == current.index,
                  onSelected: () => setState(() {
                    selectedTable = table.index;
                    overview = false;
                  }),
                ),
              if (canOverview)
                GroupChoice(
                  label: 'نمای کتابخانه',
                  selected: overview,
                  onSelected: () => setState(() => overview = true),
                ),
            ],
          ),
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
                child: groupHallArtwork(
                  groups.length,
                  light,
                  fit: BoxFit.cover,
                ),
              ),
            ),
          )
        else
          _tableScene(context, current),
      ],
    );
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
          child: LayoutBuilder(
            builder: (ctx, constraints) {
              final w = constraints.maxWidth, h = constraints.maxHeight;
              String furnitureAsset(String suffix) {
                final original =
                    groupRoomAsset(widget.catalog, light, suffix, chairs);
                if (chairs != 6 &&
                    ['-chair-occlusion', '-chair-front-tint']
                        .contains(suffix)) {
                  final leaf = original
                      .split('/')
                      .last
                      .replaceFirst('.webp', '-clean.webp');
                  final cleaned = 'assets/table-full/$leaf';
                  if (widget.catalog.has(cleaned)) return cleaned;
                }
                return original;
              }

              Widget texture(String suffix) => Positioned.fill(
                  child: roomArtworkLayer(furnitureAsset(suffix)));
              Widget tint(String suffix, int style, List<Color> colors) {
                final path = furnitureAsset(suffix);
                // Keep the 0.1.2 room personalization, but use the same
                // clean physical furniture alpha for its foreground tint.
                if (suffix == '-chair-front-tint' &&
                    chairs != 6 &&
                    style > 0 &&
                    widget.catalog.has(path)) {
                  return Positioned.fill(
                      child: Opacity(
                          opacity: .34,
                          child: ColorFiltered(
                              colorFilter: ColorFilter.mode(
                                  colors[style], BlendMode.modulate),
                              child: roomArtworkLayer(path))));
                }
                return Positioned.fill(
                    child: roomStyleLayer(
                        widget.catalog, light, chairs, suffix, style, colors));
              }

              String memberPose(Member member) => poseName(member.visualSeconds,
                  onBreak: member.status == 'break');
              RoomAtlasSpec? atlasFor(Member member, _SeatAnchor anchor) =>
                  roomAtlases['${member.avatar.model}/${anchor.direction}'];
              double seatTop(int i) {
                final a = anchors[i], m = occupied[i];
                final height = 350 * a.scale * w / 400;
                final frame =
                    m == null ? null : atlasFor(m, a)?.frame(memberPose(m));
                final pelvis = frame?.pelvis.dy ?? .70;
                return h * a.y / 500 -
                    (frame?.canvasHeight(height) ?? height) * pelvis;
              }

              Widget seat(int i) {
                final member = occupied[i];
                if (member == null) return const SizedBox.shrink();
                final anchor = anchors[i];
                final pose = memberPose(member);
                final height = 350 * anchor.scale * w / 400;
                final atlas = atlasFor(member, anchor);
                final cushion = Offset(w * anchor.x / 400, h * anchor.y / 500);
                if (anchor.angle == TableAngle.front) {
                  // The center far chair shows the original unmirrored
                  // true front pose. No generated angle or transform.
                  final hip = originalFrontPelvis(member.avatar.model, pose);
                  final width = height * 310 / 350;
                  return Positioned(
                      left: cushion.dx - width * hip.dx,
                      top: cushion.dy - height * hip.dy,
                      width: width,
                      height: height,
                      key: ValueKey(member.id),
                      child: AvatarVisual(
                          avatar: member.avatar,
                          catalog: widget.catalog,
                          pose: pose,
                          flip: false));
                }
                if (atlas == null || !widget.catalog.has(atlas.image)) {
                  // Explicit staged missing-art indicator: never substitute
                  // an incorrect or mirrored camera direction.
                  return Positioned(
                      left: cushion.dx - 15,
                      top: cushion.dy - 48,
                      width: 30,
                      height: 30,
                      key: ValueKey(member.id),
                      child: Semantics(
                          label: 'نمای این کاراکتر هنوز آماده نیست',
                          child: Container(
                              decoration: BoxDecoration(
                                  color: navy.withValues(alpha: .8),
                                  shape: BoxShape.circle),
                              child: const StudyIcon(
                                  Icons.person_outline_rounded,
                                  color: Colors.white,
                                  size: 16))));
                }
                final frame = atlas.frame(pose);
                final canvasHeight = frame.canvasHeight(height),
                    width = canvasHeight * frame.aspect;
                return Positioned(
                    key: ValueKey(member.id),
                    left: cushion.dx - width * frame.pelvis.dx,
                    top: cushion.dy - canvasHeight * frame.pelvis.dy,
                    width: width,
                    height: canvasHeight,
                    child: RoomAtlasVisual(
                        spec: atlas,
                        frame: frame,
                        avatar: member.avatar,
                        previewUnapprovedSelectors:
                            widget.previewUnapprovedSelectors ||
                                qaAtlasPreview));
              }

              Widget ownTag(int i) {
                final anchor = anchors[i], x = w * anchor.x / 400;
                const width = 48.0;
                return Positioned(
                  top: seatTop(i) - 14,
                  left: (x - width / 2).clamp(2, w - width - 2).toDouble(),
                  width: width,
                  child: ExcludeSemantics(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        vertical: 3,
                        horizontal: 4,
                      ),
                      decoration: BoxDecoration(
                        color: navy,
                        borderRadius: BorderRadius.circular(11),
                      ),
                      child: const Text(
                        'شما',
                        textAlign: TextAlign.center,
                        textScaler: TextScaler.noScaling,
                        style: TextStyle(
                          fontFamily: 'Sahel',
                          color: Colors.white,
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                );
              }

              Widget locked(int i) {
                final anchor = anchors[i];
                return Positioned(
                  left: (w * anchor.x / 400 - 11).clamp(2, w - 24).toDouble(),
                  top: h * (anchor.y - 20) / 500,
                  child: Semantics(
                    label: 'صندلی خارج از ظرفیت گروه',
                    child: Container(
                      width: 22,
                      height: 22,
                      decoration: BoxDecoration(
                        color: navy.withValues(alpha: .88),
                        shape: BoxShape.circle,
                      ),
                      child: const StudyIcon(
                        Icons.lock_outline,
                        size: 13,
                        color: Colors.white,
                      ),
                    ),
                  ),
                );
              }

              return Stack(
                fit: StackFit.expand,
                children: [
                  ColoredBox(color: ctx.c.surfaceContainerHighest),
                  texture(''),
                  tint('-room-tint', prefs.roomStyle, roomStyleColors),
                  tint('-table-tint', prefs.tableStyle, tableStyleColors),
                  tint('-chair-tint', prefs.chairStyle, chairStyleColors),
                  for (int i = 0; i < anchors.length; i++)
                    if (anchors[i].far) seat(i),
                  texture('-table-occlusion'),
                  tint('-table-front-tint', prefs.tableStyle, tableStyleColors),
                  for (int i = 0; i < anchors.length; i++)
                    if (!anchors[i].far) seat(i),
                  texture('-chair-occlusion'),
                  tint('-chair-front-tint', prefs.chairStyle, chairStyleColors),
                  for (final entry in occupied.entries)
                    if (entry.key < anchors.length &&
                        entry.value.id == widget.userId)
                      ownTag(entry.key),
                  for (int i = 0; i < anchors.length; i++)
                    if (!table.slotAllowed(i)) locked(i),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class GroupPreview extends StatelessWidget {
  final StudyGroup group;
  final AvatarCatalog catalog;
  final StudyController state;
  final bool fresh;
  final bool compact;
  const GroupPreview({
    super.key,
    required this.group,
    required this.catalog,
    required this.state,
    required this.fresh,
    this.compact = false,
  });
  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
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
                color: fresh ? context.c.secondary : context.c.onSurfaceVariant,
              ),
            ),
            Text(
              fresh
                  ? '${fa(group.members.where((m) => m.status == 'break').length)} استراحت · ${fa(group.members.where((m) => m.status == 'offline').length)} آفلاین'
                  : 'آخرین داده دریافت‌شده',
              style: context.t.bodySmall,
            ),
          ],
        ),
        const SizedBox(height: 10),
        if (compact)
          ClipRRect(
            borderRadius: BorderRadius.circular(17),
            child: AspectRatio(
              aspectRatio: 1.55,
              child: group.preferences.capacity > 6 &&
                      catalog.has(groupHallAsset(groupTablePlans(group).length))
                  ? groupHallArtwork(
                      groupTablePlans(group).length,
                      effectiveGroupLighting(group.preferences, DateTime.now()),
                      fit: BoxFit.cover,
                      alignment: const Alignment(0, .3),
                    )
                  : RoomArtwork(
                      catalog: catalog,
                      preferences: group.preferences,
                      chairs: groupLayoutSeats(
                        group.preferences.capacity.clamp(2, 6).toInt(),
                      ),
                      light: effectiveGroupLighting(
                        group.preferences,
                        DateTime.now(),
                      ),
                    ),
            ),
          )
        else
          LiveRoom(
            group: group,
            userId: state.userId,
            catalog: catalog,
            fresh: fresh,
            reduceMotion: state.reduceMotion,
          ),
      ],
    );
  }
}

class MemberRoster extends StatelessWidget {
  final StudyGroup group;
  final StudyController state;
  final AvatarCatalog catalog;
  final bool fresh;
  const MemberRoster({
    super.key,
    required this.group,
    required this.state,
    required this.catalog,
    required this.fresh,
  });
  @override
  Widget build(BuildContext context) {
    final members = group.members.toList()
      ..sort((a, b) => a.seat.compareTo(b.seat));
    return LayoutBuilder(
      builder: (ctx, constraints) {
        final cols = constraints.maxWidth >= 330 && !ctx.scaled ? 2 : 1;
        final width = (constraints.maxWidth - (cols - 1) * 12) / cols;
        return Wrap(
          spacing: 12,
          runSpacing: 4,
          children: [
            for (final member in members)
              SizedBox(
                width: width,
                child: InkWell(
                  borderRadius: BorderRadius.circular(11),
                  onTap: () => showMember(
                    ctx,
                    member,
                    member.id == state.userId,
                    fresh,
                    catalog,
                  ),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 50),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(
                        children: [
                          Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(
                              color: ctx.c.surfaceContainerHighest,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(3),
                              child: AvatarVisual(
                                avatar: member.avatar,
                                catalog: catalog,
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  member.id == state.userId
                                      ? '${member.alias} (شما)'
                                      : member.alias,
                                  style: ctx.t.titleSmall,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                Text(
                                  '${fresh ? member.statusLabel : 'نامشخص'}${member.role == 'member' ? '' : ' · ${groupRoleLabel(member.role)}'}${group.preferences.capacity > 6 && member.seat >= 0 ? ' · میز ${fa(member.seat ~/ 6 + 1)}' : ''}',
                                  style: ctx.t.bodySmall?.copyWith(
                                    color: fresh && member.status == 'studying'
                                        ? ctx.c.secondary
                                        : ctx.c.onSurfaceVariant,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (member.milestone > 0)
                            Tooltip(
                              message: 'دستاورد ${fa(member.milestone)} ساعت',
                              child: Padding(
                                padding: const EdgeInsetsDirectional.only(
                                  start: 3,
                                ),
                                child: StudyIcon(
                                  Icons.workspace_premium_outlined,
                                  size: 20,
                                  color: ctx.c.primary,
                                ),
                              ),
                            ),
                        ],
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
}

Future<void> showMember(
  BuildContext context,
  Member member,
  bool own,
  bool fresh,
  AvatarCatalog catalog,
) =>
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: 190,
                child: AvatarVisual(
                  avatar: member.avatar,
                  catalog: catalog,
                  pose: poseName(
                    member.visualSeconds,
                    onBreak: member.status == 'break',
                  ),
                ),
              ),
              HText(own ? '${member.alias} (شما)' : member.alias),
              Text(
                '${fresh ? member.statusLabel : 'وضعیت حضور نامشخص'} · ${groupRoleLabel(member.role)}',
                style: ctx.t.bodyMedium,
              ),
              const SizedBox(height: 14),
              if (member.milestone > 0)
                Sheet(
                  child: Row(
                    children: [
                      StudyIcon(
                        Icons.workspace_premium_outlined,
                        color: ctx.c.primary,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          'دستاورد ${fa(member.milestone)} ساعت · ${milestoneDescription(member.milestone)}',
                        ),
                      ),
                    ],
                  ),
                ),
              if (fresh &&
                  member.status != 'offline' &&
                  member.sessionSeconds > 0) ...[
                const SizedBox(height: 12),
                Text('این جلسه: ${durationOf(member.sessionSeconds)}'),
              ],
              const SizedBox(height: 16),
              Secondary('بستن', onPressed: () => Navigator.pop(ctx)),
            ],
          ),
        ),
      ),
    );

class GroupsPage extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback onlineAccount;
  final ValueChanged<String> studyInGroup;
  const GroupsPage({
    super.key,
    required this.state,
    required this.catalog,
    required this.onlineAccount,
    required this.studyInGroup,
  });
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
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => GroupRoomScreen(
          state: state,
          catalog: widget.catalog,
          initial: group,
          studyInGroup: widget.studyInGroup,
        ),
      ),
    );
    if (mounted) unawaited(_reload());
  }

  Future<void> _create() async {
    final group = await Navigator.push<StudyGroup>(
      context,
      MaterialPageRoute(
        builder: (_) =>
            GroupEditorScreen(state: state, catalog: widget.catalog),
      ),
    );
    if (mounted && group != null) await _open(group);
  }

  Future<void> _join() async {
    final invite = await askText(
      context,
      'پیوستن به میز',
      'کد دعوت',
      max: 80,
      action: 'پیوستن',
    );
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
          context,
          'لغو درخواست',
          'درخواست عضویت در ${request.name} لغو شود؟',
          action: 'لغو درخواست',
          destructive: true,
        ) ||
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
      return PaddedList(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(24),
            child: AspectRatio(
              aspectRatio: 1.0,
              child: Image.asset(
                'assets/room.webp',
                alignment: const Alignment(0, .35),
                fit: BoxFit.cover,
                excludeFromSemantics: true,
              ),
            ),
          ),
          const SizedBox(height: 18),
          HText('با هم درس بخونیم', size: 23),
          const SizedBox(height: 6),
          Text(
            state.hasAccount
                ? 'حساب آنلاین را بازیابی کنید. تایمر شخصی در دسترس است.'
                : 'میز مطالعهٔ خصوصی با دوستانت؛ حساب آنلاین اختیاری است.',
            style: context.t.bodyMedium,
          ),
          const SizedBox(height: 16),
          Primary(
            state.hasAccount
                ? 'تنظیم حساب آنلاین'
                : 'ساخت یا بازیابی حساب آنلاین',
            icon: Icons.groups_outlined,
            onPressed: widget.onlineAccount,
          ),
        ],
      );
    return RefreshIndicator(
      onRefresh: _reload,
      child: PaddedList(
        children: [
          Wrap(
            spacing: 8,
            children: [
              GroupChoice(
                label: 'میزهای من',
                selected: !joinTab,
                onSelected: () => setState(() => joinTab = false),
              ),
              GroupChoice(
                label: 'پیوستن',
                selected: joinTab,
                onSelected: () => setState(() => joinTab = true),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (error != null)
            Sheet(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(error!, style: context.t.bodyMedium),
                  TextButton(
                    onPressed: loading ? null : _reload,
                    child: const Text('تلاش مجدد'),
                  ),
                ],
              ),
            ),
          if (loading) const LinearProgressIndicator(),
          if (joinTab) ...[
            EmptyState(
              'میز دوستان',
              icon: Icons.vpn_key_rounded,
              message: 'با کد دعوت گروه خصوصی وارد شوید.',
              action: Primary(
                'وارد کردن کد دعوت',
                onPressed: loading ? null : _join,
              ),
            ),
            if (pending.isNotEmpty) ...[
              Text('درخواست‌های عضویت', style: context.t.titleMedium),
              const SizedBox(height: 8),
              for (final req in pending) ...[
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: StudyIcon(
                    req.status == 'pending'
                        ? Icons.schedule_rounded
                        : Icons.info_outline,
                    color: context.c.onSurfaceVariant,
                  ),
                  title: Text(req.name.isEmpty ? 'گروه خصوصی' : req.name),
                  subtitle: Text(
                    req.status == 'pending' ? 'در انتظار تأیید مدیر' : 'رد شده',
                  ),
                  trailing: req.status == 'pending'
                      ? IconButton(
                          tooltip: 'لغو درخواست ${req.name}',
                          onPressed:
                              loading || !fresh ? null : () => _cancel(req),
                          icon: const StudyIcon(Icons.close_rounded),
                        )
                      : null,
                ),
                const Divider(),
              ],
            ],
          ] else ...[
            if (groups.isEmpty && !loading)
              EmptyState(
                'هنوز گروهی نداری',
                icon: Icons.groups_outlined,
                message: 'یک میز خصوصی بساز یا به گروه دوستت بپیوند.',
                action: Primary(
                  'ساخت گروه خصوصی',
                  icon: Icons.add_rounded,
                  onPressed: loading ? null : _create,
                ),
              )
            else
              for (final group in groups) ...[
                GroupPreview(
                  group: group,
                  catalog: widget.catalog,
                  state: state,
                  fresh: fresh,
                  compact: true,
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    GroupEmblem(preferences: group.preferences),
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
                if (group.preferences.description.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(
                      group.preferences.description,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: context.t.bodySmall,
                    ),
                  ),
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
                leading: StudyIcon(
                  Icons.add_circle_outline,
                  color: context.c.primary,
                ),
                title: const Text('ساخت گروه خصوصی'),
                trailing: const StudyIcon(Icons.chevron_left_rounded),
                onTap: loading ? null : _create,
              ),
            const Divider(),
            ListTile(
              contentPadding: EdgeInsets.zero,
              minTileHeight: 54,
              leading: StudyIcon(Icons.link_rounded, color: context.c.primary),
              title: const Text('ورود با کد دعوت'),
              trailing: const StudyIcon(Icons.chevron_left_rounded),
              onTap: loading ? null : _join,
            ),
          ],
          if (state.pendingCount > 0) ...[
            const SizedBox(height: 10),
            Text(
              '${fa(state.pendingCount)} جلسه در انتظار همگام‌سازی',
              style: context.t.bodySmall,
            ),
          ],
        ],
      ),
    );
  }
}

class GroupRoomScreen extends StatefulWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final StudyGroup initial;
  final ValueChanged<String> studyInGroup;
  const GroupRoomScreen({
    super.key,
    required this.state,
    required this.catalog,
    required this.initial,
    required this.studyInGroup,
  });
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
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'کد را فقط برای افراد موردنظر ارسال کنید.',
              style: ctx.t.bodySmall,
            ),
            const SizedBox(height: 12),
            SelectableText(
              group.inviteCode,
              textDirection: TextDirection.ltr,
              style: ctx.t.titleLarge,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('بستن'),
          ),
          FilledButton.icon(
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: group.inviteCode));
              if (ctx.mounted) Navigator.pop(ctx);
              if (mounted) notice(context, 'کد دعوت کپی شد.');
            },
            icon: const StudyIcon(Icons.copy_rounded),
            label: const Text('کپی'),
          ),
        ],
      ),
    );
  }

  Future<void> _leave() async {
    if (!await confirm(
          context,
          'خروج از گروه',
          group.isOwner
              ? 'صندلی شما آزاد می‌شود. در صورت وجود عضو دیگر، مالکیت منتقل خواهد شد.'
              : 'صندلی شما آزاد و حضور شما از این گروه حذف می‌شود.',
          action: 'خروج',
          destructive: true,
        ) ||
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
          child: Column(
            children: [
              ScreenHeader(group.name, back: () => Navigator.pop(context)),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _refresh,
                  child: PaddedList(
                    children: [
                      if (error != null) ...[
                        Text(
                          error!,
                          style: context.t.bodySmall?.copyWith(
                            color: context.c.error,
                          ),
                        ),
                        const SizedBox(height: 8),
                      ],
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          GroupEmblem(preferences: group.preferences),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${fa(group.members.length)} از ${fa(group.preferences.capacity)} صندلی · ${groupRoleLabel(group.role)}',
                                  style: context.t.titleSmall,
                                ),
                                Text(
                                  'هدف روزانه: ${durationOf(group.preferences.dailyGoalMinutes * 60)}',
                                  style: context.t.bodySmall,
                                ),
                                if (group.preferences.description.isNotEmpty)
                                  Text(
                                    group.preferences.description,
                                    style: context.t.bodySmall,
                                  ),
                              ],
                            ),
                          ),
                          if (fresh && group.canManage)
                            IconButton(
                              tooltip: 'مدیریت گروه',
                              icon: const StudyIcon(Icons.tune_rounded),
                              onPressed: () async {
                                await Navigator.push<void>(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => GroupManageScreen(
                                      state: state,
                                      catalog: widget.catalog,
                                      initial: group,
                                    ),
                                  ),
                                );
                                if (mounted) await _refresh();
                              },
                            ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      GroupPreview(
                        group: group,
                        catalog: widget.catalog,
                        state: state,
                        fresh: fresh && state.foreground,
                      ),
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          Expanded(
                            child: Text('اعضا', style: context.t.titleMedium),
                          ),
                          if (fresh && group.canInvite)
                            TextButton.icon(
                              onPressed: _invite,
                              icon: const StudyIcon(
                                Icons.person_add_alt_1_outlined,
                              ),
                              label: const Text('دعوت'),
                            ),
                        ],
                      ),
                      MemberRoster(
                        group: group,
                        state: state,
                        catalog: widget.catalog,
                        fresh: fresh && state.foreground,
                      ),
                      const SizedBox(height: 16),
                      const Divider(),
                      if (group.preferences.competitionEnabled)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: StudyIcon(
                            Icons.emoji_events_outlined,
                            color: context.c.primary,
                          ),
                          title: const Text('رقابت هفتگی'),
                          subtitle: const Text('روزهای فعال و زمان سقف‌دار'),
                          trailing: const StudyIcon(Icons.chevron_left_rounded),
                          onTap: fresh
                              ? () => showWeeklyCompetition(
                                    context,
                                    group,
                                    state.userId,
                                    widget.catalog,
                                    fresh,
                                  )
                              : null,
                        ),
                      const Divider(),
                      TextButton(
                        onPressed: _leave,
                        child: Text(
                          'خروج از گروه',
                          style: TextStyle(color: context.c.error),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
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
                          },
                  ),
                ),
              ),
            ],
          ),
        ),
      );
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

Future<void> showWeeklyCompetition(
  BuildContext context,
  StudyGroup group,
  String self,
  AvatarCatalog catalog,
  bool fresh,
) {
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
            Text(
              'روز فعال: حداقل ۱۰ دقیقه · سقف امتیاز روزانه: ۳ ساعت',
              style: ctx.t.bodySmall,
            ),
            if (!fresh)
              Text('آخرین اطلاعات دریافت‌شده', style: ctx.t.bodySmall),
            const SizedBox(height: 14),
            if (ranked.isEmpty ||
                ranked.every(
                  (m) => m.studyDays == 0 && m.weeklyCappedSeconds == 0,
                ))
              const EmptyState(
                'هنوز فعالیت هفته ثبت نشده',
                icon: Icons.emoji_events_outlined,
              )
            else
              for (int i = 0; i < ranked.length; i++) ...[
                Builder(
                  builder: (ctx) {
                    final m = ranked[i];
                    final rank = ranked.indexWhere(
                          (x) =>
                              x.studyDays == m.studyDays &&
                              x.weeklyCappedSeconds == m.weeklyCappedSeconds,
                        ) +
                        1;
                    return ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: SizedBox(
                        width: 44,
                        height: 44,
                        child: AvatarVisual(avatar: m.avatar, catalog: catalog),
                      ),
                      title: Text(
                        '${fa(rank)}. ${m.alias}${m.id == self ? ' (شما)' : ''}',
                      ),
                      subtitle: Text(
                        '${fa(m.studyDays!)} روز فعال · ${durationOf(m.weeklyCappedSeconds!)}',
                      ),
                    );
                  },
                ),
                const Divider(),
              ],
            const SizedBox(height: 12),
            Secondary('بستن', onPressed: () => Navigator.pop(ctx)),
          ],
        ),
      ),
    ),
  );
}
