import type {IrcEventHandler} from "../../client";
import {beeApplyModes, beeModeSkip} from "../beeModes";

// BeeRoom: keep each channel's own modes for the Bee chat header chips.
// mode.ts prints the MODE messages; this only tracks the letters.
export default <IrcEventHandler>function (irc, network) {
	const client = this;

	// RPL_CHANNELMODEIS (324): the full list. RPL_CREATIONTIME also comes as
	// "channel info", without modes.
	irc.on("channel info", function (data) {
		if (!data.modes) {
			return;
		}

		const chan = network.getChannel(data.channel);

		if (!chan) {
			return;
		}

		chan.beeQuietModes = false;
		chan.beeModes = beeApplyModes("", data.modes, beeModeSkip(network));
		client.emit("bee:modes", {chan: chan.id, modes: chan.beeModes});
	});

	irc.on("mode", function (data) {
		if (data.target === irc.user.nick) {
			return;
		}

		const chan = network.getChannel(data.target);

		if (!chan) {
			return;
		}

		const modes = beeApplyModes(chan.beeModes, data.modes, beeModeSkip(network));

		if (modes !== chan.beeModes) {
			chan.beeModes = modes;
			client.emit("bee:modes", {chan: chan.id, modes});
		}
	});
};
