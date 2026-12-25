import { mountRoom } from "./room.js";
import { mountRadio } from "./songbook.js";

// Every page is the same room. The address decides whether the radio is open.
const room = document.querySelector<HTMLElement>(".room")!;
mountRoom(room);
mountRadio(room);
