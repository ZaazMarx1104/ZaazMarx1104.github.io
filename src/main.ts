import { mountCompanion } from "./companion.js";
import { mountDesk } from "./desk.js";
import { mountPlayer } from "./player.js";
import { mountRoom } from "./room.js";

// Every page is the same room. The address decides which desk item is open.
const room = document.querySelector<HTMLElement>(".room")!;
mountRoom(room);
mountPlayer(room, mountCompanion(room));
mountDesk(room);
