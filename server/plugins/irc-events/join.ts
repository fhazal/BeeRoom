import Msg from "../../models/msg";
import User from "../../models/user";
import type {IrcEventHandler} from "../../client";
import {MessageType} from "../../../shared/types/msg";
import {ChanState, ChanType} from "../../../shared/types/chan";
import {beeWhoChannel, beeWhoLateJoin} from "../beeWho";
import {beeRequestModes} from "../beeModes";

export default <IrcEventHandler>function (irc, network) {
	const client = this;

	irc.on("join", function (data) {
		let chan = network.getChannel(data.channel);

		if (typeof chan === "undefined") {
			chan = client.createChannel({
				name: data.channel,
				state: ChanState.JOINED,
			});

			client.emit("join", {
				network: network.uuid,
				chan: chan.getFilteredClone(true),
				shouldOpen: false,
				index: network.addChannel(chan),
			});
			client.save();

			chan.loadMessages(client, network);

			// Request channels' modes
			network.irc.raw("MODE", chan.name);
		} else if (data.nick === irc.user.nick) {
			chan.state = ChanState.JOINED;
			// BeeRoom: modes may have changed while we were away (header chips)
			beeRequestModes(network, chan);

			client.emit("channel:state", {
				chan: chan.id,
				state: chan.state,
			});
		}

		const user = new User({nick: data.nick});
		const msg = new Msg({
			time: data.time,
			from: user,
			hostmask: data.ident + "@" + data.hostname,
			gecos: data.gecos,
			account: data.account,
			type: MessageType.JOIN,
			self: data.nick === irc.user.nick,
		});
		chan.pushMessage(client, msg);

		const joined = new User({nick: data.nick});

		// extended-join already gives the account; use it, no need to ask again
		if (typeof data.account === "string" && data.account && data.account !== "*") {
			joined.account = data.account;
		}

		chan.setUser(joined);
		client.emit("users", {
			chan: chan.id,
		});

		// BeeRoom: one WHO when we join (or rejoin after a reconnect) fills in
		// away, account, bot and IRC operator for the people list
		if (data.nick === irc.user.nick) {
			beeWhoChannel(network, chan.name, (whoChan) => {
				client.emit("users", {chan: whoChan.id});
			});
		} else if (chan.type === ChanType.CHANNEL) {
			// Later joiners: one delayed, capped WHO for bot, oper and account
			beeWhoLateJoin(network, chan, data.nick, (whoChan) => {
				client.emit("users", {chan: whoChan.id});
			});
		}
	});
};
