const paths = {
  edit: "m14 6 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20z",
  copy: "M8 8h12v12H8zm-4 8V4h12",
  bookmark: "M6.2 3.4q6-.4 11.7 0l.2 17-6.1-3.9-6 4.1z",
  home: "M3 10l9-7 9 7v10h-6v-7H9v7H3z",
  book: "M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1z M12 5v15",
  question: "M4 5h16v12H9l-5 4z M9 9h6 M9 13h4",
  record: "M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5",
  star: "M12.4 2.9c.5 2.2 1.4 4.5 2.7 6.1 2.4.2 4.8.6 6.3.8-2 1.7-3.7 3-4.7 4.5.5 2.4.9 4.8 1.2 6.3-2.3-1.1-4.5-2-5.7-2.9-1.8 1.1-3.9 2.1-5.8 2.9.5-2.4.9-4.4 1.3-6.2-1.9-1.7-3.8-3-4.6-4.6 2.4-.3 4.6-.7 6.3-.9 1.4-2.1 2.2-4.3 3-6.5z",
  review: "M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v6l4 2",
  search: "m16.9 16.7 5 5.1M18.9 10.9a7.9 8.1 0 1 1-15.8.2 7.9 8.1 0 0 1 15.8-.2Z",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  back: "M19 12H5m7-7-7 7 7 7",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  chev: "m9 5 7 7-7 7",
  layers: "m2 8 10-6 10 6-10 6z M2 12l10 6 10-6 M2 16l10 6 10-6",
  lock: "M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3",
  menu: "M3 6h18M3 12h18M3 18h18",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  bolt: "m13 2-9 12h7l-1 8 10-13h-8z",
  pin: "m7 4 10 0-2 6 3 4H6l3-4z M12 14v7",
  folder: "M2 6h8l2 2h10v12H2z",
};
export const icon = (s, size = 18) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
  paths[s] +
  '"/></svg>';
