import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// R4's approved three poster scenes, using the original vector composition
/// and exact copy. Native controls remain interactive throughout.
class LiveIntro extends StatefulWidget {
  const LiveIntro({super.key,required this.dark,required this.toggleTheme,required this.onLogin,required this.onSignup});
  final bool dark;
  final VoidCallback toggleTheme,onLogin,onSignup;
  @override State<LiveIntro> createState()=>_LiveIntroState();
}
class _LiveIntroState extends State<LiveIntro> with WidgetsBindingObserver,SingleTickerProviderStateMixin {
  int index=0;
  bool playing=true,reduced=false,foreground=true;
  late final AnimationController slideProgress;
  static const slideDuration=Duration(milliseconds:3800);
  static const heads=['هر روز، یه قدم جلوتر.','برنامه‌ای برای تو.','از اشتباهت یاد بگیر.'];
  static const subs=['از برنامه تا تحلیل آزمون','متناسب با زمان و هدف تو','تحلیل آزمون و پیگیری پیشرفت'];
  @override void initState(){
    super.initState();WidgetsBinding.instance.addObserver(this);
    slideProgress=AnimationController(vsync:this,duration:slideDuration)
      ..addStatusListener((status){if(status==AnimationStatus.completed&&playing&&!reduced&&foreground)show(index+1);});
  }
  @override void didChangeDependencies(){super.didChangeDependencies();reduced=MediaQuery.disableAnimationsOf(context);_syncPlayback();}
  void _syncPlayback(){
    if(playing&&!reduced&&foreground){if(!slideProgress.isAnimating)slideProgress.forward();}
    else {slideProgress.stop();}
  }
  void show(int i){if(!mounted)return;slideProgress.reset();setState(()=>index=(i+3)%3);_syncPlayback();}
  @override void didChangeAppLifecycleState(AppLifecycleState state){foreground=state==AppLifecycleState.resumed;_syncPlayback();}
  @override void dispose(){WidgetsBinding.instance.removeObserver(this);slideProgress.dispose();super.dispose();}
  Color get bg=>widget.dark?const Color(0xff281137):const Color(0xfff8f4fb);
  Color get ink=>widget.dark?const Color(0xfffff8ff):const Color(0xff281137);
  Color get accent=>widget.dark?const Color(0xffdcfa69):const Color(0xff77329e);
  Color get progressTrack=>widget.dark?const Color(0xff927ba2):const Color(0xffad98bd);
  Widget text(String val,{double size=14,FontWeight weight=FontWeight.w700,Color? color,String font='Sahel'})=>Text(val,style:TextStyle(fontFamily:font,fontSize:size,fontWeight:weight,height:1.55,color:color??ink));
  Widget button(String label,VoidCallback tap,{required bool primary}){
    return primary?FilledButton(onPressed:tap,style:FilledButton.styleFrom(backgroundColor:widget.dark?const Color(0xffdcfa69):const Color(0xff281137),minimumSize:const Size.fromHeight(56),shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(16))),child:text(label,size:16,color:widget.dark?const Color(0xff281137):Colors.white)):OutlinedButton(onPressed:tap,style:OutlinedButton.styleFrom(backgroundColor:bg,minimumSize:const Size.fromHeight(56),side:BorderSide(color:widget.dark?const Color(0xffa68bb9):const Color(0xff8f80a0)),shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(16))),child:text(label,size:16));
  }
  @override Widget build(BuildContext context)=>Scaffold(backgroundColor:bg,body:SafeArea(child:LayoutBuilder(builder:(context,box){
    final pad=box.maxWidth<350?16.0:24.0;
    final asset='assets/intro/$index-${widget.dark?'dark':'light'}.svg';
    return Stack(children:[
      Positioned.fill(child:ExcludeSemantics(child:AnimatedSwitcher(duration:reduced?Duration.zero:const Duration(milliseconds:420),child:SvgPicture.asset(asset,key:ValueKey(asset),fit:BoxFit.fill,width:box.maxWidth,height:box.maxHeight,excludeFromSemantics:true)))),
      // Layout can scroll at large text/short viewport. Art is decoration only.
      Positioned.fill(child:GestureDetector(onHorizontalDragEnd:(d){final v=d.primaryVelocity??0;if(v.abs()>150)show(index+(v>0?1:-1));},child:SingleChildScrollView(child:ConstrainedBox(constraints:BoxConstraints(minHeight:box.maxHeight),child:IntrinsicHeight(child:Padding(padding:EdgeInsets.symmetric(horizontal:pad,vertical:8),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
        Row(children:[
          SvgPicture.asset('assets/brand.svg',width:80,height:49,colorFilter:widget.dark?const ColorFilter.mode(Colors.white,BlendMode.srcIn):null,excludeFromSemantics:true),const Spacer(),
          IconButton(tooltip:widget.dark?'تم روشن':'تم تاریک',onPressed:widget.toggleTheme,icon:SvgPicture.asset('assets/solar/${widget.dark?'sun':'moon'}.svg',width:24,height:24,colorFilter:ColorFilter.mode(accent,BlendMode.srcIn)),constraints:const BoxConstraints(minHeight:48,minWidth:48)),
        ]),
        SizedBox(height:box.maxWidth<350?14:28),
        text(heads[index],size:box.maxWidth<350?25:32,font:'Hasti',weight:FontWeight.w900),
        text(subs[index],size:16,color:accent),
        const Expanded(child:SizedBox(height:180)),
        Row(children:[
          for(var i=0;i<3;i++)Expanded(child:Semantics(selected:index==i,button:true,label:'اسلاید ${i+1}',child:InkWell(
            onTap:()=>show(i),borderRadius:BorderRadius.circular(6),child:SizedBox(height:44,child:Center(child:Padding(
              padding:const EdgeInsets.symmetric(horizontal:3),child:AnimatedBuilder(animation:slideProgress,builder:(context,_)=>ClipRRect(
                borderRadius:BorderRadius.circular(4),child:ExcludeSemantics(child:LinearProgressIndicator(key:ValueKey('intro-progress-$i'),
                  minHeight:5,value:i<index?1.0:i>index?0.0:reduced?1.0:slideProgress.value,
                  backgroundColor:progressTrack,color:accent,trackGap:0,stopIndicatorRadius:0,borderRadius:BorderRadius.circular(4),
                )),
              )),
            ))),
          ))),
          if(!reduced)IconButton(tooltip:playing?'توقف نمایش اسلایدها':'پخش اسلایدها',onPressed:(){setState(()=>playing=!playing);_syncPlayback();},icon:Icon(playing?Icons.pause:Icons.play_arrow,color:ink),constraints:const BoxConstraints(minHeight:44,minWidth:44)),
        ]),
        button('ثبت‌نام دانش‌آموز',widget.onSignup,primary:true),const SizedBox(height:10),button('ورود به حساب',widget.onLogin,primary:false),
      ]))))))),
    ]);
  })));
}
