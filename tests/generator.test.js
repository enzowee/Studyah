import { test, expect } from "vitest";
import { generateCards } from "../src/lib/generator";
import { PDFDocument } from "pdf-lib";
import { readPDF } from "../src/lib/pdf";
import { relevantCard } from "../shared/relevance.mjs";
test("skip lesson titles and instructions while preserving the subject facts", () => {
  const cards = generateCards([
    "Lesson 2: Cell Biology\nModule III — Basic cell structures\n1. Topic 2.1: Transport\nPrepared by: Science Department\nLearning Objectives: Explain water movement.\nOsmosis: Movement of water through a membrane.",
    "Lesson Two: Health. Type 2 diabetes: A condition affecting blood sugar.\nUnit of force: Newton.",
  ]);
  expect(cards.map((c) => c.answer)).toEqual([
    "Movement of water through a membrane",
    "A condition affecting blood sugar",
    "Newton",
  ]);
  for (const question of [
    "What does “Lesson 2” mean?",
    "What is covered in Lesson 2?",
    "What does Module IV discuss?",
    "What does “Learning Objectives” mean?",
  ]) {
    expect(relevantCard({ question, answer: "Cells" })).toBe(false);
  }
  expect(
    relevantCard({
      question: "Which lesson covers transport?",
      answer: "Lesson 2",
    }),
  ).toBe(false);
});
test("dense sections retain distinct facts while repeated definitions add no questions", () => {
  const topic = Array.from(
    { length: 24 },
    (_, i) => "Term " + i + ": A distinct definition for concept " + i + ".",
  ).join("\n");
  expect(generateCards([topic, topic])).toHaveLength(24);
  expect(generateCards([topic.split("\n")[0]])).toHaveLength(1);
});

test("definitions, causes, methods, facts and blanks use the source", () => {
  const cards = generateCards([
    "Copyright 2026 All rights reserved\nPage 12 of 100\nOsmosis: Movement of water across a membrane.\nWater expands because its molecules move further apart.",
    "Cells obtain energy by breaking down glucose.\nMitochondria produce ATP.\nOsmosis: Movement of water across a membrane.\nThe nucleus houses genetic material.",
  ]);
  expect(cards).toHaveLength(5);
  expect(cards).toContainEqual({
    question: "What does “Osmosis” mean?",
    answer: "Movement of water across a membrane",
    page: 1,
  });
  expect(cards).toContainEqual({
    question: "Why does water expand?",
    answer: "Because its molecules move further apart",
    page: 1,
  });
  expect(cards).toContainEqual({
    question: "How do cells obtain energy?",
    answer: "By breaking down glucose",
    page: 2,
  });
  expect(cards).toContainEqual({
    question: "What do mitochondria produce?",
    answer: "ATP",
    page: 2,
  });
  expect(cards.some((c) => c.question.includes("_____"))).toBe(true);
});
async function pdf(count, empty = false) {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= count; i++) {
    const page = doc.addPage();
    if (!empty)
      page.drawText(
        "Term " + i + ": Study fact number " + i + " about biology.",
        { size: 12, x: 30, y: 600 },
      );
  }
  return new Blob([await doc.save()]);
}
test("300 pages extracted, including the last page", async () => {
  const progress = [];
  const cards = await readPDF(await pdf(300), (p) => progress.push(p));
  expect(progress.some((p) => p.label === "Reading page 300 of 300")).toBe(
    true,
  );
  expect(cards[0].page).toBe(1);
  expect(cards.at(-1).page).toBe(300);
  expect(cards.length).toBeGreaterThan(10);
}, 30000);
test("reject scans, malformed files and 301 pages", async () => {
  await expect(readPDF(await pdf(1, true))).rejects.toThrow(/OCR/);
  await expect(readPDF(new Blob(["bad"]))).rejects.toThrow(/fresh copy/);
  await expect(readPDF(await pdf(301, true))).rejects.toThrow(/300 pages/);
}, 30000);

test("file size and type are checked before parsing PDF contents", async () => {
  await expect(readPDF({ size: 100 * 1024 * 1024 + 1 })).rejects.toThrow(
    /100 MB/,
  );
  await expect(
    readPDF(new Blob(["%PDF-1.4"], { type: "text/plain" })),
  ).rejects.toThrow(/Choose a PDF/);
  await expect(
    readPDF(new Blob(["ordinary text"], { type: "application/pdf" })),
  ).rejects.toThrow(/fresh copy/);
});
