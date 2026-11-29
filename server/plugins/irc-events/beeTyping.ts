import {IrcEventHandler} from "../../client";
import {ChanType} from "../../../shared/types/chan";
import {getTypingState} from "../../../shared/beeTags";

// BeeRoom: IRCv3 typing notifications (TAGMSG +typing) from other people.
// Passed straight to the browser; nothing is stored, logged or shown in chat.
export default <IrcEventHandler>function (irc, network) {
	const client = this;

	irc.on("tagmsg", function (data) {
		const state = getTypingState(data.tags);

		if (!state || !data.nick || data.from_server) {
			return;
		}

		// Our own typing comes back with echo-message
		if (data.nick.toLowerCase() === irc.user.nick.toLowerCase()) {
			return;
		}

		if (network.isIgnoredUser(data)) {
			return;
		}

		let target: string = data.target || "";
		const parsedTarget = irc.network.extractTargetGroup(target);

		if (parsedTarget) {
			target = parsedTarget.target;
		}

		// Typing sent to us belongs to the query with the sender (when it is open)
		if (target.toLowerCase() === irc.user.nick.toLowerCase()) {
			target = data.nick;
		}

		const chan = network.getChannel(target);

		if (!chan || (chan.type !== ChanType.CHANNEL && chan.type !== ChanType.QUERY)) {
			return;
		}

		client.emit("bee:typing", {chan: chan.id, nick: data.nick, state});
	});
};
