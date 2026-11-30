import socket from "../socket";
import {store} from "../store";

// BeeRoom shell: server name, TLS, lag, account and user modes for a network
socket.on("bee:netinfo", function (data) {
	if (!data || typeof data.network !== "string" || !data.info) {
		return;
	}

	const network = store.getters.findNetwork(data.network);

	if (!network) {
		return;
	}

	network.bee = data.info;
});
