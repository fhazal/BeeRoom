import socket from "../socket";
import {beeTypingMessage, beeTypingReceived, setBeeTypingSender} from "../helpers/beeTyping";

// BeeRoom: who is typing (IRCv3 +typing)
socket.on("bee:typing", function (data) {
	if (!data || typeof data.chan !== "number" || typeof data.nick !== "string") {
		return;
	}

	beeTypingReceived(data.chan, data.nick, data.state);
});

// A message (or a join, part or quit) from someone ends their typing
socket.on("msg", function (data) {
	const nick = data?.msg?.from?.nick;

	if (typeof data?.chan === "number" && nick) {
		beeTypingMessage(data.chan, nick);
	}
});

// Our own typing goes out here; nothing is queued while disconnected
setBeeTypingSender((target, state) => {
	if (socket.connected) {
		socket.emit("bee:typing", {target, state});
	}
});
