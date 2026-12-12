import { vi } from "vitest"
import { WebSocket } from "ws"

vi.stubGlobal("WebSocket", WebSocket)
