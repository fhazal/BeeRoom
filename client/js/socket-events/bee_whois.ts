import socket from "../socket";
import {storeBeeWhois} from "../helpers/beeWhois";

// BeeRoom: WHOIS answer for the people list profile card
socket.on("bee:whois", function (data) {
	if (!data || typeof data.network !== "string" || !data.whois) {
		return;
	}

	storeBeeWhois(data.network, data.whois);
});
