// BeeRoom: phone notifications through the IRC server (draft/webpush).
// Plain helpers for the Settings card and the one-time hint; no browser calls
// here, so the tests can feed them any situation.

export type BeeWebPushEnv = {
	vapid: string | null | undefined; // the network's key: it offers draft/webpush
	account: string | null | undefined; // services account we are signed in to
	secure: boolean; // https (or localhost): push needs it
	hasPush: boolean; // service worker + PushManager + Notification
	ios: boolean; // iPhone or iPad
	standalone: boolean; // opened from the home screen
	permission: NotificationPermission | "unsupported";
};

export type BeeWebPushBlocker = "nohttps" | "ios" | "unsupported" | "blocked" | null;

export type BeeWebPushView = {
	card: boolean; // the new card replaces the old Lounge push block
	blocker: BeeWebPushBlocker; // why this device can't turn it on
	guest: boolean; // not signed in: "Sign in to your nick first"
	canToggle: boolean; // the "Notify me on this phone" switch works
	manage: boolean; // "Ping me for" and "Devices" (they belong to the account)
};

export const beeWebPushView = (env: BeeWebPushEnv): BeeWebPushView => {
	const card = !!env.vapid;
	let blocker: BeeWebPushBlocker = null;

	if (!env.secure) {
		blocker = "nohttps";
	} else if (env.ios && !env.standalone) {
		// Apple's rule: web push only for a site added to the home screen (iOS 16.4+)
		blocker = "ios";
	} else if (!env.hasPush) {
		blocker = "unsupported";
	} else if (env.permission === "denied") {
		blocker = "blocked";
	}

	const guest = !env.account;

	return {
		card,
		blocker: card ? blocker : null,
		guest: card && guest,
		canToggle: card && !blocker && !guest,
		manage: card && !guest,
	};
};

// The one-time "Get this on your phone next time?" hint (Option A)
export const beeShouldOfferPushHint = (input: {
	shownBefore: boolean;
	highlight: boolean;
	env: BeeWebPushEnv;
	subscribed: boolean;
}) =>
	!input.shownBefore &&
	input.highlight &&
	!input.subscribed &&
	input.env.permission !== "denied" &&
	beeWebPushView(input.env).canToggle;

export const isBeeIos = (platform: string, userAgent: string, maxTouchPoints: number) =>
	/^(iPhone|iPad|iPod)/.test(platform) ||
	/\b(iPhone|iPad|iPod)\b/.test(userAgent) ||
	// iPadOS 13+ says it is a Mac
	(platform === "MacIntel" && maxTouchPoints > 1);

// "Android", "iOS", "Windows"... for the "This phone" line
export const beeOsName = (userAgent: string, ios = false) => {
	if (ios || /\b(iPhone|iPad|iPod)\b/.test(userAgent)) {
		return /iPad/.test(userAgent) ? "iPadOS" : "iOS";
	}

	if (/Android/i.test(userAgent)) {
		return "Android";
	}

	if (/CrOS/.test(userAgent)) {
		return "ChromeOS";
	}

	if (/Windows/i.test(userAgent)) {
		return "Windows";
	}

	if (/Mac OS X|Macintosh/.test(userAgent)) {
		return "macOS";
	}

	if (/Linux|X11/.test(userAgent)) {
		return "Linux";
	}

	return "";
};

// "3 days ago" for the devices list (unix seconds)
export const beeAgo = (seconds: number, nowSeconds: number) => {
	if (!seconds) {
		return "";
	}

	const diff = Math.max(0, nowSeconds - seconds);
	const steps: [number, string][] = [
		[86400 * 365, "year"],
		[86400 * 30, "month"],
		[86400, "day"],
		[3600, "hour"],
		[60, "minute"],
	];

	for (const [size, name] of steps) {
		const n = Math.floor(diff / size);

		if (n >= 1) {
			return `${n} ${name}${n > 1 ? "s" : ""} ago`;
		}
	}

	return "just now";
};

export const beeB64UrlToBytes = (value: string) => {
	const b64 = value.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
	const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
	const raw = atob(padded);
	const bytes = new Uint8Array(raw.length);

	for (let i = 0; i < raw.length; i++) {
		bytes[i] = raw.charCodeAt(i);
	}

	return bytes;
};

// Is this subscription made with that VAPID key? null = the browser doesn't say
export const beeSameKey = (
	key: ArrayBuffer | null | undefined,
	vapid: string | null | undefined
): boolean | null => {
	if (!key) {
		return null;
	}

	if (!vapid) {
		return false;
	}

	let want: Uint8Array;

	try {
		want = beeB64UrlToBytes(vapid);
	} catch {
		return false;
	}

	const have = new Uint8Array(key);
	return have.length === want.length && have.every((b, i) => b === want[i]);
};

// Plain words for FAIL WEBPUSH codes and our own errors
export const beeWebPushErrorText = (code: string | undefined, text?: string) => {
	switch (code) {
		case "ACCOUNT_REQUIRED":
			return "Sign in to your nick first.";
		case "MAX_REGISTRATIONS":
			return "Your nick already has the most devices. Remove one below, then try again.";
		case "DISABLED":
			return "Phone notifications are turned off on this server.";
		case "TIMEOUT":
			return "The server did not answer. Try again.";
		case "DISCONNECTED":
			return "The chat lost its connection. Wait until it is back (or reload), then try again.";
		case "UNSUPPORTED":
			return "Not connected to a server with phone notifications.";
		case "BUSY":
			return "Too many requests. Try again in a moment.";
		default:
			return text || "Something went wrong. Try again.";
	}
};

// A chat name that a notification click may open: a channel or a nick
export const isBeeChatName = (name: unknown): name is string =>
	typeof name === "string" &&
	name.length > 0 &&
	name.length <= 64 &&
	!/[\s,\x00-\x1f]/.test(name) &&
	(/^[#&]/.test(name) || /^[^#&!+:@*?$0-9-][^!@*?]*$/.test(name));
