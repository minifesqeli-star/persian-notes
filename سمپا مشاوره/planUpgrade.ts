import type {PlanKey} from "./planIdentity";
export const upgradeTermsVersion="upgrade-v1";
export const upgradeTerms="ارتقای فوری با پرداخت یکجای اختلاف تعرفهٔ عادی روزِ طرح فعلی و طرح مقصد انجام می‌شود؛ تخفیف خرید قبلی یا تعداد روزهای باقی‌مانده، این اختلاف را تغییر نمی‌دهد. پس از تأیید مستقل پرداخت و در صورت اعتبار دوره، سطح خدمت ارتقا می‌یابد؛ پایان اشتراک و مشاور فعلی تغییر نمی‌کند. تمدید خودکار و پرداخت دورهٔ جدید انجام نمی‌شود. پرداخت مبهم یا تأییدشده پس از پایان دوره برای بررسی و استرداد مقتضی به پشتیبانی ارجاع می‌شود. حقوق قانونی خریدار محفوظ است.";
export type UpgradeOption={tier:PlanKey;amount:number};
export type UpgradeQuote={vat?:number;id:string;cycleId:string;from:PlanKey;tier:PlanKey;amount:number;sourcePrice:number;targetPrice:number;endsAt:number;expiresAt:number;termsVersion:string;termsDigest:string;terms:string};
export type UpgradePending={id:string;from:PlanKey;tier:PlanKey;amount:number;endsAt:number;state:string;paid:boolean;url?:string;linkExpiresAt?:number;canCheck:boolean};
export type UpgradeProjection={options:UpgradeOption[];pending?:UpgradePending;from?:PlanKey;cycleId?:string;endsAt?:number;unavailable?:boolean};
