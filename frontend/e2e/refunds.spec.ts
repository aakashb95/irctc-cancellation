import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { expectBreakdown, expectRefundNow, expectStageLabels, expectStages, freezeTime, lookUpPnr, ticketPdf, uploadFile, uploadHtmlAsPdf, uploadTicket } from './fixtures';

// Expected amounts are worked out by hand from the Indian Railways refund rules:
// confirmed tickets pay a flat charge per person (1A/EC ₹240, 2A ₹200, 3A/CC/3E ₹180,
// SL ₹120, 2S ₹60) up to 48 h before, then 25% and 50% of the fare (never below the
// flat charge), and nothing once the first reservation chart is made: 8 h before
// departure, or 9 PM the night before for trains leaving 5 AM to 2 PM. The rules
// say 4 h, but e-tickets can't be cancelled after the chart. AC classes add 5% GST.
// Unless a test says otherwise, the default ticket is AC 2 Tier, 2 people,
// fare ₹7,690, leaving Sun 10 Jan 2027 at 4:55 PM, checked on Fri 1 Jan at 10 AM.

test.beforeEach(async ({ page }) => {
  await freezeTime(page, '2027-01-01T10:00');
});

test.describe('confirmed ticket', () => {
  test('more than 2 days before: flat charge plus GST', async ({ page, browser }) => {
    await uploadTicket(page, browser);
    await expect(page.getByText('Sun 10 Jan, 4:55 PM · AC 2 Tier · 2 people')).toBeVisible();
    // 2 × ₹200 = ₹400, + 5% GST = ₹420; 7,690 − 420 = 7,270
    await expectRefundNow(page, '₹7,270');
    // Next: 25% of 7,690 = 1,922.50, + GST = 2,018.625; 7,690 − 2,018.625 = 5,671.375
    await expect(page.getByText('Drops to ₹5,671.38 after Fri 8 Jan, 4:55 PM')).toBeVisible();
    // 50%: 3,845 + GST = 4,037.25; 7,690 − 4,037.25 = 3,652.75. After the chart: nothing.
    await expectStages(page, ['₹7,270', '₹5,671.38', '₹3,652.75', '₹0']);
    await expectBreakdown(page, [
      ['Ticket fare', '₹7,690'],
      ['Cancellation charge₹200 × 2 people', '− ₹400'],
      ['GST, 5% of the charge', '− ₹20'],
      ['You get back', '₹7,270'],
    ]);
  });

  test('the breakdown shows 25% of the fare once it passes the minimum', async ({ page, browser }) => {
    await freezeTime(page, '2027-01-09T10:00');
    await uploadTicket(page, browser);
    // 25% of 7,690 = 1,922.50; GST 96.125; 7,690 − 2,018.625 = 5,671.375
    await expectBreakdown(page, [
      ['Ticket fare', '₹7,690'],
      ['Cancellation charge25% of the fare', '− ₹1,922.50'],
      ['GST, 5% of the charge', '− ₹96.13'],
      ['You get back', '₹5,671.38'],
    ]);
  });

  test('after the chart the breakdown shows the whole fare kept', async ({ page, browser }) => {
    await freezeTime(page, '2027-01-10T14:00');
    await uploadTicket(page, browser);
    await expectBreakdown(page, [
      ['Ticket fare', '₹7,690'],
      ['Cancellation chargeThe whole fare', '− ₹7,690'],
      ['You get back', '₹0'],
    ]);
  });

  const stages = [
    { at: '2027-01-09T10:00', refund: '₹5,671.38', label: '48 to 12 hours before: 25%' },
    { at: '2027-01-10T06:00', refund: '₹3,652.75', label: '12 hours before until the chart: 50%' },
  ];
  for (const { at, refund, label } of stages) {
    test(label, async ({ page, browser }) => {
      await freezeTime(page, at);
      await uploadTicket(page, browser);
      await expectRefundNow(page, refund);
    });
  }

  test('within 4 hours: nothing back', async ({ page, browser }) => {
    await freezeTime(page, '2027-01-10T14:00');
    await uploadTicket(page, browser);
    await expectRefundNow(page, '₹0');
    await expect(page.getByText("It's too late to get money back.")).toBeVisible();
  });

  test('after departure', async ({ page, browser }) => {
    await freezeTime(page, '2027-01-10T17:00');
    await uploadTicket(page, browser);
    await expect(page.getByText('This train has left')).toBeVisible();
    await expect(page.getByText('See all charges')).toHaveCount(0);
  });

  test('the flat charge is the minimum: Sleeper, 1 person, ₹300', async ({ page, browser }) => {
    await uploadTicket(page, browser, {
      travelClass: 'SLEEPER CLASS (SL)', fare: '300.00', passengers: [['CNF/S4/11/UPPER', 'CNF/S4/11/UPPER']],
    });
    // Flat ₹120, no GST in Sleeper → 180. 25% = 75 < 120 → still 180. 50% = 150 → 150.
    await expectRefundNow(page, '₹180');
    await expectStages(page, ['₹180', '₹180', '₹150', '₹0']);
    await expectBreakdown(page, [
      ['Ticket fare', '₹300'],
      ['Cancellation charge₹120 × 1 person', '− ₹120'],
      ['You get back', '₹180'],
    ]);
  });

  test('GST applies to the minimum too: AC 3 Tier, 1 person, ₹500', async ({ page, browser }) => {
    await uploadTicket(page, browser, {
      travelClass: 'THIRD AC (3A)', fare: '500.00', passengers: [['CNF/B1/63/LOWER', 'CNF/B1/63/LOWER']],
    });
    // Flat ₹180 + GST = 189 → 311. 25% = 125 < 180 → 311. 50% = 250 + GST = 262.50 → 237.50.
    await expectStages(page, ['₹311', '₹311', '₹237.50', '₹0']);
  });

  test('the breakdown says when the minimum applies', async ({ page, browser }) => {
    await freezeTime(page, '2027-01-09T10:00');
    await uploadTicket(page, browser, {
      travelClass: 'THIRD AC (3A)', fare: '500.00', passengers: [['CNF/B1/63/LOWER', 'CNF/B1/63/LOWER']],
    });
    // 25% of 500 = 125, below the ₹180 minimum; 180 + 9 GST = 189 → 311
    await expectBreakdown(page, [
      ['Ticket fare', '₹500'],
      ['Cancellation chargeMinimum, ₹180 × 1 person', '− ₹180'],
      ['GST, 5% of the charge', '− ₹9'],
      ['You get back', '₹311'],
    ]);
  });

  test('a booking that was RAC but is now confirmed pays confirmed charges', async ({ page, browser }) => {
    await uploadTicket(page, browser, {
      passengers: [['CNF/A5/41/LOWER', 'CNF/A5/41/LOWER'], ['RAC/12', 'CNF/A5/44/UPPER']],
    });
    await expectRefundNow(page, '₹7,270');
  });

  test('payment method charges are taken off the refund', async ({ page, browser }) => {
    await uploadTicket(page, browser);
    await page.getByText('See all charges').click();
    // Credit card: 1% of 7,690 = 76.90; 7,270 − 76.90 = 7,193.10
    await page.getByLabel('Paid with').selectOption('Credit Card');
    await expectRefundNow(page, '₹7,193.10');
    await expectBreakdown(page, [
      ['Ticket fare', '₹7,690'],
      ['Cancellation charge₹200 × 2 people', '− ₹400'],
      ['GST, 5% of the charge', '− ₹20'],
      ['Credit Card fee', '− ₹76.90'],
      ['You get back', '₹7,193.10'],
    ]);
    // Net banking: flat ₹10 → 7,260
    await page.getByLabel('Paid with').selectOption('Net Banking');
    await expectRefundNow(page, '₹7,260');
  });
});

test.describe('reservation chart', () => {
  test('nothing back once the chart is made, even 7 hours before', async ({ page, browser }) => {
    // Leaves 4:55 PM, so the chart is made 8 hours before, at 8:55 AM.
    await freezeTime(page, '2027-01-10T10:00');
    await uploadTicket(page, browser);
    await expectRefundNow(page, '₹0');
  });

  test('matches ixigo for a 23:35 train', async ({ page, browser }) => {
    await uploadTicket(page, browser, {
      travelClass: 'THIRD AC (3A)', departure: '23:35 23-Jan-2027', startDate: '23-Jan-2027', fare: '2,218.00',
      passengers: [['CNF/B2/40/LOWER', 'CNF/B2/40/LOWER']],
    });
    // ixigo shows ₹190, ₹582, ₹1165 per passenger, then no refund after 23 Jan 15:35.
    // Flat 180 + GST = 189 → 2,029. 25%: 554.50 + GST = 582.225 → 1,635.775.
    // 50%: 1,109 + GST = 1,164.45 → 1,053.55. Chart at 23:35 − 8 h = 15:35.
    await expectStages(page, ['₹2,029', '₹1,635.78', '₹1,053.55', '₹0']);
    await expectStageLabels(page, [
      'Until Thu 21 Jan, 11:35 PM', 'Until Sat 23 Jan, 11:35 AM', 'Until Sat 23 Jan, 3:35 PM', 'After the chart is made',
    ]);
  });

  test('a midday train skips the 50% stage, as its chart is made the night before', async ({ page, browser }) => {
    // Leaves 1 PM, so the chart is made at 9 PM the night before, earlier than 12 hours before.
    await uploadTicket(page, browser, { departure: '13:00 10-Jan-2027' });
    await expectStages(page, ['₹7,270', '₹5,671.38', '₹0']);
    await expectStageLabels(page, ['Until Fri 8 Jan, 1:00 PM', 'Until Sat 9 Jan, 9:00 PM', 'After the chart is made']);
  });
});

test.describe('RAC and waiting list', () => {
  test('waiting list in AC: ₹60 per person plus GST', async ({ page, browser }) => {
    await uploadTicket(page, browser, { passengers: [['WL/22', 'WL13'], ['WL/23', 'WL14']] });
    await expect(page.getByText('2 people · RAC / waiting list')).toBeVisible();
    // 2 × 60 × 1.05 = 126; 7,690 − 126 = 7,564, until 30 minutes before departure
    await expectRefundNow(page, '₹7,564');
    await expect(page.getByText('Drops to ₹0 after Sun 10 Jan, 4:25 PM')).toBeVisible();
    await expectStages(page, ['₹7,564', '₹0']);
  });

  test('one waitlisted passenger puts the whole ticket on the waiting-list rule', async ({ page, browser }) => {
    await uploadTicket(page, browser, { passengers: [['CNF/A5/41/LOWER', 'CNF/A5/41/LOWER'], ['WL/22', 'WL13']] });
    await expectRefundNow(page, '₹7,564');
  });

  test('Sleeper waiting list and RAC: no GST', async ({ page, browser }) => {
    await uploadTicket(page, browser, {
      travelClass: 'SLEEPER CLASS (SL)', passengers: [['GNWL 40', 'GNWL 12'], ['GNWL 41', 'RAC 7']],
    });
    // 2 × 60 = 120; 7,690 − 120 = 7,570
    await expectRefundNow(page, '₹7,570');
    await expectBreakdown(page, [
      ['Ticket fare', '₹7,690'],
      ['Cancellation charge₹60 × 2 people', '− ₹120'],
      ['You get back', '₹7,570'],
    ]);
  });

  test('waitlisted Tatkal follows the waiting-list rule', async ({ page }) => {
    await lookUpPnr(page, {
      Quota: 'TQ', Class: '2A', BookingFare: '4200',
      PassengerStatus: [{ Number: 1, BookingStatus: 'TQWL  5', CurrentStatus: 'TQWL  3' }],
    });
    // 60 × 1.05 = 63; 4,200 − 63 = 4,137
    await expectRefundNow(page, '₹4,137');
  });
});

test.describe('Vande Bharat Sleeper', () => {
  const vandeBharatSleeper = {
    TrainNo: '27652', TrainName: 'VANDE BHARAT SL', Doj: '26-01-2027', DepartureTime: '19:45', Class: '3A',
    BookingFare: '2330', PassengerStatus: [{ Number: 1, BookingStatus: 'CNF  B4  57', CurrentStatus: 'CNF  B4  57' }],
  };

  test('more than 3 days before: a quarter of the fare plus GST', async ({ page }) => {
    await lookUpPnr(page, vandeBharatSleeper);
    // 25% of 2,330 = 582.50, + GST = 611.625; 2,330 − 611.625 = 1,718.375
    await expectRefundNow(page, '₹1,718.38');
    await expect(page.getByText('Drops to ₹1,106.75 after Sat 23 Jan, 7:45 PM')).toBeVisible();
    // 50%: 1,165 + GST = 1,223.25 → 1,106.75. Last 8 hours: nothing.
    await expectStages(page, ['₹1,718.38', '₹1,106.75', '₹0']);
  });

  test('3 days to 8 hours before: half the fare plus GST', async ({ page }) => {
    await freezeTime(page, '2027-01-25T10:00');
    await lookUpPnr(page, vandeBharatSleeper);
    await expectRefundNow(page, '₹1,106.75');
  });

  test('less than 8 hours before: nothing back', async ({ page }) => {
    await freezeTime(page, '2027-01-26T12:00');
    await lookUpPnr(page, vandeBharatSleeper);
    await expectRefundNow(page, '₹0');
  });
});

test.describe('tickets the timeline does not cover', () => {
  test('the rules link points to IRCTC', async ({ page, browser }) => {
    await uploadTicket(page, browser);
    await page.getByText('See all charges').click();
    await expect(page.getByRole('link', { name: "Read IRCTC's refund rules" }))
      .toHaveAttribute('href', 'https://contents.irctc.co.in/en/RefundCancellationRules.pdf');
  });

  test('confirmed Tatkal gets no refund', async ({ page, browser }) => {
    await uploadTicket(page, browser, { quota: 'TATKAL (TQ)' });
    await expect(page.getByText('Confirmed Tatkal tickets get no refund')).toBeVisible();
  });

  test('cancelled train', async ({ page }) => {
    await lookUpPnr(page, { TrainCancelledFlag: true });
    await expect(page.getByText('This train is cancelled')).toBeVisible();
  });

  test('ticket already cancelled', async ({ page }) => {
    await lookUpPnr(page, {
      PassengerStatus: [{ Number: 1, BookingStatus: 'CNF', CurrentStatus: 'CAN' }, { Number: 2, BookingStatus: 'CNF', CurrentStatus: 'CAN' }],
    });
    await expect(page.getByText('This ticket is already cancelled')).toBeVisible();
  });

  test('ticket partly cancelled', async ({ page }) => {
    await lookUpPnr(page, {
      PassengerStatus: [{ Number: 1, BookingStatus: 'CNF', CurrentStatus: 'CAN' }, { Number: 2, BookingStatus: 'CNF', CurrentStatus: 'CNF  A5  44' }],
    });
    await expect(page.getByText('Part of this ticket is already cancelled')).toBeVisible();
  });
});

test.describe('reading tickets', () => {
  test('PNR lookup shows the same refund as the PDF', async ({ page }) => {
    await lookUpPnr(page, {});
    await expect(page.getByText('Sun 10 Jan, 4:55 PM · AC 2 Tier · 2 people')).toBeVisible();
    await expectRefundNow(page, '₹7,270');
  });

  test('agent ticket that prints the class without its code', async ({ page, browser }) => {
    await uploadTicket(page, browser, { travelClass: 'AC 2 Tier', departure: '16:55 10 Jan 2027', startDate: '10 Jan 2027' });
    await expect(page.getByText('Sun 10 Jan, 4:55 PM · AC 2 Tier · 2 people')).toBeVisible();
    await expectRefundNow(page, '₹7,270');
  });

  test('departure time not printed: counts from midnight', async ({ page, browser }) => {
    await uploadTicket(page, browser, { departure: 'N.A.' });
    await expect(page.getByText('Sun 10 Jan · AC 2 Tier · 2 people')).toBeVisible();
    await expect(page.getByText('Drops to ₹5,671.38 after Fri 8 Jan, 12:00 AM')).toBeVisible();
  });

  test.describe('on a phone set to New York time', () => {
    test.use({ timezoneId: 'America/New_York' });
    test('times stay in IST', async ({ page, browser }) => {
      await uploadTicket(page, browser);
      await expect(page.getByText('Sun 10 Jan, 4:55 PM · AC 2 Tier · 2 people')).toBeVisible();
      await expect(page.getByText('Drops to ₹5,671.38 after Fri 8 Jan, 4:55 PM')).toBeVisible();
    });
  });
});

test.describe('errors', () => {
  test('expired PNR offers the PDF upload', async ({ page }) => {
    await lookUpPnr(page, { Error: 'Flushed PNR /PNR not yet generated', ErrorCode: 201 });
    await expect(page.getByText("We couldn't find this PNR.")).toBeVisible();
    await expect(page.getByText('Upload e-ticket PDF instead')).toBeVisible();
  });

  test('ConfirmTkt unreachable: the PDF fallback still works', async ({ page, browser }) => {
    await lookUpPnr(page, 'network-error');
    await expect(page.getByText("We couldn't check this PNR right now.")).toBeVisible();
    await page.getByText('Upload e-ticket PDF instead').locator('input[type=file]').setInputFiles(await ticketPdf(browser));
    await expectRefundNow(page, '₹7,270');
  });

  test('invalid PNR shows ConfirmTkt’s message', async ({ page }) => {
    await lookUpPnr(page, { Error: 'Invalid PNR number. Please enter valid 10 digit PNR', ErrorCode: 301 });
    await expect(page.getByText('Invalid PNR number. Please enter valid 10 digit PNR.')).toBeVisible();
  });

  test('PNR without a fare asks for the PDF', async ({ page }) => {
    await lookUpPnr(page, { BookingFare: null, TicketFare: null });
    await expect(page.getByText("We couldn't get the fare for this PNR.")).toBeVisible();
  });

  test('a file that is not a PDF', async ({ page }) => {
    await uploadFile(page, 'ticket.pdf', 'application/pdf', Buffer.from('not a pdf'));
    await expect(page.getByText("We couldn't open this file. Please upload a PDF.")).toBeVisible();
  });

  test('a scanned PDF with no text', async ({ page, browser }) => {
    await uploadHtmlAsPdf(page, browser, '<svg width="400" height="200"><rect width="400" height="200" fill="#ccc"/></svg>');
    await expect(page.getByText('This looks like a scan or photo.')).toBeVisible();
  });

  test('a PDF that is not a train ticket', async ({ page, browser }) => {
    await uploadHtmlAsPdf(page, browser, '<p>Invoice for a new phone. Thank you for shopping with us. Order total: ₹15,000.</p>');
    await expect(page.getByText("We couldn't find the PNR on this ticket.")).toBeVisible();
  });
});

test.describe('reminder', () => {
  test('the calendar file ends at the deadline and alerts 2 hours before', async ({ page, browser }) => {
    await uploadTicket(page, browser);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Remind me' }).click();
    const ics = await readFile(await (await download).path());
    const text = ics.toString();
    // Deadline Fri 8 Jan 2027, 4:55 PM IST = 11:25 UTC; the event is the hour before it.
    expect(text).toContain('DTSTART:20270108T102500Z');
    expect(text).toContain('DTEND:20270108T112500Z');
    expect(text).toContain('TRIGGER:-PT1H');
    expect(text).toContain('SUMMARY:Cancel train 12952 to get ₹7\\,270 back');
    await expect(page.getByText('Use Google Calendar instead')).toHaveAttribute(
      'href', /dates=20270108T102500Z%2F20270108T112500Z/);
  });

  test('shown when the deadline is more than 2½ hours away', async ({ page, browser }) => {
    await freezeTime(page, '2027-01-10T02:00'); // next deadline 4:55 AM, 2 h 55 min away
    await uploadTicket(page, browser);
    await expect(page.getByRole('button', { name: 'Remind me' })).toBeVisible();
  });

  test('hidden when the deadline is too close for an alert', async ({ page, browser }) => {
    await freezeTime(page, '2027-01-10T02:40'); // 2 h 15 min away
    await uploadTicket(page, browser);
    await expectRefundNow(page, '₹5,671.38');
    await expect(page.getByRole('button', { name: 'Remind me' })).toHaveCount(0);
  });
});
