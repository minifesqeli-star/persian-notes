import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sampa_consulting_native/live_auth.dart';
import 'package:sampa_consulting_native/live_api.dart';
import 'package:flutter/services.dart';
import 'live_auth_widget_test.dart' show NoNetwork;
Future<void> loadFonts()async{
  final sahel=FontLoader('Sahel');
  for(final f in ['Sahel.ttf','Sahel-SemiBold.ttf','Sahel-Bold.ttf']){sahel.addFont(rootBundle.load('assets/$f'));}
  await sahel.load();
  final hasti=FontLoader('Hasti')..addFont(rootBundle.load('assets/Hasti-Heavy.ttf'));await hasti.load();
  final icons=FontLoader('MaterialIcons')..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf')); await icons.load();
}

void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadFonts);
  for(final size in const [Size(320,720),Size(390,844)]){
    for(final signup in [false,true]){
      testWidgets('animated IME insets ${size.width} signup=$signup',(t)async{
        t.view.devicePixelRatio=1;
        t.view.physicalSize=size;
        addTearDown(t.view.resetPhysicalSize);
        addTearDown(t.view.resetDevicePixelRatio);
        addTearDown(t.view.resetViewInsets);
        await t.pumpWidget(MaterialApp(debugShowCheckedModeBanner:false,
          locale:const Locale('fa','IR'),localizationsDelegates:GlobalMaterialLocalizations.delegates,supportedLocales:const [Locale('fa','IR')],
          theme:ThemeData(useMaterial3:true,fontFamily:'Sahel'),
          home:Directionality(textDirection:TextDirection.rtl,child:LiveAuthPage(client:AuthClient(NoNetwork()),signup:signup,dark:false,toggleTheme:(){},onBack:(){},onSession:(_){}))));
        await t.pumpAndSettle();
        if(signup){
          await t.enterText(find.byType(TextFormField).first,'09120000000');
          await t.tap(find.text('دریافت کد تأیید'));await t.pumpAndSettle();
          await t.enterText(find.byType(TextFormField).first,'123456');
          await t.tap(find.text('تأیید کد').last);await t.pumpAndSettle();
        }
        final title=find.text(signup?'حسابت رو کامل کن':'خوش برگشتی!');
        final target=find.byType(TextFormField).last;
        await t.tap(target);await t.showKeyboard(target);await t.pumpAndSettle();
        var last=t.getTopLeft(title).dy;
        for(var inset=0;inset<=360;inset+=12){
          t.view.viewInsets=FakeViewPadding(bottom:inset.toDouble());
          await t.pump(const Duration(milliseconds:16));
          final y=t.getTopLeft(title).dy;
          expect((y-last).abs(),lessThanOrEqualTo(2.1));last=y;
          expect(t.takeException(),isNull);
        }
        await t.pumpAndSettle();
        final rect=t.getRect(target);
        expect(rect.bottom,lessThanOrEqualTo(size.height-360+1),reason:'focused input must be above the IME');
        expect(rect.top,greaterThan(t.getBottomLeft(title).dy),reason:'focused input must not be hidden behind the heading');
        for(var inset=360;inset>=0;inset-=12){
          t.view.viewInsets=FakeViewPadding(bottom:inset.toDouble());
          await t.pump(const Duration(milliseconds:16));
          final y=t.getTopLeft(title).dy;
          expect((y-last).abs(),lessThanOrEqualTo(2.1));last=y;
          expect(t.takeException(),isNull);
        }
        await t.pumpAndSettle();
        expect(find.byType(CustomScrollView),findsOneWidget);
        expect(find.byType(IntrinsicHeight),findsNothing);
        await t.pumpWidget(const SizedBox.shrink());await t.pump();
      });
    }
  }
}
