import { useState } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Download } from "lucide-react";
import { parseMark, formatMark } from "@/lib/marks";
import { generateCSV } from "@/lib/csv";
import { Student, Event } from "@/types";

interface RankRow {
  rank: number;
  student: Student;
  eventName: string;
  eventId: string;
  event: Event;
  group: number;
  bestMark?: string;   // raw stored value
  status?: string;
}

/** Re-parse and re-format a stored mark so it always uses the current display format. */
function displayMark(rawMark: string | undefined, event: Event): string | undefined {
  if (!rawMark) return undefined;
  const val = parseMark(rawMark, event);
  if (val === null) return rawMark; // fallback: show as-is
  return formatMark(val, event);
}

export default function Rankings() {
  const { state } = useAppState();
  const [filterEventId, setFilterEventId] = useState<string>("");
  const [filterGrade, setFilterGrade] = useState<string>("");
  const [filterGender, setFilterGender] = useState<string>("");
  const [filterPeriod, setFilterPeriod] = useState<string>("");

  const grades = Array.from(new Set(state.students.map(s => s.grade).filter(Boolean))).sort();
  const genders = Array.from(new Set(state.students.map(s => s.gender).filter(Boolean))).sort();
  const periods = Array.from(new Set(state.students.map(s => s.period).filter(Boolean))).sort();

  const eventsToShow = filterEventId ? state.events.filter(e => e.id === filterEventId) : state.events;

  let allRows: RankRow[] = [];

  for (const event of eventsToShow) {
    const students = state.students.filter(s => {
      const hasEntry = s.entries.some(e => e.eventId === event.id);
      if (!hasEntry) return false;
      if (filterGrade && s.grade !== filterGrade) return false;
      if (filterGender && s.gender !== filterGender) return false;
      if (filterPeriod && s.period !== filterPeriod) return false;
      return true;
    });

    const withMarks = students.filter(s => {
      const e = s.entries.find(e => e.eventId === event.id);
      return e?.bestMark && !e.status;
    });
    const withStatus = students.filter(s => {
      const e = s.entries.find(e => e.eventId === event.id);
      return e?.status;
    });
    const noData = students.filter(s => {
      const e = s.entries.find(e => e.eventId === event.id);
      return !e?.bestMark && !e?.status;
    });

    withMarks.sort((a, b) => {
      const ae = a.entries.find(e => e.eventId === event.id)!;
      const be = b.entries.find(e => e.eventId === event.id)!;
      const av = parseMark(ae.bestMark!, event);
      const bv = parseMark(be.bestMark!, event);
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return event.scoringDirection === "lower" ? av - bv : bv - av;
    });

    withMarks.forEach((s, i) => {
      const entry = s.entries.find(e => e.eventId === event.id)!;
      allRows.push({ rank: i + 1, student: s, eventName: event.name, eventId: event.id, event, group: entry.group, bestMark: entry.bestMark, status: entry.status });
    });
    noData.forEach(s => {
      const entry = s.entries.find(e => e.eventId === event.id)!;
      allRows.push({ rank: 0, student: s, eventName: event.name, eventId: event.id, event, group: entry.group, bestMark: undefined, status: undefined });
    });
    withStatus.forEach(s => {
      const entry = s.entries.find(e => e.eventId === event.id)!;
      allRows.push({ rank: 0, student: s, eventName: event.name, eventId: event.id, event, group: entry.group, bestMark: undefined, status: entry.status });
    });
  }

  const handleExport = () => {
    const event = state.events.find(e => e.id === filterEventId);
    const eventSlug = event ? event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "all-events";
    const gradeSlug = filterGrade ? `_grade${filterGrade}` : "";
    const genderSlug = filterGender ? `_${filterGender.toLowerCase()}` : "";
    const date = new Date().toISOString().split("T")[0];
    const filename = `${eventSlug}${gradeSlug}${genderSlug}_${date}.csv`;

    const headers = ["Student ID", "Name", "Grade", "Gender", "Class Period", "Event", "Heat/Flight", "Best Mark", "Place/Rank", "Status"];
    const data = allRows.map(row => [
      row.student.id,
      row.student.name,
      row.student.grade,
      row.student.gender,
      row.student.period,
      row.eventName,
      String(row.group || ""),
      displayMark(row.bestMark, row.event) ?? "",
      row.rank > 0 ? String(row.rank) : "",
      row.status ?? "",
    ]);

    const csv = generateCSV(headers, data);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Rankings</h1>
          <p className="text-muted-foreground mt-1 text-lg">{allRows.length} entries</p>
        </div>
        <Button
          onClick={handleExport}
          variant="outline"
          className="font-bold uppercase"
          data-testid="button-export-csv"
        >
          <Download className="mr-2 h-4 w-4" />
          Export CSV
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          className="h-10 px-3 py-2 bg-card border border-border rounded-md font-medium text-sm"
          value={filterEventId}
          onChange={e => setFilterEventId(e.target.value)}
          data-testid="select-filter-event"
        >
          <option value="">All Events</option>
          {state.events.map(ev => (
            <option key={ev.id} value={ev.id}>{ev.name}</option>
          ))}
        </select>
        <select
          className="h-10 px-3 py-2 bg-card border border-border rounded-md font-medium text-sm"
          value={filterGrade}
          onChange={e => setFilterGrade(e.target.value)}
        >
          <option value="">All Grades</option>
          {grades.map(g => <option key={g} value={g}>Grade {g}</option>)}
        </select>
        <select
          className="h-10 px-3 py-2 bg-card border border-border rounded-md font-medium text-sm"
          value={filterGender}
          onChange={e => setFilterGender(e.target.value)}
        >
          <option value="">All Genders</option>
          {genders.map(g => <option key={g} value={g}>{g}</option>)}
        </select>
        <select
          className="h-10 px-3 py-2 bg-card border border-border rounded-md font-medium text-sm"
          value={filterPeriod}
          onChange={e => setFilterPeriod(e.target.value)}
        >
          <option value="">All Periods</option>
          {periods.map(p => <option key={p} value={p}>Period {p}</option>)}
        </select>
      </div>

      {allRows.length === 0 && (
        <div className="py-12 text-center text-muted-foreground font-bold uppercase">
          No results to show. Enter marks in the Results page first.
        </div>
      )}

      {eventsToShow.map(event => {
        const eventRows = allRows.filter(r => r.eventId === event.id);
        if (eventRows.length === 0) return null;
        return (
          <div key={event.id}>
            <h2 className="text-base font-black uppercase mb-3 text-primary border-b border-border pb-2">
              {event.name} <span className="text-muted-foreground font-mono text-xs ml-2">({event.category} — {event.scoringDirection === "lower" ? "lower is better" : "higher is better"})</span>
            </h2>
            <div className="space-y-2">
              {eventRows.map(row => (
                <Card key={`${row.student.id}-${row.eventId}`} className="bg-card" data-testid={`card-ranking-${row.student.id}-${row.eventId}`}>
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className={`w-9 h-9 rounded flex items-center justify-center font-black text-base shrink-0 ${row.rank === 1 ? "bg-yellow-500/20 text-yellow-400" : row.rank === 2 ? "bg-zinc-400/20 text-zinc-300" : row.rank === 3 ? "bg-orange-600/20 text-orange-400" : "bg-secondary text-muted-foreground"}`}>
                      {row.rank > 0 ? row.rank : "—"}
                    </div>
                    <Avatar className="h-9 w-9 border border-border shrink-0">
                      <AvatarImage src={row.student.photo} />
                      <AvatarFallback className="bg-secondary text-primary font-bold text-xs">
                        {row.student.name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold truncate">{row.student.name}</div>
                      <div className="text-xs font-mono text-muted-foreground">
                        Gr {row.student.grade} | {row.student.gender} | Per {row.student.period}
                        {row.group > 0 ? ` | ${event.groupingType === "Heats" ? "H" : "F"}${row.group}` : ""}
                      </div>
                    </div>
                    {row.status ? (
                      <span className="px-2 py-1 rounded text-xs font-black uppercase bg-destructive/20 text-destructive border border-destructive/30">
                        {row.status}
                      </span>
                    ) : row.bestMark ? (
                      <span className="font-black text-xl text-primary font-mono">{displayMark(row.bestMark, row.event)}</span>
                    ) : (
                      <span className="text-muted-foreground text-sm font-mono">—</span>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
