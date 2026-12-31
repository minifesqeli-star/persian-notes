import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'design.dart';

/// Public, contextual campaigns only: no user identifier, account token,
/// advertising SDK, tracking pixel or personalization.
class StudyCampaign {
  final String id, placement, title, detail;
  final Uri url;
  final bool sponsored;
  final Uint8List? art;
  final int expiresAt;
  const StudyCampaign(
      this.id, this.placement, this.title, this.detail, this.url,
      {this.sponsored = false, this.art, this.expiresAt = 0});

  static StudyCampaign? parse(Object? raw, int now) {
    if (raw is! Map) return null;
    final id = raw['id'],
        placement = raw['placement'],
        title = raw['title'],
        detail = raw['detail'],
        link = raw['url'],
        expires = raw['expiresAt'];
    if (id is! String ||
        !RegExp(r'^[a-zA-Z0-9_-]{1,48}$').hasMatch(id) ||
        placement is! String ||
        !['home', 'stats', 'completion', 'popup'].contains(placement) ||
        title is! String ||
        title.trim().isEmpty ||
        title.length > 50 ||
        detail is! String ||
        detail.length > 100 ||
        link is! String ||
        expires is! int ||
        expires <= now ||
        raw['sponsored'] != true) return null;
    final uri = Uri.tryParse(link);
    if (uri == null ||
        uri.scheme != 'https' ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty ||
        uri.hasQuery ||
        uri.hasFragment ||
        uri.port != 443 ||
        !RegExp(r'^[a-zA-Z0-9.-]+$').hasMatch(uri.host) ||
        !uri.host.contains('.')) return null;
    Uint8List? image;
    final data = raw['artBase64'];
    if (data is String && data.length <= 96000) {
      try {
        final bytes = base64Decode(data);
        if (bytes.length <= 72000 &&
            bytes.length >= 12 &&
            ((bytes[0] == 137 && bytes[1] == 80 && bytes[2] == 78) ||
                (bytes[0] == 255 && bytes[1] == 216) ||
                (ascii.decode(bytes.sublist(0, 4), allowInvalid: true) ==
                        'RIFF' &&
                    ascii.decode(bytes.sublist(8, 12), allowInvalid: true) ==
                        'WEBP'))) {
          image = bytes;
        }
      } catch (_) {}
    }
    return StudyCampaign(id, placement, title.trim(), detail.trim(), uri,
        sponsored: true, art: image, expiresAt: expires);
  }
}

final houseCampaigns = [
  StudyCampaign('sampa-note', 'home', 'سمپا نوت', 'جزوه‌هات رو منظم کن.',
      Uri.parse('https://sampanote.ir')),
  StudyCampaign('sampa-consulting', 'stats', 'سمپا مشاوره',
      'برنامه‌ریزی و مشاوره اختصاصی', Uri.parse('https://sampastudy.ir')),
];

class CampaignCatalog extends ChangeNotifier {
  final Uri endpoint;
  final http.Client _client;
  final int Function() _now;
  final Future<bool> Function(Uri) open;
  final SharedPreferences? preferences;
  static const popupKey = 'study.campaign.popup.lastShownAt';
  static const popupCooldownMs = 24 * 60 * 60 * 1000;
  bool _claimingPopup = false;
  final Set<String> _dismissed = {};
  List<StudyCampaign> _paid = [];
  bool _closed = false, _loading = false;
  int _lastFetch = 0;
  CampaignCatalog(
      {Uri? endpoint,
      this.preferences,
      http.Client? client,
      int Function()? now,
      Future<bool> Function(Uri)? open})
      : endpoint =
            endpoint ?? Uri.parse('https://focus.sampastudy.ir/v1/campaigns'),
        _client = client ?? http.Client(),
        _now = now ?? (() => DateTime.now().millisecondsSinceEpoch),
        open = open ??
            ((uri) => launchUrl(uri, mode: LaunchMode.externalApplication));

  StudyCampaign? forPlacement(String placement) {
    final now = _now();
    for (final item in [..._paid, ...houseCampaigns]) {
      if (item.placement == placement &&
          !_dismissed.contains(placement) &&
          (item.expiresAt == 0 || item.expiresAt > now)) return item;
    }
    return null;
  }

  void dismiss(String placement) {
    _dismissed.add(placement);
    notifyListeners();
  }

  bool valid(StudyCampaign campaign) =>
      campaign.expiresAt == 0 || campaign.expiresAt > _now();

  /// A natural break, never an app-open timer. The caller must additionally
  /// verify that the completed-session route was explicitly left by the user.
  StudyCampaign? popupAvailable(int completedCount) {
    final prefs = preferences;
    if (_closed || _claimingPopup || prefs == null || completedCount < 2)
      return null;
    final last = prefs.getInt(popupKey);
    if (last != null && _now() - last < popupCooldownMs) return null;
    return forPlacement('popup');
  }

  /// Persist before revealing a popup. If storage is unavailable, skip rather
  /// than risk repetitive prompts; the timestamp never leaves the device.
  Future<StudyCampaign?> claimPopup(int completedCount) async {
    final item = popupAvailable(completedCount);
    if (item == null) return null;
    _claimingPopup = true;
    try {
      final saved = await preferences!.setInt(popupKey, _now());
      return saved && !_closed && valid(item) ? item : null;
    } catch (_) {
      return null;
    } finally {
      _claimingPopup = false;
    }
  }

  Future<void> refresh() async {
    final now = _now();
    if (_closed || _loading || (_lastFetch != 0 && now - _lastFetch < 900000))
      return;
    _loading = true;
    _lastFetch = now;
    try {
      final request = http.Request('GET', endpoint)
        ..followRedirects = false
        ..headers['Accept'] = 'application/json';
      final response =
          await _client.send(request).timeout(const Duration(seconds: 4));
      if (response.statusCode != 200) return;
      final data = BytesBuilder(copy: false);
      await for (final chunk
          in response.stream.timeout(const Duration(seconds: 4))) {
        if (data.length + chunk.length > 420000) return;
        data.add(chunk);
      }
      final json = jsonDecode(utf8.decode(data.takeBytes()));
      if (json is! Map || json['campaigns'] is! List) return;
      final parsed = <StudyCampaign>[];
      for (final raw in (json['campaigns'] as List).take(4)) {
        final item = StudyCampaign.parse(raw, _now());
        if (item != null && !parsed.any((e) => e.placement == item.placement)) {
          parsed.add(item);
        }
      }
      if (!_closed) {
        _paid = parsed;
        notifyListeners();
      }
    } catch (_) {
      // App remains fully usable offline; house links stay available.
    } finally {
      _loading = false;
    }
  }

  @override
  void dispose() {
    _closed = true;
    _client.close();
    super.dispose();
  }
}

Future<void> openCampaign(BuildContext context, CampaignCatalog catalog,
    StudyCampaign campaign) async {
  if (!catalog.valid(campaign)) {
    notice(context, 'این پیشنهاد به پایان رسیده است.');
    return;
  }
  try {
    if (await catalog.open(campaign.url)) return;
  } catch (_) {}
  if (context.mounted) notice(context, 'باز کردن پیوند ممکن نبود.');
}

/// A short static popup, never full-screen and dismissible as soon as shown.
/// An explicit image tap returns true; closing, back or outside tap does not
/// navigate to a sponsor. No automatic navigation or countdown.
Future<void> showCampaignPopup(
    BuildContext context, CampaignCatalog catalog, StudyCampaign item) async {
  if (!catalog.valid(item)) return;
  final tapped = await showDialog<bool>(
    context: context,
    barrierDismissible: true,
    barrierLabel: 'بستن تبلیغ',
    builder: (ctx) => Dialog(
      key: const ValueKey('campaign-popup'),
      alignment: const Alignment(0, -.18),
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      backgroundColor: ctx.c.surface,
      clipBehavior: Clip.antiAlias,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(10, 0, 10, 10),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Row(children: [
              Expanded(child: Text('تبلیغات', style: ctx.t.bodySmall)),
              IconButton(
                tooltip: 'بستن تبلیغ',
                onPressed: () => Navigator.pop(ctx, false),
                icon: const StudyIcon(Icons.close_rounded, size: 16),
                constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                visualDensity: VisualDensity.standard,
              ),
            ]),
            Semantics(
              button: true,
              label:
                  'تبلیغات: ${item.title}، ${item.detail}، مقصد ${item.url.host}',
              child: Material(
                clipBehavior: Clip.antiAlias,
                borderRadius: BorderRadius.circular(12),
                color: Colors.transparent,
                child: InkWell(
                  key: const ValueKey('billboard-popup'),
                  onTap: () => Navigator.pop(ctx, true),
                  child: ExcludeSemantics(
                      child: AspectRatio(
                    aspectRatio: 4 / 3,
                    child: item.art == null
                        ? _PopupArtwork(item: item)
                        : Container(
                            color: ctx.c.surfaceContainerHighest,
                            child: Image.memory(item.art!,
                                fit: BoxFit.contain,
                                cacheWidth: 1080,
                                errorBuilder: (_, __, ___) =>
                                    _PopupArtwork(item: item))),
                  )),
                ),
              ),
            ),
          ]),
        ),
      ),
    ),
  );
  if (tapped == true && context.mounted)
    await openCampaign(context, catalog, item);
}

class CampaignSlot extends StatelessWidget {
  final CampaignCatalog? catalog;
  final String placement;
  final bool studying;
  const CampaignSlot(
      {super.key,
      required this.catalog,
      required this.placement,
      required this.studying});

  @override
  Widget build(BuildContext context) {
    final collection = catalog;
    if (studying || collection == null) return const SizedBox.shrink();
    return AnimatedBuilder(
      animation: collection,
      builder: (context, _) {
        final item = collection.forPlacement(placement);
        if (item == null) return const SizedBox.shrink();
        return Padding(
          key: ValueKey('campaign-$placement'),
          padding: const EdgeInsets.only(top: 16),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Expanded(
                child: Text(item.sponsored ? 'تبلیغات' : 'از خانواده سمپا',
                    style: context.t.bodySmall
                        ?.copyWith(color: context.c.onSurfaceVariant)),
              ),
              IconButton(
                tooltip: 'بستن بنر',
                onPressed: () => collection.dismiss(placement),
                icon: const StudyIcon(Icons.close_rounded, size: 15),
                constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                padding: const EdgeInsets.all(10),
                visualDensity: VisualDensity.standard,
              ),
            ]),
            Semantics(
              button: true,
              label:
                  '${item.sponsored ? "تبلیغات" : "معرفی"}: ${item.title}، ${item.detail}، مقصد ${item.url.host}',
              child: Material(
                color: Colors.transparent,
                borderRadius: BorderRadius.circular(14),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  key: ValueKey('billboard-$placement'),
                  onTap: () => openCampaign(context, collection, item),
                  child: ExcludeSemantics(
                    child: AspectRatio(
                      aspectRatio: 3.2,
                      child: item.art == null
                          ? _BillboardArtwork(item: item)
                          : Container(
                              color: context.c.surfaceContainerHighest,
                              child: Image.memory(item.art!,
                                  fit: BoxFit.contain,
                                  cacheWidth: 1080,
                                  errorBuilder: (_, __, ___) =>
                                      _BillboardArtwork(item: item))),
                    ),
                  ),
                ),
              ),
            ),
          ]),
        );
      },
    );
  }
}

/// A billboard, not a feature card: all design lives inside the visual;
/// the disclosure and independently tappable close control sit above it.
/// Larger, almost-square creative for the occasional popup. Keep the whole
/// graphic tappable and avoid adding any controls inside its creative.
class _PopupArtwork extends StatelessWidget {
  final StudyCampaign item;
  const _PopupArtwork({required this.item});
  @override
  Widget build(BuildContext context) {
    const bg = Color(0xff133b5d), tint = Color(0xffc7e9ff);
    return ColoredBox(
      color: bg,
      child: Stack(fit: StackFit.expand, children: [
        Positioned.fill(child: CustomPaint(painter: _BillboardGeometry(tint))),
        FittedBox(
          fit: BoxFit.contain,
          child: SizedBox(
              width: 350,
              height: 262.5,
              child: Padding(
                  padding: const EdgeInsets.fromLTRB(19, 14, 19, 14),
                  child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        SizedBox(
                            width: 125,
                            height: 115,
                            child:
                                Stack(alignment: Alignment.center, children: [
                              Transform.rotate(
                                  angle: -.14,
                                  child: Container(
                                      width: 91,
                                      height: 96,
                                      decoration: BoxDecoration(
                                          color: tint.withValues(alpha: .13),
                                          border: Border.all(
                                              color:
                                                  tint.withValues(alpha: .58)),
                                          borderRadius:
                                              BorderRadius.circular(23)))),
                              Transform.rotate(
                                  angle: .13,
                                  child: Container(
                                      width: 84,
                                      height: 90,
                                      decoration: BoxDecoration(
                                          color: tint,
                                          borderRadius:
                                              BorderRadius.circular(20)),
                                      child: const StudySolar('Link',
                                          size: 52, color: bg))),
                            ])),
                        const SizedBox(height: 15),
                        Text(item.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.center,
                            textScaler: TextScaler.noScaling,
                            style: const TextStyle(
                                fontFamily: 'Hasti',
                                fontSize: 29,
                                color: Colors.white,
                                height: 1.15)),
                        const SizedBox(height: 8),
                        if (item.detail.isNotEmpty)
                          Text(item.detail,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              textScaler: TextScaler.noScaling,
                              style: const TextStyle(
                                  fontFamily: 'Sahel',
                                  fontSize: 14.5,
                                  height: 1.35,
                                  color: tint)),
                      ]))),
        ),
      ]),
    );
  }
}

class _BillboardArtwork extends StatelessWidget {
  final StudyCampaign item;
  const _BillboardArtwork({required this.item});

  @override
  Widget build(BuildContext context) {
    final note = item.id == 'sampa-note';
    final consulting = item.id == 'sampa-consulting';
    final Color bg = consulting
        ? const Color(0xff281137)
        : note
            ? const Color(0xff0066d6)
            : const Color(0xff133b5d);
    final Color tint = consulting
        ? const Color(0xffddfa77)
        : note
            ? const Color(0xffd9efff)
            : const Color(0xffc7e9ff);
    // House ads use the brand's own palette; generic paid creative fallback
    // remains distinct from controls, never visually mimics a CTA.
    return LayoutBuilder(
        builder: (ctx, constraints) => ColoredBox(
              color: bg,
              child: Stack(fit: StackFit.expand, children: [
                Positioned.fill(
                    child: CustomPaint(painter: _BillboardGeometry(tint))),
                FittedBox(
                  fit: BoxFit.contain,
                  child: SizedBox(
                      width: 350,
                      height: 109.375,
                      child: Directionality(
                          textDirection: TextDirection.rtl,
                          child: Row(children: [
                            const SizedBox(width: 18),
                            Expanded(
                                child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(item.title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                        fontFamily: 'Hasti',
                                        fontSize: 24,
                                        color: Colors.white,
                                        height: 1.28),
                                    textScaler: TextScaler.noScaling),
                                const SizedBox(height: 4),
                                Text(item.detail,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(
                                        fontFamily: 'Sahel',
                                        fontSize: 12.5,
                                        color: tint,
                                        height: 1.35),
                                    textScaler: TextScaler.noScaling),
                              ],
                            )),
                            const SizedBox(width: 10),
                            SizedBox(
                                width: 90,
                                height: 91,
                                child: Stack(
                                    alignment: Alignment.center,
                                    children: [
                                      Transform.rotate(
                                          angle: -.12,
                                          child: Container(
                                              width: 58,
                                              height: 70,
                                              decoration: BoxDecoration(
                                                  color: tint.withValues(
                                                      alpha: .14),
                                                  borderRadius:
                                                      BorderRadius.circular(15),
                                                  border: Border.all(
                                                      color: tint.withValues(
                                                          alpha: .52))))),
                                      Transform.rotate(
                                          angle: .12,
                                          child: Container(
                                              width: 55,
                                              height: 64,
                                              decoration: BoxDecoration(
                                                  color: tint,
                                                  borderRadius:
                                                      BorderRadius.circular(
                                                          13)),
                                              child: StudySolar(
                                                  note
                                                      ? 'Book'
                                                      : consulting
                                                          ? 'UsersGroupRounded'
                                                          : 'Link',
                                                  size: 35,
                                                  color: bg))),
                                    ])),
                            const SizedBox(width: 11),
                          ]))),
                ),
              ]),
            ));
  }
}

class _BillboardGeometry extends CustomPainter {
  final Color tint;
  const _BillboardGeometry(this.tint);
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = tint.withValues(alpha: .12);
    final left = size.width * .17;
    canvas.drawCircle(Offset(left, size.height * .45), size.height * .70, p);
    p.color = tint.withValues(alpha: .075);
    canvas.drawCircle(Offset(left, size.height * .45), size.height * .93, p);
    p.color = tint.withValues(alpha: .45);
    for (int i = 0; i < 3; i++) {
      canvas.drawCircle(
          Offset(size.width * .075 + i * 7, size.height * .12), 1.6, p);
    }
    p.color = tint.withValues(alpha: .25);
    p.style = PaintingStyle.stroke;
    p.strokeWidth = 1;
    canvas.drawLine(
        Offset(size.width * .47, size.height), Offset(size.width * .25, 0), p);
  }

  @override
  bool shouldRepaint(covariant _BillboardGeometry oldDelegate) =>
      oldDelegate.tint != tint;
}

class _CampaignIcon extends StatelessWidget {
  final StudyCampaign item;
  const _CampaignIcon({required this.item});
  @override
  Widget build(BuildContext context) => Container(
        width: 58,
        height: 58,
        decoration: BoxDecoration(
            color: context.c.primaryContainer,
            borderRadius: BorderRadius.circular(14)),
        child: StudySolar(
            item.id == 'sampa-note'
                ? 'Book'
                : item.id == 'sampa-consulting'
                    ? 'UsersGroupRounded'
                    : 'Link',
            size: 30,
            color: context.c.primary),
      );
}

class SampaFamilyPage extends StatelessWidget {
  final CampaignCatalog catalog;
  const SampaFamilyPage({super.key, required this.catalog});
  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
            child: Column(children: [
          ScreenHeader('خانواده سمپا', back: () => Navigator.pop(context)),
          Expanded(
              child: PaddedList(children: [
            for (final item in houseCampaigns) ...[
              ListTile(
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
                leading: _CampaignIcon(item: item),
                title: Text(item.title, style: context.t.titleMedium),
                subtitle: Text(item.detail),
                trailing: const StudyIcon(Icons.chevron_left_rounded),
                onTap: () => openCampaign(context, catalog, item),
              ),
              const Divider(),
            ],
          ])),
        ])),
      );
}
