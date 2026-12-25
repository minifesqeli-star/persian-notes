import 'dart:convert';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:sampa_consulting_native/app_contract.dart';
import 'package:sampa_consulting_native/main.dart';

void main() {
  testWidgets('offline student prototype labels its fixture and navigates to notifications', (tester) async {
    final raw=jsonDecode(File('assets/contract-fixture.json').readAsStringSync()) as Map<String,dynamic>;
    await tester.pumpWidget(SampaNativeApp(contract:AppContract.fromJson(raw)));
    await tester.pumpAndSettle();
    expect(find.text('پیش‌نمایش آفلاین توسعه • سرویس واقعی فعال نیست'), findsOneWidget);
    await tester.tap(find.text('اعلان‌ها').last);
    await tester.pumpAndSettle();
    expect(find.text('اعلانی دریافت نشده است.'), findsOneWidget);
  });
}
