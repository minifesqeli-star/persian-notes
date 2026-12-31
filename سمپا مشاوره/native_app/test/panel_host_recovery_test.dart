import 'dart:async';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';
import 'package:sampa_consulting_native/live_api.dart';
import 'package:sampa_consulting_native/panel_host.dart';
import 'package:sampa_consulting_native/theme_preference.dart';
import 'package:sampa_consulting_native/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _OfflineApi implements LiveApi {
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async=>{};
}

class _LoginApi implements LiveApi {
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async=>switch(endpoint){
    'auth/features'=>{'phoneVerification':true,'emailVerification':true,'consultDeferredName':true},
    'auth/login'=>{'token':'synthetic.session.candidate12345'},
    'auth/me'=>{'user':{'id':'synthetic'}},
    'app/v1/contract'=>{'contractVersion':1,'language':'fa-IR','direction':'rtl'},
    'student-access'=>{'staff':false,'endsAt':null},
    _=>{},
  };
}
class _FakePlatform extends WebViewPlatform {
  _FakePlatform({this.staleUrl=false,this.readyInitially=false,this.readyAfterReload=false,this.hangBridge=false,this.hangFirstProbe=false,this.signOutOnTransfer=false});
  final bool staleUrl,readyInitially,readyAfterReload,hangBridge,hangFirstProbe,signOutOnTransfer;
  late _Controller controller;
  @override PlatformWebViewController createPlatformWebViewController(PlatformWebViewControllerCreationParams params)=>controller=_Controller(params,this);
  @override PlatformWebViewWidget createPlatformWebViewWidget(PlatformWebViewWidgetCreationParams params)=>_FakeWidget(params);
  @override PlatformNavigationDelegate createPlatformNavigationDelegate(PlatformNavigationDelegateCreationParams params)=>_Delegate(params);
}
class _FakeWidget extends PlatformWebViewWidget {
  _FakeWidget(super.params):super.implementation();
  @override Widget build(BuildContext context)=>const Center(child:Text('synthetic desk'));
}
class _Delegate extends PlatformNavigationDelegate {
  _Delegate(super.params):super.implementation();
  @override Future<void> setOnNavigationRequest(NavigationRequestCallback cb) async{}
  @override Future<void> setOnPageFinished(PageEventCallback cb) async{}
  @override Future<void> setOnPageStarted(PageEventCallback cb) async{}
  @override Future<void> setOnProgress(ProgressCallback cb) async{}
  @override Future<void> setOnWebResourceError(WebResourceErrorCallback cb) async{}
  @override Future<void> setOnUrlChange(UrlChangeCallback cb) async{}
  @override Future<void> setOnHttpAuthRequest(HttpAuthRequestCallback cb) async{}
  @override Future<void> setOnHttpError(HttpResponseErrorCallback cb) async{}
}
class _Controller extends PlatformWebViewController {
  _Controller(super.params,this.fixture):super.implementation(){deskReady=fixture.readyInitially;}
  final _FakePlatform fixture;
  late bool deskReady;
  bool session=false,dashboard=false;
  int loads=0,reloads=0,probes=0,bridges=0;
  final channels=<String,JavaScriptChannelParams>{};
  String bridge='',installedScript='',themeScript='',systemScript='';
  Color? background;
  String get nonce=>RegExp(r'nonce:"([0-9a-f]+)"').firstMatch(bridge)!.group(1)!;
  void emitTheme(String preference,bool dark,{String? nonceValue})=>channels['SampaPanelTheme']!.onMessageReceived(JavaScriptMessage(message:jsonEncode({'nonce':nonceValue??nonce,'preference':preference,'dark':dark})));
  @override Future<void> setOnPlatformPermissionRequest(void Function(PlatformWebViewPermissionRequest) callback) async{}
  @override Future<void> setJavaScriptMode(JavaScriptMode mode)async{}
  @override Future<void> setBackgroundColor(Color color)async{background=color;}
  @override Future<void> setPlatformNavigationDelegate(PlatformNavigationDelegate handler)async{}
  @override Future<void> addJavaScriptChannel(JavaScriptChannelParams params)async{channels[params.name]=params;}
  @override Future<void> loadRequest(LoadRequestParams params)async{
    loads++;
    dashboard=isDashboard(params.uri);
    if(dashboard&&fixture.readyAfterReload)deskReady=true;
  }
  @override Future<String?> currentUrl()async=>dashboard&&!fixture.staleUrl?dashboardUri.toString():bootstrapUri.toString();
  @override Future<void> reload()async{reloads++;dashboard=true;if(fixture.readyAfterReload)deskReady=true;}
  @override Future<void> runJavaScript(String js)async{
    if(js==sessionTransferScript){dashboard=true;if(fixture.signOutOnTransfer)session=false;return;}
    if(js.contains('window.__sampaNativeBridge')){bridge=js;bridges++;if(fixture.hangBridge)await Completer<void>().future;}
    if(js.contains('sampa-native-system-theme'))systemScript=js;
    else if(js.contains("localStorage.getItem('consult.theme')")&&js.contains('window.dispatchEvent'))themeScript=js;
  }
  @override Future<Object> runJavaScriptReturningResult(String js)async{
    if(js==dashboardBootAndInsetScript){
      if(fixture.hangFirstProbe&&probes++==0)return Completer<Object>().future;
      return dashboard?(session?(deskReady?'ready':'waiting'):'signed-out'):'waiting';
    }
    if(js==sessionPresentScript)return session;
    if(js.contains('sessionStorage.setItem')){installedScript=js;session=true;return true;}
    return false;
  }
  @override Future<void> clearCache()async{}
}

Future<void> _mount(WidgetTester tester,_FakePlatform fake,{VoidCallback? onEnd})async {
  WebViewPlatform.instance=fake;
  await tester.pumpWidget(MaterialApp(home:PanelHost(token:'synthetic.session.candidate12345',dark:true,auth:AuthClient(_OfflineApi()),onEnd:onEnd??(){})));
  await tester.pump();await tester.pump(const Duration(milliseconds:400));await tester.pump();
}
Future<void> _dispose(WidgetTester tester)async{
  await tester.pumpWidget(const SizedBox.shrink());await tester.pump(const Duration(seconds:3));
}
void main(){
  testWidgets('actual entry login and WebView selection survive web logout and cold restart',(tester)async{
    await tester.binding.setSurfaceSize(const Size(390,844));addTearDown(()=>tester.binding.setSurfaceSize(null));
    tester.binding.platformDispatcher.platformBrightnessTestValue=Brightness.light;
    addTearDown(tester.binding.platformDispatcher.clearPlatformBrightnessTestValue);
    SharedPreferences.setMockInitialValues({NativeThemeStore.key:'dark'});
    final store=NativeThemeStore();final initial=await store.read();
    final fake=_FakePlatform(readyInitially:true);WebViewPlatform.instance=fake;
    await tester.pumpWidget(SampaNativeApp(api:_LoginApi(),themeStore:store,initialTheme:initial));await tester.pump();
    await tester.tap(find.text('ورود به حساب'));await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).first,'test@example.invalid');
    await tester.enterText(find.byType(TextFormField).last,'SyntheticOnly123!');
    await tester.tap(find.text('وارد شو'));await tester.pump();await tester.pump(const Duration(milliseconds:500));await tester.pump();
    expect(find.text('synthetic desk'),findsOneWidget);
    final controller=fake.controller;expect(controller.bridges,1);
    expect(controller.installedScript,contains('sessionStorage.setItem("sampa.native.system-dark", "false")'));
    // The device is light while current app is dark: a stale WebView media
    // reports dark on system selection. Native OS must override immediately.
    controller.emitTheme('system',true);await tester.pump();await tester.pump();
    expect(tester.widget<MaterialApp>(find.byType(MaterialApp)).theme!.brightness,Brightness.light);
    expect(await store.read(),SampaTheme.system);
    expect(controller.systemScript,contains('"sampa.native.system-dark", "false"'));
    tester.binding.platformDispatcher.platformBrightnessTestValue=Brightness.dark;await tester.pump();await tester.pump();
    expect(tester.widget<MaterialApp>(find.byType(MaterialApp)).theme!.brightness,Brightness.dark);
    expect(controller.systemScript,contains('"sampa.native.system-dark", "true"'));
    expect(await store.read(),SampaTheme.system);
    tester.binding.platformDispatcher.platformBrightnessTestValue=Brightness.light;await tester.pump();await tester.pump();
    expect(tester.widget<MaterialApp>(find.byType(MaterialApp)).theme!.brightness,Brightness.light);
    controller.emitTheme('light',false);await tester.pump();await tester.pump();
    expect(tester.widget<MaterialApp>(find.byType(MaterialApp)).theme!.colorScheme.primary,const Color(0xff77329e));
    expect(await store.read(),SampaTheme.light);
    controller.session=false;await tester.pump(const Duration(seconds:3));await tester.pump();await tester.pump();
    expect(find.text('خوش برگشتی!'),findsOneWidget);
    expect(tester.widget<MaterialApp>(find.byType(MaterialApp)).theme!.brightness,Brightness.light);
    await _dispose(tester);final restored=await NativeThemeStore().read();expect(restored,SampaTheme.light);
    await tester.pumpWidget(SampaNativeApp(api:_LoginApi(),themeStore:store,initialTheme:restored));await tester.pump();
    expect(find.byTooltip('تم تاریک'),findsOneWidget);
    await _dispose(tester);
  });
  testWidgets('native loading and retry actions use purple in light and lime in dark',(tester)async{
    for(final dark in [false,true]){
      final fake=_FakePlatform();WebViewPlatform.instance=fake;
      await tester.pumpWidget(MaterialApp(home:PanelHost(token:'synthetic.session.candidate12345',dark:dark,auth:AuthClient(_OfflineApi()),onEnd:(){})));
      await tester.pump();await tester.pump(const Duration(milliseconds:400));await tester.pump();
      final color=themeAction(dark);
      expect(tester.widget<CircularProgressIndicator>(find.byType(CircularProgressIndicator)).color,color);
      expect(tester.widget<TextButton>(find.widgetWithText(TextButton,'خروج از حساب')).style!.foregroundColor!.resolve({}),color);
      await tester.pump(const Duration(seconds:9));await tester.pump(const Duration(milliseconds:400));await tester.pump(const Duration(seconds:26));await tester.pump();
      expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton,'تلاش دوباره')).style!.backgroundColor!.resolve({}),color);
      await _dispose(tester);
    }
  });
  testWidgets('web theme messages update root preference and loading color, invalid nonce ignored',(tester)async{
    final fake=_FakePlatform(readyInitially:true);WebViewPlatform.instance=fake;
    SampaTheme preference=SampaTheme.dark;late StateSetter update;
    await tester.pumpWidget(MaterialApp(home:StatefulBuilder(builder:(context,set){update=set;return PanelHost(token:'synthetic.session.candidate12345',dark:preference.resolve(Brightness.light),systemDark:false,preference:preference,onThemeChanged:(next)=>set(()=>preference=next),auth:AuthClient(_OfflineApi()),onEnd:(){});})));
    await tester.pump();await tester.pump(const Duration(milliseconds:400));await tester.pump();
    expect(fake.controller.installedScript,contains('"dark"'));expect(fake.controller.bridges,1);
    fake.controller.emitTheme('light',false,nonceValue:'wrong');await tester.pump();expect(preference,SampaTheme.dark);
    fake.controller.emitTheme('light',false);await tester.pump();expect(preference,SampaTheme.light);expect(fake.controller.background,const Color(0xfffaf9fc));
    fake.controller.emitTheme('system',false);await tester.pump();expect(preference,SampaTheme.system);
    update(()=>preference=SampaTheme.dark);await tester.pump();await tester.pump();expect(fake.controller.themeScript,contains('"dark"'));
    await _dispose(tester);
  });
  testWidgets('a ready Desk bypasses stale native hash and a hanging optional bridge',(tester)async{
    final fake=_FakePlatform(staleUrl:true,readyInitially:true,hangBridge:true);
    await _mount(tester,fake);
    expect(find.text('در حال بارگذاری حساب…'),findsNothing);
    expect(find.text('در حال اتصال به پنل…'),findsNothing);
    expect(fake.controller.bridges,1);expect(fake.controller.reloads,0);
    await _dispose(tester);
  });
  testWidgets('a stuck dashboard automatically retries before the visible error',(tester)async{
    final fake=_FakePlatform(readyAfterReload:true);
    await _mount(tester,fake);
    expect(find.text('در حال بارگذاری حساب…'),findsOneWidget);
    await tester.pump(const Duration(seconds:9));
    await tester.pump(const Duration(milliseconds:400));await tester.pump();
    expect(fake.controller.reloads,1);
    expect(find.text('در حال بارگذاری حساب…'),findsNothing);
    expect(find.text('تلاش دوباره'),findsNothing);
    await tester.pump(const Duration(seconds:12));
    expect(fake.controller.reloads,1);
    await _dispose(tester);
  });
  testWidgets('late readiness clears retry overlay; bounded automatic reload',(tester)async{
    final fake=_FakePlatform();
    await _mount(tester,fake);
    await tester.pump(const Duration(seconds:9));await tester.pump(const Duration(milliseconds:400));
    expect(fake.controller.reloads,1);
    await tester.pump(const Duration(seconds:26));await tester.pump();
    expect(find.text('تلاش دوباره'),findsOneWidget);
    expect(fake.controller.reloads,1);
    fake.controller.deskReady=true;
    await tester.pump(const Duration(milliseconds:400));await tester.pump();
    expect(find.text('تلاش دوباره'),findsNothing);
    expect(find.text('در حال بارگذاری حساب…'),findsNothing);
    await _dispose(tester);
  });
  testWidgets('an expired session is not silently reopened by automatic retry',(tester)async{
    final fake=_FakePlatform(signOutOnTransfer:true);var ended=0;
    await _mount(tester,fake,onEnd:()=>ended++);
    await tester.pump(const Duration(seconds:3));await tester.pump();
    expect(ended,1);
    expect(fake.controller.reloads,0);
    await _dispose(tester);
  });
  testWidgets('a stalled JS probe times out without preventing later ready',(tester)async{
    final fake=_FakePlatform(readyInitially:true,hangFirstProbe:true);
    await _mount(tester,fake);
    await tester.pump(const Duration(seconds:3));await tester.pump(const Duration(milliseconds:400));await tester.pump();
    expect(find.text('در حال بارگذاری حساب…'),findsNothing);
    expect(fake.controller.reloads,0);
    await _dispose(tester);
  });
}
