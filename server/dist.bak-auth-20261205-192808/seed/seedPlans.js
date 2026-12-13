import { Plan } from '../models/Plan.js';
/* ════════════════════════════════════════════════════════════════════════
   Seed default subscription plans
   ════════════════════════════════════════════════════════════════════════ */
export async function seedPlans() {
    const count = await Plan.countDocuments();
    if (count > 0)
        return; // already seeded
    const plans = [
        {
            name: 'رایگان',
            slug: 'free',
            description: 'دسترسی پایه به امکانات سایت',
            priceTomans: 0,
            interval: 'monthly',
            target: 'both',
            maxMembers: 1,
            initialCoins: 10,
            monthlyApiTokens: 1000,
            features: ['ایجاد یادداشت', 'جستجوی پایه', '۳ درخواست AI در روز'],
            active: true,
            sortOrder: 0,
            accentColor: '#6b7280',
            icon: 'star',
        },
        {
            name: 'برنزی',
            slug: 'bronze',
            description: 'مناسب برای دانش‌آموزان و استفاده شخصی',
            priceTomans: 49000,
            interval: 'monthly',
            target: 'individual',
            maxMembers: 1,
            initialCoins: 100,
            monthlyApiTokens: 50000,
            features: ['ایجاد یادداشت نامحدود', 'AI نامحدود', 'خروجی PDF', 'قالب‌های ویژه', 'جستجوی پیشرفته'],
            active: true,
            sortOrder: 1,
            accentColor: '#cd7f32',
            icon: 'medal',
        },
        {
            name: 'نقره‌ای',
            slug: 'silver',
            description: 'مناسب برای معلمان و کلاس‌های کوچک',
            priceTomans: 149000,
            interval: 'monthly',
            target: 'classroom',
            maxMembers: 30,
            initialCoins: 500,
            monthlyApiTokens: 200000,
            features: ['تمام امکانات برنزی', 'گروه کلاسی تا ۳۰ نفر', 'پیشنهاد و مرور جزوه', 'آمار مصرف کلاس', 'پشتیبانی اولویت‌دار'],
            active: true,
            sortOrder: 2,
            accentColor: '#c0c0c0',
            icon: 'shield',
        },
        {
            name: 'طلایی',
            slug: 'gold',
            description: 'مناسب مدارس و مؤسسات آموزشی',
            priceTomans: 399000,
            interval: 'monthly',
            target: 'classroom',
            maxMembers: 100,
            initialCoins: 2000,
            monthlyApiTokens: 1000000,
            features: ['تمام امکانات نقره‌ای', 'گروه کلاسی تا ۱۰۰ نفر', 'API اختصاصی', 'تنظیمات پیشرفته AI', 'مشاوره و پشتیبانی VIP'],
            active: true,
            sortOrder: 3,
            accentColor: '#ffd700',
            icon: 'crown',
        },
        {
            name: 'الماسی (سالانه)',
            slug: 'diamond-yearly',
            description: 'بهترین ارزش — یک سال دسترسی کامل',
            priceTomans: 2990000,
            interval: 'yearly',
            target: 'both',
            maxMembers: 200,
            initialCoins: 10000,
            monthlyApiTokens: 5000000,
            features: ['تمام امکانات طلایی', 'تا ۲۰۰ عضو گروه', 'بدون محدودیت AI', '۱۰ هزار کوین هدیه', 'لوگو اختصاصی گروه'],
            active: true,
            sortOrder: 4,
            accentColor: '#b9f2ff',
            icon: 'diamond',
        },
    ];
    await Plan.insertMany(plans);
    console.log(`[seed] ${plans.length} subscription plans created.`);
}
