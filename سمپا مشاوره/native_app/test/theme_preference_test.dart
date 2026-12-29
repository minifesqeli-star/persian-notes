import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sampa_consulting_native/theme_preference.dart';
import 'package:sampa_consulting_native/main.dart';
import 'package:sampa_consulting_native/live_api.dart';

class ThemeOfflineApi implements LiveApi {
  @override Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async=>{};
}
void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  test('only validated preference persists, rapid writes preserve last selection',()async{
    SharedPreferences.setMockInitialValues({NativeThemeStore.key:'invalid'});
    final store=NativeThemeStore();expect(await store.read(),SampaTheme.dark);
    await Future.wait([store.save(SampaTheme.light),store.save(SampaTheme.dark),store.save(SampaTheme.system)]);
    final fresh=NativeThemeStore();expect(await fresh.read(),SampaTheme.system);
    final prefs=await SharedPreferences.getInstance();expect(prefs.getKeys(),{NativeThemeStore.key});
  });
  testWidgets('light survives restart, entry navigation and toggles', (tester)async{
    SharedPreferences.setMockInitialValues({NativeThemeStore.key:'light'});
    final store=NativeThemeStore();final initial=await store.read();
    final api=ThemeOfflineApi();
    Future<void> start(SampaTheme theme)async{await tester.pumpWidget(SampaNativeApp(api:api,themeStore:store,initialTheme:theme));await tester.pump();}
    await start(initial);expect(find.byTooltip('تم تاریک'),findsOneWidget);
    expect(tester.widget<MaterialApp>(find.byType(MaterialApp)).theme!.colorScheme.primary,const Color(0xff77329e));
    await tester.tap(find.byTooltip('تم تاریک'));await tester.pump();expect(find.byTooltip('تم روشن'),findsOneWidget);
    await tester.tap(find.byTooltip('تم روشن'));await tester.pump();
    // Dispose all widget state, then read the same OS preference in a new store.
    await tester.pumpWidget(const SizedBox.shrink());await tester.pump();
    final restored=await NativeThemeStore().read();expect(restored,SampaTheme.light);
    await start(restored);expect(find.byTooltip('تم تاریک'),findsOneWidget);
    await tester.pumpWidget(const SizedBox.shrink());
  });
  testWidgets('system mode follows platform and remains system in storage',(tester)async{
    SharedPreferences.setMockInitialValues({NativeThemeStore.key:'system'});
    final store=NativeThemeStore();final initial=await store.read();
    tester.binding.platformDispatcher.platformBrightnessTestValue=Brightness.light;
    await tester.pumpWidget(SampaNativeApp(api:ThemeOfflineApi(),themeStore:store,initialTheme:initial));await tester.pump();
    expect(find.byTooltip('تم تاریک'),findsOneWidget);
    tester.binding.platformDispatcher.platformBrightnessTestValue=Brightness.dark;await tester.pump();
    expect(find.byTooltip('تم روشن'),findsOneWidget);expect(await store.read(),SampaTheme.system);
    tester.binding.platformDispatcher.clearPlatformBrightnessTestValue();await tester.pumpWidget(const SizedBox.shrink());
  });
  test('browser install preserves proper mode, never puts theme in auth storage',(){
    const token='synthetic.session.candidate12345';
    expect(sessionInstallScript(token,false,preference:'system',systemDark:false),contains('localStorage.setItem("consult.theme", "system")'));
    expect(sessionInstallScript(token,true,preference:'dark',systemDark:false),contains('sessionStorage.setItem("sampa.native.system-dark", "false")'));
    expect(panelSystemThemeScript(false),contains('sampa-native-system-theme'));
    expect(panelThemeInstallScript('light'),contains("localStorage.setItem('consult.theme', \"light\")"));
    expect(panelThemeInstallScript('system'),contains('prefers-color-scheme'));
    expect(panelThemeInstallScript('dark'),isNot(contains('sessionStorage.setItem')));
    expect(()=>panelThemeInstallScript('invalid'),throwsArgumentError);
  });
}
