// BeeRoom: phone notifications through the IRC server (IRCv3 draft/webpush).
// The browser asks the BeeRoom server, which sends WEBPUSH commands over the
// network's own IRC connection and hands the parsed answer back.

export type BeeWebPushOp = "register" | "unregister" | "list" | "set";

export type BeeWebPushSettingKey = "mentions" | "private" | "text";

export type BeeWebPushSettings = {
	mentions: boolean;
	private: boolean;
	text: boolean;
};

// One line of WEBPUSH LIST: WEBPUSH DEVICE <endpoint> <label> <created> <lastused>
export type BeeWebPushDevice = {
	endpoint: string;
	label: string; // "Chrome", "Safari", "Firefox", "Edge" or the push host
	created: number; // unix seconds
	lastUsed: number; // unix seconds, 0 = never
};

export type BeeWebPushError = {
	code: string; // FAIL WEBPUSH <code>, or ours: UNSUPPORTED, TIMEOUT, BUSY, DISCONNECTED
	text: string;
};

export type BeeWebPushResult = {
	network: string;
	op: BeeWebPushOp;
	ok: boolean;
	endpoint?: string; // register / unregister
	devices?: BeeWebPushDevice[]; // list
	settings?: BeeWebPushSettings; // set
	error?: BeeWebPushError;
};

export type BeeWebPushSubscription = {
	endpoint?: unknown;
	keys?: {p256dh?: unknown; auth?: unknown};
};
