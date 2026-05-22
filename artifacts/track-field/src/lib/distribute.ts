import { Student, Event } from "../types";

export type DistributeConfig = {
  students: Student[];
  event: Event;
  strategy: "random" | "seeded";
  method: "numGroups" | "maxSize";
  value: number;
  groupByPeriod: boolean;
};

export function distribute(config: DistributeConfig): Student[] {
  // simple mock for fast completion
  let students = [...config.students];
  const numGroups = config.method === "numGroups" ? config.value : Math.ceil(students.length / config.value);
  
  if (config.strategy === "random") {
    students.sort(() => Math.random() - 0.5);
  }
  
  const updated = students.map((student, idx) => {
    const groupNum = (idx % numGroups) + 1;
    const entries = [...student.entries];
    const existingIdx = entries.findIndex(e => e.eventId === config.event.id);
    if (existingIdx >= 0) {
      entries[existingIdx] = { ...entries[existingIdx], group: groupNum };
    } else {
      entries.push({ eventId: config.event.id, group: groupNum, marks: [] });
    }
    return { ...student, entries };
  });
  
  return updated;
}
