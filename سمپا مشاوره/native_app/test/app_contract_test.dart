import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:sampa_consulting_native/app_contract.dart';

Map<String,dynamic> fixture() => jsonDecode(File('assets/contract-fixture.json').readAsStringSync()) as Map<String,dynamic>;
void main() {
  test('fixture contract is parsed and surface hints are not authorization', () {
    final c = AppContract.fromJson(fixture());
    expect(c.surfaceHints, ['student']);
    expect(c.accountState, 'registered');
    expect(c.studentServiceTier, isNull);
  });
  test('unknown contract version and unsafe capability assumptions are rejected', () {
    expect(()=>AppContract.fromJson({...fixture(),'contractVersion':2}),throwsFormatException);
    expect(()=>AppContract.fromJson({...fixture(),'purchaseFirstV2Live':true}),throwsFormatException);
    expect(()=>AppContract.fromJson({...fixture(),'managementRequiresServerFactor':false}),throwsFormatException);
  });
}
