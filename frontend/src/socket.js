import { io } from "socket.io-client";

// Hent også de seneste data efter en afbrudt forbindelse.
export function watchProjects(refresh) {
  const socket = io();
  socket.on("projectsChanged", refresh);
  socket.on("connect", refresh);
  socket.on("connect_error", refresh);

  return () => socket.disconnect();
}
