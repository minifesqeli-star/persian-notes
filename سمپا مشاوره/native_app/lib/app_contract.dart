class AppContract {
  const AppContract._(this.serverAt, this.surfaceHints, this.accountState,
      this.studentServiceTier);
  final DateTime serverAt;
  final List<String> surfaceHints;
  final String accountState;
  final int? studentServiceTier;

  // A hint controls presentation only; it never grants permissions. This
  // offline prototype has no session, payment, management or external AI.
  static AppContract fromJson(Map<String, dynamic> value) {
    final rawHints = value['surfaceHints'];
    final rawState = value['accountState'];
    final tier = value['studentServiceTier'];
    final stamp = value['serverAt'];
    final at = stamp is String ? DateTime.tryParse(stamp) : null;
    const states = {
      'coach-roster', 'archived', 'registered', 'service-unknown',
      'service-active', 'service-limited'
    };
    if (value['contractVersion'] != 1 ||
        value['language'] != 'fa-IR' || value['direction'] != 'rtl' ||
        at == null ||
        rawHints is! List || rawHints.isEmpty ||
        rawHints.any((hint) => !{'student', 'coach', 'management'}.contains(hint)) ||
        rawHints.toSet().length != rawHints.length ||
        (rawHints.contains('student') == rawHints.contains('coach')) ||
        rawState is! String || !states.contains(rawState) ||
        (tier != null && (tier is! int || tier < 0 || tier > 3)) ||
        (rawHints.contains('coach') && tier != null) ||
        value['managementRequiresServerFactor'] != true ||
        value['externalAiRequiresSeparateEligibility'] != true ||
        value['purchaseFirstV2Live'] != false ||
        value['localStudyAnalysis'] is! bool ||
        value['localPlanSuggestion'] is! bool) {
      throw const FormatException('Unsupported or inconsistent app contract.');
    }
    return AppContract._(
      at, List<String>.unmodifiable(rawHints.cast<String>()), rawState, tier as int?,
    );
  }
}
