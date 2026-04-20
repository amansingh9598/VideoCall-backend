import express from "express";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import { Server } from "socket.io";

dotenv.config();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  }),
);
app.use(express.json());

app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, message: "Signaling server is running" });
});

const connectedUsers = new Map(); // userId => socketId
const socketToUser = new Map(); // socketId => userId

io.on("connection", (socket) => {
  socket.on("register-user", ({ userId }) => {
    if (!userId) return;
    connectedUsers.set(userId, socket.id);
    socketToUser.set(socket.id, userId);

    io.emit("online-users", Array.from(connectedUsers.keys()));
  });

  socket.on("call-user", ({ to, from, offer, callType }) => {
    const targetSocketId = connectedUsers.get(to);

    if (!targetSocketId) {
      socket.emit("user-unavailable", {
        message: "User is offline or unavailable.",
        to,
      });
      return;
    }

    io.to(targetSocketId).emit("incoming-call", {
      from,
      offer,
      callType,
    });
  });

  socket.on("answer-call", ({ to, from, answer }) => {
    const targetSocketId = connectedUsers.get(to);
    if (!targetSocketId) return;

    io.to(targetSocketId).emit("call-answered", {
      from,
      answer,
    });
  });

  socket.on("reject-call", ({ to, from }) => {
    const targetSocketId = connectedUsers.get(to);
    if (!targetSocketId) return;

    io.to(targetSocketId).emit("call-rejected", { from });
  });

  socket.on("ice-candidate", ({ to, candidate, from }) => {
    const targetSocketId = connectedUsers.get(to);
    if (!targetSocketId) return;

    io.to(targetSocketId).emit("ice-candidate", {
      candidate,
      from,
    });
  });

  socket.on("end-call", ({ to, from }) => {
    const targetSocketId = connectedUsers.get(to);
    if (!targetSocketId) return;

    io.to(targetSocketId).emit("call-ended", { from });
  });

  socket.on("disconnect", () => {
    const userId = socketToUser.get(socket.id);
    if (userId) {
      connectedUsers.delete(userId);
      socketToUser.delete(socket.id);
      io.emit("online-users", Array.from(connectedUsers.keys()));
    }
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Signaling server running on http://localhost:${PORT}`);
});
