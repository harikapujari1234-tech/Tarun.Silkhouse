// All amounts in paise. Charge one COD fee per order, outside the percentage.
export function paymentPlan(total:number,codFee:number,cod:boolean,merchandise:number){
  const advance=cod ? Math.round(Math.max(0,merchandise)/5) : 0;
  const dueNow=cod ? advance+codFee : total;
  return {advance,dueNow,dueLater:total-dueNow};
}
