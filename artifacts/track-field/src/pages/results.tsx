import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Save, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { computeBestMark, parseMark, formatMark } from "@/lib/marks";
import { generateCSV } from "@/lib/csv";
import { saveFile } from "@/lib/saveFile";
import { Student, Event } from "@/types";

// ─── Per-student mark entry row ───────────────────────────────────────────────

function StudentRow({ student, event, settings, onSave }: {
  student: Student;
  event: Event;
  settings: { statusCodes: string[] };
  onSave: (studentId: string, marks: string[], status: string | undefined) => void;
}) {
  const entry = student.entries.find(e => e.eventId === event.id);
  const [marks, setMarks] = useState<string[]>(
    Array.from({ length: event.attemptsAllowed }, (_, i) => entry?.marks[i] ?? "")
  );
  const [status, setStatus] = useState<string>(entry?.status ?? "");
  const [dirty, setDirty] = useState(false);

  const liveBest = computeBestMark(marks.filter(m => m.trim() !== ""), event);
  const unitHint = event.unit === "time" ? "12.45 or 1:03.20" : event.unit === "feet-inches" ? "15-04  or  15 4.5" : "4.52";

  return (
    <Card className="bg-card" data-testid={`card-result-${student.id}`}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3 mb-3">
          <Avatar className="h-10 w-10 border border-border shrink-0">
            <AvatarImage src={student.photo} />
            <AvatarFallback className="bg-secondary text-primary font-bold text-xs">
              {student.name.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="font-bold truncate">{student.name}</div>
            <div className="text-xs font-mono text-muted-foreground">
              {student.id} | Gr {student.grade} | Per {student.period}
              {entry?.group ? ` | ${event.groupingType === "Heats" ? "H" : "F"}${entry.group}` : ""}
            </div>
          </div>
          <div className="text-right shrink-0">
            {status ? (
              <span className="inline-block px-2 py-1 rounded text-xs font-black uppercase bg-destructive/20 text-destructive border border-destructive/30">
                {status}
              </span>
            ) : liveBest ? (
              <span className="font-black text-xl text-primary font-mono">{liveBest}</span>
            ) : null}
          </div>
        </div>

        {!status && (
          <div className="grid gap-2 mb-3" style={{ gridTemplateColumns: `repeat(${Math.min(event.attemptsAllowed, 3)}, 1fr)` }}>
            {marks.map((mark, i) => (
              <div key={i}>
                <label className="text-xs font-bold uppercase text-muted-foreground block mb-1">
                  Attempt {i + 1}
                </label>
                <Input
                  value={mark}
                  onChange={e => {
                    const updated = [...marks];
                    updated[i] = e.target.value;
                    setMarks(updated);
                    setDirty(true);
                  }}
                  placeholder={unitHint}
                  className="font-mono h-11 text-base"
                  data-testid={`input-mark-${student.id}-${i}`}
                />
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <select
            className="h-10 px-3 py-2 bg-background border border-input rounded-md font-bold text-sm flex-1"
            value={status}
            onChange={e => { setStatus(e.target.value); setDirty(true); }}
            data-testid={`select-status-${student.id}`}
          >
            <option value="">No Status</option>
            {settings.statusCodes.map(code => (
              <option key={code} value={code}>{code}</option>
            ))}
          </select>
          <Button
            size="sm"
            onClick={() => { onSave(student.id, marks, status || undefined); setDirty(false); }}
            disabled={!dirty}
            className="font-bold uppercase px-5 h-10"
            data-testid={`button-save-marks-${student.id}`}
          >
            <Save size={14} className="mr-1" />
            Save
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Ranking helpers ──────────────────────────────────────────────────────────

function rankStudents(students: Student[], event: Event) {
  const withMarks = students.filter(s => {
    const e = s.entries.find(e => e.eventId === event.id);
    return e?.bestMark && !e.status;
  });
  const withStatus = students.filter(s => {
    const e = s.entries.find(e => e.eventId === event.id);
    return !!e?.status;
  });
  const noData = students.filter(s => {
    const e = s.entries.find(e => e.eventId === event.id);
    return !e?.bestMark && !e?.status;
  });

  withMarks.sort((a, b) => {
    const av = parseMark(a.entries.find(e => e.eventId === event.id)!.bestMark!, event);
    const bv = parseMark(b.entries.find(e => e.eventId === event.id)!.bestMark!, event);
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return event.scoringDirection === "lower" ? av - bv : bv - av;
  });

  return [
    ...withMarks.map((s, i) => ({ student: s, rank: i + 1 })),
    ...noData.map(s => ({ student: s, rank: 0 })),
    ...withStatus.map(s => ({ student: s, rank: 0 })),
  ];
}

function normaliseMark(raw: string | undefined, event: Event): string {
  if (!raw) return "";
  const val = parseMark(raw, event);
  return val !== null ? formatMark(val, event) : raw;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Results() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<string>(state.events[0]?.id ?? "");
  const [filterPeriod, setFilterPeriod] = useState<string>("");
  const [filterGroup, setFilterGroup] = useState<string>("");
  const [filterGrade, setFilterGrade] = useState<string>("");
  const [filterGender, setFilterGender] = useState<string>("");
  const [showRanking, setShowRanking] = useState(false);

  const event = state.events.find(e => e.id === selectedEventId);

  // All students assigned to this event
  const assignedStudents = event
    ? state.students.filter(s => s.entries.some(e => e.eventId === selectedEventId))
    : [];

  // Distinct periods from assigned students
  const periods = Array.from(new Set(assignedStudents.map(s => s.period).filter(Boolean))).sort();

  // Distinct grades and genders
  const grades = Array.from(new Set(assignedStudents.map(s => s.grade).filter(Boolean))).sort();
  const genders = Array.from(new Set(assignedStudents.map(s => s.gender).filter(Boolean))).sort();

  // Distinct heats/flights
  const groups = Array.from(new Set(
    assignedStudents.map(s => s.entries.find(e => e.eventId === selectedEventId)?.group ?? 0)
  )).sort((a, b) => a - b);

  // Apply all filters
  const filteredStudents = assignedStudents.filter(s => {
    if (filterPeriod && s.period !== filterPeriod) return false;
    if (filterGrade && s.grade !== filterGrade) return false;
    if (filterGender && s.gender !== filterGender) return false;
    if (filterGroup) {
      const g = s.entries.find(e => e.eventId === selectedEventId)?.group ?? 0;
      if (String(g) !== filterGroup) return false;
    }
    return true;
  });

  const handleSave = (studentId: string, marks: string[], status: string | undefined) => {
    if (!event) return;
    const updated = state.students.map(s => {
      if (s.id !== studentId) return s;
      const entries = s.entries.map(e => {
        if (e.eventId !== selectedEventId) return e;
        const validMarks = marks.filter(m => m.trim() !== "");
        const best = status ? undefined : computeBestMark(validMarks, event);
        return { ...e, marks, bestMark: best, status };
      });
      return { ...s, entries };
    });
    updateState({ students: updated });
    toast({ title: "Marks saved" });
  };

  const handleExport = async () => {
    if (!event) return;
    const periodLabel = filterPeriod ? `_period${filterPeriod}` : "";
    const gradeLabel = filterGrade ? `_grade${filterGrade}` : "";
    const genderLabel = filterGender ? `_${filterGender.toLowerCase()}` : "";
    const eventSlug = event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const date = new Date().toISOString().split("T")[0];
    const filename = `${eventSlug}${periodLabel}${gradeLabel}${genderLabel}_results_${date}.csv`;

    // Build attempt headers dynamically
    const attemptHeaders = Array.from({ length: event.attemptsAllowed }, (_, i) => `Attempt ${i + 1}`);
    const headers = ["Student ID", "Name", "Grade", "Gender", "Class Period", "Event", "Heat/Flight", ...attemptHeaders, "Best Mark", "Status"];

    const ranked = rankStudents(filteredStudents, event);
    const data = ranked.map(({ student }) => {
      const entry = student.entries.find(e => e.eventId === selectedEventId);
      const attempts = Array.from({ length: event.attemptsAllowed }, (_, i) =>
        normaliseMark(entry?.marks[i], event)
      );
      return [
        student.id,
        student.name,
        student.grade,
        student.gender,
        student.period,
        event.name,
        String(entry?.group || ""),
        ...attempts,
        normaliseMark(entry?.bestMark, event),
        entry?.status ?? "",
      ];
    });

    const csv = generateCSV(headers, data);
    await saveFile(filename, new Blob([csv], { type: "text/csv" }));
  };

  const ranked = event ? rankStudents(filteredStudents, event) : [];

  if (state.events.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Results</h1>
          <p className="text-muted-foreground mt-1 text-lg">Enter marks and scores</p>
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
          <h1 className="text-3xl font-black tracking-tight uppercase">Results</h1>
          <p className="text-muted-foreground mt-1 text-lg">
            {filteredStudents.length} athlete{filteredStudents.length !== 1 ? "s" : ""}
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
            disabled={!event || filteredStudents.length === 0}
            data-testid="button-export-results"
          >
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
          <Button
            variant="outline"
            className="font-bold uppercase flex-1 sm:flex-none"
            onClick={() => setShowRanking(!showRanking)}
            data-testid="button-toggle-ranking"
          >
            {showRanking ? "Entry View" : "Ranking View"}
          </Button>
        </div>
      </div>

      {/* Event tabs */}
      <div className="flex flex-wrap gap-2">
        {state.events.map(ev => (
          <button
            key={ev.id}
            onClick={() => { setSelectedEventId(ev.id); setFilterGroup(""); setFilterPeriod(""); setFilterGrade(""); setFilterGender(""); }}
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

      {/* Period filter tabs — only shown when there are multiple periods */}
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

      {/* Heat/flight filter */}
      {event && groups.length > 1 && (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs font-bold uppercase text-muted-foreground shrink-0">
            {event.groupingType === "Heats" ? "Heat" : "Flight"}:
          </span>
          <button
            onClick={() => setFilterGroup("")}
            className={`px-3 py-1.5 rounded text-xs font-bold uppercase border transition-colors ${filterGroup === "" ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground"}`}
          >
            All
          </button>
          {groups.map(g => (
            <button
              key={g}
              onClick={() => setFilterGroup(String(g))}
              className={`px-3 py-1.5 rounded text-xs font-bold uppercase border transition-colors ${filterGroup === String(g) ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground"}`}
              data-testid={`button-filter-group-${g}`}
            >
              {event.groupingType === "Heats" ? "Heat" : "Flight"} {g}
            </button>
          ))}
        </div>
      )}

      {event && assignedStudents.length === 0 && (
        <div className="py-12 text-center text-muted-foreground font-bold uppercase">No athletes assigned to this event.</div>
      )}

      {event && filteredStudents.length === 0 && assignedStudents.length > 0 && (
        <div className="py-8 text-center text-muted-foreground font-bold uppercase">No athletes match the current filter.</div>
      )}

      {/* Entry view */}
      {!showRanking && event && filteredStudents.map(student => (
        <StudentRow
          key={`${student.id}-${selectedEventId}`}
          student={student}
          event={event}
          settings={state.settings}
          onSave={handleSave}
        />
      ))}

      {/* Ranking view */}
      {showRanking && event && (
        <div className="space-y-2">
          {ranked.map(({ student, rank }) => {
            const entry = student.entries.find(e => e.eventId === selectedEventId);
            const displayBest = normaliseMark(entry?.bestMark, event);
            return (
              <Card key={student.id} className="bg-card" data-testid={`card-rank-${student.id}`}>
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={`w-10 h-10 rounded flex items-center justify-center font-black text-lg shrink-0 ${
                    rank === 1 ? "bg-yellow-500/20 text-yellow-400" :
                    rank === 2 ? "bg-zinc-400/20 text-zinc-300" :
                    rank === 3 ? "bg-orange-600/20 text-orange-400" :
                    "bg-secondary text-muted-foreground"
                  }`}>
                    {rank > 0 ? rank : "—"}
                  </div>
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
                  {entry?.status ? (
                    <span className="px-2 py-1 rounded text-xs font-black uppercase bg-destructive/20 text-destructive border border-destructive/30">
                      {entry.status}
                    </span>
                  ) : displayBest ? (
                    <span className="font-black text-xl text-primary font-mono">{displayBest}</span>
                  ) : (
                    <span className="text-muted-foreground text-sm font-mono">—</span>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
