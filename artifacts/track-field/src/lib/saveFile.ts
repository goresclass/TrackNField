/**
 * Save a file using the File System Access API (native folder picker) when
 * available, with a silent fallback to the classic auto-download for browsers
 * that don't support it (Firefox, older Safari, mobile WebView).
 */
export async function saveFile(filename: string, blob: Blob): Promise<void> {
  if ("showSaveFilePicker" in window) {
    try {
      const ext = filename.split(".").pop()?.toLowerCase() ?? "";
      const types =
        ext === "csv"
          ? [{ description: "CSV spreadsheet", accept: { "text/csv": [".csv"] as `.${string}`[] } }]
          : ext === "json"
          ? [{ description: "JSON backup", accept: { "application/json": [".json"] as `.${string}`[] } }]
          : [{ description: "File", accept: { [blob.type || "application/octet-stream"]: [`.${ext}`] as `.${string}`[] } }];

      const handle = await (window as unknown as { showSaveFilePicker: (o: object) => Promise<FileSystemFileHandle> })
        .showSaveFilePicker({ suggestedName: filename, types });

      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
