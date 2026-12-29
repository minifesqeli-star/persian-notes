import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import '../lib/live_api.dart';
import '../lib/native_push.dart';

class FixtureApi implements LiveApi{
  FixtureApi(this.log);
  final List<String> log;
  bool enabled=true,known=true,failRemove=false;
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer})async{
    log.add('api:'+endpoint);expect(bearer,'fixture-token-in-memory-only');
    if(endpoint=='native-push/status')return {'enabled':enabled};
    if(endpoint=='native-push/check')return {'registered':known,'enabled':enabled};
    if(endpoint=='native-push/register'){expect(body!.keys.toSet(),{'installationId','token','platform'});expect(body['platform'],'android');return {'registered':true,'binding':'00000000-0000-4000-8000-000000000001'};}
    if(endpoint=='native-push/remove'){if(failRemove)throw Exception('fixture network unavailable');return {'ok':true};}
    throw Exception('unexpected request');
  }
}
void main(){
 TestWidgetsFlutterBinding.ensureInitialized();
 const channel=MethodChannel('ir.sampastudy/native_push.fixture');
 final messenger=TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
 const bearer='fixture-token-in-memory-only';
 const id='00000000-0000-4000-8000-000000000002',reg='fixture_registration_token_abcdefghijk';
 setUp(()=>messenger.setMockMethodCallHandler(channel,null));
 tearDown(()=>messenger.setMockMethodCallHandler(channel,null));
 test('native release defaults to disabled without build define',(){expect(nativePushClientEnabled,false);});
 test('native disabled configuration never asks platform permission',()async{
  final log=<String>[],api=FixtureApi(log)..enabled=false;
  final controller=NativePushController(api,channel:channel);
  messenger.setMockMethodCallHandler(channel,(c)async{log.add('platform:'+c.method);return {};});
  expect(await controller.enable(bearer),{'state':'unavailable'});
  expect(log,['api:native-push/status']);
 });
 test('explicit opt-in registers scoped token then binds, disable is local-first',()async{
  final log=<String>[],api=FixtureApi(log);
  final controller=NativePushController(api,channel:channel);
  bool bound=false;
  messenger.setMockMethodCallHandler(channel,(c)async{
    log.add('platform:'+c.method);
    expect(c.arguments.toString(),isNot(contains(bearer)));
    if(c.method=='bind')bound=true;
    if(c.method=='disable')bound=false;
    return {'supported':true,'permission':true,'bound':bound,'installationId':id,'token':reg};
  });
  expect(await controller.enable(bearer),{'state':'active'});
  expect(log,['api:native-push/status','platform:enable','api:native-push/register','platform:bind']);
  api.failRemove=true;
  expect(await controller.disable(bearer,endSession:true),{'state':'local_off'});
  expect(log.sublist(4),['platform:disable','api:native-push/remove']);expect(bound,false);
  final n=log.length;await controller.refresh(bearer);expect(log.length,n);
 });
 test('new account cannot inherit previous binding; permission denied never registers',()async{
  final log=<String>[],api=FixtureApi(log)..known=false;
  final controller=NativePushController(api,channel:channel);
  messenger.setMockMethodCallHandler(channel,(c)async{
    log.add('platform:'+c.method);
    if(c.method=='enable')return {'supported':true,'permission':false};
    return {'supported':true,'permission':true,'bound':true,'installationId':id};
  });
  await controller.refresh(bearer);
  expect(log,['platform:status','api:native-push/check','platform:disable']);
  log.clear();expect(await controller.enable(bearer),{'state':'permission'});
  expect(log,['api:native-push/status','platform:enable']);
 });
}
