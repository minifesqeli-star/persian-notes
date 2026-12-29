import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'live_api.dart';
import 'live_intro.dart';
import 'live_auth.dart';
import 'panel_host.dart';

void main(){WidgetsFlutterBinding.ensureInitialized();runApp(SampaNativeApp(api:HttpsLiveApi()));}
class SampaNativeApp extends StatefulWidget{
  const SampaNativeApp({super.key,required this.api});
  final LiveApi api;
  @override State<SampaNativeApp> createState()=>_SampaNativeAppState();
}
enum Entry{intro,login,signup,panel}
class _SampaNativeAppState extends State<SampaNativeApp>{
  bool dark=true;
  Entry entry=Entry.intro;
  String? token;
  late final AuthClient client=AuthClient(widget.api);
  PanelBootstrapWarmup warmup=PanelBootstrapWarmup();
  @override void initState(){super.initState();unawaited(client.features().then<void>((_) {},onError:(Object _){}));}
  void go(Entry e){if(e==Entry.login||e==Entry.signup)unawaited(warmup.start());setState(()=>entry=e);}
  void accept(String t){if(validToken(t)){setState((){token=t;entry=Entry.panel;});}}
  void end(){warmup=PanelBootstrapWarmup();unawaited(warmup.start());setState((){token=null;entry=Entry.login;});}
  @override Widget build(BuildContext context){
    final bg=dark?const Color(0xff1e1228):const Color(0xfffaf9fc);
    final ink=dark?const Color(0xfffff8ff):const Color(0xff33203f);
    final action=dark?const Color(0xffdcfa69):const Color(0xff77329e);
    return MaterialApp(title:'سمپا مشاوره',debugShowCheckedModeBanner:false,locale:const Locale('fa','IR'),localizationsDelegates:GlobalMaterialLocalizations.delegates,supportedLocales:const [Locale('fa','IR')],
      theme:ThemeData(useMaterial3:true,fontFamily:'Sahel',scaffoldBackgroundColor:bg,colorScheme:ColorScheme.fromSeed(seedColor:action,brightness:dark?Brightness.dark:Brightness.light,primary:action,surface:bg,onSurface:ink),textTheme:TextTheme(bodyMedium:TextStyle(color:ink,fontSize:14,height:1.6))),
      home:AnnotatedRegion<SystemUiOverlayStyle>(value:dark?SystemUiOverlayStyle.light:SystemUiOverlayStyle.dark,child:Directionality(textDirection:TextDirection.rtl,child:switch(entry){
        Entry.intro=>LiveIntro(dark:dark,toggleTheme:()=>setState(()=>dark=!dark),onLogin:()=>go(Entry.login),onSignup:()=>go(Entry.signup)),
        Entry.login||Entry.signup=>LiveAuthPage(key:ValueKey(entry),client:client,signup:entry==Entry.signup,dark:dark,toggleTheme:()=>setState(()=>dark=!dark),onBack:()=>go(Entry.intro),onSession:accept),
        Entry.panel=>PanelHost(key:const ValueKey('live-panel'),token:token!,dark:dark,auth:client,onEnd:end,warmup:warmup),
      })));
  }
}
