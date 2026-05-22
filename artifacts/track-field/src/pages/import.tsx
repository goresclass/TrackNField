import { useState, useRef } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Upload, FileText, CheckCircle, AlertCircle, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { parseCSVRow } from "@/lib/csv";
import { Student, Event } from "@/types";

interface ImportSummary {
  totalRows: number;
  studentsAdded: number;
  studentsUpdated: number;
  eventsCreated: number;
  skipped: Array<{ row: number; reason: string }>;
}

function detectCategory(name: string): "Track" | "Field" {
  const n = name.toLowerCase();
  if (/sprint|dash|relay|hurdle|run|mile|walk|meter|metres/.test(n)) return "Track";
  if (/jump|throw|shot|discus|vault|pole|high|long|triple|put|javelin|hammer|weight/.test(n)) return "Field";
  return "Track";
}

function generateEventId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || `event-${Date.now()}`;
}

export default function Import() {
  const { state, updateState } = useAppState();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualStudent, setManualStudent] = useState({
    id: "", name: "", grade: "", gender: "M", period: "", photo: ""
  });

  const processCSV = (text: string) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim() !== "");
    if (lines.length < 2) {
      toast({ title: "Empty or invalid CSV", variant: "destructive" });
      return;
    }

    const headers = parseCSVRow(lines[0]).map(h => h.trim().toLowerCase());
    const getCol = (row: string[], names: string[]) => {
      for (const name of names) {
        const idx = headers.indexOf(name);
        if (idx >= 0) return row[idx]?.trim() ?? "";
      }
      return "";
    };

    const newStudents = { ...Object.fromEntries(state.students.map(s => [s.id, { ...s, entries: [...s.entries] }])) };
    const newEvents = { ...Object.fromEntries(state.events.map(e => [e.id, { ...e }])) };

    const summary: ImportSummary = { totalRows: lines.length - 1, studentsAdded: 0, studentsUpdated: 0, eventsCreated: 0, skipped: [] };
    const seenIds = new Set(Object.keys(newStudents));
    const seenStudentsUpdated = new Set<string>();
    const seenStudentsAdded = new Set<string>();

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
          id: studentId,
          name: name || studentId,
          grade: grade || "",
          gender: gender ? gender.toUpperCase().substring(0, 1) : "",
          period: period || "",
          photo: photo || undefined,
          entries: [],
        };
        seenStudentsAdded.add(studentId);
      } else {
        const s = newStudents[studentId];
        if (name && !seenStudentsAdded.has(studentId)) {
          newStudents[studentId] = {
            ...s,
            name: name || s.name,
            grade: grade || s.grade,
            gender: gender ? gender.toUpperCase().substring(0, 1) : s.gender,
            period: period || s.period,
            photo: photo || s.photo,
          };
          seenStudentsUpdated.add(studentId);
        }
      }

      if (eventName) {
        const evId = generateEventId(eventName);
        if (!newEvents[evId]) {
          const cat = detectCategory(eventName);
          newEvents[evId] = {
            id: evId,
            name: eventName,
            category: cat,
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

    summary.studentsAdded = seenStudentsAdded.size;
    summary.studentsUpdated = seenStudentsUpdated.size;

    updateState({
      students: Object.values(newStudents),
      events: Object.values(newEvents),
    });

    setSummary(summary);
    toast({ title: `Import complete: ${summary.studentsAdded} added, ${summary.studentsUpdated} updated` });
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

  const handleManualAdd = () => {
    if (!manualStudent.name || !manualStudent.id) {
      toast({ title: "ID and Name are required", variant: "destructive" });
      return;
    }
    const existing = state.students.find(s => s.id === manualStudent.id);
    if (existing) {
      toast({ title: "Student ID already exists", variant: "destructive" });
      return;
    }
    const newStudents = [...state.students, {
      id: manualStudent.id,
      name: manualStudent.name,
      grade: manualStudent.grade,
      gender: manualStudent.gender,
      period: manualStudent.period,
      photo: manualStudent.photo || undefined,
      entries: [],
    }];
    updateState({ students: newStudents });
    setManualOpen(false);
    setManualStudent({ id: "", name: "", grade: "", gender: "M", period: "", photo: "" });
    toast({ title: `${manualStudent.name} added` });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight uppercase">Import</h1>
        <p className="text-muted-foreground mt-1 text-lg">Import student roster via CSV</p>
      </div>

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
          onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])}
          data-testid="input-file-csv"
        />
        <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-lg font-bold uppercase mb-1">Drop CSV file here</p>
        <p className="text-muted-foreground text-sm">or click to browse</p>
      </div>

      <Card className="bg-card border-secondary">
        <CardContent className="p-5">
          <h3 className="font-black uppercase text-sm mb-3 text-muted-foreground">Expected CSV Format</h3>
          <code className="text-xs font-mono block bg-secondary/50 p-3 rounded leading-relaxed text-foreground/80">
            Student ID, Photo, Name, Grade, Gender, Class Period, Event, Heat, Flight
          </code>
          <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
            <li>• Column order is flexible — headers are matched by name (case-insensitive)</li>
            <li>• A student in multiple events = multiple rows with the same Student ID</li>
            <li>• Events are auto-created if they don't exist (category guessed from name)</li>
            <li>• Photo column should contain a URL; you can swap it for an upload later</li>
            <li>• Heat / Flight column sets the initial group assignment</li>
          </ul>
        </CardContent>
      </Card>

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

      {summary && (
        <Card className="bg-card border-primary/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black uppercase flex items-center gap-2">
                <CheckCircle className="h-5 w-5 text-primary" />
                Import Summary
              </h3>
              <Button variant="ghost" size="icon" onClick={() => setSummary(null)}><X className="h-4 w-4" /></Button>
            </div>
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
            {summary.skipped.length > 0 && (
              <div>
                <h4 className="font-bold uppercase text-sm text-destructive mb-2 flex items-center gap-1">
                  <AlertCircle size={14} />
                  {summary.skipped.length} Skipped Rows
                </h4>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {summary.skipped.map(s => (
                    <div key={s.row} className="text-xs font-mono bg-destructive/10 text-destructive px-3 py-1.5 rounded">
                      Row {s.row}: {s.reason}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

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
