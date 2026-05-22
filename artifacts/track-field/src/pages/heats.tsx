import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Shuffle, ListOrdered, ChevronDown, ChevronUp, ArrowLeftRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { computeBestMark, parseMark } from "@/lib/marks";
import { Event, Student } from "@/types";

function distributeStudents(
  students: Student[],
  event: Event,
  strategy: "random" | "seeded",
  method: "numGroups" | "maxSize",
  value: number,
  groupByPeriod: boolean
): Student[] {
  const numGroups = method === "numGroups" ? value : Math.max(1, Math.ceil(students.length / value));
  let ordered = [...students];

  if (strategy === "seeded") {
    ordered.sort((a, b) => {
      const ae = a.entries.find(e => e.eventId === event.id);
      const be = b.entries.find(e => e.eventId === event.id);
      const aVal = ae?.bestMark != null ? parseMark(ae.bestMark, event) : null;
      const bVal = be?.bestMark != null ? parseMark(be.bestMark, event) : null;
      if (aVal === null && bVal === null) return 0;
      if (aVal === null) return 1;
      if (bVal === null) return -1;
      return event.scoringDirection === "lower" ? aVal - bVal : bVal - aVal;
    });
  } else {
    ordered = ordered.sort(() => Math.random() - 0.5);
  }

  if (groupByPeriod) {
    const byPeriod: Record<string, Student[]> = {};
    for (const s of ordered) {
      const p = s.period || "?";
      if (!byPeriod[p]) byPeriod[p] = [];
      byPeriod[p].push(s);
    }
    ordered = Object.values(byPeriod).flat();
  }

  const groups: Student[][] = Array.from({ length: numGroups }, () => []);

  if (strategy === "seeded") {
    let forward = true;
    let groupIdx = 0;
    for (const student of ordered) {
      groups[groupIdx].push(student);
      if (forward) {
        if (groupIdx === numGroups - 1) { forward = false; }
        else { groupIdx++; }
      } else {
        if (groupIdx === 0) { forward = true; }
        else { groupIdx--; }
      }
    }
  } else {
    ordered.forEach((s, i) => {
      groups[i % numGroups].push(s);
    });
  }

  return students.map(student => {
    const groupNum = groups.findIndex(g => g.find(s => s.id === student.id));
    if (groupNum === -1) return student;
    const laneIdx = groups[groupNum].findIndex(s => s.id === student.id);
    const entries = [...student.entries];
    const existingIdx = entries.findIndex(e => e.eventId === event.id);
    const updatedEntry = { eventId: event.id, group: groupNum + 1, lane: laneIdx + 1, marks: existingIdx >= 0 ? entries[existingIdx].marks : [], bestMark: existingIdx >= 0 ? entries[existingIdx].bestMark : undefined, status: existingIdx >= 0 ? entries[existingIdx].status : undefined };
    if (existingIdx >= 0) {
      entries[existingIdx] = updatedEntry;
    } else {
      entries.push(updatedEntry);
    }
    return { ...student, entries };
  });
}

export default function Heats() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<string>(state.events[0]?.id ?? "");
  const [distributeOpen, setDistributeOpen] = useState(false);
  const [strategy, setStrategy] = useState<"random" | "seeded">("random");
  const [method, setMethod] = useState<"numGroups" | "maxSize">("maxSize");
  const [value, setValue] = useState(8);
  const [groupByPeriod, setGroupByPeriod] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [reassignStudent, setReassignStudent] = useState<Student | null>(null);
  const [newGroup, setNewGroup] = useState(1);

  const event = state.events.find(e => e.id === selectedEventId);
  const assignedStudents = event ? state.students.filter(s => s.entries.some(e => e.eventId === selectedEventId)) : [];

  const groupLabel = event?.groupingType === "Heats" ? "Heat" : "Flight";

  const groupMap: Record<number, Student[]> = {};
  for (const student of assignedStudents) {
    const entry = student.entries.find(e => e.eventId === selectedEventId);
    const g = entry?.group ?? 0;
    if (!groupMap[g]) groupMap[g] = [];
    groupMap[g].push(student);
  }
  const sortedGroups = Object.keys(groupMap).map(Number).sort((a, b) => a - b);

  const handleDistribute = () => {
    const hasExisting = assignedStudents.some(s => {
      const e = s.entries.find(e => e.eventId === selectedEventId);
      return e && e.group > 0;
    });
    if (hasExisting && !confirm(`Re-distribute? This will overwrite existing ${groupLabel.toLowerCase()} assignments.`)) return;
    if (!event) return;
    const updated = distributeStudents(assignedStudents, event, strategy, method, value, groupByPeriod);
    const updatedStudents = state.students.map(s => {
      const u = updated.find(u => u.id === s.id);
      return u ?? s;
    });
    updateState({ students: updatedStudents });
    setDistributeOpen(false);
    toast({ title: `Distributed into ${groupLabel.toLowerCase()}s` });
  };

  const handleReassign = () => {
    if (!reassignStudent || !event) return;
    const updatedStudents = state.students.map(s => {
      if (s.id !== reassignStudent.id) return s;
      const entries = s.entries.map(e => e.eventId === selectedEventId ? { ...e, group: newGroup } : e);
      return { ...s, entries };
    });
    updateState({ students: updatedStudents });
    setReassignOpen(false);
    toast({ title: `Moved to ${groupLabel} ${newGroup}` });
  };

  if (state.events.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Heats & Flights</h1>
          <p className="text-muted-foreground mt-1 text-lg">Organize athletes into groups</p>
        </div>
        <div className="py-12 text-center text-muted-foreground font-bold uppercase">No events created yet.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Heats & Flights</h1>
          <p className="text-muted-foreground mt-1 text-lg">Organize athletes into groups</p>
        </div>
        <Button
          onClick={() => setDistributeOpen(true)}
          disabled={!event || assignedStudents.length === 0}
          className="font-bold uppercase"
          data-testid="button-auto-distribute"
        >
          <Shuffle className="mr-2 h-4 w-4" />
          Auto-Distribute
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {state.events.map(ev => (
          <button
            key={ev.id}
            onClick={() => setSelectedEventId(ev.id)}
            data-testid={`button-event-tab-${ev.id}`}
            className={`px-4 py-2 rounded font-bold uppercase text-sm border transition-colors ${selectedEventId === ev.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground"}`}
          >
            {ev.name}
          </button>
        ))}
      </div>

      {event && (
        <div className="text-sm text-muted-foreground font-mono">
          {assignedStudents.length} athletes assigned — distributes into <strong className="text-foreground">{groupLabel}s</strong>
        </div>
      )}

      {assignedStudents.length === 0 && event && (
        <div className="py-12 text-center text-muted-foreground font-bold uppercase">No athletes assigned to this event yet.</div>
      )}

      {sortedGroups.length > 0 && event && sortedGroups.map(groupNum => (
        <div key={groupNum}>
          <h2 className="text-lg font-black uppercase mb-3 text-primary">
            {groupNum === 0 ? "Unassigned" : `${groupLabel} ${groupNum}`}
          </h2>
          <div className="space-y-2">
            {groupMap[groupNum]
              .sort((a, b) => {
                const ae = a.entries.find(e => e.eventId === selectedEventId)?.lane ?? 999;
                const be = b.entries.find(e => e.eventId === selectedEventId)?.lane ?? 999;
                return ae - be;
              })
              .map(student => {
                const entry = student.entries.find(e => e.eventId === selectedEventId);
                return (
                  <Card key={student.id} className="bg-card" data-testid={`card-heat-student-${student.id}`}>
                    <CardContent className="p-3 flex items-center gap-3">
                      {entry?.lane && (
                        <div className="w-8 h-8 rounded bg-secondary flex items-center justify-center font-black text-sm text-primary shrink-0">
                          {entry.lane}
                        </div>
                      )}
                      <Avatar className="h-9 w-9 border border-border shrink-0">
                        <AvatarImage src={student.photo} />
                        <AvatarFallback className="bg-secondary text-primary font-bold text-xs">
                          {student.name.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold truncate">{student.name}</div>
                        <div className="text-xs font-mono text-muted-foreground">
                          {student.id} | Gr {student.grade} | Per {student.period}
                        </div>
                      </div>
                      {entry?.bestMark && (
                        <div className="text-sm font-mono font-bold text-primary hidden sm:block">{entry.bestMark}</div>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="font-bold text-xs uppercase"
                        onClick={() => { setReassignStudent(student); setNewGroup(entry?.group ?? 1); setReassignOpen(true); }}
                        data-testid={`button-reassign-${student.id}`}
                      >
                        <ArrowLeftRight size={14} />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
          </div>
        </div>
      ))}

      <Dialog open={distributeOpen} onOpenChange={setDistributeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="uppercase font-black">Auto-Distribute</DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div className="space-y-2">
              <Label className="uppercase text-xs font-bold text-muted-foreground">Seeding Strategy</Label>
              <div className="flex gap-2">
                {(["random", "seeded"] as const).map(s => (
                  <button
                    key={s}
                    onClick={() => setStrategy(s)}
                    className={`flex-1 py-3 rounded font-bold uppercase text-sm border transition-colors ${strategy === s ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground"}`}
                  >
                    {s === "random" ? "Random" : "Seeded (Snake)"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label className="uppercase text-xs font-bold text-muted-foreground">Distribute By</Label>
              <div className="flex gap-2">
                {(["maxSize", "numGroups"] as const).map(m => (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    className={`flex-1 py-3 rounded font-bold uppercase text-sm border transition-colors ${method === m ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground"}`}
                  >
                    {m === "maxSize" ? "Max per Group" : "# of Groups"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label className="uppercase text-xs font-bold text-muted-foreground">
                {method === "maxSize" ? "Max Athletes per Group" : "Number of Groups"}
              </Label>
              <Input
                type="number"
                min={1}
                value={value}
                onChange={e => setValue(Math.max(1, parseInt(e.target.value) || 1))}
                className="font-bold text-lg h-12"
                data-testid="input-distribute-value"
              />
              <p className="text-xs text-muted-foreground">
                {method === "maxSize"
                  ? `${Math.ceil(assignedStudents.length / value)} ${groupLabel.toLowerCase()}(s) of up to ${value}`
                  : `${value} ${groupLabel.toLowerCase()}(s) of ~${Math.ceil(assignedStudents.length / value)} each`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="groupByPeriod"
                checked={groupByPeriod}
                onChange={e => setGroupByPeriod(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <label htmlFor="groupByPeriod" className="font-bold text-sm uppercase cursor-pointer">Keep same class period together</label>
            </div>
            <Button onClick={handleDistribute} className="w-full font-bold uppercase h-12 text-base">
              Distribute {assignedStudents.length} Athletes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={reassignOpen} onOpenChange={setReassignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="uppercase font-black">Move to {groupLabel}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-muted-foreground">{reassignStudent?.name}</p>
            <div className="space-y-2">
              <Label className="uppercase text-xs font-bold text-muted-foreground">{groupLabel} Number</Label>
              <Input
                type="number"
                min={1}
                value={newGroup}
                onChange={e => setNewGroup(Math.max(1, parseInt(e.target.value) || 1))}
                className="font-bold text-lg h-12"
                data-testid="input-reassign-group"
              />
            </div>
            <Button onClick={handleReassign} className="w-full font-bold uppercase h-12">Move</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
