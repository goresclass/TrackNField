export type EventEntry = {
  eventId: string;
  group: number;
  lane?: number;
  marks: string[];
  bestMark?: string;
  status?: string;
  finalist?: boolean;
};

export type Student = {
  id: string;
  photo?: string;
  name: string;
  grade: string;
  gender: string;
  period: string;
  entries: EventEntry[];
};

export type Event = {
  id: string;
  name: string;
  category: "Track" | "Field";
  groupingType: "Heats" | "Flights";
  scoringDirection: "lower" | "higher";
  unit: "time" | "feet-inches" | "meters";
  attemptsAllowed: number;
};

export type Settings = {
  statusCodes: string[];
};

export type AppState = {
  students: Student[];
  events: Event[];
  settings: Settings;
};
