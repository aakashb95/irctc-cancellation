import { istDate, monthNumber } from './ist';

export interface Station {
  code: string;
  name: string;
}

export interface PNRData {
  pnrNumber: string;
  departure: Date;
  departureTimeUnknown: boolean;
  trainNumber: string;
  trainName: string;
  from: Station;
  to: Station;
  journeyClass: string;
  tatkal: boolean;
  trainCancelled: boolean;
  bookingFare: number;
  passengerList: {
    passengerSerialNumber: number;
    bookingStatus: string;
    currentStatus: string;
  }[];
}

// Agent tickets (MakeMyTrip) print the class name without its code.
const CLASS_NAMES: [RegExp, string][] = [
  [/first ac|ac first|1st ac/i, '1A'],
  [/3 tier economy|third ac economy/i, '3E'],
  [/ac 2 tier|second ac|two tier/i, '2A'],
  [/ac 3 tier|third ac|three tier/i, '3A'],
  [/executive chair/i, 'EC'],
  [/chair car/i, 'CC'],
  [/sleeper/i, 'SL'],
  [/second sitting/i, '2S'],
];

// Ticket dates look like "20-Sep-2025", "27-APR-2026" or "12 Jul 2025".
const DATE = String.raw`(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{4})`;

const toDate = (match: RegExpMatchArray, offset: number, time: string): Date => {
  const [day, month, year] = match.slice(offset, offset + 3);
  const [hour, minute, second = '0'] = time.split(':');
  return istDate(Number(year), monthNumber(month), Number(day), Number(hour), Number(minute), Number(second));
};

const STATUS = /^(?:CNF|RAC|CAN|NOSB|[A-Z]{0,4}WL)(?![A-Z])/i;

/** Parses the text items of an IRCTC e-ticket (ERS), one string per text run. */
export const parseETicket = (items: string[]): PNRData => {
  const lines = items.map(s => s.trim()).filter(Boolean);
  const text = lines.join('\n');
  if (text.length < 50) {
    throw new Error('This looks like a scan or photo. Please upload the e-ticket PDF from your IRCTC email.');
  }
  const fail = (what: string): never => {
    throw new Error(`We couldn't find the ${what} on this ticket. Please upload the e-ticket PDF from your IRCTC email.`);
  };

  const pnrNumber = text.match(/PNR:?\s[\s\S]*?\b(\d{10})\b/)?.[1] ?? fail('PNR');
  const train = text.match(/^(\d{5})\s*\/\s*(.+)$/m) ?? fail('train number');

  const header = text.slice(0, text.search(/Passenger Details/i));
  const journeyClass = header.match(/\((1A|2A|3A|3E|EC|EA|EV|CC|FC|SL|2S|VS|VC)\)/)?.[1]
    ?? CLASS_NAMES.find(([name]) => name.test(header))?.[1]
    ?? fail('travel class');

  const stationsText = header.slice(header.search(/Booked From|Boarding From/i), header.search(/\bPNR\b/));
  const stations = Array.from(stationsText.matchAll(/^(.*?)\s*\(([A-Z]{2,5})\)$/gm), m => ({ name: m[1], code: m[2] }));
  if (stations.length < 2) fail('stations');

  // The departure time can be "N.A." on tickets booked before the schedule is out;
  // the start date is then the best we have.
  const departure = text.match(new RegExp(String.raw`Departure\*\s*(\d{1,2}:\d{2})\s+${DATE}`));
  const startDate = text.match(new RegExp(String.raw`Start Date\*\s*${DATE}`));
  const departureDate = departure
    ? toDate(departure, 2, `${departure[1]}:00`)
    : startDate
      ? toDate(startDate, 1, '00:00:00')
      : fail('departure date');

  const fare = text.match(/Ticket Fare\D*?([\d,]+(?:\.\d+)?)/)?.[1] ?? fail('fare');

  // Each passenger row starts with "1.", "2.", ... and ends with booking and current status.
  const passengerLines = lines.slice(
    lines.findIndex(l => /^Passenger Details/i.test(l)),
    lines.findIndex(l => /^(Acronyms|Transaction ID)/i.test(l)),
  );
  const passengerList: PNRData['passengerList'] = [];
  for (const line of passengerLines) {
    const serial = line.match(/^(\d{1,2})\.$/);
    if (serial) {
      passengerList.push({ passengerSerialNumber: Number(serial[1]), bookingStatus: '', currentStatus: '' });
    } else if (passengerList.length && STATUS.test(line)) {
      const passenger = passengerList[passengerList.length - 1];
      const status = line.replace(/\s+\//g, '/'); // "CNF /S4/11/UPPER"
      if (!passenger.bookingStatus) passenger.bookingStatus = status;
      else passenger.currentStatus = status;
    }
  }
  if (!passengerList.length) fail('passengers');

  return {
    pnrNumber,
    departure: departureDate,
    departureTimeUnknown: !departure,
    trainNumber: train[1],
    trainName: train[2].trim(),
    from: stations[stations.length - 2],
    to: stations[stations.length - 1],
    journeyClass,
    tatkal: /TATKAL|\((TQ|PT)\)/i.test(header),
    trainCancelled: false,
    bookingFare: Number(fare.replace(/,/g, '')),
    passengerList,
  };
};

/** Reads an e-ticket PDF in the browser; the file never leaves the device. */
export const readETicketPdf = async (file: File): Promise<PNRData> => {
  // Importing the worker module makes pdfjs parse on the main thread, which is quick
  // for a two-page ticket. Next 14 can't minify the worker as a separate file.
  // The legacy build supports older phone browsers.
  const [pdfjs] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    // @ts-expect-error pdfjs-dist ships no types for the worker entry
    import('pdfjs-dist/legacy/build/pdf.worker.mjs'),
  ]);

  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch {
    throw new Error("We couldn't open this file. Please upload a PDF.");
  }
  // A booking with many passengers pushes the fare onto the next page.
  const pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) =>
    (await (await doc.getPage(i + 1)).getTextContent()).items));
  return parseETicket(pages.flat().map(item => ('str' in item ? item.str : '')));
};
