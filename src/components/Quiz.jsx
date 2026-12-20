import React, { useState, useMemo } from "react";
import { quizSets } from "../lib/ai";
import {
  BookOpen,
  ListChecks,
  Pencil,
  Sparkles,
  RotateCw,
  ArrowRight,
  Check,
} from "lucide-react";
import { api } from "../lib/api";

const normalize = (value) =>
  value
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "");
function shuffled(values) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function Quiz({
  deck,
  order,
  session,
  setSession,
  finish,
  flip,
}) {
  const [format, choose] = useState("choice");
  const [deferred, defer] = useState(false);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const [questions, start] = useState(null);
  const sets = useMemo(() => quizSets(deck.cards), [deck.cards]);
  const [setIndex, selectSet] = useState(0);
  const excerpts = sets[setIndex];
  const cards = order.map((i) => deck.cards[i]);
  const answers = [
    ...new Map(cards.map((c) => [normalize(c.answer), c.answer])).values(),
  ];
  const canAI =
    session.account &&
    session.verified &&
    session.enabled &&
    session.remaining > 0;
  const choice = format === "choice";
  function local() {
    const pool = shuffled(answers);
    const positions = new Map(pool.map((a, i) => [normalize(a), i]));
    start(
      choice
        ? cards.map((c) => {
            const index = positions.get(normalize(c.answer));
            const distractors = Array.from(
              { length: Math.min(3, pool.length - 1) },
              (_, j) => pool[(index + j + 1) % pool.length],
            );
            return { ...c, distractors };
          })
        : cards,
    );
  }
  async function generate() {
    wait(true);
    report("");
    const update = (next) =>
      setSession((prev) => (prev.account === next.account ? next : prev));
    try {
      const { cards: generated, ...next } = await api("generate", {
        account: session.account,
        format,
        excerpts,
      });
      update(next);
      start(generated);
    } catch (e) {
      report(
        e.status === 429
          ? "AI limit reached. Practice with your deck for free."
          : "Couldn’t generate a quiz. Try again or practice with your deck.",
      );
      api("session")
        .then(update)
        .catch(() => {});
    } finally {
      wait(false);
    }
  }
  if (questions)
    return (
      <Round
        deferred={deferred}
        questions={questions}
        choice={choice}
        finish={finish}
        reset={() => start(null)}
      />
    );
  return (
    <>
      <button onClick={finish}>
        <BookOpen />
        Back to study
      </button>
      <section className="flash quiz mt-5">
        <small>Test yourself</small>
        <h3>How do you want to practice?</h3>
        <div className="formats">
          <button
            disabled={busy}
            aria-pressed={choice}
            onClick={() => choose("choice")}
          >
            <ListChecks />
            Multiple choice<span>Pick the best answer</span>
          </button>
          <button
            disabled={busy}
            aria-pressed={!choice}
            onClick={() => choose("identify")}
          >
            <Pencil />
            Identification<span>Type your answer</span>
          </button>
        </div>
        <fieldset disabled={busy} className="quiz-timing">
          <legend>When should answers appear?</legend>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-3">
            <label>
              <input
                type="radio"
                name="feedback"
                checked={!deferred}
                onChange={() => defer(false)}
              />
              After each submission
            </label>
            <label>
              <input
                type="radio"
                name="feedback"
                checked={deferred}
                onChange={() => defer(true)}
              />
              At the end of the test
            </label>
          </div>
        </fieldset>
        {canAI ? (
          <>
            {sets.length > 1 && (
              <label className="quiz-set">
                AI study set
                <select
                  disabled={busy}
                  value={setIndex}
                  onChange={(e) => selectSet(Number(e.target.value))}
                >
                  {sets.map((set, i) => (
                    <option key={i} value={i}>
                      Set {i + 1} of {sets.length} · {set.length}{" "}
                      {set.length === 1 ? "card" : "cards"}
                      {deck.cards[0].page
                        ? " · p. " +
                          set[0].page +
                          (set.at(-1).page !== set[0].page
                            ? "–" + set.at(-1).page
                            : "")
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              className="primary mx-auto"
              disabled={busy}
              onClick={generate}
            >
              <Sparkles />
              {busy ? "Generating questions…" : "Generate AI quiz"}
            </button>
            <p>
              Groq uses {excerpts.length}{" "}
              {excerpts.length === 1 ? "card" : "cards"} to create up to{" "}
              {excerpts.length}{" "}
              {excerpts.length === 1 ? "question" : "questions"}, depending on
              how many distinct concepts the topics cover. Each attempt uses 1
              credit, even if it fails. You have {session.remaining} left.
            </p>
          </>
        ) : (
          <p>
            {!session.account
              ? "Sign in to generate new questions with AI."
              : !session.verified
                ? "Verify your email to use AI."
                : !session.enabled
                  ? "AI is unavailable."
                  : "Out of AI credits until midnight PHT."}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <p>
          Free practice covers the full deck · {cards.length}{" "}
          {cards.length === 1 ? "question" : "questions"}
        </p>
        <div className="flex justify-center flex-wrap gap-5">
          <button
            className={canAI ? "" : "primary"}
            disabled={busy || (choice && answers.length < 2)}
            onClick={local}
          >
            Use deck questions <ArrowRight />
          </button>
          <button disabled={busy} onClick={flip}>
            <RotateCw />
            Flip cards
          </button>
        </div>
        {choice && answers.length < 2 && (
          <p>
            Local multiple choice needs two different answers. Try
            identification or flip cards.
          </p>
        )}
      </section>
    </>
  );
}

function Round({ questions, choice, finish, reset, deferred }) {
  const [round, setRound] = useState(questions);
  const [results, setResults] = useState([]);
  const card = round[results.length];
  if (!card) {
    const missed = round.filter((_, i) => !results[i].correct);
    function retry() {
      setRound(missed.length ? missed : questions);
      setResults([]);
    }
    return (
      <section className="flash summary" aria-live="polite">
        <small>Quiz complete</small>
        <h3>
          {round.length - missed.length} of {round.length} correct
        </h3>
        <div className="flex flex-wrap justify-center gap-5">
          <button onClick={finish}>Back to study</button>
          <button onClick={reset}>New quiz</button>
          <button className="primary" onClick={retry}>
            <RotateCw />
            {missed.length ? "Retry missed questions" : "Try again"}
          </button>
        </div>
        {deferred && (
          <ol className="quiz-review">
            {round.map((item, i) => {
              const { answer, correct } = results[i];
              return (
                <li key={i}>
                  <h4>
                    {i + 1}. {item.question}
                  </h4>
                  <b className={correct ? "right" : "wrong"}>
                    {correct
                      ? "Correct"
                      : choice
                        ? "Incorrect"
                        : "No exact match"}
                  </b>
                  <p>
                    Your answer <b>{answer}</b>
                  </p>
                  <p>
                    Correct answer <b>{item.answer}</b>
                  </p>
                  {!choice && !correct && (
                    <button
                      onClick={() =>
                        setResults(
                          results.map((result, j) =>
                            i === j ? { ...result, correct: true } : result,
                          ),
                        )
                      }
                    >
                      Accept my wording
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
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
        Question {results.length + 1} of {round.length}
      </div>
      <progress
        aria-label="Questions completed"
        value={results.length}
        max={round.length}
      />
      <Question
        key={results.length}
        card={card}
        choice={choice}
        last={results.length === round.length - 1}
        deferred={deferred}
        next={(answer, correct) =>
          setResults([...results, { answer, correct }])
        }
      />
    </>
  );
}

function Question({ card, choice, last, next, deferred }) {
  const [options] = useState(() =>
    choice ? shuffled([card.answer, ...card.distractors]) : [],
  );
  const [answer, setAnswer] = useState("");
  const [checked, check] = useState(false);
  const correct = choice
    ? answer === card.answer
    : normalize(answer) === normalize(card.answer);
  return (
    <section className="flash quiz">
      <small>{choice ? "Multiple choice" : "Identification"}</small>
      <strong aria-live="polite">{card.question}</strong>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (checked || !answer.trim()) return;
          if (deferred) next(answer, correct);
          else check(true);
        }}
      >
        {choice ? (
          <div className="options">
            {options.map((value, i) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === answer}
                disabled={checked}
                className={
                  checked && value === card.answer
                    ? "right"
                    : checked && value === answer
                      ? "wrong"
                      : ""
                }
                onClick={() => setAnswer(value)}
              >
                <b>{"ABCD"[i]}</b>
                {value}
                {checked && value === card.answer && <Check />}
              </button>
            ))}
          </div>
        ) : (
          <input
            aria-label="Your answer"
            autoFocus
            autoComplete="off"
            placeholder="Type your answer"
            value={answer}
            readOnly={checked}
            maxLength={2000}
            onChange={(e) => setAnswer(e.target.value)}
          />
        )}
        {!checked && (
          <button className="primary mx-auto" disabled={!answer.trim()}>
            Submit answer
          </button>
        )}
      </form>
      {checked && (
        <>
          <div role="status" className={correct ? "right" : "wrong"}>
            <b>
              {correct ? "Correct!" : choice ? "Incorrect" : "No exact match"}
            </b>
            {!correct && <p>{card.answer}</p>}
          </div>
          <div className="flex flex-wrap justify-center gap-5">
            {!choice && !correct && (
              <button onClick={() => next(answer, true)}>
                Accept my wording
              </button>
            )}
            <button className="primary" onClick={() => next(answer, correct)}>
              {last ? "See results" : "Next question"}
              <ArrowRight />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
