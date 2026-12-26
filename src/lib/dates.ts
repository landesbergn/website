// The one date format used for posts everywhere: "Feb 20, 2022".
export const fmtDate = (d: string | Date) =>
  new Date(d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

export const isoDate = (d: string | Date) => new Date(d).toISOString().slice(0, 10);
