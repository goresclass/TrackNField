import { useState, useRef } from "react";
import { useAppState } from "@/lib/storage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Download, Upload, Plus, X, Save, RotateCcw } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { AppState } from "@/types";

export default function Settings() {
  const { state, updateState, resetState } = useAppState();
  const { toast } = useToast();
  const restoreRef = useRef<HTMLInputElement>(null);
  const [codes, setCodes] = useState<string[]>([...state.settings.statusCodes]);
  const [newCode, setNewCode] = useState("");
  const [codesDirty, setCodesDirty] = useState(false);

  const handleAddCode = () => {
    const code = newCode.trim().toUpperCase();
    if (!code) return;
    if (codes.includes(code)) {
      toast({ title: "Code already exists", variant: "destructive" });
      return;
    }
    setCodes([...codes, code]);
    setNewCode("");
    setCodesDirty(true);
  };

  const handleRemoveCode = (code: string) => {
    setCodes(codes.filter(c => c !== code));
    setCodesDirty(true);
  };

  const handleSaveCodes = () => {
    updateState({ settings: { ...state.settings, statusCodes: codes } });
    setCodesDirty(false);
    toast({ title: "Status codes saved" });
  };

  const handleBackup = () => {
    const date = new Date().toISOString().split("T")[0];
    const filename = `trackfield_backup_${date}.json`;
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: `Backup saved: ${filename}` });
  };

  const handleRestoreFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const parsed: AppState = JSON.parse(e.target?.result as string);
        if (!parsed.students || !parsed.events) {
          toast({ title: "Invalid backup file", variant: "destructive" });
          return;
        }
        resetState({
          students: parsed.students ?? [],
          events: parsed.events ?? [],
          settings: parsed.settings ?? state.settings,
        });
        setCodes(parsed.settings?.statusCodes ?? state.settings.statusCodes);
        setCodesDirty(false);
        toast({ title: "Restore complete" });
      } catch {
        toast({ title: "Failed to parse backup file", variant: "destructive" });
      }
    };
    reader.readAsText(file);
  };

  const studentCount = state.students.length;
  const eventCount = state.events.length;
  const totalEntries = state.students.reduce((a, s) => a + s.entries.length, 0);
  const totalMarks = state.students.reduce((a, s) => a + s.entries.reduce((b, e) => b + e.marks.filter(m => m.trim()).length, 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight uppercase">Settings</h1>
        <p className="text-muted-foreground mt-1 text-lg">Configure the app and manage data</p>
      </div>

      <Card className="bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="uppercase text-sm font-black text-muted-foreground">Current Data</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: "Students", val: studentCount },
              { label: "Events", val: eventCount },
              { label: "Entries", val: totalEntries },
              { label: "Marks", val: totalMarks },
            ].map(({ label, val }) => (
              <div key={label} className="text-center p-3 bg-secondary rounded-lg">
                <div className="text-2xl font-black text-primary">{val}</div>
                <div className="text-xs font-bold uppercase text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="uppercase text-sm font-black text-muted-foreground">Status Codes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            These codes can be assigned to athletes instead of a mark (e.g. DNS = Did Not Start).
          </p>
          <div className="flex flex-wrap gap-2">
            {codes.map(code => (
              <div
                key={code}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-destructive/20 text-destructive border border-destructive/30 font-black text-sm uppercase"
                data-testid={`badge-code-${code}`}
              >
                {code}
                <button
                  onClick={() => handleRemoveCode(code)}
                  className="hover:text-white transition-colors"
                  data-testid={`button-remove-code-${code}`}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              value={newCode}
              onChange={e => setNewCode(e.target.value.toUpperCase())}
              onKeyDown={e => e.key === "Enter" && handleAddCode()}
              placeholder="New code (e.g. ILL)"
              className="font-mono font-bold h-11"
              maxLength={6}
              data-testid="input-new-code"
            />
            <Button onClick={handleAddCode} className="font-bold uppercase shrink-0 h-11" data-testid="button-add-code">
              <Plus className="mr-1 h-4 w-4" />
              Add
            </Button>
          </div>
          {codesDirty && (
            <Button onClick={handleSaveCodes} className="w-full font-bold uppercase h-11" data-testid="button-save-codes">
              <Save className="mr-2 h-4 w-4" />
              Save Status Codes
            </Button>
          )}
        </CardContent>
      </Card>

      <Card className="bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="uppercase text-sm font-black text-muted-foreground">Backup & Restore</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Backup exports your complete data (all students, events, marks, and settings) to a JSON file.
            Restore replaces all current data with a backup file. Data is also automatically saved to localStorage.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              onClick={handleBackup}
              variant="outline"
              className="flex-1 font-bold uppercase h-12"
              data-testid="button-backup"
            >
              <Download className="mr-2 h-4 w-4" />
              Download Backup
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  className="flex-1 font-bold uppercase h-12 border-destructive/40 text-destructive hover:bg-destructive/10"
                  data-testid="button-restore-trigger"
                >
                  <Upload className="mr-2 h-4 w-4" />
                  Restore from Backup
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="font-black uppercase">Restore Backup?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will replace ALL current data — students, events, marks, and settings — with the contents of the backup file. This cannot be undone. Make sure to download a backup of the current data first if needed.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="font-bold uppercase">Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="font-bold uppercase bg-destructive hover:bg-destructive/90"
                    onClick={() => restoreRef.current?.click()}
                    data-testid="button-restore-confirm"
                  >
                    Choose File & Restore
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <input
              ref={restoreRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={e => e.target.files?.[0] && handleRestoreFile(e.target.files[0])}
              data-testid="input-restore-file"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border-destructive/20">
        <CardHeader className="pb-3">
          <CardTitle className="uppercase text-sm font-black text-destructive/70">Danger Zone</CardTitle>
        </CardHeader>
        <CardContent>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="font-bold uppercase border-destructive/40 text-destructive hover:bg-destructive/10"
                data-testid="button-clear-all"
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                Clear All Data
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="font-black uppercase">Clear All Data?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete all {studentCount} students, {eventCount} events, and all marks. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="font-bold uppercase">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="font-bold uppercase bg-destructive hover:bg-destructive/90"
                  onClick={() => {
                    resetState({ students: [], events: [], settings: state.settings });
                    toast({ title: "All data cleared" });
                  }}
                  data-testid="button-confirm-clear"
                >
                  Clear Everything
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}
