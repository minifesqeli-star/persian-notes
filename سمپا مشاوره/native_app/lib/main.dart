import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'live_api.dart';
import 'live_intro.dart';
import 'live_auth.dart';
import 'panel_host.dart';
import 'theme_preference.dart';

Future<void> main()async{
  WidgetsFlutterBinding.ensureInitialized();
  final api=HttpsLiveApi(),store=NativeThemeStore();
  final auth=AuthClient(api);
  // Network prefetch starts independently of the local preference read.
  unawaited(auth.features().then<void>((_) {},onError:(Object _){}));
  final theme=await store.read();
  runApp(SampaNativeApp(api:api,themeStore:store,initialTheme:theme,authClient:auth));
}
class SampaNativeApp extends StatefulWidget{
  const SampaNativeApp({super.key,required this.api,this.themeStore,this.initialTheme=SampaTheme.dark,this.authClient});
  final LiveApi api;
  final NativeThemeStore? themeStore;
  final SampaTheme initialTheme;
  final AuthClient? authClient;
  @override State<SampaNativeApp> createState()=>_SampaNativeAppState();
}
enum Entry{intro,login,signup,panel}
class _SampaNativeAppState extends State<SampaNativeApp> with WidgetsBindingObserver{
  late SampaTheme preference=widget.initialTheme;
  bool get systemDark=>WidgetsBinding.instance.platformDispatcher.platformBrightness==Brightness.dark;
  bool get dark=>preference.resolve(systemDark?Brightness.dark:Brightness.light);
  void chooseTheme(SampaTheme next){if(next==preference)return;setState(()=>preference=next);final store=widget.themeStore;if(store!=null)unawaited(store.save(next));}
  void toggleTheme()=>chooseTheme(dark?SampaTheme.light:SampaTheme.dark);
  @override void didChangePlatformBrightness(){if(mounted)setState((){});}
  @override void dispose(){WidgetsBinding.instance.removeObserver(this);super.dispose();}
  Entry entry=Entry.intro;
  String? token;
  late final AuthClient client=widget.authClient??AuthClient(widget.api);
  PanelBootstrapWarmup warmup=PanelBootstrapWarmup();
  @override void initState(){super.initState();WidgetsBinding.instance.addObserver(this);unawaited(client.features().then<void>((_) {},onError:(Object _){}));}
  void go(Entry e){if(e==Entry.login||e==Entry.signup)unawaited(warmup.start());setState(()=>entry=e);}
  void accept(String t){if(validToken(t)){setState((){token=t;entry=Entry.panel;});}}
  void end(){warmup=PanelBootstrapWarmup();unawaited(warmup.start());setState((){token=null;entry=Entry.login;});}
  @override Widget build(BuildContext context){
    final bg=dark?const Color(0xff1e1228):const Color(0xfffaf9fc);
    final ink=dark?const Color(0xfffff8ff):const Color(0xff33203f);
    final action=themeAction(dark);
    return MaterialApp(title:'سمپا مشاوره',debugShowCheckedModeBanner:false,locale:const Locale('fa','IR'),localizationsDelegates:GlobalMaterialLocalizations.delegates,supportedLocales:const [Locale('fa','IR')],
      theme:ThemeData(useMaterial3:true,fontFamily:'Sahel',scaffoldBackgroundColor:bg,colorScheme:ColorScheme.fromSeed(seedColor:action,brightness:dark?Brightness.dark:Brightness.light,primary:action,onPrimary:themeActionInk(dark),surface:bg,onSurface:ink),textTheme:TextTheme(bodyMedium:TextStyle(color:ink,fontSize:14,height:1.6))),
      home:AnnotatedRegion<SystemUiOverlayStyle>(value:dark?SystemUiOverlayStyle.light:SystemUiOverlayStyle.dark,child:Directionality(textDirection:TextDirection.rtl,child:switch(entry){
        Entry.intro=>LiveIntro(dark:dark,toggleTheme:toggleTheme,onLogin:()=>go(Entry.login),onSignup:()=>go(Entry.signup)),
        Entry.login||Entry.signup=>LiveAuthPage(key:ValueKey(entry),client:client,signup:entry==Entry.signup,dark:dark,toggleTheme:toggleTheme,onBack:()=>go(Entry.intro),onSession:accept),
        Entry.panel=>PanelHost(key:const ValueKey('live-panel'),token:token!,dark:dark,systemDark:systemDark,preference:preference,onThemeChanged:chooseTheme,auth:client,onEnd:end,warmup:warmup),
      })));
  }
}
