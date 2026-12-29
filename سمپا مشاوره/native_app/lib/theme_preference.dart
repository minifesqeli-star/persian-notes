import 'dart:async';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

enum SampaTheme { light, dark, system;
  static SampaTheme? parse(Object? value) => switch(value){'light'=>light,'dark'=>dark,'system'=>system,_=>null};
  bool resolve(Brightness brightness)=>this==dark || this==system&&brightness==Brightness.dark;
}

/// One non-sensitive preference, independent of session/account and web storage.
class NativeThemeStore {
  static const key='sampa.theme';
  Future<void> _writes=Future.value();
  final Future<SharedPreferences> Function() preferences;
  NativeThemeStore({Future<SharedPreferences> Function()? preferences}):preferences=preferences??SharedPreferences.getInstance;
  Future<SampaTheme> read()async{
    try{return SampaTheme.parse((await preferences()).getString(key))??SampaTheme.dark;}
    on Object{return SampaTheme.dark;}
  }
  Future<void> save(SampaTheme value){
    // Serialize writes so rapid toggles cannot persist an older choice last.
    _writes=_writes.then((_)async{try{await (await preferences()).setString(key,value.name);}on Object{/* retain in-memory choice */}});
    return _writes;
  }
}

Color themeAction(bool dark)=>dark?const Color(0xffdcfa69):const Color(0xff77329e);
Color themeActionInk(bool dark)=>dark?const Color(0xff281137):Colors.white;
