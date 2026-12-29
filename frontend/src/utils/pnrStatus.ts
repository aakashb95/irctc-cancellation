import { istDate } from './ist';
import type { PNRData } from './eTicket';

// ConfirmTkt's public PNR endpoint: free, needs no key, and allows calls from any site,
// so the browser asks it directly. It is unofficial and may change without notice,
// which is why the e-ticket PDF upload stays as a fallback.
interface ConfirmTktPnr {
  Error: string | null;
  ErrorCode: number;
  Pnr: string;
  TrainNo: string;
  TrainName: string;
  Doj: string; // "13-02-2024"
  DepartureTime: string | null; // "00:30"
  BoardingPoint: string;
  BoardingStationName: string;
  ReservationUpto: string;
  ReservationUptoName: string;
  Class: string;
  Quota: string | null; // "GN", "TQ" (Tatkal), "PT" (Premium Tatkal)
  TrainCancelledFlag: boolean;
  BookingFare: string | null;
  TicketFare: string | null;
  PassengerStatus: { Number: number; BookingStatus: string; CurrentStatus: string }[] | null;
}

const tidy = (status: string) => status.replace(/\s+/g, ' ').trim();

export const fetchPnrStatus = async (pnr: string): Promise<PNRData> => {
  let data: ConfirmTktPnr;
  try {
    const response = await fetch(`https://api.confirmtkt.com/api/pnr/status/${pnr}`, { signal: AbortSignal.timeout(15000) });
    data = await response.json();
  } catch {
    throw new Error("We couldn't check this PNR right now. Try again, or upload your e-ticket PDF.");
  }
  if (data.ErrorCode === 201) {
    throw new Error("We couldn't find this PNR. It may be wrong, or the journey may be over.");
  }
  if (data.Error) throw new Error(`${data.Error}.`.replace(/\.\.$/, '.'));

  const fare = Number(data.BookingFare || data.TicketFare);
  if (!fare || !data.Doj || !data.PassengerStatus?.length) {
    throw new Error("We couldn't get the fare for this PNR. Please upload your e-ticket PDF.");
  }

  return {
    pnrNumber: data.Pnr,
    departure: (() => {
      const [day, month, year] = data.Doj.split('-').map(Number);
      const [hour, minute] = (data.DepartureTime || '00:00').split(':').map(Number);
      return istDate(year, month, day, hour, minute);
    })(),
    departureTimeUnknown: !data.DepartureTime,
    trainNumber: data.TrainNo,
    trainName: data.TrainName,
    from: { code: data.BoardingPoint, name: data.BoardingStationName.toUpperCase() },
    to: { code: data.ReservationUpto, name: data.ReservationUptoName.toUpperCase() },
    journeyClass: data.Class,
    tatkal: data.Quota === 'TQ' || data.Quota === 'PT',
    trainCancelled: Boolean(data.TrainCancelledFlag),
    bookingFare: fare,
    passengerList: data.PassengerStatus.map((p) => ({
      passengerSerialNumber: p.Number,
      bookingStatus: tidy(p.BookingStatus),
      currentStatus: tidy(p.CurrentStatus),
    })),
  };
};
