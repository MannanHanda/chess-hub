import { localDay } from "@chess-hub/shared";
import type { Request, RequestHandler } from "express";
import type { Person, SignIn } from "../auth/sign-in.ts";
import type { Db } from "../db/connect.ts";
import { AppError } from "./errors.ts";

export interface User { id: number; timezone: string }
interface Visitor { user: User; owner: boolean }

/** Who sent each request. Only identify() below ever writes to it. */
const visitors = new WeakMap<Request, Visitor>();

/** Who is asking. Every route that touches private data starts here. */
export function currentUser(request: Request): User {
  const visitor = visitors.get(request);
  if (!visitor) throw new AppError(401, "Please sign in first");
  return visitor.user;
}
export const isSignedIn = (request: Request) => visitors.has(request);
export const isOwner = (request: Request) => visitors.get(request)?.owner ?? false;

/** The one user of a copy running on your own computer without sign-in. */
export function localUser(db: Db): User {
  const find = db.prepare("SELECT id, timezone FROM users ORDER BY id LIMIT 1");
  return (find.get() as User | undefined) ?? addUser(db, "Me", null);
}

function addUser(db: Db, name: string, authId: string | null): User {
  return db.transaction(() => {
    const id = Number(db.prepare("INSERT INTO user_numbers DEFAULT VALUES").run().lastInsertRowid);
    db.prepare("DELETE FROM user_numbers WHERE id < ?").run(id);
    db.prepare("INSERT INTO users (id, display_name, auth_id) VALUES (?, ?, ?)").run(id, name, authId);
    return { id, timezone: "Europe/London" };
  })();
}

interface Options { db: Db; signIn: SignIn | null; ownerEmail: string; now: () => number }

/** Works out who sent a request and remembers it. Nobody signed in is fine here: currentUser() is what refuses. */
export function identify({ db, signIn, ownerEmail, now }: Options): RequestHandler {
  const find = db.prepare("SELECT id, timezone FROM users WHERE auth_id = ?");
  const visit = db.prepare("INSERT OR IGNORE INTO visits (user_id, day) VALUES (?, ?)");
  // The email must be one Google has checked, or anyone could type in the owner's.
  const ownsApp = (person: Person) => ownerEmail !== "" && person.emailVerified && person.email.toLowerCase() === ownerEmail.toLowerCase();

  const userFor = db.transaction((person: Person, owner: boolean): User => {
    const known = find.get(person.authId) as User | undefined;
    if (known) return known;
    if (owner) {
      // The owner's first sign-in takes over the games they imported before there was sign-in.
      const local = db.prepare("SELECT id FROM users WHERE auth_id IS NULL ORDER BY id LIMIT 1").pluck().get();
      if (local !== undefined) {
        db.prepare("UPDATE users SET auth_id = ?, display_name = ? WHERE id = ?").run(person.authId, person.name, local);
        return find.get(person.authId) as User;
      }
    }
    return addUser(db, person.name, person.authId);
  });

  return async (request, _response, next) => {
    if (!signIn) visitors.set(request, { user: localUser(db), owner: true });
    else {
      const person = await signIn.who(request);
      if (person) {
        const owner = ownsApp(person);
        const user = userFor(person, owner);
        visit.run(user.id, localDay(now(), user.timezone));
        visitors.set(request, { user, owner });
      }
    }
    next();
  };
}

/** Everything needs a signed-in user unless it is listed here, so a forgotten check fails safe. */
const open = ["GET /me", "GET /events", "GET /places", "POST /places/reports"];
const openCalendar = /^GET \/places\/\d+\/calendar\.ics$/; // the same live places anyone can already read
export const requireSignIn: RequestHandler = (request, _response, next) => {
  const path = request.path.replace(/\/+$/, "").toLowerCase();
  const asked = `${request.method} ${path}`;
  if (!open.includes(asked) && !openCalendar.test(asked)) currentUser(request);
  next();
};
export const requireOwner: RequestHandler = (request, _response, next) => {
  if (!isOwner(request)) throw new AppError(404, "No such address"); // don't even say it exists
  next();
};
