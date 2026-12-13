#!/usr/bin/env node
/**
 * ابزار خط فرمان سفارش‌های اشتراک — برای حالت پرداخت دستی (PAYMENT_MODE=manual)
 *
 *   node scripts/billing-orders.mjs                 # فهرست سفارش‌های در انتظار
 *   node scripts/billing-orders.mjs --all           # همه سفارش‌ها (۲۰ مورد آخر)
 *   node scripts/billing-orders.mjs --confirm PN-XXXX-YYYY 123456
 *   node scripts/billing-orders.mjs --reject  PN-XXXX-YYYY "پرداخت نشد"
 *
 * چرا CLI و نه پنل: تا وقتی درگاه آنلاین پیکربندی نشده، تأیید پرداخت یک کار
 * عملیاتی مدیر است. این ابزار از همان سرویس idempotent فعال‌سازی استفاده
 * می‌کند که callback درگاه استفاده می‌کند، پس اجرای دوباره‌اش هرگز اشتراک را
 * دو بار فعال یا کوین را دو بار واریز نمی‌کند.
 *
 * اجرا روی همان سروری که اپ در آن است (از ریشه پروژه):
 *   cd /opt/persian-notes && node scripts/billing-orders.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const mongoose = (await import('mongoose')).default;
const dotenv = (await import('dotenv')).default;
dotenv.config({ path: path.join(root, '.env') });
dotenv.config({ path: path.join(root, 'server', '.env') });

const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/persian-notes';
const distDir = path.join(root, 'server', 'dist', 'services', 'billing');

await mongoose.connect(uri);

const { PaymentOrder } = await import(path.join(root, 'server', 'dist', 'models', 'PaymentOrder.js'));
const { activateOrder, markPaid, toOrderView } = await import(path.join(distDir, 'orders.js'));

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? i : -1;
};

async function printList(statuses) {
  const orders = await PaymentOrder.find({ status: { $in: statuses } })
    .sort({ createdAt: -1 })
    .limit(20)
    .populate('userId', 'name email')
    .lean();

  if (!orders.length) {
    console.log('سفارشی در این وضعیت وجود ندارد.');
    return;
  }

  for (const o of orders) {
    const user = o.userId ? `${o.userId.name} <${o.userId.email}>` : '—';
    console.log(
      [
        o.orderNumber,
        `| ${o.status}`,
        `| ${o.plan?.name}`,
        `| ${Number(o.payableAmount).toLocaleString('en-US')} تومان`,
        `| ${user}`,
        `| ${new Date(o.createdAt).toISOString().slice(0, 16).replace('T', ' ')}`,
      ].join(' ')
    );
  }
  console.log('\nبرای تأیید:  --confirm <شماره سفارش> [شماره پیگیری]');
}

const confirmIdx = flag('--confirm');
const rejectIdx = flag('--reject');

if (confirmIdx >= 0) {
  const orderNumber = args[confirmIdx + 1];
  const refId = args[confirmIdx + 2];
  const order = await PaymentOrder.findOne({ orderNumber });
  if (!order) {
    console.error('سفارش پیدا نشد:', orderNumber);
    process.exit(1);
  }
  if (order.status === 'activated') {
    console.log('این سفارش قبلاً فعال شده است:', orderNumber);
    process.exit(0);
  }
  await markPaid(String(order._id), {
    provider: 'manual',
    providerRefId: refId || `CLI-${Date.now()}`,
    note: 'پرداخت با ابزار خط فرمان تأیید شد.',
  });
  const activated = await activateOrder(String(order._id));
  console.log('فعال شد:', JSON.stringify(toOrderView(activated)));
} else if (rejectIdx >= 0) {
  const orderNumber = args[rejectIdx + 1];
  const reason = args[rejectIdx + 2] || 'توسط مدیر رد شد.';
  const res = await PaymentOrder.updateOne(
    { orderNumber, status: { $in: ['pending', 'paid'] } },
    {
      $set: { status: 'cancelled', failureReason: reason },
      $push: { history: { at: new Date(), status: 'cancelled', note: reason } },
    }
  );
  console.log(res.modifiedCount ? 'رد شد: ' + orderNumber : 'سفارش قابل رد کردن نبود: ' + orderNumber);
} else if (args.includes('--all')) {
  await printList(['pending', 'paid', 'processing', 'activated', 'failed', 'cancelled', 'expired']);
} else {
  console.log('سفارش‌های در انتظار پرداخت:\n');
  await printList(['pending', 'paid', 'processing']);
}

await mongoose.disconnect();
