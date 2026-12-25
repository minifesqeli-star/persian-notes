import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'app_contract.dart';
import 'contract_source.dart';
import 'auth_preview.dart';

// Real counseling website tokens: style.css, experience.css, MobileNav.tsx.
class SampaColors {
  const SampaColors(this.dark);
  final bool dark;
  Color get ink => dark ? const Color(0xfffff8ff) : const Color(0xff33203f);
  Color get accent => dark ? const Color(0xffdbabfa) : const Color(0xff833ca9);
  Color get action => dark ? const Color(0xff8c47b3) : const Color(0xff77329e);
  Color get bg => dark ? const Color(0xff1e1228) : const Color(0xfffaf9fc);
  Color get card => dark ? const Color(0xff2a1c35) : Colors.white;
  Color get soft => dark ? const Color(0xff40294e) : const Color(0xfff1eafa);
  Color get muted => dark ? const Color(0xffc8b7d3) : const Color(0xff70647a);
  Color get line => dark ? const Color(0xff4c3657) : const Color(0xffe9e4ed);
  Color get selected => dark ? const Color(0xff5b3772) : const Color(0xff352044);
  static const lime = Color(0xffdcfa69);
  static const white = Color(0xfffff8ff);
}
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final controller = ContractController();
  await controller.refresh(FixtureContractSource(() async =>
      jsonDecode(await rootBundle.loadString('assets/contract-fixture.json'))
          as Map<String, dynamic>));
  runApp(SampaNativeApp(contract: controller.state.value));
}
class SampaNativeApp extends StatefulWidget {
  const SampaNativeApp({super.key, required this.contract});
  final AppContract? contract;
  @override
  State<SampaNativeApp> createState() => _SampaNativeAppState();
}
class _SampaNativeAppState extends State<SampaNativeApp> {
  bool dark = false;
  @override
  Widget build(BuildContext context) {
    final c = SampaColors(dark);
    return MaterialApp(
      title: 'سمپا مشاوره',
      debugShowCheckedModeBanner: false,
      locale: const Locale('fa', 'IR'),
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      supportedLocales: const [Locale('fa', 'IR')],
      theme: ThemeData(
        useMaterial3: true, fontFamily: 'Sahel', scaffoldBackgroundColor: c.bg,
        colorScheme: ColorScheme.fromSeed(seedColor: c.action,
          brightness: dark ? Brightness.dark : Brightness.light,
          primary: c.action, surface: c.card, onSurface: c.ink),
        textTheme: TextTheme(bodyMedium: TextStyle(color: c.ink, fontSize: 14, height: 1.7)),
      ),
      home: Directionality(
        textDirection: TextDirection.rtl,
        child: NativePrototype(contract: widget.contract, colors: c,
          toggleTheme: () => setState(() => dark = !dark)),
      ),
    );
  }
}
class NativePrototype extends StatefulWidget {
  const NativePrototype({super.key, required this.contract, required this.colors, required this.toggleTheme});
  final AppContract? contract;
  final SampaColors colors;
  final VoidCallback toggleTheme;
  @override
  State<NativePrototype> createState() => _NativePrototypeState();
}
class _NativePrototypeState extends State<NativePrototype> {
  int tab = 0, selectedDay = 0;
  static const labels = ['خانه','برنامه','گفت‌وگو','آزمون','پرونده','امور مالی','اعلان‌ها'];
  static const icons = ['home','calendar','chat','exam','profile','wallet','bell'];
  static const days = ['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'];
  static const dayTasks = [
    [('مرور یادداشت‌ها','۴۵ دقیقه','مرور'),('حل تمرین','۳۰ دقیقه','تست آموزشی'),('بررسی اشتباه‌ها','۲۰ دقیقه','تحلیل')],
    [('مرور نکات مهم','۳۰ دقیقه','مرور'),('تمرین هدفمند','۴۵ دقیقه','تمرین')],
    [('مرور مطالب','۲۵ دقیقه','مرور')], [('تمرین و رفع اشکال','۴۰ دقیقه','تمرین')],
    [('جمع‌بندی هفتگی','۳۰ دقیقه','مرور')], [('تمرین زمان‌دار','۴۵ دقیقه','آزمون')], <(String,String,String)>[],
  ];
  SampaColors get c => widget.colors;
  void go(int value) => setState(() => tab = value);
  String fa(int n) => n.toString().split('').map((d) => '۰۱۲۳۴۵۶۷۸۹'[int.parse(d)]).join();
  Widget icon(String name, {Color? color, double size = 23}) => SvgPicture.asset(
    'assets/solar/$name.svg', width:size, height:size,
    colorFilter:ColorFilter.mode(color ?? c.accent, BlendMode.srcIn),
    excludeFromSemantics:true);
  Widget txt(String text, {double size=14, Color? color, FontWeight weight=FontWeight.w400,
      String? font, TextAlign? align}) => Text(text, textAlign: align,
    style:TextStyle(fontFamily:font ?? 'Sahel', color:color ?? c.ink, fontSize:size,
      fontWeight:weight, height:1.75));
  Widget heading(String text, {double size=18, Color? color}) =>
    txt(text,size:size,color:color,weight:FontWeight.w700);
  Widget muted(String text, {double size=13}) => txt(text,color:c.muted,size:size);
  Widget panel(Widget child, {EdgeInsetsGeometry padding=const EdgeInsets.all(16), double radius=21}) =>
    Container(padding:padding, decoration:BoxDecoration(
      color:c.card,borderRadius:BorderRadius.circular(radius),border:Border.all(color:c.line),
      boxShadow:[if(!c.dark) const BoxShadow(color:Color(0x06321449),blurRadius:24,offset:Offset(0,6))]),
      child:child);
  Widget symbol(String name, {Color? foreground, Color? background, double size=44}) =>
    Container(width:size,height:size,alignment:Alignment.center,
      decoration:BoxDecoration(color:background ?? c.soft,borderRadius:BorderRadius.circular(15)),
      child:icon(name,color:foreground,size:23));
  Widget action(String label, VoidCallback onTap, {bool light=false}) => Material(
    color:light ? SampaColors.lime : c.action, borderRadius:BorderRadius.circular(12),
    child:InkWell(onTap:onTap,borderRadius:BorderRadius.circular(12),
      child:Padding(padding:const EdgeInsets.symmetric(horizontal:14,vertical:10),
        child:Row(mainAxisSize:MainAxisSize.min,children:[
          Flexible(child:txt(label,color:light?const Color(0xff281137):Colors.white,weight:FontWeight.w700)),
          const SizedBox(width:8),icon('arrow',color:light?const Color(0xff281137):Colors.white,size:18)]))));
  Widget brand() => SizedBox(width:79,height:48,child:Stack(alignment:Alignment.center,children:[
      SvgPicture.asset('assets/brand.svg',width:79,height:46,
        colorFilter:c.dark?const ColorFilter.mode(SampaColors.white,BlendMode.srcIn):null,
        excludeFromSemantics:true),
      Positioned(right:1,bottom:0,child:txt('مشاوره',size:10,weight:FontWeight.w700)),
    ]));
  Widget iconButton(String name,String title,VoidCallback onTap) => Tooltip(message:title,
    child:Material(color:c.card,shape:CircleBorder(side:BorderSide(color:c.line)),
      child:InkWell(customBorder:const CircleBorder(),onTap:onTap,
        child:SizedBox(width:44,height:44,child:Center(child:icon(name,size:22))))));
  Widget header(bool wide) => Container(height:76,padding:EdgeInsets.symmetric(horizontal:wide?18:14),
    decoration:BoxDecoration(color:c.bg,border:Border(bottom:BorderSide(color:c.line))),
    child:Row(children:[brand(),if(wide)...[const SizedBox(width:18),
      Container(width:1,height:26,color:c.line),const SizedBox(width:16),heading(labels[tab])],
      const Spacer(),iconButton('bell','اعلان‌ها',()=>go(6)),const SizedBox(width:8),
      iconButton(c.dark?'sun':'moon','تغییر پوسته',widget.toggleTheme),
      const SizedBox(width:8),if(wide)...[Container(width:1,height:28,color:c.line),const SizedBox(width:12)],
      Tooltip(message:'پرونده نمونه',child:InkWell(onTap:()=>go(4),
        child:Row(mainAxisSize:MainAxisSize.min,children:[
          CircleAvatar(radius:20,backgroundColor:c.selected,child:txt('س',color:SampaColors.lime,weight:FontWeight.w700)),
          if(wide)...[const SizedBox(width:8),Column(mainAxisAlignment:MainAxisAlignment.center,
            crossAxisAlignment:CrossAxisAlignment.start,children:[heading('دانش‌آموز نمونه',size:13),muted('پنل شخصی',size:11)])],
        ]))),
    ]));
  Widget modeNotice() => Container(padding:const EdgeInsets.symmetric(horizontal:12,vertical:8),
    decoration:BoxDecoration(color:c.soft,borderRadius:BorderRadius.circular(12)),
    child:Row(children:[icon('book',size:17),const SizedBox(width:8),
      Expanded(child:txt('پیش‌نمایش آفلاین توسعه • سرویس واقعی فعال نیست',size:11,color:c.accent,weight:FontWeight.w600))]));
  Widget sideNav() => panel(Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    Padding(padding:const EdgeInsets.fromLTRB(12,4,12,10),child:muted('پنل شخصی')),
    for(var i=0;i<labels.length;i++) Padding(padding:const EdgeInsets.only(bottom:5),child:navItem(i,wide:true)),
    const SizedBox(height:12),Divider(color:c.line),
    Padding(padding:const EdgeInsets.symmetric(horizontal:8,vertical:8),
      child:muted('نمونه رابط • بدون ورود واقعی',size:11)),
  ]),padding:const EdgeInsets.all(14),radius:22);
  Widget navItem(int i,{required bool wide}) {
    final active=tab==i;
    final fg=active?(wide?Colors.white:c.accent):c.muted;
    return Semantics(selected:active,button:true,child:Material(
      color:active?(wide?c.selected:c.soft):Colors.transparent,
      borderRadius:BorderRadius.circular(12),
      child:InkWell(onTap:()=>go(i),borderRadius:BorderRadius.circular(12),
        child:Padding(padding:EdgeInsets.symmetric(horizontal:wide?13:2,vertical:wide?13:7),
          child:wide?Row(children:[icon(icons[i],color:active?SampaColors.lime:fg),
            const SizedBox(width:12),Expanded(child:txt(labels[i],color:fg,weight:FontWeight.w600))]):
            Column(mainAxisSize:MainAxisSize.min,children:[icon(icons[i],color:fg,size:22),
              txt(labels[i],size:11,color:fg,weight:FontWeight.w600)])))));
  }
  void more() => showModalBottomSheet<void>(context:context,backgroundColor:c.card,
    showDragHandle:true,builder:(ctx)=>SafeArea(child:Padding(padding:const EdgeInsets.fromLTRB(16,0,16,16),
      child:Column(mainAxisSize:MainAxisSize.min,children:[
        for(var i=4;i<labels.length;i++) ListTile(
          leading:icon(icons[i]),title:txt(labels[i]),onTap:(){Navigator.pop(ctx);go(i);}),
      ]))));
  Widget mobileNav() => SafeArea(top:false,child:Container(
    decoration:BoxDecoration(color:c.card,border:Border(top:BorderSide(color:c.line))),
    padding:const EdgeInsets.fromLTRB(6,5,6,6),child:Row(children:[
      for(var i=0;i<4;i++) Expanded(child:navItem(i,wide:false)),
      Expanded(child:Material(color:tab>=4?c.soft:Colors.transparent,
        borderRadius:BorderRadius.circular(12),child:InkWell(onTap:more,
          child:Padding(padding:const EdgeInsets.symmetric(vertical:7),
            child:Column(mainAxisSize:MainAxisSize.min,children:[
              icon('more',color:tab>=4?c.accent:c.muted,size:22),
              txt('بیشتر',size:11,color:tab>=4?c.accent:c.muted,weight:FontWeight.w600)]))))),
  ])));
  Widget sectionTitle(String title,{String? subtitle}) => Column(crossAxisAlignment:CrossAxisAlignment.start,
    children:[heading(title,size:20),if(subtitle!=null) muted(subtitle)]);
  Widget hero(bool narrow) => ClipRRect(borderRadius:BorderRadius.circular(26),child:Container(
    constraints:BoxConstraints(minHeight:narrow?172:210),
    decoration:const BoxDecoration(gradient:RadialGradient(
      center:Alignment(-0.75,1.3),radius:1.65,
      colors:[Color(0xff87429b),Color(0xff482457),Color(0xff2c173c)],stops:[0,.4,.82])),
    child:Stack(children:[
      Positioned(left:narrow?-25:12,top:-36,child:Container(width:230,height:230,
        decoration:BoxDecoration(shape:BoxShape.circle,border:Border.all(color:const Color(0x40ffffff)),
          boxShadow:const [BoxShadow(color:Color(0x0dffffff),spreadRadius:28),BoxShadow(color:Color(0x08ffffff),spreadRadius:56)]))),
      Positioned(left:0,bottom:0,child:Image.asset('assets/mentor.webp',
        width:narrow?119:208,height:narrow?154:202,fit:BoxFit.contain,excludeFromSemantics:true)),
      Padding(padding:EdgeInsets.fromLTRB(narrow?112:236,20,narrow?18:28,20),
        child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
          txt('سلام دانش‌آموز!',font:'Hasti',size:narrow?21:30,color:Colors.white,weight:FontWeight.w900),
          txt('مسیر مطالعهٔ امروز',size:13,color:const Color(0xfff5eafa)),
          const SizedBox(height:5),txt('برنامهٔ نمونه برای آشنایی با پنل',size:12,color:const Color(0xffe8d9f3)),
          const SizedBox(height:12),action('مشاهدهٔ برنامه',()=>go(1),light:true),
        ])),
    ])));
  Widget stat(String iconName,String label,String value) => panel(
    Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      symbol(iconName,size:36),const SizedBox(height:9),heading(value,size:15),
      muted(label,size:11),
    ]),padding:const EdgeInsets.all(12),radius:18);
  Widget stats() => Row(crossAxisAlignment:CrossAxisAlignment.start,children:[
    Expanded(child:stat('clock','زمان برنامهٔ امروز','۹۵ دقیقه')),
    const SizedBox(width:8),Expanded(child:stat('task','فعالیت‌های امروز',fa(dayTasks.first.length))),
    const SizedBox(width:8),Expanded(child:stat('chart','گزارش مطالعه','ثبت نشده')),
  ]);
  Widget lesson((String,String,String) t,int i) => Container(
    padding:const EdgeInsets.symmetric(vertical:12),decoration:BoxDecoration(
      border:Border(bottom:BorderSide(color:c.line))),
    child:Row(children:[symbol('book',size:40),const SizedBox(width:10),
      Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        heading(t.$1,size:14),muted(t.$3,size:12),
      ])),const SizedBox(width:6),
      Column(crossAxisAlignment:CrossAxisAlignment.end,children:[
        txt(t.$2,size:12,weight:FontWeight.w600),muted('نمونه',size:11),
      ]),
    ]));
  Widget todayPanel() => panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
    Row(children:[symbol('date',size:38),const SizedBox(width:9),
      Expanded(child:sectionTitle('مسیر امروز',subtitle:'برنامهٔ نمونه • شنبه'))]),
    const SizedBox(height:12),
    for(var i=0;i<dayTasks.first.length;i++) lesson(dayTasks.first[i],i),
    const SizedBox(height:13),action('برنامهٔ کامل هفته',()=>go(1)),
  ]));
  Widget empty(String iconName,String title,String description) => panel(Column(
    crossAxisAlignment:CrossAxisAlignment.start,children:[
      symbol(iconName,size:48),const SizedBox(height:12),heading(title),const SizedBox(height:6),muted(description),
    ]));
  Widget home(bool narrow) => Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    hero(narrow),const SizedBox(height:12),stats(),const SizedBox(height:14),
    LayoutBuilder(builder:(context,box){
      final session=empty('calendar','جلسهٔ بعدی','جلسه‌ای در این پیش‌نمایش آفلاین ثبت نشده است.');
      final latest=empty('chat','آخرین پیام','پیام واقعی در نمونه آفلاین دریافت نشده است.');
      return box.maxWidth>=820?Row(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Expanded(flex:2,child:todayPanel()),const SizedBox(width:16),
        Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
          session,const SizedBox(height:12),latest,
        ])),
      ]):Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
        todayPanel(),const SizedBox(height:13),session,const SizedBox(height:13),latest,
      ]);
    }),
  ]);
  Widget week() => Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    sectionTitle('برنامهٔ مطالعه',subtitle:'پیش‌نمایش ساختار برنامهٔ هفتگی سمپا'),
    const SizedBox(height:13),panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Row(children:[symbol('calendar'),const SizedBox(width:10),Expanded(child:sectionTitle('برنامهٔ هفتگی نمونه',subtitle:'۷ روز • فقط محتوای آزمایشی'))]),
      const SizedBox(height:17),
      SingleChildScrollView(scrollDirection:Axis.horizontal,child:Row(children:[
        for(var i=0;i<days.length;i++) Padding(padding:const EdgeInsetsDirectional.only(end:6),
          child:Material(color:selectedDay==i?c.selected:c.soft,borderRadius:BorderRadius.circular(12),
            child:InkWell(onTap:()=>setState(()=>selectedDay=i),borderRadius:BorderRadius.circular(12),
              child:SizedBox(width:58,height:63,child:Column(mainAxisAlignment:MainAxisAlignment.center,
                children:[txt(days[i],size:10,color:selectedDay==i?Colors.white:c.muted),
                  txt(fa(i+1),size:18,color:selectedDay==i?SampaColors.lime:c.ink,weight:FontWeight.w700)]))))),
      ])),
      const SizedBox(height:17),
      heading(days[selectedDay]),const SizedBox(height:5),
      if(dayTasks[selectedDay].isEmpty) muted('فعالیتی برای این روز در نمونه تعریف نشده است.'),
      for(var i=0;i<dayTasks[selectedDay].length;i++) lesson(dayTasks[selectedDay][i],i),
    ])),
  ]);
  Widget chat() => Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    sectionTitle('گفت‌وگو و جلسات',subtitle:'ارتباط اختصاصی با مشاور'),
    const SizedBox(height:14),panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Row(children:[symbol('user'),const SizedBox(width:10),
        Expanded(child:sectionTitle('مشاور نمونه',subtitle:'گفت‌وگوی آزمایشی'))]),
      const SizedBox(height:22),
      Align(alignment:AlignmentDirectional.centerStart,child:Container(
        constraints:const BoxConstraints(maxWidth:350),
        padding:const EdgeInsets.all(14),
        decoration:BoxDecoration(color:c.soft,borderRadius:BorderRadius.circular(15)),
        child:txt('اینجا پیام‌ها و جلسات مشاور نمایش داده می‌شوند.'))),
      const SizedBox(height:20),Divider(color:c.line),
      muted('ارسال پیام در نسخه آفلاین غیرفعال است.'),
    ])),
  ]);
  Widget exams() => Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    sectionTitle('کارنامه و تحلیل آزمون',subtitle:'بررسی عملکرد و پیشنهاد مرور بر اساس شواهد'),
    const SizedBox(height:14),empty('chart','هنوز کارنامه‌ای ثبت نشده','پس از اتصال حساب و دریافت نتیجه، تحلیل آزمون‌های آزمایشی در این بخش نمایش داده می‌شود.'),
    const SizedBox(height:12),empty('exam','تحلیل سؤال‌به‌سؤال','در نسخه نمونه هیچ تحلیل واقعی یا درصد ساختگی نمایش داده نمی‌شود.'),
  ]);
  Widget profile() => Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    sectionTitle('پروندهٔ دانش‌آموز'),const SizedBox(height:13),
    panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Row(children:[symbol('user'),const SizedBox(width:10),Expanded(child:heading('دانش‌آموز نمونه'))]),
      const SizedBox(height:13),muted('حساب ثبت‌شده • بدون اتصال واقعی'),
      const SizedBox(height:8),muted('اطلاعات تحصیلی، اشتراک و انتخاب مشاور پس از اتصال امن فعال می‌شود.'),
      const SizedBox(height:14),action('پیش‌نمایش ثبت‌نام',()=>Navigator.push(context,MaterialPageRoute<void>(builder:(_)=>NativeAuthPreview(dark:c.dark)))),
      if(widget.contract?.accountState!='registered') muted('وضعیت نمونه: '+(widget.contract?.accountState ?? 'نامعلوم')),
    ])),
    const SizedBox(height:13),panel(Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      heading('دربارهٔ برنامه'),muted('آیکون‌های Solar از 480 Design، مجوز CC BY 4.0. فونت Sahel با مجوز OFL؛ فایل‌های مجوز همراه برنامه‌اند.'),
    ])),
  ]);
  Widget content(bool narrow) {
    if(widget.contract==null) return empty('book','نمایش نمونه ممکن نشد','قرارداد نمونه خوانده نشد؛ اطلاعات فرضی نمایش داده نمی‌شود.');
    switch(tab){
      case 0:return home(narrow);
      case 1:return week();
      case 2:return chat();
      case 3:return exams();
      case 4:return profile();
      case 5:return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
        sectionTitle('امور مالی'),const SizedBox(height:13),
        empty('wallet','اشتراک فعال نیست','خرید، صورتحساب و پرداخت واقعی در این پیش‌نمایش فعال نیست.')]);
      default:return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
        sectionTitle('اعلان‌ها'),const SizedBox(height:13),
        empty('bell','اعلانی دریافت نشده است.','اعلان‌های واقعی پس از اتصال حساب و تأیید مجوز دستگاه فعال می‌شوند.')]);
    }
  }
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder:(context,constraints){
    final wide=constraints.maxWidth>=760;
    final narrow=constraints.maxWidth<480;
    final body=ListView(key:ValueKey(tab),padding:EdgeInsets.all(wide?20:12),
      children:[modeNotice(),const SizedBox(height:14),content(narrow)]);
    return Scaffold(body:SafeArea(bottom:false,child:Column(children:[
      header(wide),Expanded(child:Center(child:ConstrainedBox(
        constraints:const BoxConstraints(maxWidth:1350),child:wide?Row(
          crossAxisAlignment:CrossAxisAlignment.start,children:[
            Padding(padding:const EdgeInsets.fromLTRB(0,20,20,20),
              child:SizedBox(width:220,child:SingleChildScrollView(child:sideNav()))),
            Expanded(child:body),
          ]):body))),
    ])),bottomNavigationBar:wide?null:mobileNav());
  });
}
