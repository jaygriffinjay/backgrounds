/** This project's base port. The web app runs here and the tRPC server on the next one up, so
 * several projects never collide: give each its own base (3200, 3210, 3220, ...). */
export const BASE_PORT = 3200;

export const WEB_PORT = BASE_PORT;

/** The tRPC server's port; Vite's proxy reads it too. Override with the PORT env var. */
export const SERVER_PORT = Number(process.env.PORT ?? BASE_PORT + 1);
