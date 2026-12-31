import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import 'package:sampa_consulting_native/live_api.dart';

class FakeApi implements LiveApi {
  final requests=<({String endpoint,Map<String,dynamic>? body,String? bearer})>[];
  final replies=<String,Map<String,dynamic>>{};
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async {
    requests.add((endpoint:endpoint,body:body,bearer:bearer));
    return replies[endpoint]??<String,dynamic>{};
  }
}
class ControlledApi implements LiveApi {
  final requests=<String>[];
  final pending=<String,Completer<Map<String,dynamic>>>{};
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) {
    requests.add(endpoint);
    return pending.putIfAbsent(endpoint,()=>Completer<Map<String,dynamic>>()).future;
  }
}
const fakeToken='synthetic.session.candidate12345';
void main(){
  test('origin exact: no substring, subdomain, scheme, userinfo, port or arbitrary endpoint',(){
    expect(trustedOrigin(Uri.parse('https://sampastudy.ir/#/panel')),true);
    for(final x in ['http://sampastudy.ir','https://sampastudy.ir.example.org','https://example.org/?sampastudy.ir','https://sampastudy.ir:8443','https://abc@sampastudy.ir','file:///sampastudy.ir','https://www.sampastudy.ir']){expect(trustedOrigin(Uri.parse(x)),false);}
    expect(apiUri('auth/login').toString(),'https://sampastudy.ir/api/auth/login');
    expect(()=>apiUri('https://example.org/'),throwsA(isA<ApiFailure>()));
    expect(()=>apiUri('../auth/login'),throwsA(isA<ApiFailure>()));
    expect(gatewayOrigin(Uri.parse('https://gateway.zibal.ir/start/123')),true);
    expect(gatewayOrigin(Uri.parse('https://gateway.zibal.ir.evil.org/start/123')),false);
  });
  test('contact normalization mirrors site and no role selector',(){
    expect(normalizedContact('۰۹۱۲۰۰۰۰۰۰۰'),'09120000000');
    expect(normalizedContact('+98 912 000 0000'),'09120000000');
    expect(normalizedContact('0098-912-000-0000'),'09120000000');
    expect(normalizedContact('a@example.invalid'),'a@example.invalid');
    expect(normalizedContact('09abc120000000'),isNull);
    expect(sixDigits('۱۲۳٤٥٦'),'123456');
  });
  test('native login sends exact payload, verification reads server-authorized endpoints',()async{
    final api=FakeApi();api.replies['auth/login']={'token':fakeToken};api.replies['auth/me']={'user':{'id':'synthetic'}};api.replies['app/v1/contract']={'contractVersion':1,'language':'fa-IR','direction':'rtl','purchaseFirstV2Live':false};api.replies['student-access']={'staff':false,'endsAt':null};
    final auth=AuthClient(api);expect(await auth.login('student@example.invalid','synthetic-password'),fakeToken);
    expect(api.requests.first.body,{'email':'student@example.invalid','password':'synthetic-password'});
    expect(api.requests.first.bearer,isNull);
    await auth.verifySession(fakeToken);
    expect(api.requests.skip(1).map((r)=>r.endpoint),['auth/me','app/v1/contract','student-access']);
    expect(api.requests.skip(1).every((r)=>r.bearer==fakeToken),true);
  });
  test('signup feature gate, OTP proof and deferred name preserved',()async{
    final api=FakeApi();api.replies['auth/features']={'emailVerification':true,'phoneVerification':true,'consultDeferredName':true};
    api.replies['auth/phone/confirm']={'phoneProof':'synthetic-proof'};api.replies['auth/register']={'token':fakeToken};
    final auth=AuthClient(api),f=await auth.features();
    expect(f.deferName,true);expect(f.phone,true);
    await auth.startCode(true,'09120000000');final proof=await auth.confirmCode(true,'09120000000','123456');
    expect(proof,'synthetic-proof');
    expect(await auth.register(features:f,phone:true,contact:'09120000000',password:'synthetic-pass',proof:proof,name:''),fakeToken);
    expect(api.requests.last.body,{'password':'synthetic-pass','acceptTerms':true,'marketingOptIn':false,'deferName':true,'phone':'09120000000','phoneProof':'synthetic-proof'});
    await expectLater(auth.register(features:f,phone:true,contact:'09120000000',password:'synthetic-pass',proof:'',name:''),throwsA(isA<ApiFailure>()));
  });
  test('unavailable email when deferred, legacy email disabled when not deferred',(){
    expect(AuthFeatures.fromJson({'emailVerification':false,'consultDeferredName':true}).email,EmailMode.unavailable);
    expect(AuthFeatures.fromJson({'emailVerification':false,'consultDeferredName':false}).email,EmailMode.disabled);
  });
  test('recovery sends exact contact and does not infer a role',()async{
    final api=FakeApi();final auth=AuthClient(api);await auth.forgot('09120000000');await auth.reset('09120000000','123456','synthetic-password');
    expect(api.requests.first.body,{'phone':'09120000000'});
    expect(api.requests.last.body,{'phone':'09120000000','code':'123456','password':'synthetic-password'});
    expect(api.requests.every((r)=>r.bearer==null),true);
  });
  test('reject malformed token and untrusted bridge script; session storage only',(){
    expect(()=>readToken({'token':'https://example.org'}),throwsA(isA<ApiFailure>()));
    expect(()=>sessionInstallScript('";alert(1);//',true),throwsA(isA<ApiFailure>()));
    final script=sessionInstallScript(fakeToken,true);
    expect(script,contains('location.origin !== "https://sampastudy.ir"'));
    expect(script,contains('sessionStorage.setItem("sampa.consult.token"'));
    expect(script, isNot(contains('localStorage.setItem("sampa.consult.token"')));
    expect(script, isNot(contains('?token=')));
  });
  test('bootstrap is a distinct small same-origin document; landing never qualifies as dashboard',(){
    expect(isBootstrap(bootstrapUri),true);
    expect(isBootstrap(dashboardUri),false);
    expect(isBootstrap(Uri.parse('https://example.invalid/offline.html')),false);
    expect(isDashboard(dashboardUri),true);
    expect(isDashboard(Uri.parse('$sampaOrigin/')),false);
    expect(sessionTransferScript,contains('location.replace("$sampaOrigin/app/")'));
    expect(isDashboard(Uri.parse("$sampaOrigin/#/panel")),true);
    expect(isDashboard(Uri.parse("$sampaOrigin/app/login/")),false);
    expect(isDashboard(Uri.parse("$sampaOrigin/app/#/login")),false);
    expect(isDashboard(Uri.parse("https://example.invalid/app/")),false);
    expect(sessionTransferScript,isNot(contains('location.reload')));
    expect(dashboardReadyScript,contains("document.querySelector('.wrap.desk')"));
    expect(sessionInstallScript(fakeToken,true),contains('location.pathname !== "/offline.html"'));
  });
  test('public panel warmup overlaps auth and is handed over only once',()async{
    var prepares=0;
    final controller=Completer<String>();
    final warmup=OneShotPanelWarmup<String>(() {prepares++;return controller.future;});
    final a=warmup.start(),b=warmup.start();
    expect(prepares,1);
    final take=warmup.take();
    expect(await warmup.take(),isNull);
    controller.complete('trusted-static-document');
    await a;await b;
    expect(await take,'trusted-static-document');
    await warmup.start();
    expect(prepares,1);
  });
  test('missing or failed warmup falls back to fresh trusted boot',()async{
    final unused=OneShotPanelWarmup<String>(()async=>'unused');
    expect(await unused.take(),isNull);
    final failed=OneShotPanelWarmup<String>(()async=>throw StateError('offline'));
    await failed.start();expect(await failed.take(),isNull);
  });
  test('a stalled platform warmup cannot block authenticated boot',()async{
    final controller=Completer<String>();
    final warmup=OneShotPanelWarmup<String>(()=>controller.future);
    final warming=warmup.start();
    expect(await warmup.take(maxWait:const Duration(milliseconds:1)),isNull);
    controller.complete('late public document');await warming;
    expect(await warmup.take(),isNull);
  });
  test('panel state and top inset override stay guarded to authenticated Desk',(){
    for(final script in [dashboardBootStateScript,nativePanelTopInsetScript]){
      expect(script,contains('location.origin !== "$sampaOrigin"'));
      expect(script,contains("location.pathname === '/app/'"));
      expect(script,contains("location.hash === '#/panel'"));
      expect(script,contains('sessionStorage.getItem("$sessionKey")'));
      expect(script,contains("document.querySelector('.wrap.desk')"));
    }
    expect(dashboardBootStateScript,contains("return 'failed'"));
    expect(dashboardBootStateScript,contains("return 'signed-out'"));
    expect(nativePanelTopInsetScript,contains("setProperty('--safe-top','0px','important')"));
    expect(nativePanelTopInsetScript,contains("setProperty('padding-top','0px','important')"));
    expect(nativePanelTopInsetScript,isNot(contains('padding-bottom')));
  });
  test('session validation starts all three requests without serial waits',()async{
    final api=ControlledApi(),auth=AuthClient(api);
    final f=auth.verifySession(fakeToken);
    expect(api.requests,['auth/me','app/v1/contract','student-access']);
    api.pending['auth/me']!.complete({'user':{'id':'synthetic'}});
    api.pending['app/v1/contract']!.complete({'contractVersion':1,'language':'fa-IR','direction':'rtl'});
    api.pending['student-access']!.complete({'staff':false,'endsAt':null});
    await f;
  });
  test('concurrent public feature probes share an in-flight request',()async{
    final api=ControlledApi(),auth=AuthClient(api);
    final a=auth.features(),b=auth.features();
    expect(api.requests,['auth/features']);
    api.pending['auth/features']!.complete({'phoneVerification':true,'emailVerification':true,'consultDeferredName':true});
    expect((await a).phone,true);expect((await b).phone,true);expect((await auth.features()).deferName,true);
    expect(api.requests,['auth/features']);
  });
  test('logout revokes through existing authenticated endpoint',()async{
    final api=FakeApi();await AuthClient(api).logout(fakeToken);expect(api.requests.single.endpoint,'auth/logout');expect(api.requests.single.bearer,fakeToken);expect(api.requests.single.body,{});
  });
}
