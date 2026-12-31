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
import 'theme_preference.dart';
import 'native_push.dart';
import 'panel_file_bridge.dart';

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
  const PanelHost({super.key,required this.token,required this.dark,required this.auth,required this.onEnd,this.warmup,this.preference,this.onThemeChanged,this.systemDark});
  final String token;
  final bool dark;
  final bool? systemDark;
  final SampaTheme? preference;
  final ValueChanged<SampaTheme>? onThemeChanged;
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
  SampaTheme? lastWebPreference;
  int themeRevision=0;
  bool get osDark=>widget.systemDark??widget.dark;
  SampaTheme get nativePreference=>widget.preference??(widget.dark?SampaTheme.dark:SampaTheme.light);
  @override void didUpdateWidget(covariant PanelHost old){
    super.didUpdateWidget(old);
    if(widget.dark!=old.dark){panelDark=widget.dark;final controller=_web;if(controller!=null)unawaited(controller.setBackgroundColor(panelBackground).catchError((Object _){}));}
    if(widget.systemDark!=old.systemDark&&installed)unawaited(_syncWebSystem(osDark));
    if(widget.preference!=old.preference&&installed&&ready&&lastWebPreference!=nativePreference)unawaited(_syncWebTheme(nativePreference));
  }
  Future<void> _syncWebSystem(bool next)async{
    if(ending||!installed||!await currentTrusted()||ending||next!=osDark)return;
    try{await web.runJavaScript(panelSystemThemeScript(next)).timeout(PanelBootRecovery.probeTimeout);}on Object{/* next bootstrap or Desk syncs OS */}
  }
  Future<void> _syncWebTheme(SampaTheme next)async{
    if(ending||!installed||!await currentTrusted()||ending||next!=nativePreference)return;
    try{await web.runJavaScript(panelThemeInstallScript(next.name)).timeout(PanelBootRecovery.probeTimeout);}on Object{/* keep native selection; bootstrap syncs on next entry */}
  }
  Color get panelBackground=>panelDark?const Color(0xff1e1228):const Color(0xfffaf9fc);
  String? failure;
  Timer? sessionTimer, bootTimer, autoTimer, lateTimer;
  final recovery=PanelBootRecovery();
  bool retrying=false,lateProbeAllowed=false;
  int bootAttempt=0;
  int? pollingAttempt,bootstrapAttempt;
  final nonce=List.generate(24,(_)=>Random.secure().nextInt(256)).map((n)=>n.toRadixString(16).padLeft(2,'0')).join();
  late final NativePushController nativePush=NativePushController(widget.auth.api);
  @override void initState(){super.initState();WidgetsBinding.instance.addObserver(this);unawaited(_setup(_startBootDeadline()));if(nativePushClientEnabled){unawaited(nativePush.refresh(widget.token));WidgetsBinding.instance.addPostFrameCallback((_) {if(mounted)unawaited(_openPendingAnnouncement());});}}
  Future<bool> currentTrusted()async{try{return trustedOrigin(Uri.tryParse(await web.currentUrl().timeout(PanelBootRecovery.probeTimeout)??''));}on Object{return false;}}
  bool _current(int attempt)=>mounted&&!ending&&attempt==bootAttempt;
  bool _poll(int attempt)=>_current(attempt)&&!ready&&(failure==null||lateProbeAllowed);
  Future<void> _setup(int attempt)async{
    try{
      final prepared=await widget.warmup?._take();
      if(!_current(attempt))return;
      final web=prepared?.controller??_panelController();
      _web=web;
      await web.setJavaScriptMode(JavaScriptMode.unrestricted).timeout(PanelBootRecovery.probeTimeout);
      await web.setBackgroundColor(panelBackground).timeout(PanelBootRecovery.probeTimeout);
      if(!_current(attempt))return;
      final platform=web.platform;
      if(platform is AndroidWebViewController){
        await AndroidWebViewController.enableDebugging(false).timeout(PanelBootRecovery.probeTimeout);
        await platform.setOnShowFileSelector((params)async{
          if(!identical(_web,web)||!installed||!await currentTrusted())return <String>[];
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
        }).timeout(PanelBootRecovery.probeTimeout);
      }
      if(!_current(attempt))return;
      await web.addJavaScriptChannel('SampaSaveFile',onMessageReceived:(message){if(identical(_web,web))unawaited(_saveFile(message.message));}).timeout(PanelBootRecovery.probeTimeout);
      await web.addJavaScriptChannel('SampaPanelTheme',onMessageReceived:(message){if(identical(_web,web))unawaited(_panelTheme(message.message));}).timeout(PanelBootRecovery.probeTimeout);
      await web.addJavaScriptChannel('SampaUpdate',onMessageReceived:(message){if(identical(_web,web))unawaited(_openUpdate(message.message));}).timeout(PanelBootRecovery.probeTimeout);
      if(nativePushClientEnabled)await web.addJavaScriptChannel('SampaDevicePush',onMessageReceived:(message){if(identical(_web,web))unawaited(_devicePush(message.message));}).timeout(PanelBootRecovery.probeTimeout);
      if(!_current(attempt))return;
      await web.setNavigationDelegate(NavigationDelegate(
        onNavigationRequest:(r)=>identical(_web,web)&&!ending?_navigate(r):NavigationDecision.prevent,
        onPageStarted:(url){
          if(!identical(_web,web)||ending)return;
          final uri=Uri.tryParse(url);
          if(!trustedOrigin(uri)){_fail('آدرس صفحه معتبر نیست.');return;}
          if(installed&&ready&&(isDashboard(uri)||uri!.path=='/')&&mounted&&!ending){
            setState((){ready=false;failure=null;});
            recovery.reset();
            final next=_startBootDeadline();
            unawaited(Future<void>.delayed(const Duration(milliseconds:500),()=>_awaitDesk(next)));
          }
        },
        onPageFinished:(url){if(identical(_web,web)&&!ending)unawaited(_loaded(url));},
        onUrlChange:(_){if(identical(_web,web)&&installed){if(ready)unawaited(_checkSession());else unawaited(_awaitDesk(bootAttempt));}},
        onWebResourceError:(error){if(identical(_web,web)&&error.isForMainFrame==true){
          if(ready){_fail('بارگذاری پنل ممکن نشد. اینترنت را بررسی کن.');}
          else {_bootProblem('بارگذاری پنل ممکن نشد. اینترنت را بررسی کن.',bootAttempt);}
        }},
      )).timeout(PanelBootRecovery.probeTimeout);
      if(!_current(attempt))return;
      setState((){created=true;});
      if(prepared==null||prepared.failed)await web.loadRequest(bootstrapUri).timeout(PanelBootRecovery.probeTimeout);
      // Check the actual committed document, not only onPageFinished, which can
      // arrive before takeover or be delayed by unrelated resources.
      if(_current(attempt))unawaited(_awaitBootstrap(attempt));
    }on Object{if(_current(attempt)){if(created)unawaited(_awaitBootstrap(attempt));else _bootProblem('راه‌اندازی پنل ممکن نشد.',attempt);}}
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
      final go=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('باز کردن پیوند خارجی'),content:Text(uri!.host),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),style:TextButton.styleFrom(foregroundColor:themeAction(panelDark)),child:const Text('انصراف')),TextButton(onPressed:()=>Navigator.pop(ctx,true),style:TextButton.styleFrom(foregroundColor:themeAction(panelDark)),child:const Text('باز کردن'))]));
      if(go==true&&await currentTrusted())await launchUrl(uri!,mode:LaunchMode.externalApplication);
    }
    return NavigationDecision.prevent;
  }
  int _startBootDeadline(){
    bootTimer?.cancel();autoTimer?.cancel();lateTimer?.cancel();lateProbeAllowed=false;
    final attempt=++bootAttempt;
    if(recovery.available)autoTimer=Timer(PanelBootRecovery.retryAfter,()=>unawaited(_automaticRecovery(attempt)));
    bootTimer=Timer(PanelBootRecovery.attemptDeadline,(){
      if(_current(attempt)&&!ready)_showBootFailure('بارگذاری پنل طول کشید. دوباره تلاش کن.',attempt);
    });
    return attempt;
  }
  void _showBootFailure(String message,int attempt){
    if(!_current(attempt)||ready||failure!=null)return;
    bootTimer?.cancel();autoTimer?.cancel();
    // Keep an already running trusted page eligible for late success even
    // after the visible retry action has appeared. Never hide a later Desk.
    lateProbeAllowed=true;
    setState(()=>failure=message);
    lateTimer?.cancel();
    lateTimer=Timer(PanelBootRecovery.lateReadyGrace,()=>lateProbeAllowed=false);
    if(created&&installed)unawaited(_awaitDesk(attempt));
  }
  void _bootProblem(String message,int attempt){
    if(!_current(attempt)||ready)return;
    if(recovery.available&&!retrying)unawaited(_automaticRecovery(attempt));
    else _showBootFailure(message,attempt);
  }
  Future<void> _automaticRecovery(int attempt)async{
    if(!_current(attempt)||ready||retrying||!recovery.claim())return;
    // Probe first: a native URL can lag the document's fragment.
    if(created&&installed){
      try{
        final state=await _probeDesk();
        if(!_current(attempt)||ready)return;
        if(state=='ready'){_markReady(attempt);return;}
        if(state=='signed-out'){await _end(revoke:false);return;}
      }on Object{/* use the one bounded retry */}
    }
    if(_current(attempt)&&!ready)await _retry(automatic:true);
  }
  Future<String> _probeDesk()async{
    // This script contains no token; its own document origin/path/hash guard
    // is authoritative, unlike the platform controller's cached currentUrl.
    return (await web.runJavaScriptReturningResult(dashboardBootAndInsetScript).timeout(PanelBootRecovery.probeTimeout)).toString().replaceAll('"','');
  }
  void _markReady(int attempt){
    if(!_current(attempt)||ready)return;
    bootTimer?.cancel();autoTimer?.cancel();lateTimer?.cancel();lateProbeAllowed=false;
    sessionTimer?.cancel();
    sessionTimer=Timer.periodic(const Duration(seconds:3),(_)=>unawaited(_checkSession()));
    // Opening the authenticated Desk must not wait on the optional download/
    // theme bridge's platform callback, which can arrive late on real devices.
    setState((){ready=true;failure=null;});
    unawaited(_syncWebSystem(osDark));
    unawaited(_installBridge());
  }
  Future<void> _loaded(String url)async{
    if(ending||!trustedOrigin(Uri.tryParse(url)))return;
    final attempt=bootAttempt;
    if(!installed){
      unawaited(_awaitBootstrap(attempt));return;
    }
    if(!ready){
      // A late PageFinished gets another chance even after the visible deadline.
      if(failure!=null&&!lateProbeAllowed){
        try{if(await _probeDesk()=='ready')_markReady(attempt);}on Object{/* explicit retry remains */}
      }else unawaited(_awaitDesk(attempt));
      return;
    }
    await _checkSession();
    if(ending||!await currentTrusted())return;
    await _installBridge();
  }
  Future<void> _awaitBootstrap(int attempt)async{
    if(bootstrapAttempt==attempt)return;
    bootstrapAttempt=attempt;
    try{
      while(_poll(attempt)&&!installed){
        try{
          final controller=web;
          if(isBootstrap(Uri.tryParse(await controller.currentUrl().timeout(PanelBootRecovery.probeTimeout)??''))&&_current(attempt)&&identical(controller,_web)){
            final result=await controller.runJavaScriptReturningResult(sessionInstallScript(widget.token,panelDark,preference:nativePreference.name,systemDark:osDark)).timeout(PanelBootRecovery.probeTimeout);
            if(result==true||result.toString()=='true'){
              if(!_current(attempt))return;
              setState(()=>installed=true);
              // A real navigation may interrupt its JS callback. Always begin
              // readiness polling, not just when that callback completes.
              unawaited(_awaitDesk(attempt));
              try{await controller.runJavaScript(sessionTransferScript).timeout(PanelBootRecovery.probeTimeout);}on Object{/* next probe/recovery handles the commit */}
              return;
            }
          }
        }on Object{/* platform call interrupted; retry while bounded */}
        await Future<void>.delayed(const Duration(milliseconds:250));
      }
    }finally{if(bootstrapAttempt==attempt)bootstrapAttempt=null;}
  }
  Future<void> _awaitDesk(int attempt)async{
    if(pollingAttempt==attempt)return;
    pollingAttempt=attempt;
    try{
      while(_poll(attempt)){
        try{
          final state=await _probeDesk();
          if(!_current(attempt))return;
          if(state=='signed-out'){await _end(revoke:false);return;}
          if(state=='failed'&&failure==null){_bootProblem('پنل بارگذاری نشد. دوباره تلاش کن.',attempt);}
          if(state=='ready'){_markReady(attempt);return;}
        }on Object{/* navigation/platform timeout never blocks the next probe */}
        await Future<void>.delayed(const Duration(milliseconds:300));
      }
    }finally{if(pollingAttempt==attempt)pollingAttempt=null;}
  }
  Future<void> _checkSession()async{
    if(!installed||!ready||ending||checking)return;checking=true;
    try{
      if(!await currentTrusted())return;
      final r=await web.runJavaScriptReturningResult(sessionPresentScript).timeout(PanelBootRecovery.probeTimeout);
      if(r==false||r.toString()=='false'){await _end(revoke:false);}
    }on Object{/* retain only the current WebView session; network error is not logout */}
    finally{checking=false;}
  }
  // Existing PDF/ICS/report exports create same-origin blob URLs and click an
  // anchor, including detached anchors. Intercept only explicit download calls.
  // Random per-view capability stays in the closure, not in DOM or URL.
  String get nativePushBridgeScript=>nativePushClientEnabled?'''
    window.__sampaNativePushAction=(action)=>{
      if(location.origin==="$sampaOrigin"&&['status','enable','disable','settings'].includes(action))SampaDevicePush.postMessage(JSON.stringify({nonce:"$nonce",action}));
    };
    window.dispatchEvent(new Event('sampa-native-push-ready'));
  ''':'';
  String get _bridgeScript=>'''(() => {
    if(location.origin !== "$sampaOrigin" || !sessionStorage.getItem("$sessionKey")) return;
    ${panelFileBridgeScript(nonce)};
    if(window.__sampaNativeBridge) return;
    window.__sampaNativeApp={protocol:1};
    window.__sampaNativeUpdate=(path)=>{if(location.origin==="$sampaOrigin"&&typeof path==="string")SampaUpdate.postMessage(JSON.stringify({nonce:"$nonce",path}));};
    window.__sampaNativeBridge=true;
    window.dispatchEvent(new Event('sampa-native-app-info'));
    $nativePushBridgeScript;
    $nativePanelTopInsetScript;
    const reportTheme=()=>{try{
      if(location.origin!=="$sampaOrigin")return;
      const preference=localStorage.getItem('consult.theme');
      if(!['light','dark','system'].includes(preference))return;
      SampaPanelTheme.postMessage(JSON.stringify({nonce:"$nonce",preference,dark:document.documentElement.classList.contains('dark')}));
    }catch(_){}};
    reportTheme();
    new MutationObserver(reportTheme).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    window.addEventListener('sampa-preference-change', reportTheme);
    window.addEventListener('storage', reportTheme);
    document.addEventListener("click", e=>{
      const a=e.target.closest?.("a[target=_blank]");
      if(a){if(a.href.startsWith("https:"))a.target="_self";else e.preventDefault();}
    },true);
    window.open=function(url,target,features){
      if(typeof url==="string" && url.startsWith("https:")){location.href=url;return null;}
      return null;
    };
  })()''';
  Future<void> _installBridge()async{
    try{
      await web.runJavaScript(_bridgeScript).timeout(PanelBootRecovery.probeTimeout);
      final info=await const MethodChannel('ir.sampastudy/app_info').invokeMapMethod<String,dynamic>('version').timeout(const Duration(seconds:2));
      if(info==null||ending||!installed||!await currentTrusted())return;
      final version=info['version'],code=info['versionCode'];
      if(info['packageName']!='ir.sampastudy.sampa_consulting_native'||version is! String||!RegExp(r'^\d{1,3}\.\d{1,3}\.\d{1,3}$').hasMatch(version)||code is! int||code<1||code>2100000000)return;
      final payload=jsonEncode({'protocol':1,'packageName':info['packageName'],'version':version,'versionCode':code});
      await web.runJavaScript('''(() => {
        if(location.origin!=="$sampaOrigin"||!sessionStorage.getItem("$sessionKey"))return;
        window.__sampaNativeApp=$payload;
        window.dispatchEvent(new Event('sampa-native-app-info'));
      })()''').timeout(PanelBootRecovery.probeTimeout);
    }on Object{/* Optional update info never delays the authenticated panel. */}
  }
  Future<void> _openUpdate(String message)async{
    if(ending||!installed||!ready||message.length>240||!await currentTrusted())return;
    try{
      final request=jsonDecode(message);
      if(request is! Map||request['nonce']!=nonce||request['path'] is! String)return;
      final path=request['path'] as String;
      if(!RegExp(r'^/downloads/consulting/SamPa-Consulting-[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}-arm64\.apk$').hasMatch(path))return;
      final uri=Uri.parse('$sampaOrigin$path');
      if(!await currentTrusted()||ending)return;
      if(!await launchUrl(uri,mode:LaunchMode.externalApplication)&&mounted){
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('باز کردن لینک دانلود ممکن نشد.')));
      }
    }on Object{/* No download to an untrusted target. */}
  }
  bool openingAnnouncement=false;
  Future<void> _openPendingAnnouncement()async{
    if(ending||openingAnnouncement)return;openingAnnouncement=true;
    try{
      if(await nativePush.pendingCategory()!='announcements'||ending||!mounted)return;
      final v=await widget.auth.api.request('native-push/announcements',bearer:widget.token);
      if(ending||!mounted||v['rows'] is! List)return;
      final rows=(v['rows'] as List).whereType<Map>().take(20).toList();
      if(rows.isEmpty)return;
      await showDialog<void>(context:context,builder:(ctx)=>AlertDialog(title:const Text('اطلاعیه‌های سمپا'),content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.start,children:rows.map((r)=>Padding(padding:const EdgeInsets.only(bottom:16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(r['title'] is String?r['title'] as String:'',style:const TextStyle(fontWeight:FontWeight.bold)),Text(r['body'] is String?r['body'] as String:'')]))).toList())),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('بستن'))]));
    }on Object{/* Authenticated panel remains accessible even if inbox cannot load. */}
    finally{openingAnnouncement=false;}
  }
  Future<void> _devicePush(String message)async{
    if(ending||!installed||message.length>240||!await currentTrusted())return;
    Map<String,dynamic> response={'state':'error'};
    try{
      final v=jsonDecode(message);
      if(v is! Map||v['nonce']!=nonce||!mounted)return;
      switch(v['action']){
        case 'status':response=await nativePush.status(widget.token);break;
        case 'enable':
          final allowed=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('اعلان روی گوشی'),content:const Text('با فعال‌سازی، اطلاعیه‌ها و یادآوری‌های انتخابی حسابت روی گوشی نمایش داده می‌شوند. متن خصوصی پیام‌ها در اعلان گوشی فرستاده نمی‌شود. برای رساندن اعلان از سرویس ارسال اعلان دستگاه استفاده می‌شود.'),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('فعلاً نه')),FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('فعال‌سازی'))]));
          if(allowed==true&&!ending&&mounted&&await currentTrusted())response=await nativePush.enable(widget.token);
          else response=await nativePush.status(widget.token);break;
        case 'disable':response=await nativePush.disable(widget.token);break;
        case 'settings':await nativePush.openSettings();response=await nativePush.status(widget.token);break;
        default:return;
      }
    }on Object{/* Never return raw errors or device identifiers to webpage. */}
    if(!ending&&installed&&await currentTrusted())try{
      await web.runJavaScript('if(location.origin === "$sampaOrigin"){window.dispatchEvent(new CustomEvent("sampa-native-push-status",{detail:${jsonEncode(response)}}));}').timeout(PanelBootRecovery.probeTimeout);
    }on Object{/* current page may have changed */}
  }
  Future<void> _panelTheme(String message)async{
    if(ending||!installed||message.length>240)return;
    final revision=++themeRevision;
    if(!await currentTrusted()||ending||revision!=themeRevision)return;
    try{
      final value=jsonDecode(message);
      if(value is! Map||value['nonce']!=nonce||value['dark'] is! bool||!mounted)return;
      final preference=SampaTheme.parse(value['preference']);
      if(preference==null||ending)return;
      final reported=value['dark'] as bool;
      final next=preference==SampaTheme.system?osDark:reported;
      if(preference==SampaTheme.system&&reported!=next)unawaited(_syncWebSystem(next));
      if(preference!=SampaTheme.system&&next!=(preference==SampaTheme.dark))return;
      lastWebPreference=preference;
      widget.onThemeChanged?.call(preference);
      if(next!=panelDark){setState(()=>panelDark=next);await web.setBackgroundColor(panelBackground);}
    }on Object{/* ignore malformed/stale messages */}
  }
  void _fileSaveMessage(String text){
    if(mounted&&!ending)ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content:Text(text)));
  }
  Future<void> _saveFile(String message)async{
    if(ending||!installed||!mounted||message.length>36*1024*1024||!await currentTrusted())return;
    if(ending||!installed||!mounted)return;
    try{
      final obj=jsonDecode(message);
      if(obj is! Map||obj['nonce']!=nonce)return;
      if(obj['error'] is String){
        switch(obj['error']){
          case 'size':_fileSaveMessage('حجم فایل نامعتبر است؛ حداکثر ۲۵ مگابایت.');break;
          case 'unavailable':_fileSaveMessage('فایل در دسترس نیست؛ دوباره خروجی بگیر.');break;
          case 'read':_fileSaveMessage('خواندن فایل ممکن نشد؛ دوباره تلاش کن.');break;
        }
        return;
      }
      if(saving){_fileSaveMessage('ابتدا ذخیره فایل قبلی را تمام کن.');return;}
      if(obj['name'] is! String||obj['data'] is! String||obj['type'] is! String){
        _fileSaveMessage('فایل معتبر نیست.');return;
      }
      final name=(obj['name'] as String).replaceAll(RegExp(r'[/\\:*?"<>|\x00-\x1f]'),'-');
      final type=(obj['type'] as String).split(';').first.toLowerCase();
      const types={'application/pdf','text/calendar','text/csv','application/zip','image/jpeg','image/png','image/webp','image/heic','image/heif','audio/mpeg','audio/mp4','audio/webm','application/octet-stream'};
      if(name.isEmpty||name.length>128||!types.contains(type)||!RegExp(r'\.(pdf|ics|csv|zip|jpe?g|png|webp|heic|heif|mp3|m4a|webm)$',caseSensitive:false).hasMatch(name)){
        _fileSaveMessage('نوع یا نام فایل پشتیبانی نمی‌شود.');return;
      }
      final data=base64Decode(obj['data'] as String);
      if(data.isEmpty||data.length>25*1024*1024){_fileSaveMessage('حجم فایل نامعتبر است؛ حداکثر ۲۵ مگابایت.');return;}
      if(!mounted||ending||!installed)return;
      saving=true;
      try{
        final allow=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('ذخیره فایل'),content:Text(name),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),style:TextButton.styleFrom(foregroundColor:themeAction(panelDark)),child:const Text('انصراف')),TextButton(onPressed:()=>Navigator.pop(ctx,true),style:TextButton.styleFrom(foregroundColor:themeAction(panelDark)),child:const Text('ذخیره'))]));
        if(allow==true&&mounted&&!ending&&installed&&await currentTrusted()){
          if(!mounted||ending||!installed)return;
          final saved=await FilePicker.saveFile(dialogTitle:'ذخیره فایل',fileName:name,bytes:Uint8List.fromList(data),mimeType:type);
          if(saved!=null)_fileSaveMessage('فایل ذخیره شد.');
        }
      }finally{saving=false;}
    }on Object{_fileSaveMessage('ذخیره فایل ممکن نشد؛ دوباره تلاش کن.');}
  }
  void _fail(String msg){bootTimer?.cancel();autoTimer?.cancel();lateTimer?.cancel();lateProbeAllowed=false;if(mounted&&!ending)setState(()=>failure=msg);}
  Future<void> _end({required bool revoke})async{
    if(ending)return;ending=true;sessionTimer?.cancel();bootTimer?.cancel();autoTimer?.cancel();lateTimer?.cancel();bootAttempt++;
    if(nativePushClientEnabled)await nativePush.disable(widget.token,endSession:true);
    if(revoke){try{await widget.auth.logout(widget.token);}on Object{/* local session still must end; UI does not claim global revocation */}}
    try{if(await currentTrusted()){await web.runJavaScript('if(location.origin === "$sampaOrigin"){sessionStorage.clear();}').timeout(PanelBootRecovery.probeTimeout);}await web.clearCache().timeout(PanelBootRecovery.probeTimeout);}on Object{/* discard view */}
    if(mounted)widget.onEnd();
  }
  Future<void> _retry({bool automatic=false})async{
    if(ending||retrying||!mounted)return;
    retrying=true;
    if(!automatic)recovery.reset();
    sessionTimer?.cancel();
    setState((){failure=null;ready=false;});
    final attempt=_startBootDeadline();
    try{
      if(!created){await _setup(attempt);return;}
      if(installed&&await currentTrusted()){
        final present=await web.runJavaScriptReturningResult(sessionPresentScript).timeout(PanelBootRecovery.probeTimeout);
        if(!_current(attempt))return;
        if(present==true||present.toString()=='true'){
          final url=Uri.tryParse(await web.currentUrl().timeout(PanelBootRecovery.probeTimeout)??'');
          if(!_current(attempt))return;
          if(isDashboard(url))await web.reload().timeout(PanelBootRecovery.probeTimeout);
          else await web.loadRequest(dashboardUri).timeout(PanelBootRecovery.probeTimeout);
          if(_current(attempt))unawaited(_awaitDesk(attempt));
          return;
        }
      }
      if(!_current(attempt))return;
      installed=false;
      await web.loadRequest(bootstrapUri).timeout(PanelBootRecovery.probeTimeout);
      if(_current(attempt))unawaited(_awaitBootstrap(attempt));
    }on Object{
      if(_current(attempt)){
        // A loadRequest/reload callback can time out even when the new
        // document is committing. Keep probing rather than freezing.
        if(created){if(installed)unawaited(_awaitDesk(attempt));else unawaited(_awaitBootstrap(attempt));}
        else _showBootFailure('راه‌اندازی پنل ممکن نشد.',attempt);
      }
    }finally{retrying=false;}
  }
  @override void didChangeAppLifecycleState(AppLifecycleState state){
    if(state==AppLifecycleState.resumed){if(nativePushClientEnabled){unawaited(nativePush.refresh(widget.token));unawaited(_openPendingAnnouncement());}if(paymentOpened){paymentOpened=false;unawaited(_retry());}
      else if(!ready&&created){if(installed)unawaited(_loaded(sampaOrigin));else unawaited(_awaitBootstrap(bootAttempt));}
      else unawaited(_checkSession());}
  }
  @override void dispose(){WidgetsBinding.instance.removeObserver(this);sessionTimer?.cancel();bootTimer?.cancel();autoTimer?.cancel();lateTimer?.cancel();bootAttempt++;super.dispose();}
  @override Widget build(BuildContext context)=>PopScope(canPop:false,onPopInvokedWithResult:(didPop,_)async{
    if(didPop||ending)return;
    if(ready&&installed&&await web.canGoBack()){await web.goBack();return;}
    if(!context.mounted)return;
    final confirm=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:const Text('خروج از حساب؟'),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),style:TextButton.styleFrom(foregroundColor:themeAction(panelDark)),child:const Text('انصراف')),TextButton(onPressed:()=>Navigator.pop(ctx,true),style:TextButton.styleFrom(foregroundColor:themeAction(panelDark)),child:const Text('خروج'))]));
    if(confirm==true)await _end(revoke:true);
  },child:AnnotatedRegion<SystemUiOverlayStyle>(value:(panelDark?SystemUiOverlayStyle.light:SystemUiOverlayStyle.dark).copyWith(statusBarColor:Colors.transparent,systemNavigationBarColor:panelBackground),child:Scaffold(backgroundColor:panelBackground,body:SafeArea(child:Stack(children:[
    if(created)WebViewWidget(controller:web),
    if(!ready||failure!=null)Positioned.fill(child:ColoredBox(color:panelBackground,child:Center(child:Padding(padding:const EdgeInsets.all(24),child:Column(mainAxisSize:MainAxisSize.min,children:[
      if(failure==null)...[CircularProgressIndicator(color:themeAction(panelDark)),const SizedBox(height:14),Text(installed?'در حال بارگذاری حساب…':'در حال اتصال به پنل…')]else...[Text(failure!,textAlign:TextAlign.center),const SizedBox(height:16),FilledButton(onPressed:_retry,style:FilledButton.styleFrom(backgroundColor:themeAction(panelDark),foregroundColor:themeActionInk(panelDark)),child:const Text('تلاش دوباره'))],
      const SizedBox(height:12),TextButton(onPressed:()=>_end(revoke:true),style:TextButton.styleFrom(foregroundColor:themeAction(panelDark)),child:const Text('خروج از حساب')),
    ]))))),
  ])))));
}
