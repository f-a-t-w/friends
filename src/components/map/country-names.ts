/**
 * Place labels ("Abidjan, Ivory Coast") and the map's country shapes come from
 * two Natural Earth files that spell some countries differently. This maps the
 * label's spelling to the shape's.
 */
const SHAPE_NAMES: Record<string, string> = {
  Aland: "Åland",
  "Antigua and Barbuda": "Antigua and Barb.",
  "Bosnia and Herzegovina": "Bosnia and Herz.",
  "Cape Verde": "Cabo Verde",
  "Cayman Islands": "Cayman Is.",
  "Central African Republic": "Central African Rep.",
  "Congo (Brazzaville)": "Congo",
  "Congo (Kinshasa)": "Dem. Rep. Congo",
  Curacao: "Curaçao",
  "Dominican Republic": "Dominican Rep.",
  "East Timor": "Timor-Leste",
  "Equatorial Guinea": "Eq. Guinea",
  "Falkland Islands": "Falkland Is.",
  "Federated States of Micronesia": "Micronesia",
  "French Polynesia": "Fr. Polynesia",
  "Guinea Bissau": "Guinea-Bissau",
  "Hong Kong S.A.R.": "Hong Kong",
  "Ivory Coast": "Côte d'Ivoire",
  "Macau S.A.R": "Macao",
  "Marshall Islands": "Marshall Is.",
  "Saint Kitts and Nevis": "St. Kitts and Nevis",
  "Saint Vincent and the Grenadines": "St. Vin. and Gren.",
  "Sao Tome and Principe": "São Tomé and Principe",
  "Solomon Islands": "Solomon Is.",
  "South Sudan": "S. Sudan",
  // Part of Norway's shape.
  "Svalbard and Jan Mayen Islands": "Norway",
  "The Bahamas": "Bahamas",
  "The Gambia": "Gambia",
  "Turks and Caicos Islands": "Turks and Caicos Is.",
  "Western Sahara": "W. Sahara",
};

/** The country shape a place label belongs to. Labels end in the country. */
export function countryShapeName(label: string): string {
  const country = label.slice(label.lastIndexOf(", ") + 1).trim();
  return SHAPE_NAMES[country] ?? country;
}
