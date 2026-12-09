// BeeRoom: phone notifications (IRCv3 draft/webpush). BeeIRCd keeps the push
// subscriptions per services account and does the sending; BeeRoom only passes
// the browser's subscription on with WEBPUSH commands over the network's own IRC
// connection and reads the answers back:
//   WEBPUSH REGISTER <endpoint> <keys>  -> WEBPUSH REGISTER <endpoint>
//   WEBPUSH UNREGISTER <endpoint>       -> WEBPUSH UNREGISTER <endpoint>
//   WEBPUSH LIST                        -> WEBPUSH DEVICE ... (0 or more), WEBPUSH END
//   WEBPUSH SET [<key> <on|off>]        -> WEBPUSH SETTINGS mentions=on private=on text=off
//   errors                              -> FAIL WEBPUSH <CODE> [<endpoint>] :<text>
// One request per network is in flight at a time, so every answer belongs to
// the oldest open request. Nothing is stored here.
import type Network from "../models/network";
import type {
	BeeWebPushDevice,
	BeeWebPushError,
	BeeWebPushOp,
	BeeWebPushResult,
	BeeWebPushSettingKey,
	BeeWebPushSettings,
	BeeWebPushSubscription,
} from "../../shared/types/beeWebPush";

export const WEBPUSH_CAP = "draft/webpush";
export const WEBPUSH_TIMEOUT_MS = 15000;
// open + waiting requests per network; more than this is a stuck or noisy tab
export const WEBPUSH_MAX_QUEUE = 8;
export const WEBPUSH_MAX_DEVICES = 50;

const MAX_ENDPOINT = 1024;
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
const SETTING_KEYS: BeeWebPushSettingKey[] = ["mentions", "private", "text"];

type Answer = Omit<BeeWebPushResult, "network" | "op">;

type Request = {
	op: BeeWebPushOp;
	params: string[];
	endpoint?: string;
	devices: BeeWebPushDevice[];
	done: (answer: Answer) => void;
	timer?: ReturnType<typeof setTimeout>;
};

type Queue = {current: Request | null; waiting: Request[]};

const queues = new WeakMap<Network, Queue>();

const getQueue = (network: Network): Queue => {
	let queue = queues.get(network);

	if (!queue) {
		queue = {current: null, waiting: []};
		queues.set(network, queue);
	}

	return queue;
};

// The VAPID key when this connection has draft/webpush, else null
export const beeWebPushVapid = (network: Network): string | null => {
	const ircNet = network.irc?.network as
		| {
				cap?: {isEnabled?: (name: string) => boolean};
				supports?: (name: string) => unknown;
		  }
		| undefined;

	if (!ircNet?.cap?.isEnabled?.(WEBPUSH_CAP) || typeof ircNet.supports !== "function") {
		return null;
	}

	const vapid = ircNet.supports("VAPID");

	return typeof vapid === "string" && vapid.length <= 200 && B64URL.test(vapid) ? vapid : null;
};

// Something that can go in one IRC parameter: an https URL, no spaces
export const isWebPushEndpoint = (endpoint: unknown): endpoint is string => {
	if (
		typeof endpoint !== "string" ||
		endpoint.length > MAX_ENDPOINT ||
		!endpoint.startsWith("https://") ||
		/[\s\0]/.test(endpoint)
	) {
		return false;
	}

	try {
		return new URL(endpoint).protocol === "https:";
	} catch {
		return false;
	}
};

const isKey = (value: unknown, max: number): value is string =>
	typeof value === "string" && value.length > 0 && value.length <= max && B64URL.test(value);

// The browser's PushSubscription.toJSON() -> [endpoint, "p256dh=...;auth=..."]
export const webPushRegisterParams = (subscription: unknown): [string, string] | null => {
	if (!subscription || typeof subscription !== "object") {
		return null;
	}

	const sub = subscription as BeeWebPushSubscription;

	if (
		!isWebPushEndpoint(sub.endpoint) ||
		!sub.keys ||
		!isKey(sub.keys.p256dh, 200) ||
		!isKey(sub.keys.auth, 100)
	) {
		return null;
	}

	return [sub.endpoint, `p256dh=${sub.keys.p256dh};auth=${sub.keys.auth}`];
};

export const isWebPushSettingKey = (key: unknown): key is BeeWebPushSettingKey =>
	typeof key === "string" && (SETTING_KEYS as string[]).includes(key);

// WEBPUSH DEVICE <endpoint> <label> <created> <lastused> (params after DEVICE)
export const parseWebPushDevice = (params: string[]): BeeWebPushDevice | null => {
	const [endpoint, label, created, lastUsed] = params;

	if (!isWebPushEndpoint(endpoint) || typeof label !== "string" || !label) {
		return null;
	}

	const num = (value: unknown) =>
		typeof value === "string" && /^\d{1,12}$/.test(value) ? Number(value) : 0;

	return {
		endpoint,
		label: label.slice(0, 64),
		created: num(created),
		lastUsed: num(lastUsed),
	};
};

// WEBPUSH SETTINGS mentions=on private=on text=off (params after SETTINGS).
// The account defaults fill anything the server leaves out.
export const parseWebPushSettings = (params: string[]): BeeWebPushSettings => {
	const settings: BeeWebPushSettings = {mentions: true, private: true, text: false};

	for (const param of params) {
		for (const pair of param.split(/\s+/)) {
			const [key, value] = pair.split("=", 2);
			const name = (key || "").toLowerCase();

			if (isWebPushSettingKey(name) && (value === "on" || value === "off")) {
				settings[name] = value === "on";
			}
		}
	}

	return settings;
};

function sendNext(network: Network) {
	const queue = getQueue(network);

	if (queue.current) {
		return;
	}

	const request = queue.waiting.shift();

	if (!request) {
		return;
	}

	queue.current = request;
	request.timer = setTimeout(() => {
		finish(network, {ok: false, error: {code: "TIMEOUT", text: "The server did not answer"}});
	}, WEBPUSH_TIMEOUT_MS);

	network.irc?.raw("WEBPUSH", ...request.params);
}

// Ends the open request with this answer and sends the next one
function finish(network: Network, answer: Answer) {
	const queue = getQueue(network);
	const request = queue.current;

	if (!request) {
		return;
	}

	if (request.timer) {
		clearTimeout(request.timer);
	}

	queue.current = null;
	request.done(answer);
	sendNext(network);
}

const unsupported = (): Answer => ({
	ok: false,
	error: {code: "UNSUPPORTED", text: "This network has no phone notifications"},
});

// Queue one WEBPUSH command; done() gets exactly one answer
export const beeWebPushRequest = (
	network: Network,
	op: BeeWebPushOp,
	params: string[],
	done: (answer: Answer) => void,
	endpoint?: string
) => {
	if (!network.irc?.connected || !beeWebPushVapid(network)) {
		done(unsupported());
		return;
	}

	const queue = getQueue(network);

	if (queue.waiting.length + (queue.current ? 1 : 0) >= WEBPUSH_MAX_QUEUE) {
		done({ok: false, error: {code: "BUSY", text: "Too many requests, try again"}});
		return;
	}

	queue.waiting.push({op, params, endpoint, devices: [], done});
	sendNext(network);
};

// A WEBPUSH line from the server (params after the command)
export const beeWebPushReply = (network: Network, params: string[]) => {
	const request = getQueue(network).current;
	const sub = (params[0] || "").toUpperCase();
	const rest = params.slice(1);

	if (!request) {
		return;
	}

	switch (sub) {
		case "REGISTER":
		case "UNREGISTER":
			if (request.op === sub.toLowerCase()) {
				finish(network, {ok: true, endpoint: rest[0] || request.endpoint});
			}

			break;
		case "DEVICE":
			if (request.op === "list" && request.devices.length < WEBPUSH_MAX_DEVICES) {
				const device = parseWebPushDevice(rest);

				if (device) {
					request.devices.push(device);
				}
			}

			break;
		case "END":
			if (request.op === "list") {
				finish(network, {ok: true, devices: request.devices});
			}

			break;
		case "SETTINGS":
			if (request.op === "set") {
				finish(network, {ok: true, settings: parseWebPushSettings(rest)});
			}

			break;
	}
};

// FAIL WEBPUSH <code> [<context>...] :<text>
export const beeWebPushFail = (network: Network, code: unknown, text: unknown) => {
	const error: BeeWebPushError = {
		code: typeof code === "string" && code ? code.slice(0, 40) : "INTERNAL_ERROR",
		text: typeof text === "string" ? text.slice(0, 300) : "",
	};

	finish(network, {ok: false, error});
};

// The IRC connection closed: every open and waiting request fails
export const beeWebPushForget = (network: Network) => {
	const queue = getQueue(network);
	const all = [...(queue.current ? [queue.current] : []), ...queue.waiting];

	queue.current = null;
	queue.waiting = [];

	for (const request of all) {
		if (request.timer) {
			clearTimeout(request.timer);
		}

		request.done({ok: false, error: {code: "DISCONNECTED", text: "Not connected"}});
	}
};
