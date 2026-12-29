import { subHours } from 'date-fns';

export interface Reminder {
  title: string;
  details: string;
  deadline: Date;
  uid: string;
}

// The event is the hour before the deadline, so it shows up in the calendar
// as a block that ends when the refund drops.
const utc = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const escape = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** Downloads an .ics file; phones open it straight in the calendar app. */
export const downloadReminder = ({ title, details, deadline, uid }: Reminder) => {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//IRCTC Cancellation Calculator//EN',
    'BEGIN:VEVENT',
    `UID:${uid}@irctc-cancellation`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(subHours(deadline, 1))}`,
    `DTEND:${utc(deadline)}`,
    `SUMMARY:${escape(title)}`,
    `DESCRIPTION:${escape(details)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT1H', // an hour before the event, two hours before the deadline
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'cancel-reminder.ics' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const googleCalendarUrl = ({ title, details, deadline }: Reminder) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    details,
    dates: `${utc(subHours(deadline, 1))}/${utc(deadline)}`,
  })}`;
