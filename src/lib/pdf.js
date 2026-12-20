import {
  getDocument,
  GlobalWorkerOptions,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { generateCards } from "./generator";

if (typeof window !== "undefined") GlobalWorkerOptions.workerSrc = workerUrl;

export async function readPDF(file, status = () => {}, enhance) {
  if (!file.size || file.size > 100 * 1024 * 1024)
    throw Error("Choose a nonempty PDF up to 100 MB.");
  if (
    file.type &&
    !["application/pdf", "application/octet-stream"].includes(
      file.type.toLowerCase(),
    )
  )
    throw Error("Choose a PDF file.");
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!/^%PDF-\d\.\d/.test(String.fromCharCode(...header)))
    throw Error("Could not read this PDF. Try a fresh copy.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const task = getDocument({
    data: bytes,
    isEvalSupported: false,
    enableXfa: false,
    useWasm: false,
    maxImageSize: 16000000,
    useSystemFonts: true,
    disableFontFace: true,
  });
  const pages = [];
  let total = 0;
  try {
    const doc = await task.promise;
    if (doc.numPages > 300)
      throw new RangeError("Choose a PDF with 300 pages or fewer.");
    for (let n = 1; n <= doc.numPages; n++) {
      status({
        label: "Reading page " + n + " of " + doc.numPages,
        value: (0.9 * n) / doc.numPages,
      });
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      let text = "";
      for (const item of items) {
        if (typeof item.str === "string") {
          total += item.str.length + 1;
          if (total > 2_000_000)
            throw new RangeError(
              "Too much text. Split your PDF into smaller sections.",
            );
          text += item.str + (item.hasEOL ? "\n" : " ");
        }
      }
      page.cleanup();
      pages.push(text.trim());
    }
  } catch (error) {
    if (error instanceof RangeError) throw error;
    if (error.name === "PasswordException")
      throw Error("Unlock this PDF before opening it.");
    throw Error("Could not read this PDF. Try a fresh copy.");
  } finally {
    await task.destroy();
  }
  if (!pages.some(Boolean))
    throw Error("No selectable text found. Scanned PDFs need OCR first.");
  status({ label: "Building your deck…", value: 0.95 });
  await new Promise((resolve) => setTimeout(resolve, 16));
  let cards = generateCards(pages);
  if (enhance) cards = await enhance(pages, cards);
  if (!cards.length)
    throw Error(
      "Too little usable text. Try a PDF with complete sentences or definitions.",
    );
  return cards;
}
