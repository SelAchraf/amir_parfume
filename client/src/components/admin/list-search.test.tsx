import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import { TYPING_DELAY } from "~/lib/use-debounced-callback";
import { ListSearch, useListParams } from "./ui";

/** The real list search on a real data router; loaders answer only when the test says so. */
function setup(url: string) {
  const answers: (() => void)[] = [];
  let hold = false;
  const loader = () => (hold ? new Promise<null>((r) => answers.push(() => r(null))) : null);
  function Page() {
    const { setParam } = useListParams();
    return (
      <>
        <ListSearch placeholder="Chercher" />
        <button onClick={() => setParam("status", "ACTIVE")}>filtre</button>
      </>
    );
  }
  const router = createMemoryRouter(
    [{ path: "/list", loader, Component: Page, HydrateFallback: () => null }, { path: "/detail", loader, Component: () => <p>détail</p> }, { path: "/", Component: () => null }],
    { initialEntries: ["/", url], initialIndex: 1 },
  );
  render(<RouterProvider router={router} />);
  const actions: string[] = [];
  router.subscribe((s) => {
    if (s.navigation.state === "idle") actions.push(s.historyAction);
  });
  return { router, actions, answers, holdLoaders: () => (hold = true), q: () => new URLSearchParams(router.state.location.search) };
}
const field = () => screen.getByRole<HTMLInputElement>("searchbox");
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const wait = (ms = TYPING_DELAY) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("live list search", () => {
  it("writes the trimmed text to q after a pause, goes back to page 1, keeps filters and replaces", async () => {
    const s = setup("/list?sort=name&page=3");
    await wait(0);
    field().focus();
    type("ou");
    await wait(TYPING_DELAY - 1);
    expect(s.q().has("q")).toBe(false);
    type(" oud ");
    await wait();
    expect(Object.fromEntries(s.q())).toEqual({ sort: "name", q: "oud" });
    expect(s.router.state.historyAction).toBe("REPLACE");
    // The typed text and the focus are left alone.
    expect(field().value).toBe(" oud ");
    expect(document.activeElement).toBe(field());
    // One step back leaves the list: typing added no history entry.
    await act(() => s.router.navigate(-1));
    await wait(0);
    expect(s.router.state.location.pathname).toBe("/");
  });
  it("removes q when cleared", async () => {
    const s = setup("/list?q=oud&sort=name");
    await wait(0);
    type("");
    await wait();
    expect(s.router.state.location.search).toBe("?sort=name");
  });
  it("searches at once on submit, and only once", async () => {
    const s = setup("/list");
    await wait(0);
    type("oud");
    fireEvent.submit(screen.getByRole("search"));
    await wait(0);
    expect(s.q().get("q")).toBe("oud");
    const done = s.actions.length;
    await wait(TYPING_DELAY * 2);
    expect(s.actions.length).toBe(done);
  });
  it("shows a q that changes from outside", async () => {
    const s = setup("/list?q=oud");
    await wait(0);
    await act(() => s.router.navigate("/list"));
    await wait(0);
    expect(field().value).toBe("");
  });
  it("keeps newer text while an older search lands, and an old answer never wins", async () => {
    const s = setup("/list");
    await wait(0);
    s.holdLoaders();
    type("ou");
    await wait();
    type("oud");
    await act(async () => s.answers[0]?.());
    expect(s.q().get("q")).toBe("ou");
    expect(field().value).toBe("oud");
    await wait();
    type("oudh");
    await wait();
    await act(async () => s.answers[2]?.());
    await act(async () => s.answers[1]?.());
    expect(s.q().get("q")).toBe("oudh");
    expect(field().value).toBe("oudh");
  });
  it("keeps the search when a filter is clicked while it loads", async () => {
    const s = setup("/list");
    await wait(0);
    s.holdLoaders();
    type("oud");
    await wait();
    fireEvent.click(screen.getByText("filtre"));
    await act(async () => s.answers.forEach((a) => a()));
    expect(Object.fromEntries(s.q())).toEqual({ q: "oud", status: "ACTIVE" });
  });
  it("does not call the user back from a page they just opened", async () => {
    const s = setup("/list");
    await wait(0);
    s.holdLoaders();
    type("oud");
    act(() => void s.router.navigate("/detail"));
    await wait();
    await act(async () => s.answers.forEach((a) => a()));
    expect(s.router.state.location.pathname).toBe("/detail");
  });
});
