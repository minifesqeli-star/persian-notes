import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';
import 'package:sampa_consulting_native/live_api.dart';
import 'package:sampa_consulting_native/panel_host.dart';

class _OfflineApi implements LiveApi {
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async=>{};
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
  @override Future<void> setOnPlatformPermissionRequest(void Function(PlatformWebViewPermissionRequest) callback) async{}
  @override Future<void> setJavaScriptMode(JavaScriptMode mode)async{}
  @override Future<void> setBackgroundColor(Color color)async{}
  @override Future<void> setPlatformNavigationDelegate(PlatformNavigationDelegate handler)async{}
  @override Future<void> addJavaScriptChannel(JavaScriptChannelParams params)async{}
  @override Future<void> loadRequest(LoadRequestParams params)async{
    loads++;
    dashboard=isDashboard(params.uri);
    if(dashboard&&fixture.readyAfterReload)deskReady=true;
  }
  @override Future<String?> currentUrl()async=>dashboard&&!fixture.staleUrl?dashboardUri.toString():bootstrapUri.toString();
  @override Future<void> reload()async{reloads++;dashboard=true;if(fixture.readyAfterReload)deskReady=true;}
  @override Future<void> runJavaScript(String js)async{
    if(js==sessionTransferScript){dashboard=true;if(fixture.signOutOnTransfer)session=false;return;}
    if(js.contains('window.__sampaNativeBridge')){bridges++;if(fixture.hangBridge)await Completer<void>().future;}
  }
  @override Future<Object> runJavaScriptReturningResult(String js)async{
    if(js==dashboardBootAndInsetScript){
      if(fixture.hangFirstProbe&&probes++==0)return Completer<Object>().future;
      return dashboard?(session?(deskReady?'ready':'waiting'):'signed-out'):'waiting';
    }
    if(js==sessionPresentScript)return session;
    if(js.contains('sessionStorage.setItem')){session=true;return true;}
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
