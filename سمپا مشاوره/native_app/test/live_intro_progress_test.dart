import 'dart:ui' as ui;
import 'package:flutter/rendering.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sampa_consulting_native/live_api.dart';
import 'package:sampa_consulting_native/main.dart';

class IntroOfflineApi implements LiveApi {
  @override
  Future<Map<String,dynamic>> request(String endpoint,{Map<String,dynamic>? body,String? bearer}) async => {};
}

double value(WidgetTester tester,int i) => tester.widget<LinearProgressIndicator>(find.byKey(ValueKey('intro-progress-$i'))).value!;

void main() {
  // Compare rendered artwork bytes (not timeline or slide-switching pixels).
  for (final dark in [false,true]) {
    testWidgets('all three original scenes actually animate, dark=$dark',(tester) async {
      await tester.binding.setSurfaceSize(const Size(390,844));
      addTearDown(()=>tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(SampaNativeApp(api:IntroOfflineApi()));
      await tester.pump();
      if (!dark) {
        final lightToggle=find.byTooltip('تم روشن');
        if (lightToggle.evaluate().isNotEmpty) {
          await tester.tap(lightToggle);await tester.pump();
        }
      }
      Future<Uint8List> frame(int slide) async {
        final boundary=tester.renderObject<RenderRepaintBoundary>(find.byKey(ValueKey('intro-motion-frame-$slide')));
        return (await tester.runAsync(() async {
          final image=await boundary.toImage(pixelRatio:1);
          try {
            final data=await image.toByteData(format:ui.ImageByteFormat.rawRgba);
            return data!.buffer.asUint8List();
          } finally {image.dispose();}
        }))!;
      }
      for (var slide=0;slide<3;slide++) {
        await tester.tap(find.byKey(ValueKey('intro-progress-$slide')));
        await tester.pump();await tester.pump(const Duration(milliseconds:500));
        final a=await frame(slide);
        await tester.pump(const Duration(milliseconds:950));
        final b=await frame(slide);
        expect(a.length,b.length);
        var differences=0;
        for(var i=0;i<a.length;i+=4) {if(a[i]!=b[i]||a[i+1]!=b[i+1]||a[i+2]!=b[i+2]) differences++;}
        expect(differences,greaterThan(100),reason:'motion must visibly change artwork within slide $slide');
        expect(tester.takeException(),isNull);
      }
      await tester.pumpWidget(const SizedBox.shrink());
    });
  }

  for(final size in const [Size(320,720),Size(390,844)]) {
    testWidgets('intro timeline fills and loops at ${size.width}',(tester) async {
      await tester.binding.setSurfaceSize(size);
      addTearDown(()=>tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(SampaNativeApp(api:IntroOfflineApi()));
      await tester.pump();
      expect(find.text('هر روز، یه قدم جلوتر.'),findsOneWidget);
      expect(value(tester,0),0);
      await tester.pump(const Duration(milliseconds:1900));
      expect(value(tester,0),closeTo(.5,.02));
      expect(value(tester,1),0);
      // Theme changes leave the active slide/time intact.
      await tester.tap(find.byTooltip('تم روشن'));
      await tester.pump();
      expect(value(tester,0),closeTo(.5,.02));
      await tester.pump(const Duration(milliseconds:1950));
      await tester.pump();
      expect(find.text('برنامه‌ای برای تو.'),findsOneWidget);
      expect(value(tester,0),1);
      expect(value(tester,1),0);
      // Each visible track is a target, not a decorative dot.
      await tester.tap(find.byKey(const ValueKey('intro-progress-2')));
      await tester.pump();
      expect(find.text('از اشتباهت یاد بگیر.'),findsOneWidget);
      expect(value(tester,1),1);
      await tester.pump(const Duration(milliseconds:3850));
      await tester.pump();
      expect(find.text('هر روز، یه قدم جلوتر.'),findsOneWidget);
      expect(value(tester,1),0);
      expect(value(tester,2),0);
      expect(tester.takeException(),isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    });
  }
  testWidgets('intro cycles indefinitely without manual stop and honors reduced motion',(tester) async {
    await tester.pumpWidget(SampaNativeApp(api:IntroOfflineApi()));
    await tester.pump();
    expect(find.byTooltip('توقف نمایش اسلایدها'),findsNothing);
    expect(find.byTooltip('پخش اسلایدها'),findsNothing);
    for(var cycle=0;cycle<2;cycle++){
      for(final title in ['برنامه‌ای برای تو.','از اشتباهت یاد بگیر.','هر روز، یه قدم جلوتر.']){
        await tester.pump(const Duration(milliseconds:3850));
        await tester.pump();
        expect(find.text(title),findsOneWidget);
      }
    }
    await tester.pump(const Duration(milliseconds:950));
    expect(value(tester,0),closeTo(.25,.02));
    tester.binding.platformDispatcher.accessibilityFeaturesTestValue=const FakeAccessibilityFeatures(disableAnimations:true);
    await tester.pump();
    await tester.pump(const Duration(seconds:8));
    expect(find.text('هر روز، یه قدم جلوتر.'),findsOneWidget);
    expect(value(tester,0),1);
    expect(find.byTooltip('توقف نمایش اسلایدها'),findsNothing);
    await tester.tap(find.byKey(const ValueKey('intro-progress-1')));
    await tester.pump();
    expect(find.text('برنامه‌ای برای تو.'),findsOneWidget);
    expect(value(tester,1),1);
    tester.binding.platformDispatcher.clearAccessibilityFeaturesTestValue();
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
