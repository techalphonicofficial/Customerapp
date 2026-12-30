/** Airlines for the "Airline" dropdown: name and IATA code. */
export type Airline = { name: string; code: string };

const LIST: [string, string][] = [
  // Most used from Toronto first, then by name.
  ['Air Canada', 'AC'],
  ['WestJet', 'WS'],
  ['Porter Airlines', 'PD'],
  ['Air Transat', 'TS'],
  ['Flair Airlines', 'F8'],
  ['American Airlines', 'AA'],
  ['Delta Air Lines', 'DL'],
  ['United Airlines', 'UA'],
  ['Aer Lingus', 'EI'],
  ['Aeromexico', 'AM'],
  ['Air China', 'CA'],
  ['Air France', 'AF'],
  ['Air India', 'AI'],
  ['Air New Zealand', 'NZ'],
  ['Alaska Airlines', 'AS'],
  ['All Nippon Airways (ANA)', 'NH'],
  ['Asiana Airlines', 'OZ'],
  ['Austrian Airlines', 'OS'],
  ['Avianca', 'AV'],
  ['Azores Airlines', 'S4'],
  ['Biman Bangladesh Airlines', 'BG'],
  ['British Airways', 'BA'],
  ['Brussels Airlines', 'SN'],
  ['Canadian North', '5T'],
  ['Caribbean Airlines', 'BW'],
  ['Cathay Pacific', 'CX'],
  ['China Airlines', 'CI'],
  ['China Eastern', 'MU'],
  ['China Southern', 'CZ'],
  ['Condor', 'DE'],
  ['Copa Airlines', 'CM'],
  ['EgyptAir', 'MS'],
  ['El Al', 'LY'],
  ['Emirates', 'EK'],
  ['Ethiopian Airlines', 'ET'],
  ['Etihad Airways', 'EY'],
  ['EVA Air', 'BR'],
  ['Finnair', 'AY'],
  ['Frontier Airlines', 'F9'],
  ['Hainan Airlines', 'HU'],
  ['Iberia', 'IB'],
  ['Icelandair', 'FI'],
  ['IndiGo', '6E'],
  ['ITA Airways', 'AZ'],
  ['Japan Airlines', 'JL'],
  ['JetBlue', 'B6'],
  ['KLM', 'KL'],
  ['Korean Air', 'KE'],
  ['LATAM Airlines', 'LA'],
  ['LOT Polish Airlines', 'LO'],
  ['Lufthansa', 'LH'],
  ['Pakistan International Airlines', 'PK'],
  ['Philippine Airlines', 'PR'],
  ['Qantas', 'QF'],
  ['Qatar Airways', 'QR'],
  ['Royal Air Maroc', 'AT'],
  ['Royal Jordanian', 'RJ'],
  ['Saudia', 'SV'],
  ['Scandinavian Airlines (SAS)', 'SK'],
  ['Singapore Airlines', 'SQ'],
  ['Southwest Airlines', 'WN'],
  ['SriLankan Airlines', 'UL'],
  ['Swiss', 'LX'],
  ['TAP Air Portugal', 'TP'],
  ['Turkish Airlines', 'TK'],
  ['Virgin Atlantic', 'VS'],
];

export const AIRLINES: Airline[] = LIST.map(([name, code]) => ({ name, code }));

export const airlineCode = (name: string) => {
  const wanted = name.trim().toLowerCase();
  return (
    AIRLINES.find(item => item.name.toLowerCase() === wanted)?.code ?? null
  );
};

/** By name or code: "air ca", "AC". The exact code comes first. */
export const findAirlines = (query: string) => {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return AIRLINES;
  }
  return AIRLINES.filter(
    item =>
      item.name.toLowerCase().includes(needle) ||
      item.code.toLowerCase() === needle,
  ).sort(
    (a, b) =>
      Number(b.code.toLowerCase() === needle) -
      Number(a.code.toLowerCase() === needle),
  );
};

/** "123" of Air Canada is "AC 123"; a number typed in full stays as it is. */
export const fullFlightNumber = (airline: string, number: string) => {
  const text = number.trim().toUpperCase();
  const code = airlineCode(airline);
  return code && /^\d{1,4}[A-Z]?$/.test(text) ? `${code} ${text}` : text;
};

/** A digit in it, and the airline known from the number or the dropdown. */
export const isFlightNumber = (airline: string, number: string) => {
  const text = fullFlightNumber(airline, number);
  return (
    /^(?=.*\d).{3,}$/.test(text) &&
    (!/^\d+$/.test(text) || airline.trim() !== '')
  );
};
