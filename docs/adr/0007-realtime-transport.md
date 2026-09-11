# Real-time transport: WebSockets

We use WebSockets for communication during a Sparring Session rather than REST polling or Server-Sent Events. The persistent connection is required by two features: mid-game prompt steering (client → server) and streaming hint text (server → client). FastAPI has first-class WebSocket support. REST polling was rejected due to added latency between a player's move and the engine's response, which degrades the game feel.
