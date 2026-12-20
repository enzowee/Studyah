import { createStore, get, set, values } from "idb-keyval";
import { relevantCard } from "../../shared/relevance.mjs";
let store;
function library() {
  return (store ??= createStore("flipnote", "decks"));
}
const unavailable = () =>
  Error("This deck is unavailable. Check your connection and sign in again.");
async function getKey(owner) {
  if (!owner) return null;
  const response = await fetch("/api/library-key", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Flipnote": "1" },
    body: JSON.stringify({ account: owner }),
    cache: "no-store",
  });
  if (!response.ok) throw unavailable();
  const { material } = await response.json();
  return crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(material), (c) => c.charCodeAt(0)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
function params({ id, owner, iv }) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: new TextEncoder().encode(JSON.stringify([owner, id])),
  };
}
async function storeDeck(deck, key) {
  if (!deck.owner) return set(deck.id, deck, library());
  const record = {
    id: deck.id,
    owner: deck.owner,
    iv: crypto.getRandomValues(new Uint8Array(12)),
  };
  record.encrypted = await crypto.subtle.encrypt(
    params(record),
    key,
    new TextEncoder().encode(JSON.stringify(deck)),
  );
  await set(deck.id, record, library());
}
async function readDeck(record, owner, key) {
  if (!record || (record.owner ?? null) !== owner) throw unavailable();
  if (!owner) return record;
  if (!record.encrypted) {
    await storeDeck(record, key);
    return record;
  }
  const plain = await crypto.subtle.decrypt(
    params(record),
    key,
    record.encrypted,
  );
  const deck = JSON.parse(new TextDecoder().decode(plain));
  if (deck.owner !== owner || deck.id !== record.id) throw unavailable();
  return deck;
}
export async function saveDeck(deck) {
  const previous = await get(deck.id, library());
  if (previous && (previous.owner ?? null) !== (deck.owner ?? null))
    throw unavailable();
  await storeDeck(deck, await getKey(deck.owner));
  return deck;
}
export async function listDecks(owner = null) {
  const records = await values(library());
  const key = await getKey(owner);
  const decks = [];
  for (const record of records) {
    if ((record.owner ?? null) !== owner) continue;
    const { id, title, created, cards } = await readDeck(record, owner, key);
    decks.push({
      id,
      title,
      created,
      count: cards.filter(relevantCard).length,
    });
  }
  return decks
    .sort((a, b) => b.created - a.created)
    .map(({ id, title, count }) => ({ id, title, count }));
}
export async function getDeck(id, owner = null) {
  const deck = await get(id, library());
  if (!deck || (deck.owner ?? null) !== owner)
    throw Error("This deck is no longer available.");
  const saved = await readDeck(deck, owner, await getKey(owner));
  const cards = saved.cards.filter(relevantCard);
  if (!cards.length)
    throw Error(
      "This deck only contains headings. Upload a PDF with definitions or explanations.",
    );
  return { ...saved, cards };
}
