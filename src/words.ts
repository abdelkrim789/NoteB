import raw from './words.txt?raw'

/** English wording for the short codes the shop stores. Everything else uses its English text as the key. */
export const EN: Record<string, string> = {
  'charm star': 'Star', 'charm heart': 'Heart', 'charm moon': 'Moon', 'charm flower': 'Flower', 'charm key': 'Key', 'charm planet': 'Planet', 'charm clover': 'Clover', 'charm butterfly': 'Butterfly',
  'metal gold': 'Gold', 'metal silver': 'Silver', 'metal rose': 'Rose gold', 'metal black': 'Black',
  'stage queued': 'Waiting', 'stage printing': 'Printing', 'stage binding': 'Binding', 'stage checking': 'Checking', 'stage done': 'Finished',
  'status new': 'New', 'status confirmed': 'Confirmed', 'status production': 'Being made', 'status packed': 'Packed', 'status shipped': 'Shipped', 'status delivered': 'Delivered', 'status failed': 'Came back', 'status cancelled': 'Cancelled',
  'pay unpaid': 'Not paid yet', 'pay paid': 'Paid', 'pay part-refunded': 'Partly refunded', 'pay refunded': 'Refunded',
  'return requested': 'Requested', 'return approved': 'Approved', 'return rejected': 'Refused', 'return received': 'Received', 'return closed': 'Closed',
  'want refund': 'Wants the money back', 'want exchange': 'Wants a new one', 'want credit': 'Wants store credit',
  'condition resell': 'Can be sold again', 'condition damaged': 'Damaged', 'condition missing': 'Missing',
  'type ready': 'Ready-made', 'type custom': 'Made to order', 'type gift': 'Gift box',
  'side front': 'Front', 'side back': 'Back', 'side spine': 'Spine', 'side inside': 'Inside',
  'finish print': 'Printed', 'finish gold': 'Gold foil', 'finish silver': 'Silver foil', 'finish rose': 'Rose gold foil', 'finish holo': 'Rainbow foil',
  'paper white': 'White', 'paper ivory': 'Ivory', 'paper kraft': 'Kraft', 'paper black': 'Black',
}
/** words.txt holds one line per text: English (or short code) | French | Arabic. Edit it to change any wording. */
export const FR: Record<string, string> = {}, AR: Record<string, string> = {}
for (const line of raw.split('\n')) { const [k, fr, ar] = line.split(' | ').map((x) => x.trim()); if (k && fr) { FR[k] = fr; if (ar) AR[k] = ar } }
