import { parse } from 'date-fns';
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
    throw new Error("Couldn't reach the PNR service. Try again, or upload your e-ticket PDF instead.");
  }
  if (data.ErrorCode === 201) {
    throw new Error("This PNR has expired or isn't active yet. PNRs disappear a few days after the journey.");
  }
  if (data.Error) throw new Error(`${data.Error}.`.replace(/\.\.$/, '.'));

  const fare = Number(data.BookingFare || data.TicketFare);
  if (!fare || !data.Doj || !data.PassengerStatus?.length) {
    throw new Error("The PNR service didn't return the fare for this ticket. Upload your e-ticket PDF instead.");
  }

  return {
    pnrNumber: data.Pnr,
    departure: parse(`${data.Doj} ${data.DepartureTime || '00:00'}`, 'dd-MM-yyyy HH:mm', new Date()),
    departureTimeUnknown: !data.DepartureTime,
    trainNumber: data.TrainNo,
    trainName: data.TrainName,
    from: { code: data.BoardingPoint, name: data.BoardingStationName.toUpperCase() },
    to: { code: data.ReservationUpto, name: data.ReservationUptoName.toUpperCase() },
    journeyClass: data.Class,
    bookingFare: fare,
    passengerList: data.PassengerStatus.map((p) => ({
      passengerSerialNumber: p.Number,
      bookingStatus: tidy(p.BookingStatus),
      currentStatus: tidy(p.CurrentStatus),
    })),
  };
};
