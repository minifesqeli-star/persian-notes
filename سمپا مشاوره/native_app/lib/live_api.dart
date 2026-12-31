import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

/// Fixed production origin. No user-controlled or remote-configured API URL.
const sampaOrigin = 'https://sampastudy.ir';
const sessionKey = 'sampa.consult.token';
const bootstrapPath = '/offline.html';
final bootstrapUri = Uri.parse('$sampaOrigin$bootstrapPath');
// Existing non-indexable static application entry: no public-offer database
// work, landing HTML, or public SSR content in the authenticated critical path.
final dashboardUri = Uri.parse('$sampaOrigin/app/');
bool isBootstrap(Uri? u)=>trustedOrigin(u)&&u!.path==bootstrapPath;
bool isDashboard(Uri? u)=>trustedOrigin(u)&&((u!.path=='/app/'&&u.fragment.isEmpty)||(u.path=='/'&&u.fragment=='/panel'));
/// A public bootstrap can begin while the user is entering credentials. It is
/// handed over exactly once; a failed warmup never prevents a normal cold boot.
class OneShotPanelWarmup<T>{
  OneShotPanelWarmup(this.prepare);
  final Future<T> Function() prepare;
  Future<T?>? _flight;
  bool _taken=false;
  Future<T?> _safePrepare()async{try{return await prepare();}on Object{return null;}}
  Future<void> start()async{if(!_taken)await (_flight??=_safePrepare());}
  Future<T?> take({Duration maxWait=const Duration(seconds:2)})async{
    if(_taken)return null;_taken=true;
    return await _flight?.timeout(maxWait,onTimeout:()=>null);
  }
}
/// Boot recovery is bounded to one unattended reload per entry/retry.
class PanelBootRecovery {
  static const retryAfter=Duration(seconds:9);
  static const attemptDeadline=Duration(seconds:25);
  static const probeTimeout=Duration(seconds:2);
  static const lateReadyGrace=Duration(seconds:15);
  bool _used=false;
  bool get available=>!_used;
  bool claim(){if(_used)return false;_used=true;return true;}
  void reset()=>_used=false;
}
const allowedApi = <String>{
  'auth/features','auth/login','auth/register','auth/phone/start','auth/phone/confirm',
  'auth/email/start','auth/email/confirm','auth/password/forgot','auth/password/reset',
  'auth/me','auth/logout','app/v1/contract','student-access',
  'native-push/status','native-push/check','native-push/register','native-push/remove','native-push/announcements',
};
bool trustedOrigin(Uri? u) => u != null && u.scheme == 'https' &&
    u.host == 'sampastudy.ir' && u.port == 443 && u.userInfo.isEmpty;
bool safeExternal(Uri? u) => u != null && u.scheme == 'https' &&
    u.userInfo.isEmpty && u.port == 443 && u.host.isNotEmpty;
bool gatewayOrigin(Uri? u) => safeExternal(u) &&
    const {'gateway.zibal.ir','zibal.ir','www.zibal.ir'}.contains(u!.host);

Uri apiUri(String endpoint) {
  if (!allowedApi.contains(endpoint)) throw const ApiFailure('درخواست معتبر نیست.');
  return Uri.parse('$sampaOrigin/api/$endpoint');
}
class ApiFailure implements Exception {
  const ApiFailure(this.message,{this.status});
  final String message;
  final int? status;
  @override String toString()=>message;
}

/// No token or credential is persisted, appended to URLs or logged.
/// No redirects (especially cross-origin) are accepted for any API request.
abstract interface class LiveApi {
  Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer});
}
class HttpsLiveApi implements LiveApi {
  // Reuse TLS connections between OTP, auth, and authenticated validation requests.
  final HttpClient _client=HttpClient()..connectionTimeout=const Duration(seconds:12)..idleTimeout=const Duration(seconds:30);
  @override
  Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async {
    final uri=apiUri(endpoint);
    try {
      final req=await _client.openUrl(body==null?'GET':'POST',uri).timeout(const Duration(seconds:20));
      req.followRedirects=false;
      req.headers.set(HttpHeaders.acceptHeader,'application/json');
      req.headers.set(HttpHeaders.cacheControlHeader,'no-store');
      if(bearer!=null){
        if(!validToken(bearer))throw const ApiFailure('نشست معتبر نیست.');
        req.headers.set(HttpHeaders.authorizationHeader,'Bearer $bearer');
      }
      if(body!=null){req.headers.contentType=ContentType.json;req.add(utf8.encode(jsonEncode(body)));}
      final res=await req.close().timeout(const Duration(seconds:25));
      if(res.statusCode>=300&&res.statusCode<400)throw const ApiFailure('پاسخ سرور معتبر نیست.');
      if(res.headers.contentType?.mimeType!='application/json')throw const ApiFailure('پاسخ سرور قابل خواندن نیست.');
      final buf=BytesBuilder(copy:false);
      await for(final bytes in res.timeout(const Duration(seconds:25))){
        if(buf.length+bytes.length>1024*1024)throw const ApiFailure('پاسخ سرور بیش از حد بزرگ است.');
        buf.add(bytes);
      }
      final data=jsonDecode(utf8.decode(buf.takeBytes()));
      if(data is! Map<String,dynamic>)throw const ApiFailure('پاسخ سرور معتبر نیست.');
      if(res.statusCode<200||res.statusCode>=300){
        final msg=data['error'];
        throw ApiFailure(msg is String && msg.length<=300?msg:'عملیات انجام نشد.',status:res.statusCode);
      }
      return data;
    } on ApiFailure {rethrow;} on TimeoutException {throw const ApiFailure('ارتباط با سرور طول کشید. دوباره تلاش کن.');}
    on Object {throw const ApiFailure('ارتباط با سرور برقرار نشد. اینترنت را بررسی کن.');}
  }
}
bool validToken(Object? t)=>t is String && t.length>=20&&t.length<=8192&&RegExp(r'^[A-Za-z0-9._-]+$').hasMatch(t);
String readToken(Map<String,dynamic> response){
  final t=response['token'];
  if(!validToken(t))throw const ApiFailure('نشست سرور معتبر نیست.');
  return t as String;
}
String normalizeDigits(String input){
  const fa='۰۱۲۳۴۵۶۷۸۹',ar='٠١٢٣٤٥٦٧٨٩';
  return input.split('').map((ch){final f=fa.indexOf(ch),a=ar.indexOf(ch);return f>=0?'$f':a>=0?'$a':ch;}).join();
}
String normalizePhone(String raw){
  final s=normalizeDigits(raw).trim();
  if(!RegExp(r'^[+\d\s()-]*$').hasMatch(s))return '';
  var n=s.replaceAll(RegExp(r'\D'),'');
  if(n.startsWith('0098'))n=n.substring(4);else if(n.startsWith('98'))n=n.substring(2);
  if(n.length==10&&n.startsWith('9'))n='0$n';
  return n;
}
bool validPhone(String s)=>RegExp(r'^09\d{9}$').hasMatch(normalizePhone(s));
bool validEmail(String s)=>RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(s.trim());
String? normalizedContact(String s)=>!s.contains('@')&&validPhone(s)?normalizePhone(s):validEmail(s)?s.trim():null;
String sixDigits(String raw)=>normalizeDigits(raw).replaceAll(RegExp(r'\D'),'');
enum EmailMode{required,disabled,unavailable}
class AuthFeatures{
  const AuthFeatures({required this.phone,required this.email,required this.deferName});
  final bool phone,deferName;
  final EmailMode email;
  factory AuthFeatures.fromJson(Map<String,dynamic> x){
    final defer=x['consultDeferredName']==true;
    return AuthFeatures(phone:x['phoneVerification']==true, email:x['emailVerification']==true?EmailMode.required:defer?EmailMode.unavailable:EmailMode.disabled,deferName:defer);
  }
}
class AuthClient{
  AuthClient(this.api);
  final LiveApi api;
  AuthFeatures? _featureValue;
  DateTime? _featureAt;
  Future<AuthFeatures>? _featureFlight;
  Future<AuthFeatures> features() {
    final at=_featureAt,value=_featureValue;
    if(at!=null&&value!=null&&DateTime.now().difference(at)<const Duration(seconds:60))return Future.value(value);
    return _featureFlight??=_fetchFeatures();
  }
  Future<AuthFeatures> _fetchFeatures()async{
    try{
      final value=AuthFeatures.fromJson(await api.request('auth/features'));
      _featureValue=value;_featureAt=DateTime.now();return value;
    }finally{_featureFlight=null;}
  }
  Future<void> startCode(bool phone,String contact)=>api.request(phone?'auth/phone/start':'auth/email/start',body:{(phone?'phone':'email'):contact}).then((_) {});
  Future<String> confirmCode(bool phone,String contact,String code)async{
    final result=await api.request(phone?'auth/phone/confirm':'auth/email/confirm',body:{(phone?'phone':'email'):contact,'code':code});
    final proof=result[phone?'phoneProof':'emailProof'];
    if(proof is! String||proof.isEmpty||proof.length>8192)throw const ApiFailure('تأیید کد کامل نشد. دوباره تلاش کن.');
    return proof;
  }
  Future<String> register({required AuthFeatures features,required bool phone,required String contact,required String password,required String proof,required String name})async{
    if(phone&&!features.phone||!phone&&features.email==EmailMode.unavailable||
       (phone||features.email==EmailMode.required)&&proof.isEmpty)throw const ApiFailure('کد تأیید لازم است.');
    final body=<String,dynamic>{'password':password,'acceptTerms':true,'marketingOptIn':false,
      if(features.deferName)'deferName':true else 'name':name.trim(),
      if(phone)...{'phone':contact,'phoneProof':proof} else ...{'email':contact,if(features.email==EmailMode.required)'emailProof':proof}};
    return readToken(await api.request('auth/register',body:body));
  }
  Future<String> login(String contact,String password)async=>readToken(await api.request('auth/login',body:{'email':contact,'password':password}));
  Future<void> forgot(String contact)=>api.request('auth/password/forgot',body:{(contact.contains('@')?'email':'phone'):contact}).then((_) {});
  Future<void> reset(String contact,String code,String password)=>api.request('auth/password/reset',body:{(contact.contains('@')?'email':'phone'):contact,'code':code,'password':password}).then((_) {});
  Future<void> verifySession(String token)async{
    // Roles/entitlements are NEVER inferred from user selection or JWT claims.
    // These are server-authorized read-only requests; web panel independently checks all gates.
    final results=await Future.wait([
      api.request('auth/me',bearer:token),
      api.request('app/v1/contract',bearer:token),
      api.request('student-access',bearer:token),
    ],eagerError:true);
    final me=results[0],contract=results[1],access=results[2];
    if(me['user'] is! Map)throw const ApiFailure('نشست قابل تأیید نیست.');
    if(contract['contractVersion']!=1||contract['language']!='fa-IR'||contract['direction']!='rtl')throw const ApiFailure('نسخهٔ سرویس قابل تأیید نیست.');
    if(access['staff'] is! bool||!access.containsKey('endsAt'))throw const ApiFailure('وضعیت دسترسی قابل تأیید نیست.');
  }
  Future<void> logout(String token)=>api.request('auth/logout',body:{},bearer:token).then((_) {});
}

/// Only issued after native API authentication and a trusted document load.
/// JS checks its own origin again to defeat a navigation race. No token is
/// injected in URLs, localStorage, cookies or an untrusted document.
const nativeSystemThemeKey="sampa.native.system-dark";
String sessionInstallScript(String token,bool dark,{String? preference,bool? systemDark}){
  final mode=const {"light","dark","system"}.contains(preference)?preference!:(dark?"dark":"light");
  if(!validToken(token))throw const ApiFailure('نشست معتبر نیست.');
  return '''(() => {
    if(location.origin !== "$sampaOrigin" || location.pathname !== "$bootstrapPath") return false;
    sessionStorage.setItem("$sessionKey", ${jsonEncode(token)});
    localStorage.setItem("consult.theme", "$mode");
    sessionStorage.setItem("$nativeSystemThemeKey", "${systemDark??dark}");
    return sessionStorage.getItem("$sessionKey") === ${jsonEncode(token)};
  })()''';
}
const sessionPresentScript='''(() => location.origin === "$sampaOrigin" &&
  !!sessionStorage.getItem("$sessionKey"))()''';

/// Readiness is not a page-finished callback: the actual authenticated Desk must mount.
const dashboardReadyScript = """(() => location.origin === "$sampaOrigin" &&
  ((location.pathname === '/app/' && !location.hash) || (location.pathname === '/' && location.hash === '#/panel')) &&
  !!sessionStorage.getItem("$sessionKey") &&
  !!document.querySelector('.wrap.desk'))()""";

/// Poll with one platform call per check; distinguish the website's real
/// startup failure from a still-loading bundle and an expired session.
const dashboardBootStateScript = '''(() => {
  if(location.origin !== "$sampaOrigin" || !((location.pathname === '/app/' && !location.hash) || (location.pathname === '/' && location.hash === '#/panel'))) return 'waiting';
  if(!sessionStorage.getItem("$sessionKey")) return 'signed-out';
  if(document.querySelector('.wrap.desk')) return 'ready';
  if(document.querySelector('.wrap > .feedback[role="alert"]')) return 'failed';
  return 'waiting';
})()''';

/// The native SafeArea already excludes the physical status-bar/cutout inset.
/// Zero only the website's duplicate top inset, never modify the public browser.
const nativePanelTopInsetScript = '''(() => {
  if(location.origin !== "$sampaOrigin" || !((location.pathname === '/app/' && !location.hash) || (location.pathname === '/' && location.hash === '#/panel')) || !sessionStorage.getItem("$sessionKey") ||
     !document.querySelector('.wrap.desk')) return false;
  document.documentElement.style.setProperty('--safe-top','0px','important');
  document.getElementById('root')?.style.setProperty('padding-top','0px','important');
  return true;
})()''';

/// Apply the duplicate-inset correction in the same authenticated DOM
/// probe; readiness no longer depends on a separate platform callback.
const dashboardBootAndInsetScript = '''(() => {
  const state = $dashboardBootStateScript;
  if(state === 'ready') $nativePanelTopInsetScript;
  return state;
})()''';

const sessionTransferScript = '''(() => {
  if(location.origin !== "$sampaOrigin" || location.pathname !== "$bootstrapPath" || !sessionStorage.getItem("$sessionKey"))return false;
  location.replace("$sampaOrigin/app/");return true;
})()''';

/// Apply only the selected theme in the trusted authenticated web document.
String panelThemeInstallScript(String preference){
  if(!const {'light','dark','system'}.contains(preference))throw ArgumentError.value(preference);
  return '''(() => {
    if(location.origin !== "$sampaOrigin" || !sessionStorage.getItem("$sessionKey"))return false;
    if(localStorage.getItem('consult.theme') === "$preference")return true;
    localStorage.setItem('consult.theme', "$preference");
    const system=sessionStorage.getItem("$nativeSystemThemeKey");
    const systemDark=system==='true'||system!=='false'&&matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', "$preference" === 'dark' || "$preference" === 'system' && systemDark);
    window.dispatchEvent(new Event('sampa-preference-change'));
    return true;
  })()''';
}

/// OS brightness is independent of the selected app/WebView mode. The value
/// remains in this web session only; no token or account data is modified.
String panelSystemThemeScript(bool systemDark)=>'''(() => {
  if(location.origin !== "$sampaOrigin" || !sessionStorage.getItem("$sessionKey"))return false;
  sessionStorage.setItem("$nativeSystemThemeKey", "$systemDark");
  if(localStorage.getItem('consult.theme')==='system')document.documentElement.classList.toggle('dark', $systemDark);
  window.dispatchEvent(new Event('sampa-native-system-theme'));
  return true;
})()''';
