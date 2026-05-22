import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Shuffle, ArrowLeftRight, Download } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { parseMark } from "@/lib/marks";
import { generateCSV } from "@/lib/csv";
import { saveFile } from "@/lib/saveFile";
import { Event, Student } from "@/types";

// ─── Distribution logic ───────────────────────────────────────────────────────

function distributeStudents(
  students: Student[],
  event: Event,
  strategy: "random" | "seeded",
  method: "numGroups" | "maxSize",
  value: number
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

  const groups: Student[][] = Array.from({ length: numGroups }, () => []);

  if (strategy === "seeded") {
    let forward = true;
    let groupIdx = 0;
    for (const student of ordered) {
      groups[groupIdx].push(student);
      if (forward) {
        if (groupIdx === numGroups - 1) forward = false;
        else groupIdx++;
      } else {
        if (groupIdx === 0) forward = true;
        else groupIdx--;
      }
    }
  } else {
    ordered.forEach((s, i) => { groups[i % numGroups].push(s); });
  }

  return students.map(student => {
    const groupNum = groups.findIndex(g => g.some(s => s.id === student.id));
    if (groupNum === -1) return student;
    const laneIdx = groups[groupNum].findIndex(s => s.id === student.id);
    const entries = [...student.entries];
    const existingIdx = entries.findIndex(e => e.eventId === event.id);
    const updatedEntry = {
      eventId: event.id,
      group: groupNum + 1,
      lane: laneIdx + 1,
      marks: existingIdx >= 0 ? entries[existingIdx].marks : [],
      bestMark: existingIdx >= 0 ? entries[existingIdx].bestMark : undefined,
      status: existingIdx >= 0 ? entries[existingIdx].status : undefined,
    };
    if (existingIdx >= 0) entries[existingIdx] = updatedEntry;
    else entries.push(updatedEntry);
    return { ...student, entries };
  });
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Heats() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<string>(state.events[0]?.id ?? "");
  const [filterPeriod, setFilterPeriod] = useState<string>("");
  const [filterGrade, setFilterGrade] = useState<string>("");
  const [filterGender, setFilterGender] = useState<string>("");
  const [distributeOpen, setDistributeOpen] = useState(false);
  const [strategy, setStrategy] = useState<"random" | "seeded">("random");
  const [method, setMethod] = useState<"numGroups" | "maxSize">("maxSize");
  const [value, setValue] = useState(8);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [reassignStudent, setReassignStudent] = useState<Student | null>(null);
  const [newGroup, setNewGroup] = useState(1);

  const event = state.events.find(e => e.id === selectedEventId);
  const assignedStudents = event
    ? state.students.filter(s => s.entries.some(e => e.eventId === selectedEventId))
    : [];

  // All distinct periods among assigned students
  const periods = Array.from(new Set(assignedStudents.map(s => s.period).filter(Boolean))).sort();
  const grades = Array.from(new Set(assignedStudents.map(s => s.grade).filter(Boolean))).sort();
  const genders = Array.from(new Set(assignedStudents.map(s => s.gender).filter(Boolean))).sort();
  const groupLabel = event?.groupingType === "Heats" ? "Heat" : "Flight";

  // Students visible under current filters
  const visibleStudents = assignedStudents.filter(s => {
    if (filterPeriod && s.period !== filterPeriod) return false;
    if (filterGrade && s.grade !== filterGrade) return false;
    if (filterGender && s.gender !== filterGender) return false;
    return true;
  });

  // Build group map from visible students
  const groupMap: Record<number, Student[]> = {};
  for (const student of visibleStudents) {
    const entry = student.entries.find(e => e.eventId === selectedEventId);
    const g = entry?.group ?? 0;
    if (!groupMap[g]) groupMap[g] = [];
    groupMap[g].push(student);
  }
  const sortedGroups = Object.keys(groupMap).map(Number).sort((a, b) => a - b);

  // ── Distribute ──────────────────────────────────────────────────────────────
  const handleDistribute = () => {
    // Distribute only the currently visible (filtered) students
    const targets = visibleStudents;

    const hasExisting = targets.some(s => {
      const e = s.entries.find(e => e.eventId === selectedEventId);
      return e && e.group > 0;
    });
    const activeFilters = [filterPeriod ? `Period ${filterPeriod}` : "", filterGrade ? `Grade ${filterGrade}` : "", filterGender || ""].filter(Boolean).join(", ");
    if (hasExisting && !confirm(`Re-distribute${activeFilters ? ` (${activeFilters})` : ""}? This will overwrite existing ${groupLabel.toLowerCase()} assignments.`)) return;
    if (!event) return;

    const updated = distributeStudents(targets, event, strategy, method, value);
    const updatedStudents = state.students.map(s => {
      const u = updated.find(u => u.id === s.id);
      return u ?? s;
    });
    updateState({ students: updatedStudents });
    setDistributeOpen(false);
    toast({ title: `Distributed ${targets.length} athletes into ${groupLabel.toLowerCase()}s${activeFilters ? ` (${activeFilters})` : ""}` });
  };

  // ── Reassign ────────────────────────────────────────────────────────────────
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

  // ── Export CSV ──────────────────────────────────────────────────────────────
  const handleExport = async () => {
    if (!event) return;
    const periodLabel = filterPeriod ? `_period${filterPeriod}` : "";
    const gradeLabel = filterGrade ? `_grade${filterGrade}` : "";
    const genderLabel = filterGender ? `_${filterGender.toLowerCase()}` : "";
    const eventSlug = event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const date = new Date().toISOString().split("T")[0];
    const filename = `${eventSlug}${periodLabel}${gradeLabel}${genderLabel}_${groupLabel.toLowerCase()}s_${date}.csv`;

    const headers = ["Student ID", "Name", "Grade", "Gender", "Class Period", "Event", groupLabel, "Lane"];
    const data: string[][] = [];

    for (const g of sortedGroups) {
      const sorted = [...(groupMap[g] || [])].sort((a, b) => {
        const al = a.entries.find(e => e.eventId === selectedEventId)?.lane ?? 999;
        const bl = b.entries.find(e => e.eventId === selectedEventId)?.lane ?? 999;
        return al - bl;
      });
      for (const student of sorted) {
        const entry = student.entries.find(e => e.eventId === selectedEventId);
        data.push([
          student.id,
          student.name,
          student.grade,
          student.gender,
          student.period,
          event.name,
          String(g || ""),
          String(entry?.lane || ""),
        ]);
      }
    }

    const csv = generateCSV(headers, data);
    await saveFile(filename, new Blob([csv], { type: "text/csv" }));
  };

  if (state.events.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Heats</h1>
          <p className="text-muted-foreground mt-1 text-lg">Organize athletes into groups</p>
        </div>
        <div className="py-12 text-center text-muted-foreground font-bold uppercase">No events created yet.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Heats</h1>
          <p className="text-muted-foreground mt-1 text-lg">
            {visibleStudents.length} athlete{visibleStudents.length !== 1 ? "s" : ""}
            {filterPeriod ? ` · Per ${filterPeriod}` : ""}
            {filterGrade ? ` · Gr ${filterGrade}` : ""}
            {filterGender ? ` · ${filterGender}` : ""}
          </p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            className="font-bold uppercase flex-1 sm:flex-none"
            onClick={handleExport}
            disabled={!event || visibleStudents.length === 0}
            data-testid="button-export-heats"
          >
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
          <Button
            onClick={() => setDistributeOpen(true)}
            disabled={!event || visibleStudents.length === 0}
            className="font-bold uppercase flex-1 sm:flex-none"
            data-testid="button-auto-distribute"
          >
            <Shuffle className="mr-2 h-4 w-4" />
            Auto-Distribute
          </Button>
        </div>
      </div>

      {/* Event tabs */}
      <div className="flex flex-wrap gap-2">
        {state.events.map(ev => (
          <button
            key={ev.id}
            onClick={() => { setSelectedEventId(ev.id); setFilterPeriod(""); setFilterGrade(""); setFilterGender(""); }}
            data-testid={`button-event-tab-${ev.id}`}
            className={`px-4 py-2 rounded font-bold uppercase text-sm border transition-colors ${
              selectedEventId === ev.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {ev.name}
          </button>
        ))}
      </div>

      {/* Grade & Gender dropdowns */}
      {(grades.length > 1 || genders.length > 1) && (
        <div className="flex flex-wrap gap-2 items-center">
          {grades.length > 1 && (
            <select
              className="h-9 px-3 py-1 bg-card border border-border rounded-md font-bold text-xs uppercase"
              value={filterGrade}
              onChange={e => setFilterGrade(e.target.value)}
              data-testid="select-filter-grade"
            >
              <option value="">All Grades</option>
              {grades.map(g => (
                <option key={g} value={g}>Grade {g}</option>
              ))}
            </select>
          )}
          {genders.length > 1 && (
            <select
              className="h-9 px-3 py-1 bg-card border border-border rounded-md font-bold text-xs uppercase"
              value={filterGender}
              onChange={e => setFilterGender(e.target.value)}
              data-testid="select-filter-gender"
            >
              <option value="">All Genders</option>
              {genders.map(g => (
                <option key={g} value={g}>{g === "M" ? "Boys (M)" : g === "F" ? "Girls (F)" : g}</option>
              ))}
            </select>
          )}
          {(filterGrade || filterGender) && (
            <button
              onClick={() => { setFilterGrade(""); setFilterGender(""); }}
              className="text-xs font-bold uppercase text-muted-foreground hover:text-foreground px-2 py-1 rounded border border-border/50 hover:border-border transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Period filter tabs */}
      {periods.length > 1 && (
        <div className="flex flex-wrap gap-2 items-center" data-testid="period-filter-tabs">
          <span className="text-xs font-bold uppercase text-muted-foreground shrink-0">Period:</span>
          <button
            onClick={() => setFilterPeriod("")}
            className={`px-3 py-1.5 rounded text-xs font-bold uppercase border transition-colors ${
              filterPeriod === ""
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card border-border text-muted-foreground hover:text-foreground"
            }`}
            data-testid="tab-period-all"
          >
            All ({assignedStudents.length})
          </button>
          {periods.map(p => {
            const count = assignedStudents.filter(s => s.period === p).length;
            return (
              <button
                key={p}
                onClick={() => setFilterPeriod(p)}
                className={`px-3 py-1.5 rounded text-xs font-bold uppercase border transition-colors ${
                  filterPeriod === p
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card border-border text-muted-foreground hover:text-foreground"
                }`}
                data-testid={`tab-period-${p}`}
              >
                Per {p} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Distribute hint when no assignments yet */}
      {event && visibleStudents.length > 0 && sortedGroups.every(g => g === 0) && (
        <div className="py-6 text-center text-muted-foreground font-bold uppercase text-sm border border-dashed border-border rounded-xl">
          No {groupLabel.toLowerCase()}s assigned yet — use Auto-Distribute to get started
        </div>
      )}

      {event && visibleStudents.length === 0 && assignedStudents.length > 0 && (
        <div className="py-8 text-center text-muted-foreground font-bold uppercase">No athletes in this period.</div>
      )}

      {assignedStudents.length === 0 && event && (
        <div className="py-12 text-center text-muted-foreground font-bold uppercase">No athletes assigned to this event yet.</div>
      )}

      {/* Group cards */}
      {sortedGroups.length > 0 && event && sortedGroups.map(groupNum => (
        <div key={groupNum}>
          <div className="flex items-center gap-3 mb-3">
            <h2 className="text-lg font-black uppercase text-primary">
              {groupNum === 0 ? "Unassigned" : `${groupLabel} ${groupNum}`}
            </h2>
            <div className="flex-1 border-t border-border/50" />
            <span className="text-xs font-mono text-muted-foreground">{groupMap[groupNum]?.length ?? 0} athletes</span>
          </div>
          <div className="space-y-2">
            {(groupMap[groupNum] ?? [])
              .sort((a, b) => {
                const al = a.entries.find(e => e.eventId === selectedEventId)?.lane ?? 999;
                const bl = b.entries.find(e => e.eventId === selectedEventId)?.lane ?? 999;
                return al - bl;
              })
              .map(student => {
                const entry = student.entries.find(e => e.eventId === selectedEventId);
                return (
                  <Card key={student.id} className="bg-card" data-testid={`card-heat-student-${student.id}`}>
                    <CardContent className="p-3 flex items-center gap-3">
                      {entry?.lane ? (
                        <div className="w-8 h-8 rounded bg-secondary flex items-center justify-center font-black text-sm text-primary shrink-0">
                          {entry.lane}
                        </div>
                      ) : null}
                      <Avatar className="h-9 w-9 border border-border shrink-0">
                        <AvatarImage src={student.photo} />
                        <AvatarFallback className="bg-secondary text-primary font-bold text-xs">
                          {student.name.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold truncate">{student.name}</div>
                        <div className="text-xs font-mono text-muted-foreground">
                          {student.id} | Gr {student.grade}
                          {!filterPeriod && <span> | Per {student.period}</span>}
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

      {/* Auto-distribute dialog */}
      <Dialog open={distributeOpen} onOpenChange={setDistributeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="uppercase font-black">
              Auto-Distribute{filterPeriod ? ` · Period ${filterPeriod}` : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-2">
            {filterPeriod && (
              <div className="text-sm text-muted-foreground bg-secondary/50 rounded-lg px-4 py-2 font-mono">
                Distributing <strong className="text-foreground">{visibleStudents.length}</strong> athletes from Period {filterPeriod}
              </div>
            )}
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
                  ? `→ ${Math.ceil(visibleStudents.length / value)} ${groupLabel.toLowerCase()}(s) of up to ${value}`
                  : `→ ${value} ${groupLabel.toLowerCase()}(s) of ~${Math.ceil(visibleStudents.length / value)} each`}
              </p>
            </div>
            <Button onClick={handleDistribute} className="w-full font-bold uppercase h-12 text-base">
              Distribute {visibleStudents.length} Athletes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reassign dialog */}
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
