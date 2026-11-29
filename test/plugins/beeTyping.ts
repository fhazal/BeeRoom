import {expect} from "vitest";
import {EventEmitter} from "events";
import {getTypingState, isTypingState} from "../../shared/beeTags";
import {ChanState, ChanType} from "../../shared/types/chan";
import Chan from "../../server/models/chan";
import Client from "../../server/client";
import typingEvents from "../../server/plugins/irc-events/beeTyping";

// IRCv3 typing (+typing on TAGMSG): what BeeRoom sends and passes on
describe("BeeRoom typing", function () {
	it("reads +typing and the older +draft/typing, and nothing else", function () {
		expect(getTypingState({"+typing": "active"})).to.equal("active");
		expect(getTypingState({"+draft/typing": "paused"})).to.equal("paused");
		expect(getTypingState({"+typing": "done"})).to.equal("done");
		expect(getTypingState({"+typing": "typing"})).to.equal(undefined);
		expect(getTypingState({"+draft/react": "🐝"})).to.equal(undefined);
		expect(getTypingState(undefined)).to.equal(undefined);
		expect(isTypingState("active\r\nQUIT")).to.equal(false);
	});

	describe("incoming", function () {
		function setup() {
			const chan = new Chan({name: "#bees", type: ChanType.CHANNEL});
			chan.id = 7;
			const query = new Chan({name: "bob", type: ChanType.QUERY});
			query.id = 8;

			const irc: any = new EventEmitter();
			irc.user = {nick: "me"};
			irc.network = {extractTargetGroup: () => null};

			const network: any = {
				getChannel: (name: string) =>
					[chan, query].find((c) => c.name.toLowerCase() === name.toLowerCase()),
				isIgnoredUser: (data: {nick: string}) => data.nick === "troll",
			};

			const emitted: any[] = [];
			const client: any = {emit: (event: string, data: any) => emitted.push({event, data})};
			(typingEvents as any).call(client, irc, network);

			return {irc, emitted};
		}

		const typing = (nick: string, target: string, state: string) => ({
			nick,
			target,
			tags: {"+typing": state},
		});

		it("passes typing in a channel and a query on to the browser", function () {
			const {irc, emitted} = setup();

			irc.emit("tagmsg", typing("Kai", "#bees", "active"));
			irc.emit("tagmsg", typing("bob", "me", "paused"));

			expect(emitted).to.deep.equal([
				{event: "bee:typing", data: {chan: 7, nick: "Kai", state: "active"}},
				{event: "bee:typing", data: {chan: 8, nick: "bob", state: "paused"}},
			]);
		});

		it("skips our own echo, ignored users, servers, closed queries and bad states", function () {
			const {irc, emitted} = setup();

			irc.emit("tagmsg", typing("Me", "#bees", "active"));
			irc.emit("tagmsg", typing("troll", "#bees", "active"));
			irc.emit("tagmsg", {...typing("srv", "#bees", "active"), from_server: true});
			irc.emit("tagmsg", typing("carol", "me", "active"));
			irc.emit("tagmsg", typing("Kai", "#elsewhere", "active"));
			irc.emit("tagmsg", typing("Kai", "#bees", "yes"));

			expect(emitted).to.have.length(0);
		});
	});

	describe("outgoing", function () {
		function setup(opts: {tags?: boolean; type?: ChanType; state?: ChanState} = {}) {
			const sent: any[] = [];
			const chan: any = {
				name: "#bees",
				type: opts.type ?? ChanType.CHANNEL,
				state: opts.state ?? ChanState.JOINED,
			};
			const irc: any = {
				connected: true,
				network: {
					cap: {
						isEnabled: (cap: string) => cap === "message-tags" && opts.tags !== false,
					},
				},
				tagmsg: (target: string, tags: any) => sent.push({target, tags}),
			};
			const self: any = {
				find: (id: number) => (id === 7 ? {network: {irc}, chan} : undefined),
			};
			const send = (data: any) => Client.prototype.beeTyping.call(self, data);
			return {sent, send};
		}

		it("sends TAGMSG +typing to a joined channel", function () {
			const {sent, send} = setup();
			send({target: 7, state: "active"});
			send({target: 7, state: "done"});
			expect(sent).to.deep.equal([
				{target: "#bees", tags: {"+typing": "active"}},
				{target: "#bees", tags: {"+typing": "done"}},
			]);
		});

		it("sends nothing without message-tags, to a parted channel, or with a bad state", function () {
			const noTags = setup({tags: false});
			noTags.send({target: 7, state: "active"});
			expect(noTags.sent).to.have.length(0);

			const parted = setup({state: ChanState.PARTED});
			parted.send({target: 7, state: "active"});
			expect(parted.sent).to.have.length(0);

			const lobby = setup({type: ChanType.LOBBY});
			lobby.send({target: 7, state: "active"});
			expect(lobby.sent).to.have.length(0);

			const bad = setup();
			bad.send({target: 7, state: "active;+x=1"});
			bad.send({target: "7", state: "active"});
			bad.send({target: 9, state: "active"});
			expect(bad.sent).to.have.length(0);
		});
	});
});
