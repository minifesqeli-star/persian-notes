import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sampa_consulting_native/live_api.dart';
import 'package:sampa_consulting_native/live_auth.dart';

class ConsentFixture implements LiveApi {
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async {
    if(endpoint=='auth/features')return {'phoneVerification':true,'emailVerification':true,'consultDeferredName':true};
    if(endpoint=='auth/phone/start')return {};
    if(endpoint=='auth/phone/confirm')return {'phoneProof':'synthetic-proof'};
    throw const ApiFailure('فقط تست آفلاین');
  }
}
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    final font=FontLoader('Sahel')..addFont(rootBundle.load('assets/Sahel.ttf'))..addFont(rootBundle.load('assets/Sahel-Bold.ttf'));
    await font.load();
    final headings=FontLoader('Hasti')..addFont(rootBundle.load('assets/Hasti-Heavy.ttf'));
    await headings.load();
  });
  const labels=['با ساخت حساب، ','شرایط استفاده',' و ','حریم خصوصی','سمپا رو می‌پذیری.'];
  Future<void> check(WidgetTester tester,double width,bool dark,double scale) async {
    await tester.binding.setSurfaceSize(Size(width,900));
    addTearDown(()=>tester.binding.setSurfaceSize(null));
    tester.platformDispatcher.textScaleFactorTestValue=scale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(MaterialApp(
      theme:dark?ThemeData.dark():ThemeData.light(),
      home:Directionality(textDirection:TextDirection.rtl,child:LiveAuthPage(client:AuthClient(ConsentFixture()),signup:true,dark:dark,toggleTheme:(){},onBack:(){},onSession:(_){})),
    ));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).first,'09120000000');
    await tester.ensureVisible(find.text('دریافت کد تأیید'));
    await tester.tap(find.text('دریافت کد تأیید'));await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).first,'123456');
    await tester.ensureVisible(find.text('تأیید کد').last);
    await tester.tap(find.text('تأیید کد').last);await tester.pumpAndSettle();
    final consent=find.byKey(const ValueKey('registration-consent'));
    expect(consent,findsOneWidget);
    await tester.ensureVisible(consent);await tester.pumpAndSettle();
    final centers=<double>[];
    final frame=tester.getRect(consent);
    final children=tester.widget<Wrap>(consent).children;
    expect(children.length,labels.length);
    for(final label in labels) {
      final child=find.descendant(of:consent,matching:find.text(label));
      expect(child,findsOneWidget);
      final rect=tester.getRect(child);
      expect(rect.left,greaterThanOrEqualTo(frame.left-0.1));
      expect(rect.right,lessThanOrEqualTo(frame.right+0.1));
      centers.add(rect.center.dy);
    }
    for(final label in [labels[1],labels[3]]){
      final button=find.ancestor(of:find.descendant(of:consent,matching:find.text(label)),matching:find.byType(TextButton));
      expect(button,findsOneWidget);
      expect(tester.widget<TextButton>(button).onPressed,isNotNull);
      final size=tester.getSize(button);
      expect(size.width,greaterThanOrEqualTo(44));
      expect(size.height,greaterThanOrEqualTo(48));
    }
    if(scale==1) {
      expect(centers.every((center)=>(center-centers.first).abs()<0.5),true);
      expect(frame.height,lessThanOrEqualTo(48.5));
    } else {
      expect(frame.height,greaterThan(48));
    }
    expect(tester.takeException(),isNull);
    await tester.pumpWidget(const SizedBox.shrink());await tester.pump();
  }
  for(final width in [320.0,360.0,390.0,480.0]){
    for(final dark in [false,true]){
      testWidgets('registration consent exact one-line at ${width}dp dark=$dark',(tester)=>check(tester,width,dark,1));
    }
  }
  for(final width in [320.0,390.0]){
    for(final dark in [false,true]){
      testWidgets('registration consent accessible wrap at 200% ${width}dp dark=$dark',(tester)=>check(tester,width,dark,2));
    }
  }
}
