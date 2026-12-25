import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'brand_theme.dart';

/// Synthetic UI samples only. These views never confer user roles, make
/// requests, accept management credentials, or display real students.
class NativeRolePreview extends StatefulWidget {
 const NativeRolePreview({super.key,required this.dark});
 final bool dark;
 @override
 State<NativeRolePreview> createState()=>_NativeRolePreviewState();
}
class _NativeRolePreviewState extends State<NativeRolePreview>{
 bool admin=false;
 int selected=0,filter=0;
 static const coachTabs=['دانش‌آموزان','پروندهٔ دانش‌آموز','برنامه‌ساز','گفت‌وگو','آزمون','امور مالی'];
 static const coachIcons=['profile','user','calendar','chat','exam','wallet'];
 static const adminTabs=['نمای کلی','دانش‌آموزان','مشاوران','امور مالی','منابع و آزمون‌ها'];
 static const adminIcons=['chart','profile','user','wallet','book'];
 static const statuses=['همه','فعال','نیازمند پیگیری','بدون دوره فعال'];
 static const pupils=[('دانش‌آموز نمونه اول','پایه دوازدهم','فعال'),('دانش‌آموز نمونه دوم','پایه یازدهم','نیازمند پیگیری'),('دانش‌آموز نمونه سوم','پایه دهم','بدون دوره فعال')];
 SampaColors get c=>SampaColors(widget.dark);
 List<String> get tabs=>admin?adminTabs:coachTabs;
 List<String> get icons=>admin?adminIcons:coachIcons;
 Widget text(String value,{double size=14,Color? color,FontWeight weight=FontWeight.w400,bool hasti=false})=>Text(value,
   style:TextStyle(fontFamily:hasti?'Hasti':'Sahel',fontWeight:weight,fontSize:size,height:1.75,color:color??c.ink));
 Widget icon(String name,{Color? color,double size=22})=>SvgPicture.asset('assets/solar/$name.svg',width:size,height:size,
  colorFilter:ColorFilter.mode(color??c.accent,BlendMode.srcIn),excludeFromSemantics:true);
 Widget panel(Widget child,{double padding=16})=>Container(padding:EdgeInsets.all(padding),
  decoration:BoxDecoration(color:c.card,borderRadius:BorderRadius.circular(21),border:Border.all(color:c.line),
    boxShadow:[if(!c.dark) const BoxShadow(color:Color(0x06321449),blurRadius:24,offset:Offset(0,6))]),child:child);
 Widget symbol(String name)=>Container(width:42,height:42,alignment:Alignment.center,
   decoration:BoxDecoration(color:c.soft,borderRadius:BorderRadius.circular(15)),child:icon(name));
 Widget tag(String label,{bool active=false,VoidCallback? onTap})=>Material(
  color:active?c.selected:c.soft,borderRadius:BorderRadius.circular(12),child:InkWell(onTap:onTap,
   borderRadius:BorderRadius.circular(12),child:Padding(padding:const EdgeInsets.symmetric(horizontal:12,vertical:10),
    child:text(label,size:12,color:active?Colors.white:c.accent,weight:FontWeight.w600))));
 Widget navItem(int i,{bool wide=false})=>Material(color:selected==i?c.selected:Colors.transparent,
  borderRadius:BorderRadius.circular(12),child:InkWell(onTap:()=>setState(()=>selected=i),
   child:Padding(padding:EdgeInsets.symmetric(vertical:wide?14:10,horizontal:wide?12:9),
    child:Row(mainAxisSize:wide?MainAxisSize.max:MainAxisSize.min,children:[
     icon(icons[i],color:selected==i?SampaColors.lime:c.accent,size:21),const SizedBox(width:8),
     if(wide)Expanded(child:text(tabs[i],color:selected==i?Colors.white:c.ink,size:13,weight:FontWeight.w600))
     else text(tabs[i],color:selected==i?Colors.white:c.ink,size:12,weight:FontWeight.w600),
    ]))));
 Widget nav(bool wide)=>wide?panel(Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
  text(admin?'مدیریت مجموعه':'پنل مشاور',color:c.muted,size:12),const SizedBox(height:12),
  for(var i=0;i<tabs.length;i++) Padding(padding:const EdgeInsets.only(bottom:5),child:navItem(i,wide:true)),
 ]),padding:14):SingleChildScrollView(scrollDirection:Axis.horizontal,child:Row(children:[
  for(var i=0;i<tabs.length;i++) Padding(padding:const EdgeInsetsDirectional.only(end:5),child:navItem(i))
 ]));
 String mobileLabel(int i)=>!admin&&i==1?"پرونده":tabs[i];
 void moreTabs()=>showModalBottomSheet<void>(context:context,backgroundColor:c.card,showDragHandle:true,
   builder:(ctx)=>SafeArea(child:Padding(padding:const EdgeInsets.all(14),child:Column(mainAxisSize:MainAxisSize.min,children:[
    for(var i=4;i<tabs.length;i++)ListTile(leading:icon(icons[i]),title:text(tabs[i]),onTap:(){Navigator.pop(ctx);setState(()=>selected=i);})
   ]))));
 Widget mobileNav()=>SafeArea(top:false,child:Container(
  decoration:BoxDecoration(color:c.card,border:Border(top:BorderSide(color:c.line))),
  padding:const EdgeInsets.fromLTRB(6,5,6,6),child:Row(children:[
   for(var i=0;i<4;i++)Expanded(child:Material(color:selected==i?c.soft:Colors.transparent,
    borderRadius:BorderRadius.circular(12),child:InkWell(onTap:()=>setState(()=>selected=i),
     child:Padding(padding:const EdgeInsets.symmetric(vertical:8),child:Column(mainAxisSize:MainAxisSize.min,children:[
      icon(icons[i],color:selected==i?c.accent:c.muted,size:21),text(mobileLabel(i),size:10,color:selected==i?c.accent:c.muted),
     ]))))),
   Expanded(child:Material(color:selected>=4?c.soft:Colors.transparent,borderRadius:BorderRadius.circular(12),
    child:InkWell(onTap:moreTabs,child:Padding(padding:const EdgeInsets.symmetric(vertical:8),child:Column(mainAxisSize:MainAxisSize.min,children:[
      icon("more",color:selected>=4?c.accent:c.muted,size:21),text("بیشتر",size:10,color:selected>=4?c.accent:c.muted),
    ]))))),
  ])));
 Widget hero(bool narrow)=>ClipRRect(borderRadius:BorderRadius.circular(26),child:Container(
  decoration:const BoxDecoration(gradient:RadialGradient(center:Alignment(-.75,1.3),radius:1.65,
   colors:[Color(0xff87429b),Color(0xff482457),Color(0xff2c173c)],stops:[0,.4,.82])),
  child:Stack(children:[
   if(!admin)Positioned(left:0,bottom:0,child:Image.asset('assets/mentor.webp',width:narrow?105:145,height:narrow?112:145,fit:BoxFit.contain)),
   Padding(padding:EdgeInsets.fromLTRB(admin?20:narrow?105:150,22,22,22),
    child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
     text(admin?'مدیریت مجموعه':'دانش‌آموزان من',hasti:true,weight:FontWeight.w900,size:narrow?22:30,color:Colors.white),
     const SizedBox(height:7),text(admin?'پذیرش و پیگیری خدمت':'پرونده‌ها و برنامه‌ریزی',color:const Color(0xfff5eafa),size:13),
     text('فقط اطلاعات مصنوعی',color:SampaColors.lime,size:12),
    ])),
 ])));
 Widget heading(String label)=>text(label,size:19,weight:FontWeight.w700);
 Widget empty(String name,String title,String description)=>panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
  symbol(name),const SizedBox(height:10),heading(title),const SizedBox(height:6),text(description,color:c.muted,size:13),
 ]));
 Widget statsCard(String label,String value,String name)=>panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
  symbol(name),const SizedBox(height:10),text(value,size:21,weight:FontWeight.w700),text(label,size:12,color:c.muted),
 ]),padding:12);
 Widget roster()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
  heading('فهرست دانش‌آموزان نمونه'),const SizedBox(height:9),
  Wrap(spacing:6,runSpacing:6,children:[for(var i=0;i<statuses.length;i++) tag(statuses[i],active:filter==i,onTap:()=>setState(()=>filter=i))]),
  const SizedBox(height:12),
  for(final pupil in pupils.where((p)=>filter==0||p.$3==statuses[filter])) Padding(padding:const EdgeInsets.only(bottom:8),child:panel(
   Row(children:[CircleAvatar(radius:22,backgroundColor:c.soft,child:icon('user')),const SizedBox(width:10),
    Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[text(pupil.$1,weight:FontWeight.w700),text(pupil.$2,size:12,color:c.muted)])),
    Container(decoration:BoxDecoration(color:c.soft,borderRadius:BorderRadius.circular(10)),padding:const EdgeInsets.all(8),child:text(pupil.$3,color:c.accent,size:11)),
   ]))),
 ]);
 Widget adminOverview()=>Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
  LayoutBuilder(builder:(context,box)=>Wrap(spacing:10,runSpacing:10,children:[
   for(final item in const [('حساب نمونه','۳','profile'),('خرید فعال نمونه','۱','wallet'),('در انتظار پرونده','۱','clock'),('در انتظار تخصیص','۱','user')])
    SizedBox(width:box.maxWidth>=700?(box.maxWidth-30)/4:(box.maxWidth-10)/2,child:statsCard(item.$1,item.$2,item.$3)),
  ])),
  const SizedBox(height:14),panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
   heading('نمای وضعیت عضویت تا شروع خدمت'),const SizedBox(height:6),
   text('این اعداد فقط برای نمونه رابط هستند، نه آمار یا نرخ تبدیل واقعی.',size:12,color:c.muted),
   for(final row in const [('حساب ثبت‌شده','۳'),('خرید معتبر؛ در انتظار تکمیل پرونده','۱'),('پرونده آماده؛ در انتظار تخصیص','۱'),('خدمت فعال پرداخت‌شده','۱')])
    Padding(padding:const EdgeInsets.symmetric(vertical:10),child:Row(children:[Expanded(child:text(row.$1)),text(row.$2,weight:FontWeight.w700)])),
  ])),
 ]);
 Widget bodyContent(){
  if(!admin&&selected==0||admin&&selected==1)return roster();
  if(admin&&selected==0)return adminOverview();
  if(admin&&selected==2)return empty('user','ظرفیت مشاوران','ظرفیت فروش واقعی در این نمونه قابل محاسبه نیست.');
  if((admin&&selected==3)||(!admin&&selected==5))return empty('wallet','امور مالی نمونه','هیچ وجه یا سکه‌ای جابه‌جا نمی‌شود.');
  return empty(icons[selected],tabs[selected],'این بخش فقط ساختار پنل را نمایش می‌دهد؛ دسترسی و عملیات واقعی غیرفعال است.');
 }
 @override
 Widget build(BuildContext context)=>LayoutBuilder(builder:(context,box){
  final wide=box.maxWidth>=760,narrow=box.maxWidth<480;
  return Scaffold(backgroundColor:c.bg,body:SafeArea(bottom:false,child:Column(children:[
   Padding(padding:const EdgeInsets.symmetric(horizontal:14,vertical:10),child:Row(children:[
    SvgPicture.asset('assets/brand.svg',width:80,height:48,colorFilter:c.dark?const ColorFilter.mode(SampaColors.white,BlendMode.srcIn):null,excludeFromSemantics:true),
    const Spacer(),TextButton(onPressed:()=>Navigator.pop(context),child:text('بازگشت به پنل',weight:FontWeight.w700)),
   ])),
   Center(child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:430),child:Padding(padding:const EdgeInsets.fromLTRB(12,0,12,8),child:Row(children:[
    Expanded(child:tag('مشاور نمونه',active:!admin,onTap:()=>setState((){admin=false;selected=0;filter=0;}))),
    const SizedBox(width:8),Expanded(child:tag('مدیریت نمونه',active:admin,onTap:()=>setState((){admin=true;selected=0;filter=0;}))),
   ])))),
   Expanded(child:Center(child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:1350),child:Row(crossAxisAlignment:CrossAxisAlignment.start,children:[
    if(wide)Padding(padding:const EdgeInsets.all(14),child:SizedBox(width:220,child:SingleChildScrollView(child:nav(true)))),
    Expanded(child:ListView(padding:EdgeInsets.all(wide?18:12),children:[
     Container(padding:const EdgeInsets.all(12),decoration:BoxDecoration(color:c.soft,borderRadius:BorderRadius.circular(12)),
      child:text(admin?'نمایش نمونه پس از عامل دوم • نه دسترسی مدیریت واقعی':'نمونه پنل مشاور • هیچ اطلاعات واقعی دریافت نشده',size:11,color:c.accent)),
     const SizedBox(height:12),hero(narrow),const SizedBox(height:12),
     bodyContent(),
    ])),
   ])))),
  ])),bottomNavigationBar:wide?null:mobileNav());
 });
}
