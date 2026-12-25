import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'app_contract.dart';
import 'contract_source.dart';

const ink = Color(0xff33203f);
const accent = Color(0xff833ca9);
const action = Color(0xff77329e);
const paper = Color(0xfff8f6fb);
const soft = Color(0xfff1eafa);
const lime = Color(0xffdcfa69);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final controller = ContractController();
  await controller.refresh(FixtureContractSource(() async =>
      jsonDecode(await rootBundle.loadString('assets/contract-fixture.json'))
          as Map<String, dynamic>));
  runApp(SampaNativeApp(contract: controller.state.value));
}

class SampaNativeApp extends StatelessWidget {
  const SampaNativeApp({super.key, required this.contract});
  final AppContract? contract;
  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'سمپا مشاوره',
      locale: const Locale('fa', 'IR'),
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      supportedLocales: const [Locale('fa', 'IR')],
      theme: ThemeData(
        useMaterial3: true, scaffoldBackgroundColor: paper,
        colorScheme: const ColorScheme.light(
          primary: action, secondary: accent, tertiary: lime,
          surface: Colors.white, onSurface: ink,
        ),
      ),
      home: Directionality(
        textDirection: TextDirection.rtl,
        child: NativePrototype(contract: contract),
      ),
    );
  }
}

class NativePrototype extends StatefulWidget {
  const NativePrototype({super.key, required this.contract});
  final AppContract? contract;
  @override
  State<NativePrototype> createState() => _NativePrototypeState();
}
class _NativePrototypeState extends State<NativePrototype> {
  int tab = 0;
  static const labels = ['حساب', 'برنامه هفته', 'اعلان‌ها'];
  static const icons = [Icons.person_outline, Icons.calendar_month_outlined, Icons.notifications_none];
  Widget heading(String text) => Text(text, style: const TextStyle(
    fontFamily: 'Hasti', fontSize: 24, fontWeight: FontWeight.w900, color: ink,
  ));
  Widget card(Widget child) => Card(
    elevation: 0, color: Colors.white, margin: const EdgeInsets.only(bottom: 12),
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: Color(0xffe6dfed))),
    child: Padding(padding: const EdgeInsets.all(16), child: child),
  );

  String sampleState(String state) => const {
    'registered':'حساب ثبت‌شده',
    'coach-roster':'نمای فهرست مشاور',
    'archived':'بایگانی',
    'service-unknown':'وضعیت خدمت نامعلوم',
    'service-active':'نمونه خدمت فعال',
    'service-limited':'نمونه خدمت محدود',
  }[state] ?? 'نامعلوم';

  Widget content() {
    if (widget.contract == null) {
      return card(const Text('نسخهٔ قرارداد نمونه خوانده نشد؛ اطلاعات فرضی نمایش داده نمی‌شود.'));
    }
    switch (tab) {
      case 0:
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          heading('حساب کاربری'),
          const SizedBox(height: 12),
          card(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('نمونه رابط ثبت‌نام و ورود'),
            const SizedBox(height: 8),
            const Text('در این نسخه هیچ اطلاعات شخصی یا رمز عبوری دریافت نمی‌شود. اتصال امن حساب و بازیابی، مرحلهٔ جداگانه است.'),
            const SizedBox(height: 12),
            const FilledButton(onPressed: null, child: Text('ورود پس از تکمیل اتصال امن')),
          ])),
          card(Text('وضعیت قرارداد نمونه: ${sampleState(widget.contract!.accountState)}. این دادهٔ مصنوعی است.')),
        ]);
      case 1:
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          heading('برنامهٔ هفته'),
          const SizedBox(height: 12),
          card(const Text('پیش‌نمایش آفلاین؛ این برنامه به حساب واقعی یا مشاور متصل نیست.')),
          for (final item in const [
            ('شنبه', 'مرور یادداشت‌ها', '۴۵ دقیقه'),
            ('یکشنبه', 'حل تمرین', '۳۰ دقیقه'),
            ('دوشنبه', 'بررسی اشتباه‌ها', '۲۰ دقیقه'),
          ]) card(Row(children: [
            const Icon(Icons.checklist_rounded, color: accent),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(item.$1, style: const TextStyle(fontWeight: FontWeight.w700)),
              Text(item.$2),
            ])),
            Text(item.$3),
          ])),
        ]);
      default:
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          heading('اعلان‌ها'),
          const SizedBox(height: 12),
          card(const Column(children: [
            Icon(Icons.notifications_none, size: 38, color: accent),
            SizedBox(height: 8),
            Text('اعلانی دریافت نشده است.'),
            Text('اعلان‌های واقعی پس از اتصال حساب و تأیید مجوز دستگاه فعال می‌شوند.', textAlign: TextAlign.center),
          ])),
        ]);
    }
  }

  @override
  Widget build(BuildContext context) {
    final body = ListView(padding: const EdgeInsets.all(18), children: [
      Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: soft, borderRadius: BorderRadius.circular(12)),
        child: const Text('پیش‌نمایش آفلاین توسعه • سرویس واقعی فعال نیست')),
      const SizedBox(height: 16),
      content(),
    ]);
    return LayoutBuilder(builder: (context, constraints) {
      final wide = constraints.maxWidth >= 740;
      return Scaffold(
        appBar: AppBar(
          title: Row(children: [
            Image.asset('assets/app-192.png', width: 38, height: 38),
            const SizedBox(width: 8),
            heading('سمپا مشاوره'),
          ]),
        ),
        body: wide
          ? Row(children: [
              NavigationRail(
                selectedIndex: tab, onDestinationSelected: (i)=>setState(()=>tab=i),
                labelType: NavigationRailLabelType.all,
                destinations: List.generate(labels.length, (i)=>NavigationRailDestination(icon: Icon(icons[i]),label: Text(labels[i]))),
              ),
              const VerticalDivider(width: 1),
              Expanded(child: body),
            ])
          : body,
        bottomNavigationBar: wide ? null : NavigationBar(
          selectedIndex: tab,
          onDestinationSelected: (i)=>setState(()=>tab=i),
          destinations: List.generate(labels.length, (i)=>NavigationDestination(icon: Icon(icons[i]),label: labels[i])),
        ),
      );
    });
  }
}
