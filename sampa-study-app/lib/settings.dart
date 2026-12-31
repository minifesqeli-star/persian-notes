import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'controller.dart';
import 'campaigns.dart';
import 'design.dart';
import 'models.dart';
import 'study_pages.dart';
import 'welcome.dart';

class SettingsPage extends StatelessWidget {
  final StudyController state;
  final AvatarCatalog catalog;
  final VoidCallback profile, account, milestones;
  final CampaignCatalog? campaigns;
  const SettingsPage({
    super.key,
    required this.state,
    required this.catalog,
    required this.profile,
    required this.account,
    required this.milestones,
    this.campaigns,
  });
  Future<void> setGoal(BuildContext context) async {
    final result = await askText(
      context,
      'هدف روزانه',
      'زمان مطالعه به دقیقه (۵ تا ۷۲۰)',
      initial: fa(state.goalMinutes),
      max: 3,
      keyboardType: TextInputType.number,
    );
    if (result == null || !context.mounted) return;
    final value = int.tryParse(enDigits(result));
    if (value == null || value < 5 || value > 720) {
      notice(context, 'از ۵ تا ۷۲۰ دقیقه وارد کنید.');
      return;
    }
    await state.setGoal(value, state.consecutiveGoalDays);
  }

  Future<void> setGoalDays(BuildContext context) async {
    final result = await showDialog<int>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ریتم هفتگی'),
        content: Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (int i = 1; i <= 7; i++)
              solarChoiceChip(
                label: Text('${fa(i)} روز'),
                selected: state.consecutiveGoalDays == i,
                onSelected: (_) => Navigator.pop(ctx, i),
              ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('انصراف'),
          ),
        ],
      ),
    );
    if (result != null) await state.setGoal(state.goalMinutes, result);
  }

  Widget row(
    BuildContext context,
    IconData icon,
    String title, {
    String? subtitle,
    VoidCallback? onTap,
  }) =>
      ListTile(
        minTileHeight: 54,
        contentPadding: const EdgeInsets.symmetric(horizontal: 1),
        leading: StudyIcon(icon, color: context.c.primary),
        title: Text(title, style: context.t.titleMedium),
        subtitle: subtitle == null
            ? null
            : Text(subtitle, style: context.t.bodySmall),
        trailing:
            onTap == null ? null : const StudyIcon(Icons.chevron_left_rounded),
        onTap: onTap,
      );
  @override
  Widget build(BuildContext context) => PaddedList(
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(18),
            onTap: profile,
            child: Sheet(
              color: context.c.surfaceContainerHighest,
              child: Row(
                children: [
                  SizedBox(
                    width: 72,
                    height: 90,
                    child: AvatarVisual(avatar: state.avatar, catalog: catalog),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        HText(state.alias),
                        Text('ویرایش کاراکتر', style: context.t.bodySmall),
                      ],
                    ),
                  ),
                  const StudyIcon(Icons.chevron_left_rounded),
                ],
              ),
            ),
          ),
          const SizedBox(height: 18),
          row(
            context,
            Icons.cloud_outlined,
            'حساب آنلاین',
            subtitle: state.cloudReady ? 'متصل' : 'اختیاری',
            onTap: account,
          ),
          const Divider(),
          row(
            context,
            Icons.workspace_premium_outlined,
            'دستاوردها',
            subtitle: '${fa(state.milestone)} ساعت',
            onTap: milestones,
          ),
          const Divider(),
          row(
            context,
            Icons.flag_outlined,
            'هدف روزانه',
            subtitle: durationOf(state.goalMinutes * 60),
            onTap: () => setGoal(context),
          ),
          const Divider(),
          row(
            context,
            Icons.calendar_view_week_rounded,
            'ریتم هفتگی',
            subtitle: '${fa(state.consecutiveGoalDays)} روز از ۷ روز',
            onTap: () => setGoalDays(context),
          ),
          const Divider(),
          const SizedBox(height: 16),
          Text('ظاهر', style: context.t.titleMedium),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final theme in [
                ('system', 'سیستم'),
                ('light', 'روشن'),
                ('dark', 'تیره'),
              ])
                solarChoiceChip(
                  label: Text(theme.$2),
                  selected: state.theme == theme.$1,
                  onSelected: (_) => state.setTheme(theme.$1),
                ),
            ],
          ),
          const SizedBox(height: 10),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('کاهش حرکت'),
            subtitle: const Text('تغییر ژست بدون انیمیشن'),
            value: state.reduceMotion,
            onChanged: state.setReduceMotion,
          ),
          const Divider(),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('نمای آرام'),
            subtitle: const Text('پنهان کردن صحنه در جلسه'),
            value: state.quietMode,
            onChanged: state.setQuietMode,
          ),
          const Divider(),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('حضور گروهی با صفحه خاموش'),
            subtitle:
                const Text('اختیاری؛ اعلان دستگاه برای حفظ حضور جلسه گروهی'),
            value: state.backgroundPresence,
            onChanged: (value) async {
              final ok = await state.setBackgroundPresence(value);
              if (!ok && context.mounted)
                notice(context, 'مجوز اعلان یا سرویس دستگاه در دسترس نبود.');
            },
          ),
          const Divider(),
          row(
            context,
            Icons.shield_outlined,
            'حریم خصوصی',
            onTap: () => showDialog<void>(
              context: context,
              builder: (ctx) => AlertDialog(
                title: const Text('حریم خصوصی'),
                content: const SingleChildScrollView(
                  child: Text(
                    'مطالعه شخصی و کاراکتر روی دستگاه ذخیره می‌شوند. حساب آنلاین اختیاری است؛ فقط نام مستعار، کاراکتر، جلسات جدید و وضعیت حضور هنگام جلسه گروهی به نشانی سرویس انتخاب‌شده ارسال می‌شوند. دوربین، میکروفون و مخاطبان استفاده نمی‌شوند. بنرها عمومی‌اند و بر اساس اطلاعات حساب، مطالعه یا رفتار شما انتخاب نمی‌شوند. حضور آفلاین به معنی مطالعه نکردن نیست.',
                  ),
                ),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.pop(ctx),
                    child: const Text('بستن'),
                  ),
                ],
              ),
            ),
          ),
          const Divider(),
          row(
            context,
            Icons.file_download_outlined,
            'خروجی سوابق',
            subtitle: 'کپی CSV',
            onTap: () => copyRecords(context, state.records),
          ),
          const Divider(),
          row(context, Icons.play_arrow_rounded, 'معرفی برنامه',
              onTap: () => Navigator.push<void>(context,
                  MaterialPageRoute(builder: (_) => StudyWelcome(
                      state: state, catalog: catalog, replay: true)))),
          const Divider(),
          if (campaigns != null) ...[
            row(context, Icons.menu_book_outlined, 'خانواده سمپا',
                onTap: () => Navigator.push<void>(
                    context,
                    MaterialPageRoute(
                        builder: (_) => SampaFamilyPage(catalog: campaigns!)))),
            const Divider(),
          ],
          if (state.lastSyncError != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(
                state.lastSyncError!,
                style: context.t.bodySmall?.copyWith(color: context.c.error),
              ),
            ),
          if (state.conflictedCount > 0)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                '${fa(state.conflictedCount)} جلسه دچار تداخل همگام‌سازی شد؛ نسخه محلی محفوظ است.',
                style: context.t.bodySmall,
              ),
            ),
          const SizedBox(height: 18),
          TextButton(
            onPressed: () async {
              final license = await rootBundle.loadString(
                'assets/solar/LICENSE.txt',
              );
              if (context.mounted)
                showDialog<void>(
                  context: context,
                  builder: (ctx) => AlertDialog(
                    title: const Text('مجوزها'),
                    scrollable: true,
                    content: Text(license, textDirection: TextDirection.ltr),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        child: const Text('بستن'),
                      ),
                    ],
                  ),
                );
            },
            child: const Text('مجوزها'),
          ),
          Text(
            'SamPa Study · 0.1.4${const bool.fromEnvironment('STUDY_QA_PREVIEW') ? ' · آزمایشی' : ''}${_shortCommit().isEmpty ? '' : ' · ${_shortCommit()}'}',
            textAlign: TextAlign.center,
            textDirection: TextDirection.ltr,
          ),
        ],
      );
}

String _shortCommit() {
  const commit = String.fromEnvironment('STUDY_BUILD_COMMIT');
  return RegExp(r'^[a-fA-F0-9]{7,64}$').hasMatch(commit)
      ? commit.substring(0, 7)
      : '';
}
