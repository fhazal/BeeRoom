// BeeRoom: IRCv3 typing notifications (+typing on TAGMSG).
// Receiving: who is typing in which room, for the people list and the line
// above the composer. Sending: what our composer tells the room.
import {reactive} from "vue";
import type {BeeTypingState} from "../../../shared/beeTags";

// "active" counts for this long unless another one comes in
export const BEE_TYPING_EXPIRE = 6000;
// We send "active" at most this often
export const BEE_TYPING_THROTTLE = 3000;
// No key pressed for this long: we send "paused"
export const BEE_TYPING_IDLE = 5000;
// Most typers we keep per room (the line says "Several people" anyway)
const MAX_TYPERS = 50;

type Timer = ReturnType<typeof setTimeout>;

// ---------- Receiving ----------

// Room id -> nicks typing there, in the order they started
const typing = reactive<Record<number, string[]>>({});
const expiry = new Map<string, Timer>();

const keyOf = (chan: number, nick: string) => chan + " " + nick.toLowerCase();

const forget = (chan: number, nick: string) => {
	const key = keyOf(chan, nick);
	const timer = expiry.get(key);

	if (timer) {
		clearTimeout(timer);
		expiry.delete(key);
	}

	const list = typing[chan];

	if (!list) {
		return;
	}

	const lower = nick.toLowerCase();
	const rest = list.filter((n) => n.toLowerCase() !== lower);

	if (rest.length === list.length) {
		return;
	}

	if (rest.length) {
		typing[chan] = rest;
	} else {
		delete typing[chan];
	}
};

// Someone's typing state came in. "paused" and "done" clear it right away.
export const beeTypingReceived = (chan: number, nick: string, state: unknown) => {
	if (state !== "active") {
		forget(chan, nick);
		return;
	}

	const list = typing[chan] || [];
	const lower = nick.toLowerCase();
	const known = list.some((n) => n.toLowerCase() === lower);

	if (!known && list.length >= MAX_TYPERS) {
		return;
	}

	const key = keyOf(chan, nick);
	const timer = expiry.get(key);

	if (timer) {
		clearTimeout(timer);
	}

	expiry.set(
		key,
		setTimeout(() => forget(chan, nick), BEE_TYPING_EXPIRE)
	);

	if (!known) {
		typing[chan] = [...list, nick];
	}
};

// A message from that nick ends their typing
export const beeTypingMessage = (chan: number, nick: string) => forget(chan, nick);

export const beeTypingNicks = (chan: number): string[] => typing[chan] || [];

export const isBeeTyping = (chan: number, nick: string) => {
	const lower = nick.toLowerCase();
	return !!typing[chan]?.some((n) => n.toLowerCase() === lower);
};

// ---------- Sending ----------

type Outgoing = {state: BeeTypingState; lastActive: number; idle?: Timer};
type Sender = (target: number, state: BeeTypingState) => void;

const outgoing = new Map<number, Outgoing>();

let sender: Sender = () => {};

// The socket events file hands us the way out
export const setBeeTypingSender = (send: Sender) => {
	sender = send;
};

// Sent or cleared: "done", but only when the room was told we were typing
export const beeTypingStop = (target: number) => {
	const out = outgoing.get(target);

	if (!out) {
		return;
	}

	clearTimeout(out.idle);
	out.idle = undefined;

	if (out.state !== "done") {
		out.state = "done";
		sender(target, "done");
	}
};

// The composer text changed. allowed: the setting is on and this is a
// channel or query. Commands (/join, /me...) are not announced.
export const beeTypingInput = (target: number, text: string, allowed: boolean) => {
	const command = text[0] === "/" && text[1] !== "/";

	if (!allowed || !text || command) {
		beeTypingStop(target);
		return;
	}

	let out = outgoing.get(target);

	if (!out) {
		out = {state: "done", lastActive: -Infinity};
		outgoing.set(target, out);
	}

	const now = Date.now();

	if (now - out.lastActive >= BEE_TYPING_THROTTLE) {
		out.state = "active";
		out.lastActive = now;
		sender(target, "active");
	}

	clearTimeout(out.idle);
	const entry = out;
	entry.idle = setTimeout(() => {
		entry.idle = undefined;

		if (entry.state === "active") {
			entry.state = "paused";
			sender(target, "paused");
		}
	}, BEE_TYPING_IDLE);
};
