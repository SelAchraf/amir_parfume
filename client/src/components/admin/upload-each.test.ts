import { expect, it, vi } from "vitest";
import { uploadEach } from "./upload-each";

const file = (name: string) => new File(["x"], name, { type: "image/jpeg" });

// Security audit S14: nginx caps a request at 6 MB, so photos go up one request each, in order.
it("sends one request per photo, in order, and reports each as it lands", async () => {
  const send = vi.fn(async (f: File) => f.name.toUpperCase());
  const landed: string[] = [];
  const done = await uploadEach([file("a.jpg"), file("b.jpg"), file("c.jpg")], send, (r) => landed.push(r));
  expect(send.mock.calls.map(([f]) => f.name)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
  expect(landed).toEqual(["A.JPG", "B.JPG", "C.JPG"]);
  expect(done).toEqual({ sent: 3, error: null });
});

it("stops at the first refused photo and keeps the ones already sent", async () => {
  const refused = new Error("413");
  const send = vi.fn(async (f: File) => {
    if (f.name === "b.jpg") throw refused;
    return f.name;
  });
  const landed: string[] = [];
  const done = await uploadEach([file("a.jpg"), file("b.jpg"), file("c.jpg")], send, (r) => landed.push(r));
  expect(landed).toEqual(["a.jpg"]);
  expect(send).toHaveBeenCalledTimes(2);
  expect(done).toEqual({ sent: 1, error: refused });
});
