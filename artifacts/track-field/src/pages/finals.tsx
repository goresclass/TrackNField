import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Download, Star, Zap, Users } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { parseMark, formatMark } from "@/lib/marks";
import { generateCSV } from "@/lib/csv";
import { Student, Event } from "@/types";

function displayMark(rawMark: string | undefined, event: Event): string {
  if (!rawMark) return "";
  const val = parseMark(rawMark, event);
  return val !== null ? formatMark(val, event) : rawMark;
}

function getRankedRows(students: Student[], event: Event) {
  const withMarks = students.filter(s => {
    const e = s.entries.find(e => e.eventId === event.id);
    return e?.bestMark && !e.status;
  });
  const withStatus = students.filter(s => {
    const e = s.entries.find(e => e.eventId === event.id);
    return !!e?.status && !e.bestMark;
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

export default function Finals() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<string>(state.events[0]?.id ?? "");
  const [showFinalistsOnly, setShowFinalistsOnly] = useState(false);
  const [autoN, setAutoN] = useState(8);

  const event = state.events.find(e => e.id === selectedEventId);
  const assignedStudents = event
    ? state.students.filter(s => s.entries.some(e => e.eventId === selectedEventId))
    : [];

  const ranked = event ? getRankedRows(assignedStudents, event) : [];
  const finalistCount = assignedStudents.filter(s =>
    s.entries.find(e => e.eventId === selectedEventId)?.finalist
  ).length;

  const visibleRows = showFinalistsOnly
    ? ranked.filter(({ student }) => student.entries.find(e => e.eventId === selectedEventId)?.finalist)
    : ranked;

  // ── Toggle a single student as finalist ──────────────────────────────────
  const toggleFinalist = (studentId: string) => {
    const updated = state.students.map(s => {
      if (s.id !== studentId) return s;
      const entries = s.entries.map(e =>
        e.eventId === selectedEventId ? { ...e, finalist: !e.finalist } : e
      );
      return { ...s, entries };
    });
    updateState({ students: updated });
  };

  // ── Auto-select top N ranked athletes ────────────────────────────────────
  const handleAutoSelect = () => {
    const topIds = new Set(
      ranked
        .filter(r => r.rank > 0)
        .slice(0, autoN)
        .map(r => r.student.id)
    );
    const updated = state.students.map(s => {
      const hasEntry = s.entries.some(e => e.eventId === selectedEventId);
      if (!hasEntry) return s;
      const entries = s.entries.map(e =>
        e.eventId === selectedEventId ? { ...e, finalist: topIds.has(s.id) } : e
      );
      return { ...s, entries };
    });
    updateState({ students: updated });
    toast({ title: `Top ${topIds.size} athletes selected as finalists` });
  };

  // ── Clear all finalists for this event ───────────────────────────────────
  const handleClearAll = () => {
    const updated = state.students.map(s => ({
      ...s,
      entries: s.entries.map(e =>
        e.eventId === selectedEventId ? { ...e, finalist: false } : e
      ),
    }));
    updateState({ students: updated });
    toast({ title: "Finalists cleared" });
  };

  // ── Export finalists CSV ─────────────────────────────────────────────────
  const handleExport = () => {
    if (!event) return;
    const finalists = ranked.filter(({ student }) =>
      student.entries.find(e => e.eventId === selectedEventId)?.finalist
    );
    const source = finalists.length > 0 ? finalists : ranked;
    const eventSlug = event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const date = new Date().toISOString().split("T")[0];
    const filename = `${eventSlug}_finals_${date}.csv`;

    const headers = ["Qualifier Rank", "Student ID", "Name", "Grade", "Gender", "Class Period", "Event", "Qualifying Mark"];
    const data = source.map(({ student, rank }) => {
      const entry = student.entries.find(e => e.eventId === selectedEventId);
      return [
        rank > 0 ? String(rank) : "",
        student.id,
        student.name,
        student.grade,
        student.gender,
        student.period,
        event.name,
        displayMark(entry?.bestMark, event),
      ];
    });

    const csv = generateCSV(headers, data);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (state.events.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Finals</h1>
          <p className="text-muted-foreground mt-1 text-lg">Select qualifiers for the finals competition</p>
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
          <h1 className="text-3xl font-black tracking-tight uppercase">Finals</h1>
          <p className="text-muted-foreground mt-1 text-lg">
            {finalistCount > 0
              ? <><span className="text-primary font-black">{finalistCount}</span> qualifier{finalistCount !== 1 ? "s" : ""} selected · {assignedStudents.length} athletes</>
              : <>{assignedStudents.length} athletes across all periods</>
            }
          </p>
        </div>
        <Button
          variant="outline"
          className="font-bold uppercase w-full sm:w-auto"
          onClick={handleExport}
          disabled={!event || assignedStudents.length === 0}
          data-testid="button-export-finals"
        >
          <Download className="mr-2 h-4 w-4" />
          Export Finals CSV
        </Button>
      </div>

      {/* Event tabs */}
      <div className="flex flex-wrap gap-2">
        {state.events.map(ev => {
          const count = state.students.filter(s =>
            s.entries.find(e => e.eventId === ev.id)?.finalist
          ).length;
          return (
            <button
              key={ev.id}
              onClick={() => setSelectedEventId(ev.id)}
              data-testid={`button-event-tab-${ev.id}`}
              className={`px-4 py-2 rounded font-bold uppercase text-sm border transition-colors flex items-center gap-2 ${
                selectedEventId === ev.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {ev.name}
              {count > 0 && (
                <span className={`text-xs font-black px-1.5 py-0.5 rounded ${selectedEventId === ev.id ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary/20 text-primary"}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Controls */}
      {event && assignedStudents.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          {/* Auto-select */}
          <div className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 py-2">
            <Zap size={14} className="text-primary shrink-0" />
            <span className="text-xs font-bold uppercase text-muted-foreground">Top</span>
            <Input
              type="number"
              min={1}
              max={ranked.filter(r => r.rank > 0).length}
              value={autoN}
              onChange={e => setAutoN(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-14 h-7 text-sm font-bold text-center px-1"
            />
            <Button
              size="sm"
              className="font-bold uppercase h-7 px-3 text-xs"
              onClick={handleAutoSelect}
              data-testid="button-auto-select"
            >
              Auto-Select
            </Button>
          </div>

          {/* View toggle */}
          <div className="flex rounded-lg border border-border overflow-hidden">
            <button
              onClick={() => setShowFinalistsOnly(false)}
              className={`px-3 py-2 text-xs font-bold uppercase transition-colors flex items-center gap-1.5 ${!showFinalistsOnly ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"}`}
            >
              <Users size={12} /> All ({ranked.length})
            </button>
            <button
              onClick={() => setShowFinalistsOnly(true)}
              className={`px-3 py-2 text-xs font-bold uppercase transition-colors flex items-center gap-1.5 ${showFinalistsOnly ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"}`}
              data-testid="button-finalists-only"
            >
              <Star size={12} /> Finalists ({finalistCount})
            </button>
          </div>

          {/* Clear */}
          {finalistCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs font-bold uppercase text-muted-foreground hover:text-destructive"
              onClick={handleClearAll}
              data-testid="button-clear-finalists"
            >
              Clear All
            </Button>
          )}
        </div>
      )}

      {/* Empty states */}
      {event && assignedStudents.length === 0 && (
        <div className="py-12 text-center text-muted-foreground font-bold uppercase">
          No athletes assigned to this event yet.
        </div>
      )}
      {showFinalistsOnly && finalistCount === 0 && (
        <div className="py-8 text-center text-muted-foreground font-bold uppercase text-sm border border-dashed border-border rounded-xl">
          No finalists selected yet — tap the star on any athlete or use Auto-Select.
        </div>
      )}

      {/* Athlete list */}
      {event && visibleRows.length > 0 && (
        <div className="space-y-2">
          {visibleRows.map(({ student, rank }) => {
            const entry = student.entries.find(e => e.eventId === selectedEventId);
            const isFinalist = entry?.finalist ?? false;
            const mark = displayMark(entry?.bestMark, event);

            return (
              <Card
                key={student.id}
                className={`transition-all ${isFinalist ? "border-primary/60 bg-primary/5" : "bg-card"}`}
                data-testid={`card-finalist-${student.id}`}
              >
                <CardContent className="p-3 flex items-center gap-3">
                  {/* Rank badge */}
                  <div className={`w-9 h-9 rounded flex items-center justify-center font-black text-sm shrink-0 ${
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
                      {student.id} | Gr {student.grade} | Per {student.period} | {student.gender}
                    </div>
                  </div>

                  {/* Mark / status */}
                  <div className="shrink-0 text-right min-w-[56px]">
                    {entry?.status ? (
                      <span className="px-2 py-1 rounded text-xs font-black uppercase bg-destructive/20 text-destructive border border-destructive/30">
                        {entry.status}
                      </span>
                    ) : mark ? (
                      <span className="font-black text-lg text-primary font-mono">{mark}</span>
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </div>

                  {/* Finalist toggle */}
                  <button
                    onClick={() => toggleFinalist(student.id)}
                    className={`w-10 h-10 rounded-md border flex items-center justify-center transition-all shrink-0 ${
                      isFinalist
                        ? "bg-primary border-primary text-primary-foreground"
                        : "bg-card border-border text-muted-foreground hover:border-primary/50 hover:text-primary"
                    }`}
                    title={isFinalist ? "Remove from finals" : "Add to finals"}
                    data-testid={`button-toggle-finalist-${student.id}`}
                  >
                    <Star size={16} fill={isFinalist ? "currentColor" : "none"} />
                  </button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
