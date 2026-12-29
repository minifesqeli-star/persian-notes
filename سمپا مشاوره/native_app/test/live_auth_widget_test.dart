import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sampa_consulting_native/main.dart';
import 'package:sampa_consulting_native/live_api.dart';

class NoNetwork implements LiveApi{
  final requests=<String>[];
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer})async{
    requests.add(endpoint);
    if(endpoint=='auth/features')return {'phoneVerification':true,'emailVerification':true,'consultDeferredName':true};
    if(endpoint=='auth/phone/start')return {};
    if(endpoint=='auth/phone/confirm')return {'phoneProof':'synthetic-proof'};
    throw const ApiFailure('فقط تست آفلاین');
  }
}
void main(){
  for(final size in const [Size(320,720),Size(390,844)]){
    testWidgets('native entry and ordinary login at ${size.width}',(tester)async{
      await tester.binding.setSurfaceSize(size);addTearDown(()=>tester.binding.setSurfaceSize(null));
      final api=NoNetwork();await tester.pumpWidget(SampaNativeApp(api:api));await tester.pump();
      expect(find.text('ثبت‌نام دانش‌آموز'),findsOneWidget);
      await tester.tap(find.text('ورود به حساب'));await tester.pumpAndSettle();
      expect(find.text('خوش برگشتی!'),findsOneWidget);expect(find.byType(TextFormField),findsNWidgets(2));
      final titleTop=tester.getTopLeft(find.text('خوش برگشتی!')).dy;
      final footBottom=tester.getBottomLeft(find.text('پشتیبانی')).dy;
      expect(titleTop,lessThan(100));
      expect(footBottom,greaterThan(size.height-94));
      expect(footBottom,lessThan(size.height));
      final fields=tester.widgetList<TextFormField>(find.byType(TextFormField));
      expect(fields.every((x)=>x.controller?.text.isEmpty==true),true);
      expect(find.byTooltip('نمایش رمز'),findsOneWidget);
      await tester.tap(find.byTooltip('نمایش رمز'));await tester.pumpAndSettle();
      expect(find.byTooltip('پنهان کردن رمز'),findsOneWidget);
      expect(tester.takeException(),isNull);
      expect(api.requests.where((r)=>r!='auth/features'),isEmpty);
      await tester.pumpWidget(const SizedBox.shrink());await tester.pump();
    });
  }
  testWidgets('short viewport can scroll to login action without overflow',(tester)async{
    await tester.binding.setSurfaceSize(const Size(320,400));addTearDown(()=>tester.binding.setSurfaceSize(null));
    final api=NoNetwork();await tester.pumpWidget(SampaNativeApp(api:api));await tester.pump();
    await tester.ensureVisible(find.text('ورود به حساب'));
    await tester.tap(find.text('ورود به حساب'));await tester.pumpAndSettle();
    expect(find.text('خوش برگشتی!'),findsOneWidget);
    await tester.ensureVisible(find.text('وارد شو'));await tester.pumpAndSettle();
    expect(tester.getBottomLeft(find.text('وارد شو')).dy,lessThanOrEqualTo(400));
    expect(tester.takeException(),isNull);
    await tester.pumpWidget(const SizedBox.shrink());await tester.pump();
  });
  testWidgets('student signup contact -> code -> details, deferred name and blank fields',(tester)async{
    await tester.binding.setSurfaceSize(const Size(390,844));addTearDown(()=>tester.binding.setSurfaceSize(null));
    final api=NoNetwork();await tester.pumpWidget(SampaNativeApp(api:api));await tester.pump();
    await tester.tap(find.text('ثبت‌نام دانش‌آموز'));await tester.pumpAndSettle();
    expect(find.text('شماره موبایل'),findsOneWidget);
    expect(find.text('ادامه با ایمیل'),findsOneWidget);
    expect(find.text('یا'),findsOneWidget);
    expect(find.byType(Divider),findsNothing);
    expect(tester.getBottomLeft(find.text('دریافت کد تأیید')).dy,
      lessThan(tester.getTopLeft(find.text('ادامه با ایمیل')).dy));

    expect(tester.getTopLeft(find.text('ساخت حساب کاربری')).dy,lessThan(100));
    expect(tester.getCenter(find.text('مرحله ۱ از ۲')).dx,lessThan(195));
    expect(tester.getCenter(find.text('ساخت حساب کاربری')).dx,greaterThan(195));
    expect(tester.getBottomLeft(find.text('پشتیبانی')).dy,greaterThan(750));
    await tester.enterText(find.byType(TextFormField).first,'۰۹۱۲۰۰۰۰۰۰۰');
    await tester.tap(find.text('دریافت کد تأیید'));await tester.pumpAndSettle();
    expect(find.text('تأیید کد'),findsNWidgets(2));
    expect(find.text('مرحله ۲ از ۲'),findsOneWidget);
    await tester.enterText(find.byType(TextFormField).first,'123456');
    await tester.tap(find.text('تأیید کد').last);await tester.pumpAndSettle();
    expect(find.text('حسابت رو کامل کن'),findsOneWidget);
    expect(find.text('نام و نام خانوادگی'),findsNothing);
    expect(find.byType(TextFormField),findsNWidgets(2));
    expect(api.requests,['auth/features','auth/phone/start','auth/phone/confirm']);
    expect(tester.takeException(),isNull);
    await tester.pumpWidget(const SizedBox.shrink());await tester.pump();
  });
}
