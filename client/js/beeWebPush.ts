// BeeRoom: phone notifications through the IRC server (IRCv3 draft/webpush).
// The browser subscribes with the network's VAPID key and hands the subscription
// to BeeRoom's server, which sends WEBPUSH commands over the IRC connection;
// BeeIRCd keeps it per services account and pushes while you are away.
// Used by the Settings card, the one-time hint and notification clicks.
import {nextTick, reactive} from "vue";
import socket from "./socket";
import {store} from "./store";
import storage from "./localStorage";
import {navigate, switchToChannel} from "./router";
import {brandImg} from "./helpers/brand";
import {
	beeB64UrlToBytes,
	beeSameKey,
	beeShouldOfferPushHint,
	beeWebPushErrorText,
	beeWebPushView,
	isBeeChatName,
	isBeeIos,
	type BeeWebPushEnv,
} from "./helpers/beeWebPush";
import type {ClientNetwork} from "./types";
import type {
	BeeWebPushDevice,
	BeeWebPushOp,
	BeeWebPushResult,
	BeeWebPushSettingKey,
	BeeWebPushSettings,
} from "../../shared/types/beeWebPush";

const HINT_KEY = "bee.pushHint";
const REQUEST_TIMEOUT_MS = 20000;
const OPEN_WAIT_MS = 5 * 60 * 1000;

export const beeWebPushState = reactive({
	network: null as string | null, // the network the lists below belong to
	endpoint: null as string | null, // this browser's subscription for that network's key
	devices: [] as BeeWebPushDevice[],
	listed: false, // the devices list came back at least once
	settings: null as BeeWebPushSettings | null,
	permission: "default" as NotificationPermission | "unsupported",
	busy: false,
	error: "",
	hint: null as string | null, // network uuid while the hint is shown
	hintError: "",
});

// ---- environment ---------------------------------------------------------

const hasPush = () =>
	"serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const permissionNow = (): NotificationPermission | "unsupported" =>
	"Notification" in window ? Notification.permission : "unsupported";

export const beeWebPushEnv = (network: ClientNetwork | undefined): BeeWebPushEnv => {
	const nav = navigator as Navigator & {standalone?: boolean};

	return {
		vapid: network?.bee?.webpush,
		account: network?.bee?.account,
		secure:
			window.isSecureContext !== false &&
			(location.protocol === "https:" ||
				location.hostname === "localhost" ||
				location.hostname === "127.0.0.1"),
		hasPush: hasPush(),
		ios: isBeeIos(navigator.platform || "", navigator.userAgent, navigator.maxTouchPoints || 0),
		standalone:
			nav.standalone === true ||
			(typeof window.matchMedia === "function" &&
				window.matchMedia("(display-mode: standalone)").matches),
		permission: beeWebPushState.permission,
	};
};

// The network whose card Settings shows: the one in the sidebar, or else the
// first one that offers phone notifications
export const beeWebPushNetwork = (shown: ClientNetwork | undefined) =>
	shown?.bee?.webpush ? shown : store.state.networks.find((n) => n.bee?.webpush) || undefined;

// ---- requests to BeeRoom's server ----------------------------------------

type Pending = {
	network: string;
	op: BeeWebPushOp;
	resolve: (result: BeeWebPushResult) => void;
	timer: ReturnType<typeof setTimeout>;
};

const pending: Pending[] = [];

socket.on("webpush:result", (result) => {
	if (!result || typeof result !== "object") {
		return;
	}

	// The server answers one request per network at a time, in order
	const index = pending.findIndex((p) => p.network === result.network && p.op === result.op);

	if (index < 0) {
		return;
	}

	const [request] = pending.splice(index, 1);
	clearTimeout(request.timer);
	request.resolve(result);
});

// The connection to BeeRoom dropped: nothing still open will be answered
socket.on("disconnect", () => {
	for (const p of pending.splice(0)) {
		clearTimeout(p.timer);
		p.resolve({
			network: p.network,
			op: p.op,
			ok: false,
			error: {code: "DISCONNECTED", text: ""},
		});
	}
});

const request = (
	op: BeeWebPushOp,
	data: {network: string} & Record<string, unknown>
): Promise<BeeWebPushResult> =>
	new Promise((resolve) => {
		// socket.io would hold it until a reconnect, when this session may be gone
		if (!socket.connected) {
			resolve({
				network: data.network,
				op,
				ok: false,
				error: {code: "DISCONNECTED", text: ""},
			});
			return;
		}

		const entry: Pending = {
			network: data.network,
			op,
			resolve,
			timer: setTimeout(() => {
				const index = pending.indexOf(entry);

				if (index >= 0) {
					pending.splice(index, 1);
				}

				resolve({
					network: data.network,
					op,
					ok: false,
					error: {code: "TIMEOUT", text: ""},
				});
			}, REQUEST_TIMEOUT_MS),
		};
		pending.push(entry);
		// the socket types list each event; op is one of them
		(socket.emit as (event: string, payload: unknown) => void)(`webpush:${op}`, data);
	});

const failText = (result: BeeWebPushResult) =>
	beeWebPushErrorText(result.error?.code, result.error?.text);

// ---- the browser's push subscription -------------------------------------

const registration = async () => {
	if (!(await navigator.serviceWorker.getRegistration())) {
		await navigator.serviceWorker.register("service-worker.js");
	}

	return navigator.serviceWorker.ready;
};

const currentSubscription = async () => {
	if (!hasPush()) {
		return null;
	}

	const reg = await navigator.serviceWorker.getRegistration();
	return reg?.pushManager ? reg.pushManager.getSubscription() : null;
};

// This browser's endpoint when it is subscribed with the network's key.
// A browser that doesn't tell the key counts it as ours; the devices list decides.
const ownEndpoint = async (vapid: string | null | undefined) => {
	try {
		const sub = await currentSubscription();

		if (!sub || beeSameKey(sub.options?.applicationServerKey, vapid) === false) {
			return null;
		}

		return sub.endpoint;
	} catch {
		return null;
	}
};

// The switch: subscribed with this key, and the server still has it
export const beeWebPushIsOn = () =>
	!!beeWebPushState.endpoint &&
	(!beeWebPushState.listed ||
		beeWebPushState.devices.some((d) => d.endpoint === beeWebPushState.endpoint));

// Fill the card: this browser's endpoint, the devices list and the settings
export async function beeWebPushLoad(network: ClientNetwork) {
	const uuid = network.uuid;

	if (beeWebPushState.network !== uuid) {
		beeWebPushState.devices = [];
		beeWebPushState.listed = false;
		beeWebPushState.settings = null;
		beeWebPushState.error = "";
	}

	beeWebPushState.network = uuid;
	beeWebPushState.permission = permissionNow();
	beeWebPushState.endpoint = await ownEndpoint(network.bee?.webpush);

	if (!network.bee?.webpush || !network.bee.account) {
		beeWebPushState.devices = [];
		beeWebPushState.listed = false;
		beeWebPushState.settings = null;
		return;
	}

	const [list, settings] = await Promise.all([
		request("list", {network: uuid}),
		request("set", {network: uuid}),
	]);

	if (beeWebPushState.network !== uuid) {
		return;
	}

	if (list.ok && list.devices) {
		beeWebPushState.devices = list.devices;
		beeWebPushState.listed = true;
	}

	if (settings.ok && settings.settings) {
		beeWebPushState.settings = settings.settings;
	}

	const failed = [list, settings].find((r) => !r.ok);
	beeWebPushState.error = failed ? failText(failed) : "";
}

const refreshDevices = async (uuid: string) => {
	const list = await request("list", {network: uuid});

	if (list.ok && list.devices && beeWebPushState.network === uuid) {
		beeWebPushState.devices = list.devices;
		beeWebPushState.listed = true;
	}
};

// Switch on: ask for permission, subscribe with the network's key, register it
// with the IRC server. Returns an error text, or "" when it worked.
export async function beeWebPushTurnOn(network: ClientNetwork): Promise<string> {
	const vapid = network.bee?.webpush;

	if (!vapid) {
		return beeWebPushErrorText("UNSUPPORTED");
	}

	beeWebPushState.busy = true;
	beeWebPushState.network = network.uuid;

	try {
		if (permissionNow() === "default") {
			await Notification.requestPermission();
		}

		beeWebPushState.permission = permissionNow();

		if (beeWebPushState.permission !== "granted") {
			return "Notifications are not allowed for this site.";
		}

		const reg = await registration();
		let sub = await reg.pushManager.getSubscription();

		// A browser has one subscription per site. The old Lounge push (or another
		// network) made it with a different key: let it go first.
		if (sub && beeSameKey(sub.options?.applicationServerKey, vapid) !== true) {
			if (
				!store.state.serverConfiguration?.public &&
				beeSameKey(
					sub.options?.applicationServerKey,
					store.state.serverConfiguration?.applicationServerKey
				) === true
			) {
				socket.emit("push:unregister");
			}

			await sub.unsubscribe();
			store.commit("pushNotificationState", "supported");
			sub = null;
		}

		if (!sub) {
			sub = await reg.pushManager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: beeB64UrlToBytes(vapid),
			});
		}

		const result = await request("register", {
			network: network.uuid,
			subscription: sub.toJSON(),
		});

		if (!result.ok) {
			await sub.unsubscribe().catch(() => false);
			beeWebPushState.endpoint = null;
			return failText(result);
		}

		beeWebPushState.endpoint = sub.endpoint;
		await refreshDevices(network.uuid);
		return "";
	} catch (e) {
		// eslint-disable-next-line no-console
		console.error(e);
		beeWebPushState.permission = permissionNow();
		return "This browser could not turn on notifications.";
	} finally {
		beeWebPushState.busy = false;
	}
}

// Switch off: the IRC server forgets this browser, then the browser unsubscribes
export async function beeWebPushTurnOff(network: ClientNetwork) {
	beeWebPushState.busy = true;

	try {
		const sub = await currentSubscription();
		const endpoint = beeWebPushState.endpoint || sub?.endpoint;

		if (endpoint) {
			const result = await request("unregister", {network: network.uuid, endpoint});

			if (!result.ok && result.error?.code !== "INVALID_PARAMS") {
				beeWebPushState.error = failText(result);
			}
		}

		if (sub && beeSameKey(sub.options?.applicationServerKey, network.bee?.webpush) !== false) {
			await sub.unsubscribe();
		}

		beeWebPushState.endpoint = null;
		await refreshDevices(network.uuid);
	} catch (e) {
		// eslint-disable-next-line no-console
		console.error(e);
	} finally {
		beeWebPushState.busy = false;
	}
}

// "Remove" in the devices list; removing this browser is the same as switching off
export async function beeWebPushRemove(network: ClientNetwork, endpoint: string) {
	if (endpoint === beeWebPushState.endpoint) {
		return beeWebPushTurnOff(network);
	}

	beeWebPushState.busy = true;

	try {
		const result = await request("unregister", {network: network.uuid, endpoint});
		beeWebPushState.error = result.ok ? "" : failText(result);
		await refreshDevices(network.uuid);
	} finally {
		beeWebPushState.busy = false;
	}
}

export async function beeWebPushSet(
	network: ClientNetwork,
	key: BeeWebPushSettingKey,
	on: boolean
) {
	const result = await request("set", {network: network.uuid, key, on});

	if (beeWebPushState.network !== network.uuid) {
		return;
	}

	if (result.ok && result.settings) {
		beeWebPushState.settings = result.settings;
		beeWebPushState.error = "";
	} else {
		beeWebPushState.error = failText(result);
	}
}

// "Sign in" for guests: the network's lobby with the NickServ command ready to finish
export async function beeWebPushSignIn(network: ClientNetwork) {
	const lobby = network.channels[0];

	if (!lobby) {
		return;
	}

	if (!lobby.pendingMessage.trim()) {
		lobby.pendingMessage = "/msg NickServ IDENTIFY ";
	}

	await navigate("RoutedChat", {id: lobby.id});
	await nextTick();

	const input = document.getElementById("input") as HTMLTextAreaElement | null;

	if (input) {
		input.focus();
		input.setSelectionRange(input.value.length, input.value.length);
	}
}

// ---- the one-time hint (Option A) ----------------------------------------

let hintChecking = false;

// A highlight arrived while BeeRoom is open: offer phone notifications once ever
export async function beeWebPushOnHighlight(network: ClientNetwork) {
	if (hintChecking || beeWebPushState.hint || storage.get(HINT_KEY)) {
		return;
	}

	const env = {...beeWebPushEnv(network), permission: permissionNow()};

	if (!beeShouldOfferPushHint({shownBefore: false, highlight: true, env, subscribed: false})) {
		return;
	}

	hintChecking = true;

	try {
		if (await ownEndpoint(env.vapid)) {
			return; // this device already gets them
		}

		storage.set(HINT_KEY, "1");
		beeWebPushState.hintError = "";
		beeWebPushState.hint = network.uuid;
	} finally {
		hintChecking = false;
	}
}

export async function beeWebPushHintTurnOn() {
	const network = store.state.networks.find((n) => n.uuid === beeWebPushState.hint);

	if (!network) {
		beeWebPushState.hint = null;
		return;
	}

	const error = await beeWebPushTurnOn(network);

	if (error) {
		beeWebPushState.hintError = error;
	} else {
		beeWebPushState.hint = null;
	}
}

export const beeWebPushHintClose = () => {
	beeWebPushState.hint = null;
	beeWebPushState.hintError = "";
};

// ---- notification clicks -------------------------------------------------

let openChat: {name: string; until: number} | null = null;
let openTimer: ReturnType<typeof setInterval> | null = null;

const tryOpenChat = () => {
	if (!openChat || Date.now() > openChat.until) {
		stopOpening();
		return;
	}

	if (!store.state.appLoaded) {
		return;
	}

	const name = openChat.name.toLowerCase();
	// networks with phone notifications first: the push came from one of them
	const networks = [...store.state.networks].sort(
		(a, b) => Number(!!b.bee?.webpush) - Number(!!a.bee?.webpush)
	);

	for (const network of networks) {
		const chan = network.channels.find((c) => c.name.toLowerCase() === name);

		if (chan) {
			stopOpening();
			switchToChannel(chan);
			return;
		}
	}

	// A private message: open the query once connected
	if (!/^[#&]/.test(name)) {
		const network = networks.find((n) => n.bee?.webpush && n.status.connected);
		const lobby = network?.channels[0];

		if (lobby) {
			const nick = openChat.name;
			stopOpening();
			socket.emit("input", {target: lobby.id, text: `/query ${nick}`});
		}
	}
};

function stopOpening() {
	openChat = null;

	if (openTimer) {
		clearInterval(openTimer);
		openTimer = null;
	}
}

export const beeWebPushOpenChat = (name: unknown) => {
	if (!isBeeChatName(name)) {
		return;
	}

	stopOpening();
	openChat = {name, until: Date.now() + OPEN_WAIT_MS};
	tryOpenChat();

	if (openChat) {
		// not there yet (still connecting, or the Connect page): keep looking
		openTimer = setInterval(tryOpenChat, 1000);
	}
};

// A tap on a notification while no BeeRoom was open: ./?bee-open=<chat>
const params = new URLSearchParams(window.location.search);

if (params.has("bee-open")) {
	const chat = params.get("bee-open");
	params.delete("bee-open");
	const query = params.toString();
	window.history.replaceState(
		window.history.state,
		"",
		window.location.pathname + (query ? `?${query}` : "") + window.location.hash
	);
	beeWebPushOpenChat(chat);
}

if ("serviceWorker" in navigator) {
	navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
		const data = event.data as {type?: unknown; chat?: unknown} | null;

		if (data && data.type === "bee-open") {
			beeWebPushOpenChat(data.chat);
		}
	});

	// The service worker shows the brand's icons on pushes, even with no page open
	void navigator.serviceWorker.ready
		.then((reg) => {
			reg.active?.postMessage({
				type: "bee-brand",
				icon: brandImg("icon-alerted-grey-bg-192x192px.png"),
				badge: brandImg("icon-alerted-black-transparent-bg-72x72px.png"),
			});
		})
		.catch(() => undefined);
}

export {beeWebPushView};
