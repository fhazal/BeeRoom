import {IrcEventHandler} from "../../client";
import {applyBeeModes, getBeeNetInfo, getBeeNetState, parseBeePong} from "../beeNetInfo";
import {beeWebPushVapid} from "../beeWebPush";

// BeeRoom shell: keeps the network header (server, lag) and the "me" footer
// (identified account, user modes) up to date in the browser.
export default <IrcEventHandler>function (irc, network) {
	const client = this;

	const isMe = (nick: unknown) =>
		typeof nick === "string" && nick.toLowerCase() === irc.user.nick.toLowerCase();

	const send = () => {
		client.emit("bee:netinfo", {network: network.uuid, info: getBeeNetInfo(network)});
	};

	irc.on("registered", function () {
		const state = getBeeNetState(network);
		state.modes.clear();
		state.lag = null;
		send();

		// One early ping so the header shows lag right away, not after 30 s
		irc.ping();
	});

	irc.on("pong", function (data) {
		const lag = parseBeePong(data.message, Date.now());

		if (lag === null) {
			return;
		}

		getBeeNetState(network).lag = lag;
		send();
	});

	irc.on("account", function (data) {
		if (!isMe(data.nick)) {
			return;
		}

		getBeeNetState(network).account =
			typeof data.account === "string" && data.account ? data.account : null;
		send();
	});

	irc.on("mode", function (data) {
		if (!isMe(data.target)) {
			return;
		}

		applyBeeModes(getBeeNetState(network).modes, data.raw_modes);
		send();
	});

	irc.on("user info", function (data) {
		if (!isMe(data.nick)) {
			return;
		}

		const state = getBeeNetState(network);
		state.modes.clear();
		applyBeeModes(state.modes, data.raw_modes);
		send();
	});

	// Phone notifications: the VAPID key comes with ISUPPORT (after "registered")
	// and the cap can come and go, so send again when the answer changes
	let webpush: string | null = null;

	const checkWebPush = () => {
		const now = beeWebPushVapid(network);

		if (now !== webpush) {
			webpush = now;
			send();
		}
	};

	irc.on("server options", checkWebPush);
	irc.on("cap ack", checkWebPush);
	irc.on("cap del", checkWebPush);

	irc.on("socket close", function () {
		webpush = null;
		const state = getBeeNetState(network);
		state.lag = null;
		state.account = null;
		state.modes.clear();
		send();
	});
};
