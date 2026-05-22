import { useState, useRef } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Save, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { computeBestMark, parseMark } from "@/lib/marks";
import { Student, EventEntry, Event } from "@/types";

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

  const handleMarkChange = (idx: number, val: string) => {
    const updated = [...marks];
    updated[idx] = val;
    setMarks(updated);
    setDirty(true);
  };

  const handleStatusChange = (val: string) => {
    setStatus(val);
    setDirty(true);
  };

  const handleSave = () => {
    onSave(student.id, marks, status || undefined);
    setDirty(false);
  };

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
                  onChange={e => handleMarkChange(i, e.target.value)}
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
            onChange={e => handleStatusChange(e.target.value)}
            data-testid={`select-status-${student.id}`}
          >
            <option value="">No Status</option>
            {settings.statusCodes.map(code => (
              <option key={code} value={code}>{code}</option>
            ))}
          </select>
          <Button
            size="sm"
            onClick={handleSave}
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

function rankStudents(students: Student[], event: Event): Array<{ student: Student; rank: number; bestMark?: string }> {
  const rows = students.map(student => {
    const entry = student.entries.find(e => e.eventId === event.id);
    return { student, entry };
  });

  const withMarks = rows.filter(r => r.entry?.bestMark && !r.entry.status);
  const withStatus = rows.filter(r => r.entry?.status);
  const noData = rows.filter(r => !r.entry?.bestMark && !r.entry?.status);

  withMarks.sort((a, b) => {
    const av = parseMark(a.entry!.bestMark!, event);
    const bv = parseMark(b.entry!.bestMark!, event);
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return event.scoringDirection === "lower" ? av - bv : bv - av;
  });

  return [
    ...withMarks.map((r, i) => ({ student: r.student, rank: i + 1, bestMark: r.entry?.bestMark })),
    ...noData.map(r => ({ student: r.student, rank: 0, bestMark: undefined })),
    ...withStatus.map(r => ({ student: r.student, rank: 0, bestMark: undefined })),
  ];
}

export default function Results() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<string>(state.events[0]?.id ?? "");
  const [filterGroup, setFilterGroup] = useState<string>("");
  const [showRanking, setShowRanking] = useState(false);

  const event = state.events.find(e => e.id === selectedEventId);
  const assignedStudents = event
    ? state.students.filter(s => s.entries.some(e => e.eventId === selectedEventId))
    : [];

  const groups = Array.from(new Set(assignedStudents.map(s => {
    const e = s.entries.find(e => e.eventId === selectedEventId);
    return e?.group ?? 0;
  }))).sort((a, b) => a - b);

  const filteredStudents = filterGroup === ""
    ? assignedStudents
    : assignedStudents.filter(s => {
        const e = s.entries.find(e => e.eventId === selectedEventId);
        return String(e?.group ?? 0) === filterGroup;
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Results</h1>
          <p className="text-muted-foreground mt-1 text-lg">Enter marks and scores</p>
        </div>
        <Button
          variant="outline"
          className="font-bold uppercase"
          onClick={() => setShowRanking(!showRanking)}
          data-testid="button-toggle-ranking"
        >
          {showRanking ? "Entry View" : "Ranking View"}
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {state.events.map(ev => (
          <button
            key={ev.id}
            onClick={() => { setSelectedEventId(ev.id); setFilterGroup(""); }}
            data-testid={`button-event-tab-${ev.id}`}
            className={`px-4 py-2 rounded font-bold uppercase text-sm border transition-colors ${selectedEventId === ev.id ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:text-foreground"}`}
          >
            {ev.name}
          </button>
        ))}
      </div>

      {event && groups.length > 1 && (
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs font-bold uppercase text-muted-foreground">Filter:</span>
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

      {!showRanking && event && filteredStudents.map(student => (
        <StudentRow
          key={student.id}
          student={student}
          event={event}
          settings={state.settings}
          onSave={handleSave}
        />
      ))}

      {showRanking && event && (
        <div className="space-y-2">
          {ranked.map(({ student, rank, bestMark }) => {
            const entry = student.entries.find(e => e.eventId === selectedEventId);
            return (
              <Card key={student.id} className="bg-card" data-testid={`card-rank-${student.id}`}>
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={`w-10 h-10 rounded flex items-center justify-center font-black text-lg shrink-0 ${rank === 1 ? "bg-yellow-500/20 text-yellow-400" : rank === 2 ? "bg-zinc-400/20 text-zinc-300" : rank === 3 ? "bg-orange-600/20 text-orange-400" : "bg-secondary text-muted-foreground"}`}>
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
                    <span className="px-2 py-1 rounded text-xs font-black uppercase bg-destructive/20 text-destructive border border-destructive/30">{entry.status}</span>
                  ) : bestMark ? (
                    <span className="font-black text-xl text-primary font-mono">{bestMark}</span>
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
