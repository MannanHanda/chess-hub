import { join, sep } from "node:path";
import { Router, static as serveFiles } from "express";

/** Sends the built pages. Only used online: during development Vite does this. */
export function builtPages(folder: string) {
  const router = Router();
  router.use(serveFiles(folder, {
    index: false,
    // Vite puts a fingerprint of the contents in these names, so a browser may keep them for good.
    setHeaders: (response, path) => { if (path.startsWith(join(folder, "assets") + sep)) response.set("Cache-Control", "public, max-age=31536000, immutable"); },
  }));
  // /games/12 is a page inside the app, not a file. A missing file, such as a script from an old version, is a real 404.
  router.get("/{*splat}", (request, response, next) => {
    if (/\.\w+$/.test(request.path)) return next();
    response.sendFile("index.html", { root: folder });
  });
  router.use((_request, response) => void response.status(404).type("text").send("Not found"));
  return router;
}
