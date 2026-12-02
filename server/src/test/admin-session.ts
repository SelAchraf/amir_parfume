import request from "supertest";
import type { Express } from "express";
import type { Role } from "../generated/prisma/client.js";
import { createUser, PASSWORD } from "./users.js";

export type Session = {
  agent: ReturnType<typeof request.agent>;
  csrf: string;
  userId: string;
  get: (url: string) => request.Test;
  post: (url: string, body?: object) => request.Test;
  put: (url: string, body?: object) => request.Test;
  patch: (url: string, body?: object) => request.Test;
  del: (url: string) => request.Test;
};

/** Logs a fresh user of `role` in and returns helpers that send the cookie + CSRF header. */
export async function loginAs(app: Express, role: Role): Promise<Session> {
  const user = await createUser(role);
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").send({ username: user.username, password: PASSWORD }).expect(200);
  const csrf = res.body.csrfToken as string;
  const h = (t: request.Test) => t.set("X-CSRF-Token", csrf);
  return {
    agent,
    csrf,
    userId: user.id,
    get: (url) => agent.get(url),
    post: (url, body) => h(agent.post(url)).send(body ?? {}),
    put: (url, body) => h(agent.put(url)).send(body ?? {}),
    patch: (url, body) => h(agent.patch(url)).send(body ?? {}),
    del: (url) => h(agent.delete(url)),
  };
}
