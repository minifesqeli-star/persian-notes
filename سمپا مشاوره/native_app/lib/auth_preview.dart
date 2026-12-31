import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// Mirrors public/auth-v2.css and auth-v2.js. This is a standalone visual
/// fixture, not a login form. No actual phone, email, password or OTP is read.
class NativeAuthPreview extends StatefulWidget {
  const NativeAuthPreview({super.key, required this.dark});
  final bool dark;
  @override
  State<NativeAuthPreview> createState() => _NativeAuthPreviewState();
}
class _NativeAuthPreviewState extends State<NativeAuthPreview> {
  int step=1;
  bool phone=true;
  Color get ink=>widget.dark?const Color(0xfffff8ff):const Color(0xff2c1b37);
  Color get muted=>widget.dark?const Color(0xffc8b7d3):const Color(0xff7d7187);
  Color get bg=>widget.dark?const Color(0xff160e1e):const Color(0xfff6f4f9);
  Color get card=>widget.dark?const Color(0xff21162b):Colors.white;
  Color get line=>widget.dark?const Color(0xff453354):const Color(0xffe6ddea);
  Color get accent=>widget.dark?const Color(0xffdbabfa):const Color(0xff752c86);
  static const lime=Color(0xffdcfa69);
  Widget text(String value,{double size=14,Color? color,FontWeight weight=FontWeight.w400,
    bool hasti=false,TextAlign? align})=>Text(value,textAlign:align,
      style:TextStyle(fontFamily:hasti?'Hasti':'Sahel',fontWeight:weight,fontSize:size,height:1.75,color:color??ink));
  Widget icon(String name,{Color? color,double size=22})=>SvgPicture.asset('assets/solar/$name.svg',
    width:size,height:size,colorFilter:ColorFilter.mode(color??accent,BlendMode.srcIn),excludeFromSemantics:true);
  Widget button(String label,VoidCallback onTap,{bool outline=false})=>Material(
    color:outline?card:const Color(0xff752c86),
    shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(12),side:BorderSide(color:outline?line:const Color(0xff752c86))),
    child:InkWell(onTap:onTap,borderRadius:BorderRadius.circular(12),
      child:ConstrainedBox(constraints:const BoxConstraints(minHeight:52),
        child:Center(child:Padding(padding:const EdgeInsets.symmetric(horizontal:10,vertical:10),
          child:text(label,color:outline?ink:Colors.white,weight:FontWeight.w700))))));
  Widget field()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    text(phone?'شماره موبایل':'ایمیل',size:13,weight:FontWeight.w700),
    const SizedBox(height:7),
    Container(height:52,padding:const EdgeInsets.symmetric(horizontal:14),
      decoration:BoxDecoration(color:card,border:Border.all(color:line),borderRadius:BorderRadius.circular(12)),
      child:Row(children:[icon(phone?'user':'chat',color:muted),const SizedBox(width:8),
        Expanded(child:Directionality(textDirection:TextDirection.ltr,
          child:text(phone?'09XX XXX XXXX':'sample@example.invalid',color:muted,size:15,align:TextAlign.left))),
      ])),
  ]);
  Widget progress()=>Row(children:[
    Expanded(child:text(step==1?'مرحله ۱ از ۲':'مرحله ۲ از ۲',size:12,color:muted,weight:FontWeight.w700)),
    for(var i=1;i<=2;i++) Padding(padding:const EdgeInsetsDirectional.only(start:6),
      child:Container(height:4,width:44,decoration:BoxDecoration(
        borderRadius:BorderRadius.circular(99),
        gradient:i<=step?const LinearGradient(colors:[Color(0xff9d35a5),Color(0xffc43c8c)]):null,
        color:i>step?line:null))),
  ]);
  Widget form()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,mainAxisSize:MainAxisSize.min,children:[
    progress(),const SizedBox(height:24),
    text(step==1?'ساخت حساب کاربری':phone?'کد تأیید رو وارد کن':'ایمیلت رو تأیید کن',
      hasti:true,size:28,weight:FontWeight.w900,align:TextAlign.center),
    const SizedBox(height:24),
    if(step==1)...[
      field(),const SizedBox(height:16),button('نمایش مرحله تأیید',()=>setState(()=>step=2)),
      const SizedBox(height:15),Row(children:[Expanded(child:Divider(color:line)),const SizedBox(width:12),text('یا',color:muted),const SizedBox(width:12),Expanded(child:Divider(color:line))]),
      const SizedBox(height:15),button(phone?'ادامه با ایمیل':'ادامه با شماره موبایل',()=>setState(()=>phone=!phone),outline:true),
    ] else ...[
      text('نمونه رابط تأیید ۶ رقمی؛ هیچ کدی ارسال نشده است.',color:muted,align:TextAlign.center),
      const SizedBox(height:20),
      Directionality(textDirection:TextDirection.ltr,child:Row(children:[
        for(var i=0;i<6;i++) Expanded(child:Container(height:52,
          margin:EdgeInsets.only(right:i==5?0:6),alignment:Alignment.center,
          decoration:BoxDecoration(color:card,border:Border.all(color:line),borderRadius:BorderRadius.circular(12)),
          child:text('–',color:muted,size:19))),
      ])),const SizedBox(height:18),
      button(phone?'ویرایش شماره':'ویرایش ایمیل',()=>setState(()=>step=1),outline:true),
      const SizedBox(height:12),button('بازگشت به نمونه پنل',()=>Navigator.pop(context)),
    ],
    const SizedBox(height:25),
    text('پیش‌نمایش آفلاین ثبت‌نام • دریافت اطلاعات واقعی غیرفعال است.',size:12,color:muted,align:TextAlign.center),
  ]);
  Widget aside()=>Container(color:const Color(0xff2c173c),child:Stack(alignment:Alignment.center,children:[
    Positioned(top:-80,left:-80,child:Container(width:420,height:420,
      decoration:BoxDecoration(shape:BoxShape.circle,border:Border.all(color:const Color(0x33ffffff)),
        boxShadow:const [BoxShadow(color:Color(0x12ffffff),spreadRadius:35),BoxShadow(color:Color(0x08ffffff),spreadRadius:70)]))),
    Padding(padding:const EdgeInsets.all(28),child:Column(mainAxisAlignment:MainAxisAlignment.center,children:[
      Image.asset('assets/mentor.webp',width:210,height:205,fit:BoxFit.contain,excludeFromSemantics:true),
      const SizedBox(height:20),text('مسیرت رو',hasti:true,size:31,color:Colors.white,weight:FontWeight.w900),
      text('به سمپا بسپر!',hasti:true,size:31,color:lime,weight:FontWeight.w900),
      const SizedBox(height:14),text('برنامه‌ریزی، پیگیری و تحلیل آزمون',size:14,color:const Color(0xfff5eafa),align:TextAlign.center),
    ])),
  ]));
  @override
  Widget build(BuildContext context)=>Scaffold(backgroundColor:bg,
    body:SafeArea(child:LayoutBuilder(builder:(context,box){
      final wide=box.maxWidth>=760;
      final cardWidth=wide?1080.0:440.0;
      final formPane=Padding(padding:EdgeInsets.all(wide?48:20),
        child:Center(child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:424),child:form())));
      return Column(children:[
        Padding(padding:const EdgeInsets.fromLTRB(18,10,18,8),child:Row(children:[
          SvgPicture.asset('assets/brand.svg',width:86,height:50,
            colorFilter:widget.dark?const ColorFilter.mode(Colors.white,BlendMode.srcIn):null,excludeFromSemantics:true),
          const SizedBox(width:12),Expanded(child:Align(alignment:AlignmentDirectional.centerEnd,child:TextButton(onPressed:()=>Navigator.pop(context),
            child:Row(mainAxisSize:MainAxisSize.min,children:[Flexible(child:text('بازگشت به پنل',weight:FontWeight.w700)),const SizedBox(width:6),icon('arrow',size:18)])))),
        ])),
        Expanded(child:SingleChildScrollView(padding:EdgeInsets.all(wide?24:12),
          child:Center(child:ConstrainedBox(constraints:BoxConstraints(maxWidth:cardWidth),
            child:ClipRRect(borderRadius:BorderRadius.circular(28),child:Container(color:card,
              child:wide?SizedBox(height:600,child:Row(children:[
                Expanded(flex:62,child:formPane),Expanded(flex:38,child:aside()),
              ])):formPane)))))),
      ]);
    })));
}
