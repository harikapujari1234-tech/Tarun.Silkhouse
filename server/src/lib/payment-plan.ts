// All amounts in paise. COD: only the advance is paid online. The COD fee (already in `total`) is collected on delivery.
export function paymentPlan(total: number, cod: boolean, merchandise: number, percent = 20) {
  const advance = cod ? Math.round((Math.max(0, merchandise) * percent) / 100) : 0;
  const dueNow = cod ? advance : total;
  return { advance, dueNow, dueLater: total - dueNow };
}
