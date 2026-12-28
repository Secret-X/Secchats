export function download(filename: string, body: string, type: "text/plain" | "application/json") {
  const link = document.createElement("a");
  link.download = filename;
  link.href = URL.createObjectURL(new Blob([body], { type: type + ";charset=utf-8" }));
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  link.click();
}
