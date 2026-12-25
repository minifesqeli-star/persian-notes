import 'app_contract.dart';

/// Data boundary for an app contract. The prototype only provides a bundled
/// fixture implementation. A future authenticated transport must not treat
/// server hints as authorization or store tokens in this model.
abstract interface class AppContractSource {
  Future<Map<String, dynamic>> read();
}

class FixtureContractSource implements AppContractSource {
  const FixtureContractSource(this.load);
  final Future<Map<String, dynamic>> Function() load;
  @override
  Future<Map<String, dynamic>> read() => load();
}

enum ContractPhase { loading, ready, unavailable }
class ContractSnapshot {
  const ContractSnapshot(this.phase, this.value);
  final ContractPhase phase;
  final AppContract? value;
}

/// Only the newest request may set the snapshot. No stale account data is
/// retained across refresh failure or explicit clearing.
class ContractController {
  ContractSnapshot state = const ContractSnapshot(ContractPhase.loading, null);
  int _revision = 0;

  Future<void> refresh(AppContractSource source) async {
    final revision = ++_revision;
    state = const ContractSnapshot(ContractPhase.loading, null);
    try {
      final result = AppContract.fromJson(await source.read());
      if (revision == _revision) {
        state = ContractSnapshot(ContractPhase.ready, result);
      }
    } catch (_) {
      if (revision == _revision) {
        state = const ContractSnapshot(ContractPhase.unavailable, null);
      }
    }
  }

  void clear() {
    _revision++;
    state = const ContractSnapshot(ContractPhase.unavailable, null);
  }
}
