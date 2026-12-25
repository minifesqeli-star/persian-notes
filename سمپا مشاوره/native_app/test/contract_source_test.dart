import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:sampa_consulting_native/contract_source.dart';

Map<String,dynamic> fixture() =>
  jsonDecode(File('assets/contract-fixture.json').readAsStringSync()) as Map<String,dynamic>;

void main() {
  test('valid bundled source can load; refresh failure clears account view', () async {
    final controller = ContractController();
    await controller.refresh(FixtureContractSource(() async=>fixture()));
    expect(controller.state.phase,ContractPhase.ready);
    expect(controller.state.value?.accountState,'registered');
    await controller.refresh(FixtureContractSource(() async=>throw StateError('offline')));
    expect(controller.state.phase,ContractPhase.unavailable);
    expect(controller.state.value,isNull);
  });
  test('late result cannot repopulate view after clearing or newer request', () async {
    final controller=ContractController();
    final pending=Completer<Map<String,dynamic>>();
    final first=controller.refresh(FixtureContractSource(()=>pending.future));
    controller.clear();
    pending.complete(fixture());
    await first;
    expect(controller.state.value,isNull);
    expect(controller.state.phase,ContractPhase.unavailable);
    await controller.refresh(FixtureContractSource(() async=>fixture()));
    expect(controller.state.phase,ContractPhase.ready);
  });
  test('incompatible response is never presented as active', () async {
    final controller=ContractController();
    await controller.refresh(FixtureContractSource(() async=>{...fixture(),'contractVersion':99}));
    expect(controller.state.phase,ContractPhase.unavailable);
    expect(controller.state.value,isNull);
  });
}
