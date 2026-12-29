import 'dart:async';
import 'package:flutter/services.dart';
import 'live_api.dart';

/// Enable only in the separately approved Android Firebase-configured build.
const nativePushClientEnabled=bool.fromEnvironment('SAMPA_NATIVE_PUSH_CLIENT',defaultValue:false);

/// Platform registration identifiers are scoped to installation. Only the API
/// client in memory sees a SamPa bearer; never send it over MethodChannel or JS.
class NativePushController {
  NativePushController(this.api,{this.channel=const MethodChannel('ir.sampastudy/native_push')});
  final LiveApi api;
  final MethodChannel channel;
  bool _ended=false;
  bool _busy=false;
  Future<Map<String,dynamic>> _call(String method,[Map<String,dynamic>? value]) async{
    try{
      final r=await channel.invokeMapMethod<String,dynamic>(method,value).timeout(Duration(seconds:method=="enable"?90:12));
      return r??{'supported':false};
    }on MissingPluginException{return {'supported':false};}
    on Object{return {'supported':false,'error':true};}
  }
  Future<Map<String,dynamic>> status(String bearer)async{
    final local=await _call('status');
    if(local['supported']!=true)return {'state':'unsupported'};
    try{
      final server=await api.request('native-push/status',bearer:bearer);
      if(server['enabled']!=true)return {'state':'unavailable'};
      if(local['bound']==true&&local['installationId'] is String){final known=await api.request('native-push/check',body:{'installationId':local['installationId']},bearer:bearer);if(known['registered']!=true){await _call('disable');return {'state':'inactive'};}}
    }on Object{return {'state':'unavailable'};}
    if(local['permission']!=true)return {'state':'permission'};
    return {'state':local['bound']==true?'active':'inactive'};
  }
  Future<Map<String,dynamic>> enable(String bearer)async{
    if(_busy||_ended)return {'state':'busy'};
    _busy=true;
    try{
      final server=await api.request('native-push/status',bearer:bearer);
      if(server['enabled']!=true)return {'state':'unavailable'};
      final local=await _call('enable');
      if(local['supported']!=true){await _call('disable');return {'state':'unsupported'};}
      if(local['permission']!=true)return {'state':'permission'};
      return await _register(bearer,local);
    }on Object{return {'state':'error'};}
    finally{_busy=false;}
  }
  Future<Map<String,dynamic>> _register(String bearer,Map<String,dynamic> local)async{
    final id=local['installationId'],token=local['token'];
    if(_ended||id is! String||token is! String||id.length!=36||token.length<20||token.length>4096)return {'state':'error'};
    try{
      final r=await api.request('native-push/register',body:{'installationId':id,'token':token,'platform':'android'},bearer:bearer);
      if(_ended||r['registered']!=true||r['binding'] is! String){
        await _call('disable');
        try{await api.request('native-push/remove',body:{'installationId':id},bearer:bearer);}on Object{/* generic notification only */}
        return {'state':'error'};
      }
      final bound=await _call('bind',{'binding':r['binding']});
      return {'state':bound['bound']==true?'active':'error'};
    }on Object{
      await _call('disable');return {'state':'error'};
    }
  }
  /// No cold auto-opt-in: only explicitly enabled, existing bindings refresh
  /// while a verified account is signed in. Background delivery needs no bearer.
  Future<void> refresh(String bearer)async{
    if(_busy||_ended)return;
    _busy=true;
    try{
      final current=await _call('status');
      if(current['bound']!=true||current['installationId'] is! String)return;
      final known=await api.request('native-push/check',body:{'installationId':current['installationId']},bearer:bearer);
      if(known['registered']!=true){await _call('disable');return;}
      if(current['permission']!=true){
        final id=current['installationId'];
        await _call('disable');
        if(id is String)await api.request('native-push/remove',body:{'installationId':id},bearer:bearer);
        return;
      }
      final available=await api.request('native-push/status',bearer:bearer);
      if(available['enabled']==true)await _register(bearer,await _call('refresh'));
    }on Object{/* do not persist auth or claim subscription refreshed */}
    finally{_busy=false;}
  }
  Future<Map<String,dynamic>> disable(String bearer,{bool endSession=false})async{
    if(endSession)_ended=true;
    // Clear on-device binding first; delayed old pushes cannot show even if the network is down.
    final local=await _call('disable'),id=local['installationId'];
    if(id is String){
      try{await api.request('native-push/remove',body:{'installationId':id},bearer:bearer).timeout(const Duration(seconds:5));}
      on Object{return {'state':'local_off'};}
    }
    return {'state':'inactive'};
  }
  Future<String?> pendingCategory()async{final v=await _call('pending');return v['category'] is String?v['category'] as String:null;}
  Future<void> openSettings()async{await _call('settings');}
}
