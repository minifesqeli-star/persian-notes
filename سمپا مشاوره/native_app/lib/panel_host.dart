import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:file_picker/file_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import 'live_api.dart';

WebViewController _panelController()=>WebViewController(onPermissionRequest:(request){
  // The plugin callback does not expose a frame origin, so fail closed.
  // Voice recording requires origin-aware device permission validation.
  unawaited(request.deny());
});

class _PreparedPanel {
  _PreparedPanel(this.controller);
  final WebViewController controller;
  bool failed=false;
}

/// Begin only an unauthenticated, exact same-origin static document while the
/// user enters credentials. Never open a public landing or inject a token.
class PanelBootstrapWarmup {
  late final _once=OneShotPanelWarmup<_PreparedPanel>(_prepare);
  Future<void> start()=>_once.start();
  Future<_PreparedPanel?> _take()=>_once.take();
  static Future<_PreparedPanel> _prepare()async{
    final p=_PreparedPanel(_panelController());
    final web=p.controller;
    await web.setJavaScriptMode(JavaScriptMode.unrestricted);
    await web.setNavigationDelegate(NavigationDelegate(
      onNavigationRequest:(r)=>r.isMainFrame&&isBootstrap(Uri.tryParse(r.url))?NavigationDecision.navigate:NavigationDecision.prevent,
      onPageStarted:(url){if(!isBootstrap(Uri.tryParse(url)))p.failed=true;},
      onWebResourceError:(error){if(error.isForMainFrame==true)p.failed=true;},
    ));
    await web.loadRequest(bootstrapUri);
    return p;
  }
}

/// The approved responsive web panel is the actual production UI and
/// uses its existing API, server authorization, student purchase gating,
/// planner, chat, exam, case data and settings. This is intentionally a hybrid
/// candidate rather than fixture panels falsely marketed as native.
class PanelHost extends StatefulWidget {
  const PanelHost({super.key,required this.token,required this.dark,required this.auth,required this.onEnd,this.warmup});
  final String token;
  final bool dark;
  final AuthClient auth;
  final VoidCallback onEnd;
  final PanelBootstrapWarmup? warmup;
  @override State<PanelHost> createState()=>_PanelHostState();
}
class _PanelHostState extends State<PanelHost> with WidgetsBindingObserver {
  WebViewController? _web;
  WebViewController get web=>_web!;
  bool created=false,installed=false,ready=false,ending=false,paymentOpened=false,checking=false,saving=false;
  late bool panelDark=widget.dark;
  Color get panelBackground=>panelDark?const Color(0xff1e1228):const Color(0xfffaf9fc);
  String? failure;
  Timer? sessionTimer, bootTimer;
  int bootAttempt=0;
  int? pollingAttempt,bootstrapAttempt;
  final nonce=List.generate(24,(_)=>Random.secure().nextInt(256)).map((n)=>n.toRadixString(16).padLeft(2,'0')).join();
  @override void initState(){super.initState();WidgetsBinding.instance.addObserver(this);_setup();}
  Future<bool> currentTrusted()async{try{return trustedOrigin(Uri.tryParse(await web.currentUrl()??''));}on Object{return false;}}
  Future<void> _setup()async{
    try{
      final prepared=await widget.warmup?._take();
      if(!mounted||ending)return;
      _web=prepared?.controller??_panelController();
      await web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await web.setBackgroundColor(panelBackground);
      final platform=web.platform;
      if(platform is AndroidWebViewController){
        await AndroidWebViewController.enableDebugging(false);
        await platform.setOnShowFileSelector((params)async{
          if(!installed||!await currentTrusted())return <String>[];
          try{
            final List<PlatformFile> picked;
            if(params.mode==FileSelectorMode.openMultiple){
              picked=await FilePicker.pickFiles(type:FileType.any);
            }else{
              final one=await FilePicker.pickFile(type:FileType.any);
              picked=one==null?<PlatformFile>[]:<PlatformFile>[one];
            }
            if(!await currentTrusted())return <String>[];
            // Existing backend performs per-feature MIME/size authorization (chat 5 MiB, exam 25 MiB).
            final urls=<String>[];
            for(final f in picked){
              final size=await f.length();
              final uri=f.uri;
              if(size!=null&&size>0&&size<=25*1024*1024&&(uri.scheme=='file'||uri.scheme=='content')){
                urls.add(uri.toString());
              }
            }
            return await currentTrusted()?urls:<String>[];
          }on Object{return <String>[];}
        });
      }
      await web.addJavaScriptChannel('SampaSaveFile',onMessageReceived:(message)=>unawaited(_saveFile(message.message)));
      await web.addJavaScriptChannel('SampaPanelTheme',onMessageReceived:(message)=>unawaited(_panelTheme(message.message)));
      _startBootDeadline();
      await web.setNavigationDelegate(NavigationDelegate(
        onNavigationRequest:_navigate,
        onPageStarted:(url){
          final uri=Uri.tryParse(url);
          if(!trustedOrigin(uri)){_fail('آدرس صفحه معتبر نیست.');return;}
          if(installed&&ready&&uri!.path=='/'&&mounted&&!ending){
            setState((){ready=false;failure=null;});
            _startBootDeadline();
          }
        },
        onPageFinished:(url)=>unawaited(_loaded(url)),
        onUrlChange:(_){if(installed)unawaited(_checkSession());},
        onWebResourceError:(error){if(error.isForMainFrame==true)_fail('بارگذاری پنل ممکن نشد. اینترنت را بررسی کن.');},
      ));
      if(!mounted)return;
      setState((){created=true;});
      if(prepared==null||prepared.failed)await web.loadRequest(bootstrapUri);
      // Check the actual committed document, not only onPageFinished, which can
      // arrive before takeover or be delayed by unrelated resources.
      unawaited(_awaitBootstrap(bootAttempt));
    }on Object{_fail('راه‌اندازی پنل ممکن نشد.');}
  }
  Future<NavigationDecision> _navigate(NavigationRequest request)async{
    final uri=Uri.tryParse(request.url);
    if(trustedOrigin(uri)){if(installed&&isBootstrap(uri))return NavigationDecision.prevent;return NavigationDecision.navigate;}
    if(!request.isMainFrame||!safeExternal(uri)||!installed||!await currentTrusted())return NavigationDecision.prevent;
    if(gatewayOrigin(uri)){
      // Exact gateway host and path. No auth header, token or cookies copied.
      if(uri!.host!='gateway.zibal.ir'||!RegExp(r'^/start/[1-9][0-9]{0,15}$').hasMatch(uri.path))return NavigationDecision.prevent;
      paymentOpened=await launchUrl(uri,mode:LaunchMode.externalApplication);
      if(!paymentOpened)_fail('باز کردن درگاه پرداخت ممکن نشد.');
    }else if(mounted){
      final go=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('باز کردن پیوند خارجی'),content:Text(uri!.host),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('انصراف')),TextButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('باز کردن'))]));
      if(go==true&&await currentTrusted())await launchUrl(uri!,mode:LaunchMode.externalApplication);
    }
    return NavigationDecision.prevent;
  }
  void _startBootDeadline(){
    bootTimer?.cancel();
    bootAttempt++;
    bootTimer=Timer(const Duration(seconds:35),(){
      if(mounted&&!ready&&!ending)_fail('بارگذاری پنل طول کشید. دوباره تلاش کن.');
    });
  }
  Future<void> _loaded(String url)async{
    if(ending||!trustedOrigin(Uri.tryParse(url))||!await currentTrusted())return;
    if(!installed){
      unawaited(_awaitBootstrap(bootAttempt));
      return;
    }
    if(!ready){
      if(Uri.tryParse(url)?.path=='/'&&Uri.tryParse(await web.currentUrl()??'')?.path=='/'){
        try{
          final session=await web.runJavaScriptReturningResult(sessionPresentScript);
          if(session==false||session.toString()=='false'){await _end(revoke:false);return;}
        }on Object{/* retain loading cover until a verified page mounts */}
      }
      unawaited(_awaitDesk(bootAttempt));
      return;
    }
    await _checkSession();
    if(ending||!await currentTrusted())return;
    try{await web.runJavaScript(_bridgeScript);}on Object{/* downloads remain explicit unsupported if bridge fails */}
  }
  Future<void> _awaitBootstrap(int attempt)async{
    if(bootstrapAttempt==attempt)return;
    bootstrapAttempt=attempt;
    try{
      while(mounted&&!ending&&!installed&&failure==null&&attempt==bootAttempt){
        try{
          if(isBootstrap(Uri.tryParse(await web.currentUrl()??''))){
            final result=await web.runJavaScriptReturningResult(sessionInstallScript(widget.token,widget.dark));
            if(result==true||result.toString()=='true'){
              if(!mounted||ending||attempt!=bootAttempt)return;
              setState(()=>installed=true);
              // Cross-document navigation from the exact trusted bootstrap.
              // The JS rechecks origin, path and session before transferring.
              await web.runJavaScript(sessionTransferScript);
              unawaited(_awaitDesk(attempt));
              return;
            }
          }
        }on Object{
          if(installed){_fail('نشست برقرار نشد.');return;}
          // On native WebViews JS can briefly throw while a document commits.
          // Keep trying only until the original bounded deadline.
        }
        await Future<void>.delayed(const Duration(milliseconds:250));
      }
    }finally{if(bootstrapAttempt==attempt)bootstrapAttempt=null;}
  }
  Future<void> _awaitDesk(int attempt)async{
    if(pollingAttempt==attempt)return;
    pollingAttempt=attempt;
    try{
      while(mounted&&!ending&&!ready&&failure==null&&attempt==bootAttempt){
        try{
          if(isDashboard(Uri.tryParse(await web.currentUrl()??''))){
            final r=(await web.runJavaScriptReturningResult(dashboardBootStateScript)).toString().replaceAll('"','');
            if(r=='signed-out'){await _end(revoke:false);return;}
            if(r=='failed'){_fail('پنل بارگذاری نشد. دوباره تلاش کن.');return;}
            if(r=='ready'){
              if(!mounted||ending||attempt!=bootAttempt)return;
              try{await web.runJavaScript(_bridgeScript);}on Object{/* explicit unsupported */}
              bootTimer?.cancel();
              sessionTimer?.cancel();
              sessionTimer=Timer.periodic(const Duration(seconds:3),(_)=>unawaited(_checkSession()));
              if(mounted&&!ending)setState((){ready=true;failure=null;});
              return;
            }
          }
        }on Object{/* navigation commit may briefly interrupt JS; deadline still applies */}
        await Future<void>.delayed(const Duration(milliseconds:300));
      }
    }finally{if(pollingAttempt==attempt)pollingAttempt=null;}
  }
  Future<void> _checkSession()async{
    if(!installed||!ready||ending||checking)return;checking=true;
    try{
      if(!await currentTrusted())return;
      final r=await web.runJavaScriptReturningResult(sessionPresentScript);
      if(r==false||r.toString()=='false'){await _end(revoke:false);}
    }on Object{/* retain only the current WebView session; network error is not logout */}
    finally{checking=false;}
  }
  // Existing PDF/ICS/report exports create same-origin blob URLs and click an
  // anchor, including detached anchors. Intercept only explicit download calls.
  // Random per-view capability stays in the closure, not in DOM or URL.
  String get _bridgeScript=>'''(() => {
    if(location.origin !== "$sampaOrigin" || !sessionStorage.getItem("$sessionKey") || window.__sampaNativeBridge) return;
    window.__sampaNativeBridge=true;
    $nativePanelTopInsetScript;
    const reportTheme=()=>{try{SampaPanelTheme.postMessage(JSON.stringify({nonce:"$nonce",dark:document.documentElement.classList.contains('dark')}));}catch(_){}};
    reportTheme();
    new MutationObserver(reportTheme).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    const original=HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click=function(){
      if(this.download && this.href.startsWith("blob:$sampaOrigin/")){
        const target=this.href, name=this.download;
        fetch(target).then(r=>r.blob()).then(blob=>{
          if(blob.size<=0 || blob.size>26214400)return;
          const reader=new FileReader();
          reader.onload=()=>SampaSaveFile.postMessage(JSON.stringify({nonce:"$nonce",name:name,type:blob.type,data:String(reader.result).split(",")[1]}));
          reader.readAsDataURL(blob);
        }).catch(()=>{});
        return;
      }
      return original.call(this);
    };
    document.addEventListener("click", e=>{
      const a=e.target.closest?.("a[target=_blank]");
      if(a){if(a.href.startsWith("https:"))a.target="_self";else e.preventDefault();}
    },true);
    window.open=function(url,target,features){
      if(typeof url==="string" && url.startsWith("https:")){location.href=url;return null;}
      return null;
    };
  })()''';
  Future<void> _panelTheme(String message)async{
    if(ending||!installed||message.length>240||!await currentTrusted())return;
    try{
      final value=jsonDecode(message);
      if(value is! Map||value['nonce']!=nonce||value['dark'] is! bool||!mounted)return;
      final next=value['dark'] as bool;
      if(next!=panelDark){setState(()=>panelDark=next);await web.setBackgroundColor(panelBackground);}
    }on Object{/* ignore malformed/stale messages */}
  }
  Future<void> _saveFile(String message)async{
    if(saving||ending||!installed||!await currentTrusted()||message.length>36*1024*1024)return;
    saving=true;
    try{
      final obj=jsonDecode(message);
      if(obj is! Map||obj['nonce']!=nonce||obj['name'] is! String||obj['data'] is! String||obj['type'] is! String)return;
      final name=(obj['name'] as String).replaceAll(RegExp(r'[/\\:*?"<>|\x00-\x1f]'),'-');
      final type=(obj['type'] as String).split(';').first.toLowerCase();
      const types={'application/pdf','text/calendar','text/csv','application/zip','image/jpeg','image/png','image/webp','image/heic','image/heif','audio/mpeg','audio/mp4','audio/webm','application/octet-stream'};
      if(name.isEmpty||name.length>128||!types.contains(type)||!RegExp(r'\.(pdf|ics|csv|zip|jpe?g|png|webp|heic|heif|mp3|m4a|webm)$',caseSensitive:false).hasMatch(name))return;
      final data=base64Decode(obj['data'] as String);if(data.isEmpty||data.length>25*1024*1024||!mounted)return;
      final allow=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('ذخیره فایل'),content:Text(name),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('انصراف')),TextButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('ذخیره'))]));
      if(allow==true&&mounted&&await currentTrusted()){
        await FilePicker.saveFile(dialogTitle:'ذخیره فایل',fileName:name,bytes:Uint8List.fromList(data),mimeType:type);
      }
    }on Object{if(mounted)ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('ذخیره فایل ممکن نشد.')));}
    finally{saving=false;}
  }
  void _fail(String msg){bootTimer?.cancel();if(mounted&&!ending)setState(()=>failure=msg);}
  Future<void> _end({required bool revoke})async{
    if(ending)return;ending=true;sessionTimer?.cancel();bootTimer?.cancel();bootAttempt++;
    if(revoke){try{await widget.auth.logout(widget.token);}on Object{/* local session still must end; UI does not claim global revocation */}}
    try{if(await currentTrusted()){await web.runJavaScript('if(location.origin === "$sampaOrigin"){sessionStorage.clear();}');}await web.clearCache();}on Object{/* discard view */}
    if(mounted)widget.onEnd();
  }
  Future<void> _retry()async{
    if(ending)return;
    setState(()=>failure=null);
    if(ready){
      try{await web.reload();}on Object{_fail('بارگذاری دوباره ممکن نشد.');}
      return;
    }
    _startBootDeadline();
    try{
      if(!created){await _setup();return;}
      if(installed&&await currentTrusted()){
        final present=await web.runJavaScriptReturningResult(sessionPresentScript);
        if(present==true||present.toString()=='true'){
          if(isDashboard(Uri.tryParse(await web.currentUrl()??'')))await web.reload();else await web.loadRequest(dashboardUri);
          // A same-URL reload can still expose the previous DOM until commit.
          // Wait for onPageFinished before testing the retried document.
          return;
        }
      }
      installed=false;
      await web.loadRequest(bootstrapUri);
      unawaited(_awaitBootstrap(bootAttempt));
    }on Object{_fail('بارگذاری دوباره ممکن نشد.');}
  }
  @override void didChangeAppLifecycleState(AppLifecycleState state){
    if(state==AppLifecycleState.resumed){if(paymentOpened){paymentOpened=false;unawaited(_retry());}else{unawaited(_checkSession());}}
  }
  @override void dispose(){WidgetsBinding.instance.removeObserver(this);sessionTimer?.cancel();bootTimer?.cancel();bootAttempt++;super.dispose();}
  @override Widget build(BuildContext context)=>PopScope(canPop:false,onPopInvokedWithResult:(didPop,_)async{
    if(didPop||ending)return;
    if(ready&&installed&&await web.canGoBack()){await web.goBack();return;}
    if(!context.mounted)return;
    final confirm=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('خروج از حساب؟'),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('انصراف')),TextButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('خروج'))]));
    if(confirm==true)await _end(revoke:true);
  },child:AnnotatedRegion<SystemUiOverlayStyle>(value:(panelDark?SystemUiOverlayStyle.light:SystemUiOverlayStyle.dark).copyWith(statusBarColor:Colors.transparent,systemNavigationBarColor:panelBackground),child:Scaffold(backgroundColor:panelBackground,body:SafeArea(child:Stack(children:[
    if(created)WebViewWidget(controller:web),
    if(!ready||failure!=null)Positioned.fill(child:ColoredBox(color:panelBackground,child:Center(child:Padding(padding:const EdgeInsets.all(24),child:Column(mainAxisSize:MainAxisSize.min,children:[
      if(failure==null)...[const CircularProgressIndicator(),const SizedBox(height:14),Text(installed?'در حال بارگذاری حساب…':'در حال اتصال به پنل…')]else...[Text(failure!,textAlign:TextAlign.center),const SizedBox(height:16),FilledButton(onPressed:_retry,child:const Text('تلاش دوباره'))],
      const SizedBox(height:12),TextButton(onPressed:()=>_end(revoke:true),child:const Text('خروج از حساب')),
    ]))))),
  ])))));
}
