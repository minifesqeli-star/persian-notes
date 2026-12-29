import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter/services.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sampa_consulting_native/app_contract.dart';
import 'package:sampa_consulting_native/legacy_main.dart';

AppContract fixture() => AppContract.fromJson(
  jsonDecode(File('assets/contract-fixture.json').readAsStringSync()) as Map<String,dynamic>);
void main() {
  testWidgets('offline student fixture navigates to notifications without real accounts', (tester) async {
    await tester.pumpWidget(SampaNativeApp(contract:fixture()));
    await tester.pumpAndSettle();
    expect(find.text('پیش‌نمایش آفلاین توسعه • سرویس واقعی فعال نیست'), findsOneWidget);
    await tester.tap(find.byTooltip('اعلان‌ها'));
    await tester.pumpAndSettle();
    expect(find.text('اعلانی دریافت نشده است.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  for(final size in const [Size(320,720),Size(390,844),Size(1366,900)]){
    testWidgets('website-aligned responsive fixture at '+size.width.toString(),(tester) async {
      await tester.binding.setSurfaceSize(size);
      addTearDown(()=>tester.binding.setSurfaceSize(null));
      final capture=Platform.environment['SAMPA_CAPTURE']=='1';
      if(capture) {
        await tester.runAsync(() async {
          final sahel=FontLoader('Sahel');
          for(final asset in ['Sahel.ttf','Sahel-SemiBold.ttf','Sahel-Bold.ttf']){
            sahel.addFont(rootBundle.load('assets/'+asset));
          }
          await sahel.load();
          await (FontLoader('Hasti')..addFont(rootBundle.load('assets/Hasti-Heavy.ttf'))).load();
        });
      }
      final key=GlobalKey();
      await tester.pumpWidget(RepaintBoundary(key:key,child:SampaNativeApp(contract:fixture())));
      await tester.pumpAndSettle();
      expect(find.text('سلام دانش‌آموز!'),findsOneWidget);
      expect(tester.takeException(),isNull);
      Future<void> save(String name) async{
        if(!capture) return;
        await tester.runAsync(() async{
          final image=await (key.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio:1);
          final data=await image.toByteData(format:ui.ImageByteFormat.png);
          Directory('build/sampa-native-preview').createSync(recursive:true);
          File('build/sampa-native-preview/'+size.width.toInt().toString()+'-'+name+'.png').writeAsBytesSync(data!.buffer.asUint8List());
          image.dispose();
        });
      }
      await save('home-light');
      await tester.tap(find.text('برنامه').last);
      await tester.pumpAndSettle();
      expect(find.text('برنامهٔ مطالعه'),findsOneWidget);
      expect(tester.takeException(),isNull);
      await save('week-light');
      await tester.tap(find.byTooltip('تغییر پوسته'));
      await tester.pumpAndSettle();
      expect(find.text('برنامهٔ مطالعه'),findsOneWidget);
      expect(tester.takeException(),isNull);
      await save('week-dark');
      await tester.tap(find.byTooltip('تغییر پوسته'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('پرونده نمونه'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('پیش‌نمایش ثبت‌نام'));
      await tester.pumpAndSettle();
      expect(find.text('ساخت حساب کاربری'),findsOneWidget);
      expect(tester.takeException(),isNull);
      await save('auth-contact-light');
      await tester.tap(find.text('نمایش مرحله تأیید'));
      await tester.pumpAndSettle();
      expect(find.text('کد تأیید رو وارد کن'),findsOneWidget);
      expect(find.text('نمونه رابط تأیید ۶ رقمی؛ هیچ کدی ارسال نشده است.'),findsOneWidget);
      expect(tester.takeException(),isNull);
      await save('auth-verify-light');
      await tester.tap(find.text('بازگشت به نمونه پنل'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('پیش‌نمایش پنل مشاور و مدیریت'));
      await tester.tap(find.text('پیش‌نمایش پنل مشاور و مدیریت'));
      await tester.pumpAndSettle();
      expect(find.text('دانش‌آموزان من'),findsOneWidget);
      expect(tester.takeException(),isNull);
      await save('coach-roster-light');
      await tester.tap(find.text('مدیریت نمونه'));
      await tester.pumpAndSettle();
      expect(find.text('نمای وضعیت عضویت تا شروع خدمت'),findsOneWidget);
      expect(tester.takeException(),isNull);
      await save('management-overview-light');


    });
  }
}
