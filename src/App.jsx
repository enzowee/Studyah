import React, { useState, useEffect, useRef } from "react";
import { api } from "./lib/api";
import {
  Plus,
  Layers,
  CircleHelp,
  Upload,
  ArrowRight,
  ArrowLeft,
  Shuffle,
  Download,
  RotateCw,
  BookOpen,
  Check,
  Pencil,
  X,
  FileText,
  UserRound,
  Sparkles,
} from "lucide-react";
import { Account } from "./components/Account";
import Quiz from "./components/Quiz";
import { selectExcerpts, combineCards } from "./lib/ai";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./styles/style.css";
import { Logo, Folder, Subject } from "./components/Art";
import samples from "./data/samples";

import { saveDeck, getDeck, listDecks } from "./lib/library";
export function download(deck) {
  const field = (value) =>
    '"' +
    (/^[\s]*[=+@-]/.test(value) ? "'" : "") +
    value.replaceAll('"', '""') +
    '"';
  const csv = [
    "Question,Answer",
    ...deck.cards.map((c) => field(c.question) + "," + field(c.answer)),
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download =
    deck.title.replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu, "_").slice(0, 150) +
    ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Modal({ close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <button className="close" aria-label="Close" onClick={close}>
        <X />
      </button>
      {children}
    </dialog>
  );
}
function SelfTest({ deck, order, finish }) {
  const [round, setRound] = useState(order);
  const [results, setResults] = useState([]);
  const [revealed, reveal] = useState(false);
  const current = results.length;
  const card = deck.cards[round[current]];

  function restart(indices) {
    setRound(indices);
    setResults([]);
    reveal(false);
  }
  function rate(known) {
    setResults([...results, known]);
    reveal(false);
  }
  if (!card) {
    const missed = round.filter((_, i) => !results[i]);
    return (
      <section className="flash summary" aria-live="polite">
        <small>Test complete</small>
        <h3>
          You knew {round.length - missed.length} of {round.length} cards
        </h3>
        <div className="flex justify-center flex-wrap gap-6">
          <button onClick={finish}>
            <BookOpen />
            Back to study
          </button>
          <button
            className="primary"
            onClick={() => restart(missed.length ? missed : order)}
          >
            <RotateCw />
            {missed.length ? "Retry missed cards" : "Test again"}
          </button>
        </div>
      </section>
    );
  }
  return (
    <>
      <div className="flex justify-between items-center">
        <button onClick={finish}>
          <BookOpen />
          Back to study
        </button>
        <span>
          Question {current + 1} of {round.length}
        </span>
      </div>
      <progress
        aria-label="Questions completed"
        value={current}
        max={round.length}
      />
      <button
        className={"flash " + (revealed ? "answer" : "")}
        onClick={() => reveal(!revealed)}
        aria-live="polite"
      >
        <small>{revealed ? "Answer" : "Question"}</small>
        <strong key={String(revealed)}>
          {revealed ? card.answer : card.question}
        </strong>
        <span className="flex items-center gap-2">
          <RotateCw />
          {revealed ? "Show question" : "Show answer"}
        </span>
      </button>
      {revealed ? (
        <div className="flex justify-center items-center gap-6">
          <button onClick={() => rate(false)}>
            <RotateCw />
            Review again
          </button>
          <button className="primary" onClick={() => rate(true)}>
            <Check />
            Got it
          </button>
        </div>
      ) : (
        <p>Try to recall the answer, then flip the card to check.</p>
      )}
    </>
  );
}

function Study({ deck, setDeck, back, session, setSession }) {
  const [order, setOrder] = useState(deck.cards.map((_, i) => i));
  const [pos, position] = useState(0),
    [testing, setTesting] = useState(false),
    [edit, setEdit] = useState(null);
  const [error, report] = useState(""),
    [saving, save] = useState(false);
  const card = deck.cards[order[pos]];
  function go(n) {
    if (n >= 0 && n < order.length) {
      position(n);
    }
  }
  function shuffle() {
    const next = [...order];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    if (next[0] === order[pos]) next.push(next.shift());
    setOrder(next);
    go(0);
  }
  useEffect(() => {
    function keys(e) {
      if (testing || edit || document.querySelector("dialog")) return;
      if (e.key === "ArrowRight") go(pos + 1);
      if (e.key === "ArrowLeft") go(pos - 1);
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  async function submit(e) {
    e.preventDefault();
    save(true);
    const cards = [...deck.cards];
    cards[order[pos]] = edit;
    try {
      const updated = { ...deck, cards };
      if (!deck.temporary) await saveDeck(updated);
      setDeck(updated);
      setEdit(null);
    } catch (e) {
      report(e.message);
    } finally {
      save(false);
    }
  }
  return (
    <section className="study">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <button onClick={back}>
          <ArrowLeft />
          Back
        </button>
        <button onClick={() => download(deck)}>
          <Download />
          Download CSV
        </button>
      </div>
      <h2>{deck.title}</h2>
      {deck.notice && (
        <p role="status" className="mb-5 text-sm">
          {deck.notice}
        </p>
      )}
      {deck.temporary && (
        <p role="alert">
          This deck could not be saved. Download a CSV before leaving, then
          check your connection and browser storage.
        </p>
      )}
      {testing === "flip" ? (
        <SelfTest deck={deck} order={order} finish={() => setTesting(false)} />
      ) : testing ? (
        <Quiz
          {...{ deck, order, session, setSession }}
          finish={() => setTesting(false)}
          flip={() => setTesting("flip")}
        />
      ) : (
        <>
          <div className="flex justify-between items-center">
            <span>
              Card {pos + 1} of {order.length}
              {card.page && (
                <small>
                  {card.ai ? "Groq AI · " : ""}PDF page {card.page}
                </small>
              )}
            </span>
            <div className="flex gap-5">
              {deck.created && (
                <button
                  onClick={() => {
                    report("");
                    setEdit(card);
                  }}
                >
                  <Pencil />
                  Edit
                </button>
              )}
              <button disabled={order.length < 2} onClick={shuffle}>
                <Shuffle />
                Shuffle
              </button>
            </div>
          </div>
          <progress
            aria-label="Study progress"
            value={pos + 1}
            max={order.length}
          />
          <article className="flash review" aria-live="polite">
            <div>
              <small>Question</small>
              <strong>{card.question}</strong>
            </div>
            <div>
              <small>Answer</small>
              <p>{card.answer}</p>
            </div>
          </article>
          <div className="review-actions">
            <button disabled={!pos} onClick={() => go(pos - 1)}>
              <ArrowLeft />
              Previous
            </button>
            <button className="primary" onClick={() => setTesting(true)}>
              Test yourself <ArrowRight />
            </button>
            <button onClick={() => go(pos + 1 === order.length ? 0 : pos + 1)}>
              {pos + 1 === order.length ? "Start over" : "Next"}
              <ArrowRight />
            </button>
          </div>
        </>
      )}
      {edit && (
        <Modal close={() => setEdit(null)}>
          <form onSubmit={submit}>
            <h3>Edit card</h3>
            {["question", "answer"].map((k) => (
              <label key={k}>
                {k}
                <textarea
                  required
                  maxLength={2000}
                  value={edit[k]}
                  onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
                />
              </label>
            ))}
            <p role="alert">{error}</p>
            <button
              className="primary"
              disabled={saving || !edit.question.trim() || !edit.answer.trim()}
            >
              Save changes
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
export function App() {
  const [session, setSession] = useState({ account: null });
  const [accountOpen, showAccount] = useState(false);
  const [ai, useAI] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api("session")
      .then((next) => {
        setSession(next);
        if (next.needsSetup) showAccount(true);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  function switchAccount(next) {
    showAccount(!!next.needsSetup);
    setSession(next);
    useAI(false);
    move("create");
  }
  useEffect(() => {
    if (!session.account) return;
    let canceled = false;
    async function refresh() {
      try {
        const next = await api("session");
        if (canceled) return;
        if (next.account !== session.account) switchAccount(next);
        else setSession(next);
      } catch {
        /* Local study remains available while offline. */
      }
    }
    const timer = session.resetAt
      ? setTimeout(refresh, Math.max(1000, session.resetAt - Date.now() + 500))
      : null;
    window.addEventListener("focus", refresh);
    if (accountOpen && !session.needsSetup) refresh();
    return () => {
      canceled = true;
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [session.account, session.resetAt, accountOpen]);
  const [page, navigate] = useState("create"),
    [deck, setDeck] = useState(null),
    [list, setList] = useState(null);
  const [busy, status] = useState(null),
    [error, report] = useState("");
  const [drag, highlight] = useState(false),
    [help, showHelp] = useState(false);
  const input = useRef(null);
  function move(to) {
    setDeck(null);
    navigate(to);
    report("");
    if (to === "library") {
      setList(null);
      listDecks(session.account)
        .then(setList)
        .catch((e) => report(e.message));
    }
  }
  async function open(id) {
    report("");
    try {
      setDeck(await getDeck(id, session.account));
    } catch (e) {
      report(e.message);
    }
  }
  async function upload(file) {
    highlight(false);
    if (!file || busy || !ready) return;
    if (!/\.pdf$/i.test(file.name)) return report("Please choose a PDF file.");
    if (file.size > 100 * 1024 * 1024)
      return report("Choose a PDF up to 100 MB.");
    report("");
    status({ label: "Opening PDF..." });
    try {
      const { readPDF } = await import("./lib/pdf");
      let notice = "";
      async function enhance(pages, local) {
        status({ label: "Creating extra questions with Groq…", value: 0.98 });
        try {
          const { cards, ...next } = await api("generate", {
            account: session.account,
            excerpts: selectExcerpts(pages),
          });
          setSession(next);
          notice =
            "Groq AI added questions from selected excerpts. Check answers against the PDF.";
          return combineCards(cards, local);
        } catch (e) {
          notice =
            e.status === 429
              ? "AI limit reached. This deck uses local questions."
              : "AI unavailable. This deck uses local questions.";
          api("session")
            .then((next) => {
              if (next.account === session.account) setSession(next);
            })
            .catch(() => {});
          if (!local.length)
            throw Error(
              "AI unavailable and no local questions found. Try another PDF.",
            );
          return local;
        } finally {
          useAI(false);
        }
      }
      const cards = await readPDF(
        file,
        status,
        ai && session.verified && session.remaining > 0 ? enhance : undefined,
      );
      const deck = {
        owner: session.account,
        notice,
        id: crypto.randomUUID(),
        title: file.name.slice(0, -4).trim() || "Untitled",
        created: Date.now(),
        cards,
      };
      try {
        await saveDeck(deck);
        setDeck(deck);
      } catch {
        setDeck({ ...deck, temporary: true });
      }
    } catch (e) {
      report(e.message);
    } finally {
      status(null);
    }
  }
  return (
    <>
      <header>
        <nav className="flex items-center mx-auto">
          <button
            className="brand"
            disabled={!!busy}
            onClick={() => move("create")}
          >
            <Logo />
            StudYah
          </button>
          <button
            className={page === "create" && !deck ? "active" : ""}
            disabled={!!busy}
            onClick={() => move("create")}
          >
            <Plus />
            Create
          </button>
          <button
            className={page === "library" && !deck ? "active" : ""}
            disabled={!!busy || !ready}
            onClick={() => move("library")}
          >
            <Layers />
            My decks
          </button>
          <button
            className="account-btn"
            disabled={!!busy || !ready}
            aria-label={session.account ? "Account" : "Sign in"}
            onClick={() => showAccount(true)}
          >
            <UserRound />
            <span>
              {session.account
                ? session.profile?.displayName || "Account"
                : "Sign in"}
            </span>
          </button>
          <button
            className="help"
            aria-label="Help"
            onClick={() => showHelp(true)}
          >
            <CircleHelp />
          </button>
        </nav>
      </header>
      <main className="mx-auto text-center">
        {deck ? (
          <Study
            {...{ deck, setDeck, session, setSession }}
            back={() => move(page)}
          />
        ) : page === "create" ? (
          <>
            <h1>
              Turn PDFs into{" "}
              <span>
                flashcards
                <svg viewBox="0 0 300 20" preserveAspectRatio="none">
                  <path
                    d="M4 15Q103 -2 294 9Q298 11 292 13Q144 7 7 19Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
            </h1>
            <p className="subtitle">
              Turn your notes into questions you can study at your own pace.
            </p>
            {session.account && !session.verified && (
              <p className="mb-4">
                Sign in again to verify your email before using AI credits.
              </p>
            )}
            {session.account && session.verified && session.enabled && (
              <div className="ai-options">
                <button
                  disabled={!!busy || session.remaining === 0}
                  aria-pressed={ai}
                  onClick={() => useAI(!ai)}
                >
                  <Sparkles /> Add Groq AI questions {ai ? "✓" : ""}
                </button>
                <small>
                  {session.remaining} of {session.limit} AI credits left ·
                  Resets at 12:00 AM PHT
                </small>
                {ai && (
                  <p>
                    Choosing a PDF sends up to 4,000 characters from selected
                    pages to Groq. One request per PDF, including failed
                    attempts. Local cards are included.
                  </p>
                )}
              </div>
            )}
            <section
              className={"drop " + (drag ? "drag" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                highlight(true);
              }}
              onDragLeave={() => highlight(false)}
              onDrop={(e) => {
                e.preventDefault();
                upload(e.dataTransfer.files[0]);
              }}
            >
              <Folder />
              {busy ? (
                <div role="status">
                  <h3>{busy.label}</h3>
                  <progress value={busy.value} max="1" />
                </div>
              ) : (
                <>
                  <h3>Drop your PDF here</h3>
                  <p>
                    PDF only <b>·</b> Up to 100 MB <b>·</b> 300 pages max
                  </p>
                  <button
                    className="primary"
                    disabled={!ready}
                    onClick={() => input.current.click()}
                  >
                    <Upload />
                    Choose PDF
                  </button>
                  <input
                    type="file"
                    hidden
                    accept="application/pdf,.pdf"
                    ref={input}
                    onChange={(e) => {
                      upload(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </>
              )}
            </section>
            <p className="mt-4 text-sm text-stone-600">
              {ai
                ? "Only selected text leaves your device."
                : "Free local generation. Your PDF stays on this device."}
            </p>
            {!session.account && session.enabled && (
              <button
                className="mx-auto mt-3"
                disabled={!!busy}
                onClick={() => showAccount(true)}
              >
                <Sparkles />
                Sign in for extra AI questions
              </button>
            )}
            {error && <p role="alert">{error}</p>}
            <section className="samples">
              <h3>Try a sample deck</h3>
              <div className="grid sm:grid-cols-3 gap-4">
                {samples.map((s, i) => (
                  <button
                    key={s.id}
                    disabled={!!busy}
                    onClick={() => {
                      report("");
                      setDeck(s);
                    }}
                  >
                    <Subject i={i} />
                    <span>
                      {s.title}
                      <small>{s.cards.length} cards</small>
                    </span>
                    <ArrowRight />
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <section className="library">
            <h2>My decks</h2>
            {error ? (
              <p role="alert">{error}</p>
            ) : !list ? (
              "Loading…"
            ) : list.length ? (
              list.map((d) => (
                <button key={d.id} onClick={() => open(d.id)}>
                  <FileText />
                  <span>
                    {d.title}
                    <small>
                      {d.count} {d.count === 1 ? "card" : "cards"}
                    </small>
                  </span>
                  <ArrowRight />
                </button>
              ))
            ) : (
              <>
                <Folder />
                <h3>No decks yet</h3>
                <p>Upload a PDF to create your first deck.</p>
                <button
                  className="primary mx-auto"
                  onClick={() => move("create")}
                >
                  <Plus />
                  Create deck
                </button>
              </>
            )}
          </section>
        )}
      </main>
      {accountOpen && (
        <Modal
          key={session.account || "guest"}
          close={() => showAccount(false)}
        >
          <Account
            key={session.account || "guest"}
            session={session}
            onChange={switchAccount}
            onProfile={(next) => {
              setSession(next);
              if (session.needsSetup) showAccount(false);
            }}
          />
        </Modal>
      )}
      {help && (
        <Modal close={() => showHelp(false)}>
          <h3>Using StudYah</h3>
          <p>
            Choose a PDF with selectable text. StudYah looks for definitions,
            causes, processes and key terms in your browser. Scans need OCR
            first.
          </p>
          <p>
            Study each question with its answer. Use the arrow keys to move
            between cards. Choose Test yourself for multiple choice,
            identification or flip cards. For quizzes, choose feedback after
            each submission or review all answers at the end. Practice with your
            deck for free, or generate a new AI quiz with one credit. Retrying
            missed questions is free.
          </p>
          <p>
            Decks are saved in this browser on this device. Clearing site data
            deletes them. Download a CSV to keep a copy.
          </p>
        </Modal>
      )}
    </>
  );
}
