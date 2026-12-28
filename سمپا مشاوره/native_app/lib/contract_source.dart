import 'dart:convert';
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

/// Read-only response envelope for future authenticated transport. The host
/// owns authentication and transport; this type stores no session secret and
/// does not make a network request. No production transport is provided.
class ContractEnvelope {
  const ContractEnvelope(this.status, this.contentType, this.body);
  final int status;
  final String contentType;
  final List<int> body;
}
class TransportContractSource implements AppContractSource {
  const TransportContractSource(this.fetch);
  final Future<ContractEnvelope> Function(String path) fetch;
  @override
  Future<Map<String,dynamic>> read() async {
    final response=await fetch('/api/app/v1/contract');
    if(response.status!=200||response.contentType.split(';').first.trim().toLowerCase()!='application/json'||response.body.length>16384){
      throw const FormatException('Contract unavailable.');
    }
    final value=jsonDecode(utf8.decode(response.body));
    if(value is! Map<String,dynamic>)throw const FormatException('Invalid contract response.');
    return value;
  }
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
