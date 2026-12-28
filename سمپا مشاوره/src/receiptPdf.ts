import {PageSizes} from "pdf-lib";
import {Order,tiers,date,paymentReferences} from "./adminData";
import {pdfSurface,faPdf as fa} from "./pdfCanvas";

export function receiptDetails(o:Order){
  const duplicate=o.paymentState==="duplicate-review",review=o.upgradeState==="review"||duplicate;
  const paid=o.paid&&!review;
  return {status:duplicate?"پرداخت اضافه؛ بررسی استرداد":review?"پرداخت در انتظار بررسی":paid?(o.amount?"پرداخت‌شده":"هدیهٔ مجموعه"):"پرداخت تأیید نشده",
    amountLabel:paid?"مبلغ پرداختی":"مبلغ ثبت‌شده",paid,
    rows:[["شناسهٔ رسید",o._id],["طرح",(o.kind==="upgrade"?"ارتقا به ":"")+(tiers[o.tier]||"نامشخص")],
      ["تاریخ ثبت",date(o.at)],["اعتبار تا",o.until?date(o.until):"—"],["کد تخفیف",o.coupon||"—"],...paymentReferences(o)]};
}
export async function receiptPdf(o:Order){
  const [w,h]=PageSizes.A5,s=await pdfSurface(w,h),m=35,cw=w-2*m;
  const r=receiptDetails(o);
  s.pdf.setTitle("رسید خدمات مشاوره | سمپا");
  let page=0;
  function header(){
    s.start();page++;
    s.brand(m,m,.43);
    s.text("رسید خدمات مشاوره",w-m,m+8,20,s.ink,true);
    
    s.box(m,85,cw,1,s.line);
    s.box(m,101,cw,83,s.pale,8);
    s.box(w-m-150,111,138,24,r.paid?s.green:"#f7e9d8",8);
    s.text(r.status,w-m-19,116,10,s.ink,true);
    s.text(r.amountLabel,w-m-16,146,11,s.muted);
    const amt=Number.isFinite(o.amount)?new Intl.NumberFormat("fa-IR").format(o.amount)+" تومان":"نامشخص";
    s.text(amt,m+16,139,23,s.ink,true,"left");
    return 205;
  }
  async function footer(){s.box(m,h-95,cw,1,s.line);s.text("این رسید برای پیگیری خرید است؛ صورتحساب رسمی مالیاتی نیست.",w-m,h-80,10,s.muted);s.text("sampastudy.ir",m,h-51,10,s.accent,true,"left","ltr");if(page>1)s.text(fa(page),w-m,h-51,9,s.muted);await s.finish();}
  let y=header();
  for(const [label,value] of r.rows){
    const exact=/^(شناسهٔ رسید|شمارهٔ مرجع بانک|کد پیگیری زیبال|کد تخفیف)$/.test(label);
    const short=s.wrap(value||"—",cw*.58,13,true);
    if(short.length===1){
      if(y+43>h-108){await footer();y=header();}
      s.box(m,y+38,cw,.7,s.line);
      s.text(label,w-m-14,y+11,11,s.muted,true);
      s.text(short[0],m+14,y+9,13,s.ink,true,"left",exact?"ltr":"rtl");
      y+=39;continue;
    }
    let lines=s.wrap(value||"—",cw-30,13,true),first=true;
    while(lines.length){
      let fit=Math.floor((h-108-y-36)/18);
      if(fit<1||(first&&lines.length>fit&&lines.length<=22)){await footer();y=header();fit=Math.floor((h-108-y-36)/18);}
      const chunk=lines.slice(0,fit),rh=35+18*chunk.length;
      s.box(m,y+rh-5,cw,.7,s.line);
      s.text(label+(first?"":" · ادامه"),w-m-14,y+7,10,s.muted,true);
      chunk.forEach((v,j)=>s.text(v,w-m-14,y+24+j*18,13,s.ink,true,"right",exact?"ltr":"rtl"));
      y+=rh;lines=lines.slice(fit);first=false;
    }
  }
  await footer();return s.blob();
}
