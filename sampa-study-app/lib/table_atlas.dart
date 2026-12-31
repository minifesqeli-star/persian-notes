import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'design.dart';
import 'models.dart';
part 'table_atlas_manifest.dart';

enum TableAngle { diagonal, profile, nearSide, rearDiagonal, rear, front }

/// All directions are independent, camera-facing full renders. Never mirror
/// an asymmetric model, outfit, object, face, or pose.
String? roomAtlasDirection(TableAngle angle, bool flip) => switch (angle) {
      TableAngle.diagonal => flip ? 'diagonal-right' : 'diagonal-left',
      TableAngle.profile => flip ? 'profile-right' : 'profile-left',
      TableAngle.nearSide => flip ? 'near-side-right' : 'near-side-left',
      TableAngle.rearDiagonal =>
        flip ? 'rear-diagonal-right' : 'rear-diagonal-left',
      TableAngle.rear => 'rear-center',
      TableAngle.front => null,
    };

const qaAtlasPreview = bool.fromEnvironment('STUDY_QA_PREVIEW');
const atlasPoses = ['study', 'break', 'm1', 'm3', 'm7', 'm12'];

/// Measured hip/cushion registration in the untouched 310×350 original front
/// poses. This is placement metadata only, not a crop.
const _frontHips = [
  [(162, 247), (169, 245), (161, 245), (158, 245), (162, 245), (162, 246)],
  [(160, 246), (168, 244), (159, 244), (155, 244), (160, 244), (159, 245)],
  [(151, 245), (151, 245), (152, 245), (144, 245), (151, 245), (151, 245)],
  [(153, 244), (151, 246), (152, 244), (150, 245), (154, 245), (151, 245)],
  [(158, 245), (162, 244), (161, 245), (157, 245), (163, 245), (160, 245)],
  [(155, 245), (155, 245), (155, 245), (156, 245), (155, 245), (155, 245)],
];
Offset originalFrontPelvis(int model, String pose) {
  final i = atlasPoses.indexOf(pose);
  final (x, y) = _frontHips[model][i < 0 ? 0 : i];
  return Offset(x / 310, y / 350);
}

/// Full cell metadata (not a silhouette crop). Calibration refers to the
/// pelvis/cushion contact and foot grounding within each generated cell.
class RoomAtlasFrame {
  final Rect sourceRect;
  final Offset pelvis, feet;
  final double bodyHeightFraction;
  const RoomAtlasFrame(
      this.sourceRect, this.pelvis, this.feet, this.bodyHeightFraction);
  double get aspect => sourceRect.width / sourceRect.height;
  double canvasHeight(double nominalHeight) =>
      nominalHeight * .93 / bodyHeightFraction;
}

class RoomAtlasSpec {
  final String image, selector;
  final bool selectorApproved;
  final List<RoomAtlasFrame> frames;
  final Size sourceSize;
  const RoomAtlasSpec(this.image, this.selector, this.sourceSize, this.frames,
      {required this.selectorApproved});
  RoomAtlasFrame frame(String pose) =>
      frames[atlasPoses.indexOf(pose) < 0 ? 0 : atlasPoses.indexOf(pose)];
}

// Each generated atlas must carry independently reviewed frame geometry and
// complete material selector provenance. Do not silently stretch or fall back
// to the wrong orientation merely because an atlas is missing.
/// Candidate is release-blocked until all independent direction cells and
/// matching material selectors are approved.
const requiredRoomDirections = [
  'diagonal-left',
  'diagonal-right',
  'profile-right',
  'near-side-left',
  'rear-diagonal-left',
  'rear-diagonal-right',
  'rear-center'
];
bool get roomAtlasReady => [
      for (int model = 0; model < 6; model++)
        for (final direction in requiredRoomDirections)
          roomAtlases['$model/$direction'],
    ].every((atlas) => atlas != null && atlas.selectorApproved);

/// Read the entire source atlas through ImageCache and select a complete
/// animation cell with drawImageRect. No source body pixels are erased,
/// warped, re-rendered or physically cropped into a new bitmap.
class RoomAtlasVisual extends StatelessWidget {
  final RoomAtlasSpec spec;
  final RoomAtlasFrame frame;
  final Avatar avatar;
  final bool previewUnapprovedSelectors;
  const RoomAtlasVisual({
    super.key,
    required this.spec,
    required this.frame,
    required this.avatar,
    this.previewUnapprovedSelectors = false,
  });
  @override
  Widget build(BuildContext context) {
    final hair = colorsHair[avatar.hair];
    final skin = colorsSkin[avatar.skin];
    final outfit = colorsOutfit[avatar.outfit];
    final custom = avatar.hair + avatar.skin + avatar.outfit > 0;
    final canTint = spec.selectorApproved || previewUnapprovedSelectors;
    final filter = ColorFilter.matrix([
      hair.r,
      skin.r,
      outfit.r,
      0,
      0,
      hair.g,
      skin.g,
      outfit.g,
      0,
      0,
      hair.b,
      skin.b,
      outfit.b,
      0,
      0,
      if (avatar.hair > 0) .26 else 0,
      if (avatar.skin > 0) .26 else 0,
      if (avatar.outfit > 0) .26 else 0,
      0,
      0,
    ]);
    return Semantics(
        label: custom && !spec.selectorApproved
            ? 'رنگ سفارشی این نمای آزمایشی هنوز تأیید نشده'
            : null,
        child: Stack(fit: StackFit.expand, children: [
          _AtlasCellLayer(spec.image, frame.sourceRect, spec.sourceSize),
          if (custom && canTint)
            _AtlasCellLayer(spec.selector, frame.sourceRect, spec.sourceSize,
                colorFilter: filter),
          if (avatar.accessory > 0) RoomIdentityBadge(avatar.accessory),
        ]));
  }
}

class _AtlasCellLayer extends StatelessWidget {
  final String asset;
  final Rect cell;
  final Size sourceSize;
  final ColorFilter? colorFilter;
  const _AtlasCellLayer(this.asset, this.cell, this.sourceSize,
      {this.colorFilter});
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (ctx, layout) {
        final dpr = MediaQuery.devicePixelRatioOf(ctx);
        // Whole atlas; cache at the resolution actually needed by the phone, not
        // master PNG resolution unnecessarily. Keep a minimum cell width of 256
        // and quantize to 64px to avoid repeated decodes while resizing.
        final physical = (layout.maxWidth * dpr / 64).ceil() * 64;
        final requestedCell = physical.clamp(256, cell.width.ceil()).toInt();
        final decodeWidth =
            (sourceSize.width * requestedCell / cell.width).round();
        return _DecodedAtlasCell(
            asset: asset,
            cell: cell,
            sourceSize: sourceSize,
            decodeWidth: decodeWidth,
            colorFilter: colorFilter);
      });
}

class _DecodedAtlasCell extends StatefulWidget {
  final String asset;
  final Rect cell;
  final Size sourceSize;
  final int decodeWidth;
  final ColorFilter? colorFilter;
  const _DecodedAtlasCell(
      {required this.asset,
      required this.cell,
      required this.sourceSize,
      required this.decodeWidth,
      this.colorFilter});
  @override
  State<_DecodedAtlasCell> createState() => _DecodedAtlasCellState();
}

class _DecodedAtlasCellState extends State<_DecodedAtlasCell> {
  ImageStream? _stream;
  ImageInfo? _info;
  late final ImageStreamListener _listener =
      ImageStreamListener(_onImage, onError: _onError);
  void _onImage(ImageInfo info, bool synchronousCall) {
    if (!mounted) {
      info.dispose();
      return;
    }
    final previous = _info;
    setState(() => _info = info);
    previous?.dispose();
  }

  void _onError(Object error, StackTrace? stackTrace) {
    FlutterError.reportError(FlutterErrorDetails(
        exception: error,
        stack: stackTrace,
        library: 'room atlas',
        context: ErrorDescription('decoding ${widget.asset}')));
  }

  void _resolve() {
    final provider = ResizeImage.resizeIfNeeded(
        widget.decodeWidth, null, AssetImage(widget.asset));
    final stream = provider.resolve(createLocalImageConfiguration(context));
    if (_stream?.key == stream.key) return;
    _stream?.removeListener(_listener);
    _info?.dispose();
    _info = null;
    _stream = stream;
    stream.addListener(_listener);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _resolve();
  }

  @override
  void didUpdateWidget(covariant _DecodedAtlasCell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.asset != widget.asset ||
        oldWidget.decodeWidth != widget.decodeWidth) _resolve();
  }

  @override
  void dispose() {
    _stream?.removeListener(_listener);
    _info?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => CustomPaint(
      painter: _AtlasCellPainter(
          _info?.image, widget.cell, widget.sourceSize, widget.colorFilter));
}

class _AtlasCellPainter extends CustomPainter {
  final ui.Image? image;
  final Rect cell;
  final Size sourceSize;
  final ColorFilter? colorFilter;
  const _AtlasCellPainter(
      this.image, this.cell, this.sourceSize, this.colorFilter);
  @override
  void paint(Canvas canvas, Size size) {
    final decoded = image;
    if (decoded == null) return;
    final sx = decoded.width / sourceSize.width,
        sy = decoded.height / sourceSize.height;
    final source = Rect.fromLTRB(
        cell.left * sx, cell.top * sy, cell.right * sx, cell.bottom * sy);
    final target =
        Rect.fromLTWH(0, 0, size.width, cell.height * size.width / cell.width);
    canvas.drawImageRect(
        decoded,
        source,
        target,
        Paint()
          ..filterQuality = FilterQuality.high
          ..colorFilter = colorFilter);
  }

  @override
  bool shouldRepaint(_AtlasCellPainter old) =>
      old.image != image ||
      old.cell != cell ||
      old.sourceSize != sourceSize ||
      old.colorFilter != colorFilter;
}
