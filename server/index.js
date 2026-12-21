import { createArena } from "./arena.js";

const port = process.env.PORT || 3001;
createArena().http.listen(port, () => console.log(`Typing Arena server on http://localhost:${port}`));
