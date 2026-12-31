import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:url_launcher/url_launcher.dart';
import 'live_api.dart';

enum AuthStage{login,contact,verify,details,resetContact,resetCode,resetPassword}
class LiveAuthPage extends StatefulWidget{
  const LiveAuthPage({super.key,required this.client,required this.signup,required this.dark,required this.toggleTheme,required this.onBack,required this.onSession});
  final AuthClient client;
  final bool signup,dark;
  final VoidCallback toggleTheme,onBack;
  final ValueChanged<String> onSession;
  @override State<LiveAuthPage> createState()=>_LiveAuthPageState();
}
class _LiveAuthPageState extends State<LiveAuthPage>{
  late AuthStage stage;
  final contact=TextEditingController(),password=TextEditingController(),confirm=TextEditingController(),name=TextEditingController(),code=TextEditingController();
  AuthFeatures? features;
  bool phone=false,busy=false,showPassword=false,showConfirm=false;
  String proof='',error='',notice='';
  int remaining=0,revision=0;
  Timer? timer;
  final form=GlobalKey<FormState>();
  @override void initState(){super.initState();stage=widget.signup?AuthStage.contact:AuthStage.login;_loadFeatures();}
  @override void dispose(){revision++;timer?.cancel();for(final c in [contact,password,confirm,name,code]){c.dispose();}super.dispose();}
  Color get ink=>widget.dark?const Color(0xfffff8ff):const Color(0xff33203f);
  Color get muted=>widget.dark?const Color(0xffd0bed6):const Color(0xff665971);
  Color get accent=>widget.dark?const Color(0xffe0b5ff):const Color(0xff77329e);
  Color get bg=>widget.dark?const Color(0xff1e1228):const Color(0xfffaf9fc);
  Color get fill=>widget.dark?const Color(0xff291b35):Colors.white;
  Color get line=>widget.dark?const Color(0xff735c82):const Color(0xffc3b4cf);
  Color get primary=>widget.dark?const Color(0xffdcfa69):const Color(0xff77329e);
  Color get primaryInk=>widget.dark?const Color(0xff281137):Colors.white;
  Color get danger=>widget.dark?const Color(0xffffb6ce):const Color(0xffa1284a);
  String fa(Object value)=>value.toString().split('').map((x)=>int.tryParse(x)==null?x:'۰۱۲۳۴۵۶۷۸۹'[int.parse(x)]).join();
  bool get isReset=>[AuthStage.resetContact,AuthStage.resetCode,AuthStage.resetPassword].contains(stage);
  bool get isSignup=>[AuthStage.contact,AuthStage.verify,AuthStage.details].contains(stage);
  bool get signupAllowed=>features!=null&&(features!.phone||features!.email!=EmailMode.unavailable);
  String get target=>normalizedContact(contact.text)??'';
  Future<void> _loadFeatures()async{
    final r=++revision;
    try{final data=await widget.client.features();if(!mounted||r!=revision)return;setState((){features=data;phone=data.phone;error='';});}
    on ApiFailure catch(e){if(mounted&&r==revision)setState(()=>error=e.message);}
  }
  void setStage(AuthStage next,{bool clearContact=false}){
    if(busy)return;FocusScope.of(context).unfocus();
    setState((){stage=next;error='';notice='';showPassword=false;showConfirm=false;code.clear();password.clear();confirm.clear();if(clearContact){contact.clear();name.clear();proof='';} });
    if(next==AuthStage.contact&&features==null){_loadFeatures();}
  }
  void back(){
    if(busy)return;
    switch(stage){
      case AuthStage.verify:case AuthStage.details:setStage(AuthStage.contact);proof='';break;
      case AuthStage.resetCode:setStage(AuthStage.resetContact);break;
      case AuthStage.resetPassword:setStage(AuthStage.resetCode);break;
      case AuthStage.resetContact:setStage(AuthStage.login);break;
      default:widget.onBack();
    }
  }
  void startTimer(){timer?.cancel();remaining=60;timer=Timer.periodic(const Duration(seconds:1),(t){if(!mounted||remaining<=1){t.cancel();if(mounted)setState(()=>remaining=0);}else{setState(()=>remaining--);}});}
  Future<void> perform(Future<void> Function() task)async{
    if(busy)return;final r=++revision;
    setState((){busy=true;error='';notice='';});
    try{await task();}
    on ApiFailure catch(e){if(mounted&&r==revision)setState(()=>error=e.message);}
    on Object{if(mounted&&r==revision)setState(()=>error='عملیات انجام نشد. دوباره تلاش کن.');}
    finally{if(mounted&&r==revision)setState(()=>busy=false);}
  }
  Future<void> resend()async{
    if(remaining>0||busy)return;
    await perform(()async{if(stage==AuthStage.resetCode){await widget.client.forgot(target);}else{await widget.client.startCode(phone,target);}if(!mounted)return;setState(()=>code.clear());startTimer();});
  }
  String? validateContact(String? val,{bool methodOnly=false}){
    if(methodOnly)return (phone?validPhone(val??''):validEmail(val??''))?null:phone?'شماره موبایل معتبر وارد کن.':'ایمیل معتبر وارد کن.';
    return normalizedContact(val??'')==null?'ایمیل یا شماره موبایل معتبر وارد کن.':null;
  }
  Future<void> finish(String token)async{
    // Do not open the panel based on presence of a token alone.
    await widget.client.verifySession(token);
    if(!mounted)return;
    password.clear();confirm.clear();code.clear();proof='';
    widget.onSession(token);
  }
  Future<void> submit()async{
    if(!(form.currentState?.validate()??false)||busy)return;
    if(stage==AuthStage.contact&&!signupAllowed)return;
    final previous=stage;
    await perform(()async{
      switch(previous){
        case AuthStage.login:
          final token=await widget.client.login(target,password.text);await finish(token);break;
        case AuthStage.contact:
          final f=features!;if(phone&&!f.phone||!phone&&f.email==EmailMode.unavailable)throw const ApiFailure('این روش در دسترس نیست.');
          await widget.client.startCode(phone,target);if(!mounted)return;
          setState((){proof='';stage=!phone&&f.email==EmailMode.disabled?AuthStage.details:AuthStage.verify;code.clear();});startTimer();break;
        case AuthStage.verify:
          final p=await widget.client.confirmCode(phone,target,sixDigits(code.text));if(!mounted)return;
          setState((){proof=p;stage=AuthStage.details;code.clear();});break;
        case AuthStage.details:
          final f=features!;final token=await widget.client.register(features:f,phone:phone,contact:target,password:password.text,proof:proof,name:name.text);await finish(token);break;
        case AuthStage.resetContact:
          if(!target.contains('@')&&features?.phone!=true)throw const ApiFailure('بازیابی پیامکی اکنون در دسترس نیست؛ از ایمیل تأییدشده یا پشتیبانی استفاده کن.');
          await widget.client.forgot(target);if(!mounted)return;setState(()=>stage=AuthStage.resetCode);startTimer();break;
        case AuthStage.resetCode:
          if(mounted)setState(()=>stage=AuthStage.resetPassword);break;
        case AuthStage.resetPassword:
          await widget.client.reset(target,sixDigits(code.text),password.text);
          if(!mounted)return;setState((){stage=AuthStage.login;code.clear();password.clear();confirm.clear();notice='رمزت با موفقیت عوض شد. حالا وارد شو.';});break;
      }
    });
  }
  Widget text(String s,{double size=14,FontWeight weight=FontWeight.w400,Color? color,TextAlign? align,String font='Sahel'})=>Text(s,textAlign:align,style:TextStyle(fontFamily:font,fontSize:size,fontWeight:weight,height:1.55,color:color??ink));
  Widget gap([double h=16])=>SizedBox(height:h);
  Widget iconAsset(String name,{Color? color,double size=24})=>SvgPicture.asset('assets/solar/$name.svg',width:size,height:size,colorFilter:ColorFilter.mode(color??accent,BlendMode.srcIn),excludeFromSemantics:true);
  Widget link(String s,VoidCallback? cb)=>TextButton(onPressed:busy?null:cb,style:TextButton.styleFrom(minimumSize:const Size(44,48),padding:const EdgeInsets.symmetric(horizontal:4),foregroundColor:accent),child:text(s,color:accent,size:13,weight:FontWeight.w700));
  Widget primaryButton(String label)=>FilledButton(onPressed:busy||stage==AuthStage.contact&&!signupAllowed?null:submit,style:FilledButton.styleFrom(backgroundColor:primary,foregroundColor:primaryInk,minimumSize:const Size.fromHeight(54),shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(12))),child:busy?SizedBox(width:20,height:20,child:CircularProgressIndicator(strokeWidth:2,color:primaryInk)):text(label,color:primaryInk,weight:FontWeight.w700,size:16));
  Widget field({required String label,required TextEditingController controller,required String? Function(String?) validator,TextInputType keyboard=TextInputType.text,bool secret=false,bool second=false,List<String>? autofill,bool ltr=false,int? maxLength}){
    final show=second?showConfirm:showPassword;
    return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      text(label,weight:FontWeight.w700),gap(6),
      TextFormField(controller:controller,enabled:!busy,keyboardType:keyboard,textDirection:ltr?TextDirection.ltr:TextDirection.rtl,textAlign:ltr?TextAlign.left:TextAlign.right,
        obscureText:secret&&!show,validator:validator,autofillHints:autofill,maxLength:maxLength,
        style:TextStyle(color:ink,fontFamily:'Sahel',fontSize:16),
        autocorrect:!secret&&keyboard==TextInputType.text,enableSuggestions:!secret,
        decoration:InputDecoration(counterText:'',filled:true,fillColor:fill,contentPadding:const EdgeInsets.symmetric(horizontal:14,vertical:16),
          // No placeholders, leading ornament or icons in ordinary inputs.
          suffixIcon:secret?IconButton(tooltip:show?'پنهان کردن رمز':'نمایش رمز',onPressed:busy?null:()=>setState((){if(second){showConfirm=!showConfirm;}else{showPassword=!showPassword;}}),icon:Icon(show?Icons.visibility_off_outlined:Icons.visibility_outlined,color:accent),constraints:const BoxConstraints(minHeight:48,minWidth:48)):null,
          border:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide(color:line)),
          enabledBorder:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide(color:line)),
          focusedBorder:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide(color:accent,width:2)),
          errorBorder:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide(color:danger)),
          focusedErrorBorder:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide(color:danger,width:2)),
        )),
    ]);
  }
  Widget otp(){
    // One real autofill/accessible input, six visual slots, paste and Persian digits supported.
    return Directionality(textDirection:TextDirection.ltr,child:Stack(alignment:Alignment.center,children:[
      Semantics(excludeSemantics:true,child:Row(children:[for(var i=0;i<6;i++)Expanded(child:Container(height:54,margin:EdgeInsets.only(right:i==5?0:4),alignment:Alignment.center,decoration:BoxDecoration(color:fill,border:Border.all(color:line),borderRadius:BorderRadius.circular(12)),child:text(i<sixDigits(code.text).length?sixDigits(code.text)[i]:'',size:22,weight:FontWeight.w700)))])),
      Semantics(label:'کد تأیید شش رقمی',child:TextFormField(controller:code,enabled:!busy,keyboardType:TextInputType.number,autofillHints:const [AutofillHints.oneTimeCode],textDirection:TextDirection.ltr,showCursor:false,
        maxLength:6,style:const TextStyle(color:Colors.transparent,fontSize:18),onChanged:(_)=>setState((){}),
        inputFormatters:[FilteringTextInputFormatter.allow(RegExp(r'[0-9۰-۹٠-٩]')),LengthLimitingTextInputFormatter(6)],
        validator:(v)=>sixDigits(v??'').length==6?null:'کد ۶ رقمی رو کامل وارد کن.',
        decoration:InputDecoration(counterText:'',labelText:null,semanticCounterText:'',border:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide.none),enabledBorder:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide.none),focusedBorder:OutlineInputBorder(borderRadius:BorderRadius.circular(12),borderSide:BorderSide(color:accent,width:2)),contentPadding:const EdgeInsets.all(14)))),
    ]));
  }
  int get stepCurrent=>isSignup?(stage==AuthStage.contact?1:2):(stage==AuthStage.resetContact?1:stage==AuthStage.resetCode?2:3);
  int get stepTotal=>isSignup?2:3;
  Widget progress(int current,int total)=>Semantics(
    label:'مرحله ${fa(current)} از ${fa(total)}',
    value:'${fa(current)} از ${fa(total)}',
    excludeSemantics:true,
    child:Row(children:[for(var i=0;i<total;i++)...[
      if(i>0)const SizedBox(width:5),
      Expanded(child:Container(height:4,decoration:BoxDecoration(color:i<current?accent:line,borderRadius:BorderRadius.circular(4)))),
    ]]),
  );
  Future<void> legal(String path)async{await launchUrl(Uri.parse('$sampaOrigin/$path'),mode:LaunchMode.externalApplication);}
  Widget terms()=>LayoutBuilder(builder:(context,constraints){
    // Retain the complete wording and the independent 48dp legal tap targets.
    // Fit only the ordinary size; larger system text is allowed to wrap.
    final scaler=MediaQuery.textScalerOf(context);
    const segments=['با ساخت حساب، ','شرایط استفاده',' و ','حریم خصوصی','سمپا رو می‌پذیری.'];
    final isLink=[false,true,false,true,false];
    TextStyle style(double size,bool link)=>TextStyle(fontFamily:'Sahel',fontSize:size,fontWeight:link?FontWeight.w700:FontWeight.w400,height:1.55,color:link?accent:muted);
    double width(double size){
      var total=0.0;
      for(var i=0;i<segments.length;i++){
        final painter=TextPainter(text:TextSpan(text:segments[i],style:style(size,isLink[i])),textDirection:TextDirection.rtl,textScaler:scaler,maxLines:1)..layout();
        final measured=painter.width;
        painter.dispose();
        final padded=measured+4;
        total+=isLink[i]?(padded<48?48.0:padded):measured;
      }
      return total;
    }
    var size=11.0;
    if(scaler.scale(11)<=11.001){
      while(size>10&&width(size)>constraints.maxWidth-2){size-=0.25;}
    }
    Widget part(int i){
      if(!isLink[i])return Text(segments[i],style:style(size,false));
      return TextButton(
        onPressed:busy?null:()=>legal(i==1?'terms.html':'privacy.html'),
        style:TextButton.styleFrom(minimumSize:const Size(44,48),padding:const EdgeInsets.symmetric(horizontal:2),foregroundColor:accent,tapTargetSize:MaterialTapTargetSize.padded,visualDensity:VisualDensity.standard),
        child:Text(segments[i],style:style(size,true)),
      );
    }
    return Wrap(key:const ValueKey('registration-consent'),crossAxisAlignment:WrapCrossAlignment.center,children:[for(var i=0;i<segments.length;i++)part(i)]);
  });
  Widget footer()=>Wrap(alignment:WrapAlignment.center,spacing:12,children:[link('پشتیبانی',()=>legal('about.html#direct-support')),if(stage!=AuthStage.details)...[link('حریم خصوصی',()=>legal('privacy.html')),link('قوانین',()=>legal('terms.html'))]]);
  Widget passwordField({bool second=false,String? label,bool login=false})=>field(label:label??(second?'تکرار رمز عبور':'رمز عبور'),controller:second?confirm:password,secret:true,second:second,autofill:[login?AutofillHints.password:AutofillHints.newPassword],validator:(v)=>second?(v==password.text&&v!.isNotEmpty?null:'تکرار رمز با رمز عبور یکسان نیست.'):(login?(v?.isNotEmpty==true?null:'رمز عبور رو وارد کن.'):(v?.length??0)>=8?null:'حداقل ۸ کاراکتر وارد کن.'));
  String get heading=>switch(stage){AuthStage.login=>'خوش برگشتی!',AuthStage.contact=>'ساخت حساب کاربری',AuthStage.verify=>'تأیید کد',AuthStage.details=>'حسابت رو کامل کن',AuthStage.resetContact=>'بازیابی رمز عبور',AuthStage.resetCode=>'کد بازیابی رو وارد کن',AuthStage.resetPassword=>'رمز تازه انتخاب کن'};
  List<Widget> get controls=>switch(stage){
    AuthStage.login=>[
      field(label:'ایمیل یا شماره موبایل',controller:contact,validator:validateContact,autofill:const [AutofillHints.username],ltr:true),
      gap(),passwordField(login:true),Align(alignment:AlignmentDirectional.centerStart,child:link('رمزت رو فراموش کردی؟',()=>setStage(AuthStage.resetContact))),
      gap(8),primaryButton('وارد شو'),gap(15),Wrap(alignment:WrapAlignment.center,crossAxisAlignment:WrapCrossAlignment.center,children:[text('حساب نداری؟',color:muted),link('ثبت‌نام کن',()=>setStage(AuthStage.contact,clearContact:true))]),
    ],
    AuthStage.contact=>[
      if(features==null)...[if(error.isEmpty)Center(child:CircularProgressIndicator(color:primary)) else link('تلاش مجدد',_loadFeatures)] else if(!signupAllowed)...[text('سرویس ثبت‌نام در دسترس نیست.',color:danger),link('تلاش مجدد',_loadFeatures)] else ...[
      field(label:phone?'شماره موبایل':'ایمیل',controller:contact,validator:(v)=>validateContact(v,methodOnly:true),keyboard:phone?TextInputType.phone:TextInputType.emailAddress,autofill:[phone?AutofillHints.telephoneNumber:AutofillHints.email],ltr:true),
      gap(),primaryButton(!phone&&features!.email==EmailMode.disabled?'ادامه':'دریافت کد تأیید'),
      if(phone&&features!.email!=EmailMode.unavailable||!phone&&features!.phone)...[
        gap(12),Center(child:text('یا',color:muted)),gap(8),
        OutlinedButton(onPressed:busy?null:()=>setState((){phone=!phone;contact.clear();proof='';}),style:OutlinedButton.styleFrom(minimumSize:const Size.fromHeight(54),side:BorderSide(color:line),shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(12))),child:text(phone?'ادامه با ایمیل':'ادامه با شماره موبایل',weight:FontWeight.w700))
      ]],gap(15),Wrap(alignment:WrapAlignment.center,crossAxisAlignment:WrapCrossAlignment.center,children:[text('قبلاً حساب ساختی؟',color:muted),link('وارد شو',()=>setStage(AuthStage.login,clearContact:true))]),
    ],
    AuthStage.verify=>[
      text('کد ارسال‌شده به ‎$target‎',color:muted),gap(),otp(),Wrap(alignment:WrapAlignment.spaceBetween,crossAxisAlignment:WrapCrossAlignment.center,children:[link(remaining>0?'ارسال مجدد کد (${fa(remaining)})':'ارسال مجدد کد',remaining>0?null:resend),link(phone?'ویرایش شماره':'ویرایش ایمیل',()=>setStage(AuthStage.contact))]),
      gap(8),primaryButton('تأیید کد'),gap(15),Wrap(alignment:WrapAlignment.center,crossAxisAlignment:WrapCrossAlignment.center,children:[text('قبلاً حساب ساختی؟',color:muted),link('وارد شو',()=>setStage(AuthStage.login,clearContact:true))]),
    ],
    AuthStage.details=>[
      Row(children:[if(proof.isNotEmpty)Icon(Icons.check_circle_outline,color:widget.dark?const Color(0xff98dbbb):const Color(0xff176b4a),size:20),const SizedBox(width:6),Expanded(child:text('${phone?'شماره موبایل':'ایمیل'}${proof.isNotEmpty?' تأیید شد:':':'} ‎$target‎',size:12,color:muted)),link('ویرایش',()=>setStage(AuthStage.contact))]),Divider(color:line),
      if(features?.deferName!=true)...[field(label:'نام و نام خانوادگی',controller:name,validator:(v)=>(v?.trim().length??0)>=2?null:'نام معتبر وارد کن.',autofill:const [AutofillHints.name]),gap()],
      passwordField(),gap(),passwordField(second:true),gap(10),terms(),gap(8),primaryButton('ساخت حساب'),
    ],
    AuthStage.resetContact=>[
      field(label:'ایمیل یا شماره موبایل',controller:contact,validator:validateContact,autofill:const [AutofillHints.username],ltr:true),gap(),primaryButton('ارسال کد بازیابی'),link('بازگشت به ورود',()=>setStage(AuthStage.login)),
    ],
    AuthStage.resetCode=>[
      text('در صورت امکان بازیابی، کد ارسال می‌شود.',color:muted),gap(),otp(),Wrap(alignment:WrapAlignment.spaceBetween,crossAxisAlignment:WrapCrossAlignment.center,children:[link(remaining>0?'ارسال مجدد کد (${fa(remaining)})':'ارسال مجدد کد',remaining>0?null:resend),link('تغییر راه تماس',()=>setStage(AuthStage.resetContact))]),gap(),primaryButton('ادامه'),link('بازگشت به ورود',()=>setStage(AuthStage.login)),
    ],
    AuthStage.resetPassword=>[
      passwordField(label:'رمز تازه'),gap(),passwordField(second:true,label:'تکرار رمز تازه'),link('ویرایش کد بازیابی',()=>setStage(AuthStage.resetCode)),gap(),primaryButton('ثبت رمز جدید'),link('بازگشت به ورود',()=>setStage(AuthStage.login)),
    ],
  };
  @override Widget build(BuildContext context)=>Scaffold(backgroundColor:bg,resizeToAvoidBottomInset:true,body:SafeArea(child:Column(children:[
    Padding(padding:const EdgeInsets.symmetric(horizontal:16),child:Row(children:[
      IconButton(tooltip:'بازگشت',onPressed:busy?null:back,icon:Icon(Icons.chevron_right,color:accent),constraints:const BoxConstraints(minHeight:48,minWidth:48)),const Spacer(),
      SvgPicture.asset('assets/brand.svg',width:78,height:46,colorFilter:widget.dark?const ColorFilter.mode(Colors.white,BlendMode.srcIn):null,excludeFromSemantics:true),const Spacer(),
      IconButton(tooltip:'تغییر تم',onPressed:widget.toggleTheme,icon:iconAsset(widget.dark?'sun':'moon'),constraints:const BoxConstraints(minHeight:48,minWidth:48)),
    ])),
    Expanded(child:LayoutBuilder(builder:(context,box){
      // Anchor the heading and stage indicator immediately
      // below the toolbar. Balance only the form, not the entire screen.
      // IME changes the available height on each frame. Interpolate the
      // spacing continuously rather than jumping at a viewport breakpoint.
      final fraction=((box.maxHeight-360)/80).clamp(0.0,1.0).toDouble();
      final side=box.maxWidth<350?16.0:24.0;
      final top=12+12*fraction;
      final bottom=12+4*fraction;
      final regularGap=(box.maxHeight*0.095).clamp(44.0,76.0).toDouble();
      final formGap=16+(regularGap-16)*fraction;
      final footerGap=18+6*fraction;
      return Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
        Padding(padding:EdgeInsets.fromLTRB(side,top,side,0),child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
          Row(crossAxisAlignment:CrossAxisAlignment.center,children:[
            Expanded(child:text(heading,font:'Hasti',size:box.maxWidth<350?25:30,weight:FontWeight.w900)),
            if(isSignup||isReset)...[
              const SizedBox(width:12),
              ConstrainedBox(constraints:BoxConstraints(maxWidth:box.maxWidth<350?86:100),child:text('مرحله ${fa(stepCurrent)} از ${fa(stepTotal)}',size:12.5,color:muted,weight:FontWeight.w600,align:TextAlign.end)),
            ],
          ]),
          if(isSignup||isReset)...[gap(12),progress(stepCurrent,stepTotal)],
        ])),
        Expanded(child:CustomScrollView(
          key:ValueKey(stage),
          keyboardDismissBehavior:ScrollViewKeyboardDismissBehavior.onDrag,
          slivers:[
            SliverPadding(
              padding:EdgeInsets.fromLTRB(side,formGap,side,0),
              sliver:SliverToBoxAdapter(child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
                if(error.isNotEmpty)...[Semantics(liveRegion:true,child:text(error,color:danger,weight:FontWeight.w700)),gap(12)],
                if(notice.isNotEmpty)...[Semantics(liveRegion:true,child:text(notice,color:muted)),gap(12)],
                AutofillGroup(child:Form(key:form,child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:controls))),
              ])),
            ),
            // Only the small footer measures remaining space. Avoid an
            // IntrinsicHeight traversal of the text fields on every IME frame.
            SliverFillRemaining(hasScrollBody:false,child:Padding(
              padding:EdgeInsets.fromLTRB(side,footerGap,side,bottom),
              child:Align(alignment:Alignment.bottomCenter,child:footer()),
            )),
          ],
        )),
      ]);
    })),
  ])));
}
