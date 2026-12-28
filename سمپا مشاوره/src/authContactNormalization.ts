export function normalizeContactDigits(value:string) {
  return value.replace(/[۰-۹٠-٩]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".includes(c)
    ?"۰۱۲۳۴۵۶۷۸۹".indexOf(c):"٠١٢٣٤٥٦٧٨٩".indexOf(c)));
}
export function normalizeContactPhone(value:string) {
  const ascii=normalizeContactDigits(value.trim());
  // Reject mixed letters instead of silently turning them into a different contact.
  if (!/^[+\d\s()-]*$/.test(ascii)) return "";
  let digits=ascii.replace(/\D/g,"");
  if (digits.startsWith("0098")) digits=digits.slice(4);
  else if (digits.startsWith("98")) digits=digits.slice(2);
  if(digits.length===10&&digits.startsWith("9"))digits="0"+digits;
  return digits;
}

/** Prefer SMS only when the server has confirmed the capability and the user
 * has not already chosen a method or entered a contact. */
export function preferredSignupMethod(input:{
  phoneAvailable:boolean; current:"email"|"phone"; interacted:boolean; email:string; phone:string;
}) {
  return input.phoneAvailable && !input.interacted && !input.email.trim() && !input.phone.trim()
    ? "phone" : input.current;
}
