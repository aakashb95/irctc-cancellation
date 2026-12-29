import { Browser, Page, expect } from '@playwright/test';

// Made-up tickets in the layout of an IRCTC e-ticket (ERS), printed to PDF by the
// test browser. No real passenger data is stored in the repository.
export interface TicketOptions {
  train?: string; // "12952/MMCT TEJAS RAJ"
  travelClass?: string; // as printed, e.g. "AC 2 TIER (2A)"
  quota?: string; // "GENERAL (GN)", "TATKAL (TQ)"
  departure?: string; // "16:55 10-Jan-2027", or "N.A."
  startDate?: string; // "10-Jan-2027"
  fare?: string; // "7,690.00"
  passengers?: [booking: string, current: string][];
}

const ticketHtml = ({
  train = '12952/MMCT TEJAS RAJ',
  travelClass = 'AC 2 TIER (2A)',
  quota = 'GENERAL (GN)',
  departure = '16:55 10-Jan-2027',
  startDate = '10-Jan-2027',
  fare = '7,690.00',
  passengers = [['CNF/A5/41/LOWER', 'CNF/A5/41/LOWER'], ['CNF/A5/44/UPPER', 'CNF/A5/44/UPPER']],
}: TicketOptions) => `<html><style>td{display:block}</style><body style="font-family:sans-serif;font-size:12px">
<table><tr><td>Electronic Reservation Slip (ERS)</td><td>-Normal User</td></tr></table>
<table><tr><td>Booked from</td><td>Boarding At</td><td>To</td></tr>
<tr><td>NEW DELHI (NDLS)</td><td>NEW DELHI (NDLS)</td><td>MUMBAI CENTRAL (MMCT)</td></tr></table>
<table><tr><td>Start Date* ${startDate}</td><td>Departure* ${departure}</td><td>Arrival* N.A.</td></tr></table>
<table><tr><td>PNR</td><td>Train No./Name</td><td>Class</td></tr>
<tr><td>2802138091</td><td>${train}</td><td>${travelClass}</td></tr>
<tr><td>Quota</td><td>Distance</td><td>Booking Date</td></tr>
<tr><td>${quota}</td><td>1384 KM</td><td>20-Dec-2026 10:15:26 HRS</td></tr></table>
<p>Passenger Details</p>
<table><tr><td>#</td><td>Name</td><td>Age</td><td>Gender</td><td>Booking Status</td><td>Current Status</td></tr>
${passengers.map(([booking, current], i) => `<tr><td>${i + 1}.</td><td>PASSENGER ${i + 1}</td><td>30</td><td>M</td><td>${booking}</td><td>${current}</td></tr>`).join('\n')}
</table>
<p>Acronyms: RLWL: REMOTE LOCATION WAITLIST</p><p>Transaction ID: 100005082007627</p>
<p>Payment Details</p>
<table><tr><td>Ticket Fare</td><td>${fare}</td></tr><tr><td>IRCTC Convenience Fee (Incl. of GST)</td><td>35.40</td></tr>
<tr><td>Total Fare (all inclusive)</td><td>9,999.00</td></tr></table></body></html>`;

const printPdf = async (browser: Browser, html: string) => {
  const page = await browser.newPage();
  await page.setContent(html);
  const pdf = await page.pdf();
  await page.close();
  return pdf;
};

/** Fixes the clock to a time in India, e.g. "2027-01-01T10:00". */
export const freezeTime = (page: Page, istTime: string) =>
  page.clock.setFixedTime(new Date(`${istTime}:00+05:30`));

export const ticketPdf = async (browser: Browser, options: TicketOptions = {}) => ({
  name: 'ticket.pdf', mimeType: 'application/pdf', buffer: await printPdf(browser, ticketHtml(options)),
});

export const uploadTicket = async (page: Page, browser: Browser, options: TicketOptions = {}) => {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles(await ticketPdf(browser, options));
};

export const uploadFile = async (page: Page, name: string, mimeType: string, buffer: Buffer) => {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer });
};

export const uploadHtmlAsPdf = async (page: Page, browser: Browser, html: string) =>
  uploadFile(page, 'ticket.pdf', 'application/pdf', await printPdf(browser, html));

// A ConfirmTkt PNR response; each test overrides what it needs.
const CONFIRMTKT_BASE = {
  Error: null, ErrorCode: 0, Pnr: '4348477987', TrainNo: '12952', TrainName: 'MMCT TEJAS RAJ',
  Doj: '10-01-2027', DepartureTime: '16:55', BoardingPoint: 'NDLS', BoardingStationName: 'NEW DELHI',
  ReservationUpto: 'MMCT', ReservationUptoName: 'Mumbai Central', Class: '2A', Quota: 'GN',
  TrainCancelledFlag: false, BookingFare: '7690', TicketFare: '7690',
  PassengerStatus: [
    { Number: 1, BookingStatus: 'CNF  A5  41', CurrentStatus: 'CNF  A5  41' },
    { Number: 2, BookingStatus: 'CNF  A5  44', CurrentStatus: 'CNF  A5  44' },
  ],
};

export const lookUpPnr = async (page: Page, response: Record<string, unknown> | 'network-error') => {
  await page.route('https://api.confirmtkt.com/**', (route) =>
    response === 'network-error'
      ? route.abort()
      : route.fulfill({ json: { ...CONFIRMTKT_BASE, ...response }, headers: { 'access-control-allow-origin': '*' } }));
  await page.goto('/');
  await page.getByPlaceholder('Enter your 10-digit PNR').fill('4348477987');
  await page.getByRole('button', { name: 'Check' }).click();
};

/** The big "Cancel now and get back" amount. */
export const expectRefundNow = (page: Page, amount: string) =>
  expect(page.getByText('Cancel now and get back').locator('xpath=following-sibling::p[1]')).toHaveText(amount);

/** Opens "See all charges" and checks each stage's refund, in order. */
export const expectStages = async (page: Page, amounts: string[]) => {
  await page.getByText('See all charges').click();
  await expect(page.locator('details li span:last-child')).toHaveText(amounts);
};

/** Opens "See all charges" and checks the "If you cancel now" rows, as [label, amount]. */
export const expectBreakdown = async (page: Page, rows: [string, string][]) => {
  const details = page.locator('details');
  if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) await page.getByText('See all charges').click();
  await expect(details.locator('dl > div')).toHaveText(rows.map(([label, amount]) => `${label}${amount}`));
};

/** Opens "See all charges" and checks the label of each stage under "If you wait". */
export const expectStageLabels = async (page: Page, labels: string[]) => {
  const details = page.locator('details');
  if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) await page.getByText('See all charges').click();
  await expect(details.locator('li span:first-child')).toHaveText(labels);
};
