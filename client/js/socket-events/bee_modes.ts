import socket from "../socket";
import {store} from "../store";

// BeeRoom: a channel's own modes changed (chips in the Bee chat header)
socket.on("bee:modes", function (data) {
	const channel = store.getters.findChannel(data?.chan);

	if (channel && typeof data.modes === "string") {
		channel.channel.beeModes = data.modes;
	}
});
