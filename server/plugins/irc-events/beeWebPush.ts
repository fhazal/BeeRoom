import {IrcEventHandler} from "../../client";
import {beeWebPushFail, beeWebPushForget, beeWebPushReply} from "../beeWebPush";

// BeeRoom: answers to our WEBPUSH commands (phone notifications). They are
// handed to the waiting request and never printed in the chat.
export default <IrcEventHandler>function (irc, network) {
	irc.on("unknown command", function (command) {
		if (String(command.command).toUpperCase() !== "WEBPUSH") {
			return;
		}

		const params = Array.isArray(command.params) ? (command.params as unknown[]) : [];
		beeWebPushReply(
			network,
			params.map((p) => String(p))
		);
	});

	irc.on("standard reply", function (data) {
		if (data?.type !== "FAIL" || String(data.command).toUpperCase() !== "WEBPUSH") {
			return;
		}

		beeWebPushFail(network, data.code, data.description);
	});

	irc.on("socket close", function () {
		beeWebPushForget(network);
	});
};
