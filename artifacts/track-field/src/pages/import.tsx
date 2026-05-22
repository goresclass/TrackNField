import { useState, useRef } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Upload, CheckCircle, AlertCircle, X, Users, Trophy, Layers, ImagePlus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { parseCSVRow } from "@/lib/csv";
import { computeBestMark } from "@/lib/marks";
import { Student, Event } from "@/types";

// ─── Shared helpers ───────────────────────────────────────────────────────────

function detectCategory(name: string): "Track" | "Field" {
  const n = name.toLowerCase();
  if (/sprint|dash|relay|hurdle|run|mile|walk|meter|metres/.test(n)) return "Track";
  if (/jump|throw|shot|discus|vault|pole|high|long|triple|put|javelin|hammer|weight/.test(n)) return "Field";
  return "Track";
}

function generateEventId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || `event-${Date.now()}`;
}

// ─── Summary types ────────────────────────────────────────────────────────────

interface RosterSummary {
  kind: "roster";
  totalRows: number;
  studentsAdded: number;
  studentsUpdated: number;
  eventsCreated: number;
  skipped: Array<{ row: number; reason: string }>;
}

interface ResultsSummary {
  kind: "results";
  totalRows: number;
  marksUpdated: number;
  studentsNotFound: number;
  eventsNotFound: number;
  skipped: Array<{ row: number; reason: string }>;
}

interface HeatsSummary {
  kind: "heats";
  totalRows: number;
  assignmentsUpdated: number;
  studentsNotFound: number;
  eventsNotFound: number;
  skipped: Array<{ row: number; reason: string }>;
}

type ImportSummary = RosterSummary | ResultsSummary | HeatsSummary;

// ─── Heats/Flights CSV importer ───────────────────────────────────────────────
// Detects: Student ID + Event + (Heat OR Flight OR Heat/Flight) + Lane columns,
// NO Attempt columns.

function isHeatsCSV(headers: string[]): boolean {
  const hasAttempt = headers.some(h => /^attempt\s*\d+$/.test(h));
  if (hasAttempt) return false;
  const hasGroupCol = headers.some(h => ["heat", "flight", "heat/flight"].includes(h));
  const hasLane = headers.includes("lane");
  const hasId = headers.some(h => ["student id", "studentid", "id", "student_id"].includes(h));
  return hasGroupCol && hasLane && hasId;
}

function processHeatsCSV(
  lines: string[],
  headers: string[],
  students: Student[],
  events: Event[]
): { updatedStudents: Student[]; summary: HeatsSummary } {
  const getCol = (row: string[], names: string[]) => {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx >= 0) return row[idx]?.trim() ?? "";
    }
    return "";
  };

  const summary: HeatsSummary = {
    kind: "heats",
    totalRows: lines.length - 1,
    assignmentsUpdated: 0,
    studentsNotFound: 0,
    eventsNotFound: 0,
    skipped: [],
  };

  const updatedStudents: Student[] = students.map(s => ({
    ...s,
    entries: s.entries.map(e => ({ ...e })),
  }));

  for (let i = 1; i < lines.length; i++) {
    const row = parseCSVRow(lines[i]);
    if (row.every(c => c === "")) continue;

    const studentId = getCol(row, ["student id", "studentid", "id", "student_id"]);
    const eventName = getCol(row, ["event"]);
    const groupVal = getCol(row, ["heat/flight", "heat", "flight"]);
    const laneVal = getCol(row, ["lane"]);

    if (!studentId) {
      summary.skipped.push({ row: i + 1, reason: "Missing Student ID" });
      continue;
    }

    const studentIdx = updatedStudents.findIndex(s => s.id === studentId);
    if (studentIdx === -1) {
      summary.studentsNotFound++;
      summary.skipped.push({ row: i + 1, reason: `Student ID "${studentId}" not found` });
      continue;
    }

    let event: Event | undefined;
    if (eventName) {
      const evId = generateEventId(eventName);
      event = events.find(e => e.id === evId || e.name.toLowerCase() === eventName.toLowerCase());
    }
    if (!event && events.length === 1) event = events[0];
    if (!event) {
      summary.eventsNotFound++;
      summary.skipped.push({ row: i + 1, reason: eventName ? `Event "${eventName}" not found` : "No Event column and multiple events exist" });
      continue;
    }

    const student = updatedStudents[studentIdx];
    let entryIdx = student.entries.findIndex(e => e.eventId === event!.id);
    if (entryIdx === -1) {
      student.entries.push({ eventId: event.id, group: 0, marks: [] });
      entryIdx = student.entries.length - 1;
    }

    const entry = student.entries[entryIdx];
    if (groupVal) {
      const g = parseInt(groupVal);
      if (!isNaN(g) && g > 0) entry.group = g;
    }
    if (laneVal) {
      const l = parseInt(laneVal);
      if (!isNaN(l) && l > 0) entry.lane = l;
    }

    summary.assignmentsUpdated++;
  }

  return { updatedStudents, summary };
}

// ─── Results CSV importer ─────────────────────────────────────────────────────
// Detects headers: Student ID + Event + at least one "Attempt N" column.

function isResultsCSV(headers: string[]): boolean {
  const hasAttempt = headers.some(h => /^attempt\s*\d+$/.test(h));
  const hasEvent = headers.includes("event");
  const hasId = headers.some(h => ["student id", "studentid", "id", "student_id"].includes(h));
  return hasAttempt && (hasEvent || hasId);
}

function processResultsCSV(
  lines: string[],
  headers: string[],
  students: Student[],
  events: Event[]
): { updatedStudents: Student[]; summary: ResultsSummary } {
  const getCol = (row: string[], names: string[]) => {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx >= 0) return row[idx]?.trim() ?? "";
    }
    return "";
  };

  // Find all attempt column indices in order
  const attemptIndices: number[] = [];
  for (let i = 1; i <= 20; i++) {
    const idx = headers.indexOf(`attempt ${i}`);
    if (idx >= 0) attemptIndices.push(idx);
  }

  const summary: ResultsSummary = {
    kind: "results",
    totalRows: lines.length - 1,
    marksUpdated: 0,
    studentsNotFound: 0,
    eventsNotFound: 0,
    skipped: [],
  };

  // Deep-clone students
  const updatedStudents: Student[] = students.map(s => ({
    ...s,
    entries: s.entries.map(e => ({ ...e, marks: [...e.marks] })),
  }));

  for (let i = 1; i < lines.length; i++) {
    const row = parseCSVRow(lines[i]);
    if (row.every(c => c === "")) continue;

    const studentId = getCol(row, ["student id", "studentid", "id", "student_id"]);
    const eventName = getCol(row, ["event"]);
    const statusVal = getCol(row, ["status"]);
    const heatFlight = getCol(row, ["heat/flight", "heat", "flight"]);

    if (!studentId) {
      summary.skipped.push({ row: i + 1, reason: "Missing Student ID" });
      continue;
    }

    const studentIdx = updatedStudents.findIndex(s => s.id === studentId);
    if (studentIdx === -1) {
      summary.studentsNotFound++;
      summary.skipped.push({ row: i + 1, reason: `Student ID "${studentId}" not found in roster` });
      continue;
    }

    // Match event — by name if column present, otherwise by existing single entry
    let event: Event | undefined;
    if (eventName) {
      const evId = generateEventId(eventName);
      event = events.find(e => e.id === evId || e.name.toLowerCase() === eventName.toLowerCase());
    }
    if (!event && events.length === 1) {
      event = events[0]; // unambiguous
    }
    if (!event) {
      summary.eventsNotFound++;
      summary.skipped.push({ row: i + 1, reason: eventName ? `Event "${eventName}" not found` : "No Event column and multiple events exist" });
      continue;
    }

    // Read attempt values from the row
    const marks = attemptIndices.map(idx => row[idx]?.trim() ?? "");

    // Ensure student has an entry for this event
    const student = updatedStudents[studentIdx];
    let entryIdx = student.entries.findIndex(e => e.eventId === event!.id);
    if (entryIdx === -1) {
      student.entries.push({ eventId: event.id, group: parseInt(heatFlight) || 0, marks: [] });
      entryIdx = student.entries.length - 1;
    }

    const entry = student.entries[entryIdx];

    // Update group if provided
    if (heatFlight) {
      const g = parseInt(heatFlight);
      if (!isNaN(g) && g > 0) entry.group = g;
    }

    // Write marks (skip blanks but preserve positions)
    const hasAnyMark = marks.some(m => m !== "");
    if (hasAnyMark) {
      entry.marks = marks;
      const validMarks = marks.filter(m => m !== "");
      entry.bestMark = statusVal ? undefined : computeBestMark(validMarks, event);
    }

    // Write status
    if (statusVal) {
      entry.status = statusVal;
      entry.bestMark = undefined;
    } else if (hasAnyMark) {
      entry.status = undefined;
    }

    summary.marksUpdated++;
  }

  return { updatedStudents, summary };
}

// ─── Roster CSV importer ──────────────────────────────────────────────────────

function processRosterCSV(
  lines: string[],
  headers: string[],
  students: Student[],
  events: Event[]
): { updatedStudents: Student[]; updatedEvents: Event[]; summary: RosterSummary } {
  const getCol = (row: string[], names: string[]) => {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx >= 0) return row[idx]?.trim() ?? "";
    }
    return "";
  };

  const newStudents: Record<string, Student> = Object.fromEntries(
    students.map(s => [s.id, { ...s, entries: [...s.entries] }])
  );
  const newEvents: Record<string, Event> = Object.fromEntries(
    events.map(e => [e.id, { ...e }])
  );

  const summary: RosterSummary = {
    kind: "roster",
    totalRows: lines.length - 1,
    studentsAdded: 0,
    studentsUpdated: 0,
    eventsCreated: 0,
    skipped: [],
  };
  const seenAdded = new Set<string>();
  const seenUpdated = new Set<string>();

  for (let i = 1; i < lines.length; i++) {
    const row = parseCSVRow(lines[i]);
    if (row.every(c => c === "")) continue;

    const id = getCol(row, ["student id", "studentid", "id", "student_id"]);
    const name = getCol(row, ["name", "student name", "full name"]);
    const grade = getCol(row, ["grade"]);
    const gender = getCol(row, ["gender", "sex"]);
    const period = getCol(row, ["class period", "period", "class"]);
    const photo = getCol(row, ["photo", "image", "photo url"]);
    const eventName = getCol(row, ["event"]);
    const heat = getCol(row, ["heat"]);
    const flight = getCol(row, ["flight"]);

    if (!id && !name) {
      summary.skipped.push({ row: i + 1, reason: "Missing both Student ID and Name" });
      continue;
    }

    const studentId = id || name.replace(/\s+/g, "-").toLowerCase();

    if (!newStudents[studentId]) {
      newStudents[studentId] = {
        id: studentId, name: name || studentId,
        grade: grade || "", gender: gender ? gender.toUpperCase()[0] : "",
        period: period || "", photo: photo || undefined, entries: [],
      };
      seenAdded.add(studentId);
    } else if (!seenAdded.has(studentId)) {
      const s = newStudents[studentId];
      newStudents[studentId] = {
        ...s,
        name: name || s.name, grade: grade || s.grade,
        gender: gender ? gender.toUpperCase()[0] : s.gender,
        period: period || s.period, photo: photo || s.photo,
      };
      seenUpdated.add(studentId);
    }

    if (eventName) {
      const evId = generateEventId(eventName);
      if (!newEvents[evId]) {
        const cat = detectCategory(eventName);
        newEvents[evId] = {
          id: evId, name: eventName, category: cat,
          groupingType: cat === "Track" ? "Heats" : "Flights",
          scoringDirection: cat === "Track" ? "lower" : "higher",
          unit: cat === "Track" ? "time" : "feet-inches",
          attemptsAllowed: cat === "Track" ? 1 : 3,
        };
        summary.eventsCreated++;
      }
      const groupNum = parseInt(heat || flight || "0") || 0;
      const existingEntry = newStudents[studentId].entries.find(e => e.eventId === evId);
      if (!existingEntry) {
        newStudents[studentId].entries.push({ eventId: evId, group: groupNum, marks: [] });
      } else if (groupNum > 0) {
        existingEntry.group = groupNum;
      }
    }
  }

  summary.studentsAdded = seenAdded.size;
  summary.studentsUpdated = seenUpdated.size;

  return { updatedStudents: Object.values(newStudents), updatedEvents: Object.values(newEvents), summary };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Import() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [photoDragging, setPhotoDragging] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [photoSummary, setPhotoSummary] = useState<{ matched: string[]; unmatched: string[] } | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualStudent, setManualStudent] = useState({
    id: "", name: "", grade: "", gender: "M", period: "", photo: "",
  });

  const processCSV = (text: string) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim() !== "");
    if (lines.length < 2) {
      toast({ title: "Empty or invalid CSV", variant: "destructive" });
      return;
    }

    const headers = parseCSVRow(lines[0]).map(h => h.trim().toLowerCase());

    if (isHeatsCSV(headers)) {
      // ── Heats/Flights import ──
      const { updatedStudents, summary } = processHeatsCSV(lines, headers, state.students, state.events);
      updateState({ students: updatedStudents });
      setSummary(summary);
      toast({ title: `Heat/flight assignments updated: ${summary.assignmentsUpdated} athlete${summary.assignmentsUpdated !== 1 ? "s" : ""}` });
    } else if (isResultsCSV(headers)) {
      // ── Results import ──
      const { updatedStudents, summary } = processResultsCSV(lines, headers, state.students, state.events);
      updateState({ students: updatedStudents });
      setSummary(summary);
      toast({ title: `Results imported: ${summary.marksUpdated} athlete${summary.marksUpdated !== 1 ? "s" : ""} updated` });
    } else {
      // ── Roster import ──
      const { updatedStudents, updatedEvents, summary } = processRosterCSV(lines, headers, state.students, state.events);
      updateState({ students: updatedStudents, events: updatedEvents });
      setSummary(summary);
      toast({ title: `Roster import: ${summary.studentsAdded} added, ${summary.studentsUpdated} updated` });
    }
  };

  const handleFile = (file: File) => {
    if (!file.name.endsWith(".csv") && file.type !== "text/csv") {
      toast({ title: "Please upload a .csv file", variant: "destructive" });
      return;
    }
    const reader = new FileReader();
    reader.onload = e => processCSV(e.target?.result as string);
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  // ── Bulk photo upload ────────────────────────────────────────────────────────
  const normalize = (s: string) =>
    s.toLowerCase().replace(/[_\-\.]+/g, " ").replace(/\s+/g, " ").trim();

  const handlePhotoFiles = (files: FileList | File[]) => {
    const imageFiles = Array.from(files).filter(f => f.type.startsWith("image/"));
    if (imageFiles.length === 0) {
      toast({ title: "No image files found", variant: "destructive" });
      return;
    }

    const matched: string[] = [];
    const unmatched: string[] = [];
    let processed = 0;
    const updatedStudents = [...state.students];

    const tryFinish = () => {
      if (++processed < imageFiles.length) return;
      updateState({ students: updatedStudents });
      setPhotoSummary({ matched, unmatched });
      toast({ title: `Photos: ${matched.length} matched, ${unmatched.length} unmatched` });
    };

    for (const file of imageFiles) {
      const stem = normalize(file.name.replace(/\.[^/.]+$/, ""));
      const idx = updatedStudents.findIndex(s =>
        normalize(s.id) === stem || normalize(s.name) === stem
      );

      if (idx === -1) {
        unmatched.push(file.name);
        tryFinish();
        continue;
      }

      const reader = new FileReader();
      reader.onload = e => {
        updatedStudents[idx] = { ...updatedStudents[idx], photo: e.target?.result as string };
        matched.push(`${file.name} → ${updatedStudents[idx].name}`);
        tryFinish();
      };
      reader.onerror = () => {
        unmatched.push(file.name);
        tryFinish();
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePhotoDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setPhotoDragging(false);
    handlePhotoFiles(e.dataTransfer.files);
  };

  const handleManualAdd = () => {
    if (!manualStudent.name || !manualStudent.id) {
      toast({ title: "ID and Name are required", variant: "destructive" });
      return;
    }
    if (state.students.find(s => s.id === manualStudent.id)) {
      toast({ title: "Student ID already exists", variant: "destructive" });
      return;
    }
    updateState({
      students: [...state.students, {
        id: manualStudent.id, name: manualStudent.name, grade: manualStudent.grade,
        gender: manualStudent.gender, period: manualStudent.period,
        photo: manualStudent.photo || undefined, entries: [],
      }],
    });
    setManualOpen(false);
    setManualStudent({ id: "", name: "", grade: "", gender: "M", period: "", photo: "" });
    toast({ title: `${manualStudent.name} added` });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight uppercase">Import</h1>
        <p className="text-muted-foreground mt-1 text-lg">Import roster or results from CSV</p>
      </div>

      {/* Drop zone */}
      <div
        className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors cursor-pointer ${dragging ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"}`}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        data-testid="dropzone-csv"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={e => { e.target.files?.[0] && handleFile(e.target.files[0]); e.target.value = ""; }}
          data-testid="input-file-csv"
        />
        <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-bold uppercase mb-1">Drop CSV file here</p>
        <p className="text-muted-foreground text-sm">or click to browse — type auto-detected</p>
      </div>

      {/* Format reference cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-card border-secondary">
          <CardContent className="p-5">
            <h3 className="font-black uppercase text-sm mb-3 flex items-center gap-2 text-muted-foreground">
              <Users size={14} /> Roster CSV
            </h3>
            <code className="text-xs font-mono block bg-secondary/50 p-3 rounded leading-relaxed text-foreground/80 whitespace-pre-wrap">
              Student ID, Name, Grade, Gender,{"\n"}Class Period, Photo URL,{"\n"}Event, Heat, Flight
            </code>
            <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
              <li>• Creates/updates student profiles</li>
              <li>• Photo URL is optional (Google Drive direct link)</li>
              <li>• Auto-creates events from the Event column</li>
              <li>• One student per row; repeat rows for multiple events</li>
            </ul>
          </CardContent>
        </Card>

        <Card className="bg-card border-secondary">
          <CardContent className="p-5">
            <h3 className="font-black uppercase text-sm mb-3 flex items-center gap-2 text-muted-foreground">
              <Layers size={14} /> Heats/Flights CSV
            </h3>
            <code className="text-xs font-mono block bg-secondary/50 p-3 rounded leading-relaxed text-foreground/80 whitespace-pre-wrap">
              Student ID, Event, Heat, Lane
            </code>
            <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
              <li>• Auto-detected by Heat/Flight + Lane columns</li>
              <li>• Use the exported Heats & Flights CSV, re-import</li>
              <li>• Only updates group/lane — marks untouched</li>
              <li>• Student must already exist in the roster</li>
            </ul>
          </CardContent>
        </Card>

        <Card className="bg-card border-secondary">
          <CardContent className="p-5">
            <h3 className="font-black uppercase text-sm mb-3 flex items-center gap-2 text-muted-foreground">
              <Trophy size={14} /> Results CSV
            </h3>
            <code className="text-xs font-mono block bg-secondary/50 p-3 rounded leading-relaxed text-foreground/80 whitespace-pre-wrap">
              Student ID, Event, Attempt 1, Attempt 2, Attempt 3, Status
            </code>
            <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
              <li>• Auto-detected when "Attempt N" columns are present</li>
              <li>• Use the exported Results CSV — fill in marks, re-import</li>
              <li>• Best mark is recomputed automatically from attempts</li>
              <li>• Student must already exist in the roster</li>
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Bulk photo upload */}
      <div className="flex items-center gap-4">
        <div className="flex-1 border-t border-border" />
        <span className="text-xs font-bold uppercase text-muted-foreground">bulk photo upload</span>
        <div className="flex-1 border-t border-border" />
      </div>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={e => { if (e.target.files?.length) handlePhotoFiles(e.target.files); e.target.value = ""; }}
        data-testid="input-file-photos"
      />

      <div
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${photoDragging ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"}`}
        onDragOver={e => { e.preventDefault(); setPhotoDragging(true); }}
        onDragLeave={() => setPhotoDragging(false)}
        onDrop={handlePhotoDrop}
        onClick={() => photoInputRef.current?.click()}
        data-testid="dropzone-photos"
      >
        <ImagePlus className="mx-auto h-10 w-10 text-muted-foreground mb-3" />
        <p className="text-base font-bold uppercase mb-1">Drop student photos here</p>
        <p className="text-muted-foreground text-sm">or click to browse — select multiple files</p>
        <p className="text-muted-foreground text-xs mt-2">
          Name each file after the student's <span className="font-bold text-foreground/70">ID</span> or <span className="font-bold text-foreground/70">Full Name</span>
          <br />(e.g. <code className="font-mono">10045.jpg</code> or <code className="font-mono">Jane Doe.png</code>)
        </p>
      </div>

      {/* Photo match summary */}
      {photoSummary && (
        <Card className="bg-card border-primary/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black uppercase flex items-center gap-2">
                <ImagePlus className="h-5 w-5 text-primary" />
                Photo Upload Results
              </h3>
              <Button variant="ghost" size="icon" onClick={() => setPhotoSummary(null)}><X className="h-4 w-4" /></Button>
            </div>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div className="text-center p-3 bg-secondary rounded-lg">
                <div className="text-2xl font-black text-primary">{photoSummary.matched.length}</div>
                <div className="text-xs font-bold uppercase text-muted-foreground">Matched</div>
              </div>
              <div className={`text-center p-3 rounded-lg ${photoSummary.unmatched.length > 0 ? "bg-destructive/10" : "bg-secondary"}`}>
                <div className={`text-2xl font-black ${photoSummary.unmatched.length > 0 ? "text-destructive" : "text-primary"}`}>{photoSummary.unmatched.length}</div>
                <div className="text-xs font-bold uppercase text-muted-foreground">Unmatched</div>
              </div>
            </div>
            {photoSummary.matched.length > 0 && (
              <div className="mb-3">
                <h4 className="font-bold uppercase text-xs text-primary mb-2">Matched</h4>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {photoSummary.matched.map((m, i) => (
                    <div key={i} className="text-xs font-mono bg-primary/10 text-primary px-3 py-1.5 rounded">{m}</div>
                  ))}
                </div>
              </div>
            )}
            {photoSummary.unmatched.length > 0 && (
              <div>
                <h4 className="font-bold uppercase text-xs text-destructive mb-2">No match found</h4>
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {photoSummary.unmatched.map((f, i) => (
                    <div key={i} className="text-xs font-mono bg-destructive/10 text-destructive px-3 py-1.5 rounded">{f}</div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Manual add */}
      <div className="flex items-center gap-4">
        <div className="flex-1 border-t border-border" />
        <span className="text-xs font-bold uppercase text-muted-foreground">or add manually</span>
        <div className="flex-1 border-t border-border" />
      </div>
      <Button
        variant="outline"
        className="w-full font-bold uppercase h-12"
        onClick={() => setManualOpen(true)}
        data-testid="button-add-student-manual"
      >
        Add Single Student
      </Button>

      {/* Summary */}
      {summary && (
        <Card className="bg-card border-primary/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black uppercase flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-primary" />
                {summary.kind === "heats" ? "Heats/Flights Import Summary" : summary.kind === "results" ? "Results Import Summary" : "Roster Import Summary"}
              </h3>
              <Button variant="ghost" size="icon" onClick={() => setSummary(null)}><X className="h-4 w-4" /></Button>
            </div>

            {summary.kind === "heats" ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                {[
                  { label: "Rows Read", val: summary.totalRows, err: false },
                  { label: "Assignments Updated", val: summary.assignmentsUpdated, err: false },
                  { label: "Students Not Found", val: summary.studentsNotFound, err: true },
                  { label: "Events Not Found", val: summary.eventsNotFound, err: true },
                ].map(({ label, val, err }) => (
                  <div key={label} className={`text-center p-3 rounded-lg ${err && val > 0 ? "bg-destructive/10" : "bg-secondary"}`}>
                    <div className={`text-2xl font-black ${err && val > 0 ? "text-destructive" : "text-primary"}`}>{val}</div>
                    <div className="text-xs font-bold uppercase text-muted-foreground">{label}</div>
                  </div>
                ))}
              </div>
            ) : summary.kind === "results" ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                {[
                  { label: "Rows Read", val: summary.totalRows, err: false },
                  { label: "Marks Updated", val: summary.marksUpdated, err: false },
                  { label: "Students Not Found", val: summary.studentsNotFound, err: true },
                  { label: "Events Not Found", val: summary.eventsNotFound, err: true },
                ].map(({ label, val, err }) => (
                  <div key={label} className={`text-center p-3 rounded-lg ${err && val > 0 ? "bg-destructive/10" : "bg-secondary"}`}>
                    <div className={`text-2xl font-black ${err && val > 0 ? "text-destructive" : "text-primary"}`}>{val}</div>
                    <div className="text-xs font-bold uppercase text-muted-foreground">{label}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                {[
                  { label: "Rows Read", val: summary.totalRows },
                  { label: "Added", val: summary.studentsAdded },
                  { label: "Updated", val: summary.studentsUpdated },
                  { label: "Events Created", val: summary.eventsCreated },
                ].map(({ label, val }) => (
                  <div key={label} className="text-center p-3 bg-secondary rounded-lg">
                    <div className="text-2xl font-black text-primary">{val}</div>
                    <div className="text-xs font-bold uppercase text-muted-foreground">{label}</div>
                  </div>
                ))}
              </div>
            )}

            {summary.skipped.length > 0 && (
              <div>
                <h4 className="font-bold uppercase text-sm text-destructive mb-2 flex items-center gap-1">
                  <AlertCircle size={14} /> {summary.skipped.length} Skipped
                </h4>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {summary.skipped.map((s, i) => (
                    <div key={i} className="text-xs font-mono bg-destructive/10 text-destructive px-3 py-1.5 rounded">
                      Row {s.row}: {s.reason}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Manual student dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="uppercase font-black">Add Student</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label className="uppercase text-xs font-bold text-muted-foreground">Student ID *</Label>
              <Input value={manualStudent.id} onChange={e => setManualStudent({ ...manualStudent, id: e.target.value })} placeholder="e.g. 10045" data-testid="input-manual-id" />
            </div>
            <div className="space-y-2">
              <Label className="uppercase text-xs font-bold text-muted-foreground">Full Name *</Label>
              <Input value={manualStudent.name} onChange={e => setManualStudent({ ...manualStudent, name: e.target.value })} placeholder="e.g. Jane Doe" data-testid="input-manual-name" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label className="uppercase text-xs font-bold text-muted-foreground">Grade</Label>
                <Input value={manualStudent.grade} onChange={e => setManualStudent({ ...manualStudent, grade: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label className="uppercase text-xs font-bold text-muted-foreground">Gender</Label>
                <select className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md font-medium" value={manualStudent.gender} onChange={e => setManualStudent({ ...manualStudent, gender: e.target.value })}>
                  <option value="M">M</option>
                  <option value="F">F</option>
                  <option value="X">X</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label className="uppercase text-xs font-bold text-muted-foreground">Period</Label>
                <Input value={manualStudent.period} onChange={e => setManualStudent({ ...manualStudent, period: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="uppercase text-xs font-bold text-muted-foreground">Photo URL (optional)</Label>
              <Input value={manualStudent.photo} onChange={e => setManualStudent({ ...manualStudent, photo: e.target.value })} placeholder="https://..." />
            </div>
            <Button onClick={handleManualAdd} className="w-full font-bold uppercase h-12" data-testid="button-save-manual-student">Save Student</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
