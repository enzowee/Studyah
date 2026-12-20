// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { App, download } from "../src/App.jsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

import "fake-indexeddb/auto";
import { clear, createStore } from "idb-keyval";
vi.mock("../src/lib/pdf", () => ({
  readPDF: async (file, status, enhance) => {
    const local = [
      { question: "What is ATP?", answer: "Adenosine triphosphate", page: 4 },
    ];
    return enhance ? enhance(["Sample passage"], local) : local;
  },
}));
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ account: null })),
  );
});
async function ready() {
  await vi.waitFor(() =>
    expect(screen.getByText("Choose PDF").disabled).toBe(false),
  );
}

test("create, edit and reopen a guest deck without sending PDF content", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  const view = render(<App />);
  await ready();
  fireEvent.drop(screen.getByText("Drop your PDF here"), {
    dataTransfer: { files: [new File(["test"], "Bio.pdf")] },
  });
  await screen.findByText("PDF page 4");
  expect(screen.getByText("What is ATP?")).toBeTruthy();
  expect(screen.getByText("Adenosine triphosphate")).toBeTruthy();
  fireEvent.click(screen.getByText("Edit"));
  fireEvent.change(screen.getByLabelText("answer"), {
    target: { value: "Edited answer" },
  });
  fireEvent.click(screen.getByText("Save changes"));
  await vi.waitFor(() => expect(screen.queryByText("Save changes")).toBeNull());
  view.unmount();
  render(<App />);
  await ready();
  fireEvent.click(screen.getByText("My decks"));
  fireEvent.click(await screen.findByText("Bio"));
  fireEvent.click(await screen.findByText("Test yourself"));
  fireEvent.click(screen.getByText("Flip cards"));
  expect(screen.queryByText("Edited answer")).toBeNull();
  fireEvent.click(screen.getByText("Show answer"));
  expect(screen.getByText("Edited answer")).toBeTruthy();
  fireEvent.click(screen.getByText("Got it"));
  expect(screen.getByText("You knew 1 of 1 cards")).toBeTruthy();
  expect(fetch.mock.calls.map(([path]) => path)).toEqual([
    "/api/session",
    "/api/session",
  ]);
});

test("Groq limits fall back to local cards for the signed-in account", async () => {
  const session = {
    account: "student",
    enabled: true,
    verified: true,
    limit: 3,
    remaining: 1,
  };
  fetch.mockImplementation(async (path) =>
    path.endsWith("generate")
      ? Response.json({}, { status: 429 })
      : Response.json(session),
  );
  render(<App />);
  await ready();
  fireEvent.click(screen.getByText(/Add Groq AI/));
  fireEvent.drop(screen.getByText("Drop your PDF here"), {
    dataTransfer: { files: [new File(["private"], "book.pdf")] },
  });
  await screen.findByText(/AI limit reached/);
  expect(screen.getByText("What is ATP?")).toBeTruthy();
  const request = fetch.mock.calls.find(([url]) => url === "/api/generate");
  expect(JSON.parse(request[1].body)).toEqual({
    account: "student",
    excerpts: [{ page: 1, text: "Sample passage" }],
  });
});

test("study, navigate, shuffle and return to the library", async () => {
  await clear(createStore("flipnote", "decks"));
  render(<App />);
  await ready();
  const click = (text) => fireEvent.click(screen.getByText(text));
  click("Cell Biology");
  expect(screen.getByText(/ATP/)).toBeTruthy();
  click("Next");
  expect(screen.getByText("Card 2 of 8")).toBeTruthy();
  click("Previous");
  click("Shuffle");
  expect(screen.queryByText(/main function of mitochondria/)).toBeNull();
  click("My decks");
  await screen.findByText("No decks yet");
  click("Create deck");
  fireEvent.drop(screen.getByText("Drop your PDF here"), {
    dataTransfer: { files: [new File(["test"], "notes.txt")] },
  });
  expect(screen.getByRole("alert").textContent).toContain("PDF");
});

test("self-test hides answers, scores a round and retries only missed cards", () => {
  render(<App />);
  const click = (text) => fireEvent.click(screen.getByText(text));
  click("Cell Biology");
  click("Next");
  click("Test yourself");
  click("Flip cards");
  expect(screen.queryByText(/ATP/)).toBeNull();
  expect(screen.queryByText("Got it")).toBeNull();
  for (let i = 0; i < 8; i++) {
    expect(screen.getByText("Question " + (i + 1) + " of 8")).toBeTruthy();
    click("Show answer");
    click(i === 0 ? "Review again" : "Got it");
  }
  expect(screen.getByText("You knew 7 of 8 cards")).toBeTruthy();
  click("Retry missed cards");
  expect(screen.getByText("Question 1 of 1")).toBeTruthy();
  expect(screen.getByText(/main function of mitochondria/)).toBeTruthy();
  click("Show answer");
  click("Got it");
  click("Back to study");
  expect(screen.getByText("Card 2 of 8")).toBeTruthy();
  expect(screen.getByText("In the nucleus.")).toBeTruthy();
});

test("CSV escapes commas, line breaks, quotes and spreadsheet formulas", async () => {
  let csv;
  vi.stubGlobal(
    "Blob",
    class {
      constructor(parts) {
        csv = parts.join("");
      }
    },
  );
  URL.createObjectURL = () => "blob:test";
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  download({ title: "test", cards: [{ question: 'a,"b"\nc', answer: "=1" }] });
  expect(csv).toBe('\uFEFFQuestion,Answer\r\n"a,""b""\nc","\'=1"');
});

test("registration requires matching passwords and an email code before sign-in", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  fetch.mockImplementation(async (route) =>
    Response.json(
      route.endsWith("register")
        ? { challenge: "test-id" }
        : route.endsWith("verify") || route.endsWith("profile")
          ? {
              account: "registered",
              needsSetup: route.endsWith("verify"),
              profile: route.endsWith("profile")
                ? { displayName: "Mika", avatar: "purple" }
                : null,
              email: "student@example.org",
              verified: true,
              enabled: true,
              method: "email",
              limit: 5,
              remaining: 5,
            }
          : { account: null, enabled: true },
    ),
  );
  render(<App />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  const fill = (label, value) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Email address", "student@example.org");
  fill("Password", "Abcdefgh");
  fireEvent.click(screen.getByRole("button", { name: "Show password" }));
  expect(screen.getByLabelText("Password").type).toBe("text");
  expect(screen.getByLabelText("Confirm password").type).toBe("password");
  fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
  expect(screen.getByLabelText("Password").type).toBe("password");
  expect(screen.getByText(/At least 8 characters/)).toBeTruthy();
  fill("Confirm password", "a different password");
  expect(screen.getByText("Send confirmation code").disabled).toBe(true);
  fireEvent.click(screen.getByText("Send confirmation code"));
  expect(screen.getByRole("alert").textContent).toContain("do not match");
  fill("Confirm password", "Abcdefgh");
  expect(screen.getByText(/Passwords match\./)).toBeTruthy();
  fill("Password", "Abcdefgi");
  expect(screen.getByText("Send confirmation code").disabled).toBe(true);
  fill("Password", "Abcdefgh");
  fireEvent.click(screen.getByText("Send confirmation code"));
  await screen.findByText("Check your email");
  expect(screen.queryByText(/Add Groq AI/)).toBeNull();
  expect(fetch.mock.calls.at(-1)[0]).toBe("/api/register");
  fill("Confirmation code", "012345");
  fireEvent.click(screen.getByText("Confirm email"));
  await screen.findByText("Set up your account");
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({
    challenge: "test-id",
    code: "012345",
  });
  fill("Display name", "Mika");
  fireEvent.click(screen.getByLabelText("purple avatar"));
  fireEvent.click(screen.getByText("Finish setup"));
  await screen.findByText("Mika");
  expect(screen.queryByText("Set up your account")).toBeNull();
  expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({
    account: "registered",
    displayName: "Mika",
    avatar: "purple",
  });
});
test("email registration becomes available after sender setup", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  fetch
    .mockResolvedValueOnce(Response.json({ account: null, emailReady: false }))
    .mockResolvedValueOnce(Response.json({ account: null, emailReady: true }));
  render(<App />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.queryByText("Send confirmation code")).toBeNull();
  fireEvent.click(screen.getByText("Check email availability"));
  await screen.findByText("Send confirmation code");
});

test("account settings show verified email, PHT balance and password controls", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  const profile = {
    account: "reader",
    method: "email",
    email: "reader@example.org",
    verified: true,
    enabled: true,
    limit: 5,
    remaining: 2,
  };
  fetch.mockImplementation(async () => Response.json(profile));
  render(<App />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Account" }));
  expect(screen.getByText("reader@example.org")).toBeTruthy();
  expect(screen.getByText("Verified")).toBeTruthy();
  expect(screen.getByText("2 of 5 left")).toBeTruthy();
  expect(screen.getByText(/Resets daily at 12:00 AM PHT/)).toBeTruthy();
  fireEvent.click(screen.getByText("Change password"));
  const fill = (name, value) =>
    fireEvent.change(screen.getByLabelText(name), { target: { value } });
  fill("Current password", "long example password");
  fill("New password", "New example password");
  fill("Confirm new password", "wrong example password");
  fireEvent.click(screen.getByText("Save password"));
  await screen.findByText("Passwords do not match.");
  fill("Confirm new password", "New example password");
  fireEvent.click(screen.getByText("Save password"));
  await screen.findByText(/Password changed/);
  expect(fetch.mock.calls.at(-1)[0]).toBe("/api/change-password");
});

test("duplicate signup opens login, clears the password and waits for new browser verification", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  fetch.mockImplementation(async (route) => {
    if (route.endsWith("register"))
      return Response.json({ error: "Already registered" }, { status: 409 });
    if (route.endsWith("password"))
      return Response.json({
        challenge: "device-id",
        device: true,
        email: "student@example.org",
      });
    if (route.endsWith("verify"))
      return Response.json({ account: "id", verified: true });
    return Response.json({ account: null, emailReady: true });
  });
  render(<App />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  const fill = (label, value) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Email address", "student@example.org");
  fill("Password", "Password");
  fill("Confirm password", "Password");
  fireEvent.click(screen.getByText("Send confirmation code"));
  await screen.findByText(/This email is already registered/);
  expect(screen.getByLabelText("Email address").value).toBe(
    "student@example.org",
  );
  expect(screen.getByLabelText("Password").value).toBe("");
  fill("Password", "Password");
  fireEvent.click(screen.getByText("Sign in with password"));
  await screen.findByText("Verify this browser");
  expect(screen.queryByRole("button", { name: "Account" })).toBeNull();
  fill("Confirmation code", "123456");
  fireEvent.click(screen.getByText("Verify and sign in"));
  await screen.findByRole("button", { name: "Account" });
});
test("guest identification accepts capitalization and whitespace without an AI call", async () => {
  render(<App />);
  await ready();
  const click = (text) => fireEvent.click(screen.getByText(text));
  click("Cell Biology");
  click("Test yourself");
  click("Identification");
  click("Use deck questions");
  fireEvent.change(screen.getByLabelText("Your answer"), {
    target: {
      value:
        "  THEY produce most of the cell’s ATP through cellular   respiration ",
    },
  });
  click("Submit answer");
  expect(screen.getByText("Correct!")).toBeTruthy();
  click("Next question");
  expect(screen.getByLabelText("Your answer").value).toBe("");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test.each(["choice", "identify"])(
  "AI quiz %s spends once and retries missed questions locally",
  async (format) => {
    const session = {
      account: "user",
      verified: true,
      enabled: true,
      remaining: 1,
      limit: 2,
    };
    fetch.mockImplementation(async (path) =>
      Response.json(
        path.endsWith("generate")
          ? {
              ...session,
              remaining: 0,
              cards: [
                {
                  question: "Name this organelle.",
                  answer: "Nucleus",
                  distractors: ["Ribosome", "Vacuole", "Chloroplast"],
                },
              ],
            }
          : session,
      ),
    );
    render(<App />);
    await ready();
    const click = (text) => fireEvent.click(screen.getByText(text));
    click("Cell Biology");
    click("Test yourself");
    if (format === "identify") click("Identification");
    click("Generate AI quiz");
    await screen.findByText("Name this organelle.");
    expect(JSON.parse(fetch.mock.calls[1][1].body).format).toBe(format);
    function respond(value) {
      expect(screen.getByText("Submit answer").disabled).toBe(true);
      if (format === "choice") {
        click("Ribosome");
        click(value);
        expect(screen.getByText(value).getAttribute("aria-pressed")).toBe(
          "true",
        );
      } else {
        fireEvent.change(screen.getByLabelText("Your answer"), {
          target: { value },
        });
      }

      expect(screen.queryByText("See results")).toBeNull();
      expect(document.querySelector(".right,.wrong")).toBeNull();
      click("Submit answer");
      expect(
        screen.getByText(
          value === "Nucleus"
            ? "Correct!"
            : format === "choice"
              ? "Incorrect"
              : "No exact match",
        ),
      ).toBeTruthy();
      click("See results");
    }
    respond("Vacuole");
    expect(screen.getByText("0 of 1 correct")).toBeTruthy();
    click("Retry missed questions");
    respond("Nucleus");
    expect(screen.getByText("1 of 1 correct")).toBeTruthy();
    click("New quiz");
    expect(screen.getByText(/Out of AI credits/)).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(2);
  },
);
test.each(["choice", "identify"])(
  "guest %s waits for the last submission before review",
  async (format) => {
    render(<App />);
    await ready();
    const click = (text) => fireEvent.click(screen.getByText(text));
    click("Cell Biology");
    click("Test yourself");
    expect(screen.queryByText("Generate AI quiz")).toBeNull();
    if (format === "identify") click("Identification");
    click("At the end of the test");
    click("Use deck questions");
    for (let i = 0; i < 8; i++) {
      expect(screen.getByText("Submit answer").disabled).toBe(true);
      if (format === "choice")
        fireEvent.click(document.querySelector(".options button"));
      else
        fireEvent.change(screen.getByLabelText("Your answer"), {
          target: { value: "guess " + i },
        });
      expect(document.querySelector(".right,.wrong,.quiz-review")).toBeNull();
      click("Submit answer");
    }
    expect(screen.getByText("Quiz complete")).toBeTruthy();
    expect(screen.getAllByText("Correct answer")).toHaveLength(8);
    if (format === "identify") {
      expect(screen.getByText("guess 0")).toBeTruthy();
      fireEvent.click(screen.getAllByText("Accept my wording")[0]);
      expect(screen.getByText("1 of 8 correct")).toBeTruthy();
      click("Retry missed questions");
      expect(screen.getByText("Question 1 of 7")).toBeTruthy();
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  },
);
