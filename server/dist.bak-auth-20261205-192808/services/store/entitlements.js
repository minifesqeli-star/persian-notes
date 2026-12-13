import { StoreEntitlement } from '../../models/StoreEntitlement.js';
import { StoreProduct } from '../../models/StoreProduct.js';
/** grant the bought products (and the children of a bundle) — idempotent */
export async function grantProducts(userId, orderId, products) {
    const rows = [];
    for (const product of products) {
        rows.push({
            userId,
            productId: product._id,
            slug: product.slug,
            source: product.priceToman === 0 ? 'free' : 'purchase',
            orderId,
        });
        for (const childId of product.bundleProductIds ?? []) {
            rows.push({
                userId,
                productId: childId,
                slug: '',
                source: 'bundle',
                orderId,
            });
        }
    }
    if (!rows.length)
        return;
    /* unordered bulk write: the (userId, productId) unique index turns a
       duplicate into a no-op, so a retried checkout never double-grants */
    await StoreEntitlement.bulkWrite(rows.map((row) => ({
        updateOne: {
            filter: { userId: row.userId, productId: row.productId },
            update: { $setOnInsert: row },
            upsert: true,
        },
    })), { ordered: false }).catch((err) => {
        /* 11000 = duplicate keys from concurrent retries — already granted */
        if (err?.code !== 11000)
            throw err;
    });
}
export async function ownedProductIds(userId) {
    const owned = await StoreEntitlement.find({ userId }).select('productId').lean();
    return owned.map((row) => String(row.productId));
}
export function toOrderView(order) {
    return {
        id: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        items: order.items.map((item) => ({
            productId: String(item.productId),
            slug: item.slug,
            titleFa: item.titleFa,
            priceToman: item.priceToman,
        })),
        subtotal: order.subtotal,
        discount: order.discount,
        total: order.total,
        couponCode: order.couponCode,
        createdAt: order.createdAt,
    };
}
/** product rows for an order — titles/prices live with the order, bundles
 *  need the catalog row so their children are granted too */
export async function productsOfOrder(order) {
    return StoreProduct.find({ _id: { $in: order.items.map((item) => item.productId) } })
        .select('slug bundleProductIds priceToman')
        .lean();
}
