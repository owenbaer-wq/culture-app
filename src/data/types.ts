// Shared card schema (card-v1) plus the extra fields the app uses for generated questions.

export interface Card {
  id: string
  topic: string
  unit: string
  unit_title?: string
  order: number
  type: 'fact' | 'question' | string
  title: string
  body: string
  question: string
  options: string[]
  answer: string
  explanation: string
  difficulty: number
  tags: string[]
  source: string
  confidence: string
  category?: string
  as_of?: string
  // ---- app-only fields (generated questions) ----
  image?: string // image shown above the question (e.g. a flag), or a picture on a fact card (e.g. an artwork)
  image_credit?: string
  optionImages?: string[] // options are images (same order as options)
  accept?: string[] // extra accepted answers for typed mode
  typedPool?: string // 'capitals' | 'countries' : enables typed-answer mode once well known
  countryLink?: string // ISO2 to show mini map / flag
  lowWeight?: boolean // 50/50 style questions: never rated Easy
}

/** A short written lesson ("the story") read before a unit's cards. */
export type ReadingBlock =
  | { h: string }
  | { p: string } // **bold** marks facts that also have a card
  | { img: string; caption?: string; credit?: string; link?: string }
export interface Reading {
  unit: string // unit key, e.g. "countries/FR" or "art-history/renaissance"
  title?: string
  blocks: ReadingBlock[]
  sources?: string[]
}

export interface Unit {
  key: string // unique: "countries/FR" or "wars/thirty-years"
  courseId: string // "countries:europe" or topic id
  id: string
  title: string
  order: number
  cards: Card[]
  country?: string
  reading?: Reading
}

export interface Course {
  id: string // "countries:europe" | topic id
  title: string
  description: string
  kind: 'region' | 'topic'
  units: Unit[]
}

export interface Country {
  id: string
  iso2: string
  iso3: string
  ccn3: string | null
  name: string
  official_name?: string
  alt_names?: string[]
  status: string
  sovereign_state?: string | null
  territory_note?: string | null
  emoji?: string
  region: string
  subregion: string
  capitals: string[]
  capital_note?: string | null
  latlng: [number, number]
  capital_latlng?: [number, number] | null
  area_km2: number | null
  landlocked?: boolean
  borders: string[]
  languages: string[]
  currencies: { code: string; name: string; symbol?: string }[]
  demonym?: string
  driving_side?: string
  calling_code?: string
  tld?: string[]
  flag_file: string
  population: number | null
  population_as_of?: string
  gdp_usd: number | null
  gdp_as_of?: string
  gdp_per_capita_usd?: number | null
  gdp_per_capita_note?: string
  government_type?: string
  independence?: { text?: string; date?: string; year?: number | null; event?: string; from?: string } | null
  national_holiday?: string
  flag_description?: string
  flag_meaning?: string | null
  national_symbols?: string
  national_colors?: string
  anthem?: string
  religions?: { name: string; pct: number | null }[]
  religions_text?: string
  languages_detail?: string
  highest_point?: string
  coastline_km?: number | null
  life_expectancy?: number | null
  median_age?: number | null
  background?: string
  memberships?: string[]
  largest_cities?: { name: string; population: number }[]
  sources?: string[]
}

export interface City {
  id: string
  name: string
  country: string
  country_name: string
  admin1?: string
  capital: string | null
  rank_in_country: number
  population: number
  lat: number
  lng: number
  fact?: string
  fact_type?: string
  confidence?: string
}

export interface TimelineEvent {
  id: string
  year: number
  year_label: string
  title: string
  description: string
  countries: string[]
  topics: string[]
  era: string
  approximate?: boolean
  confidence?: string
}

export interface ConnectionsPuzzle {
  id: string
  type: string
  groups: { label: string; items: string[]; difficulty: number }[]
  source?: string
}

export interface Content {
  version: string
  countries: Country[]
  byIso: Map<string, Country>
  cities: City[]
  timeline: TimelineEvent[]
  connections: ConnectionsPuzzle[]
  courses: Course[]
  units: Map<string, Unit>
  cards: Map<string, Card> // all hand-written cards by id
  cardUnit: Map<string, string> // card id -> unit key
  nameToIso: Map<string, string>
}
