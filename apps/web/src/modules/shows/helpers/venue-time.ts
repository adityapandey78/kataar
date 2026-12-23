/** What a clock on the venue's wall shows at a moment. */
export function wallClock(moment: string | number, timeZone: string): { date: string; time: string } {
  // The Swedish way of writing a date is the ISO way
  const [date = '', time = ''] = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(moment)).split(' ');
  return { date, time };
}

/** The moment a clock on the venue's wall shows this date and time. */
export function momentAt(date: string, time: string, timeZone: string): number {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  const offsetAt = (moment: number) => {
    const shown = wallClock(moment, timeZone);
    return Date.parse(`${shown.date}T${shown.time}:00Z`) - moment;
  };
  // Asked twice, because the first answer may be from the other side of a change to summer time
  const near = wanted - offsetAt(wanted);
  return wanted - offsetAt(near);
}
