import {expect} from "vitest";
import {EventEmitter} from "events";
import {applyBeeModes, getBeeNetInfo, parseBeePong} from "../../server/plugins/beeNetInfo";
import netInfoEvents from "../../server/plugins/irc-events/beeNetInfo";

// The BeeRoom shell header (server, TLS, lag) and "me" footer (account, modes)
describe("BeeRoom network info", function () {
	it("reads lag from the PONG of our own PING", function () {
		expect(parseBeePong("1700000000000", 1700000000018)).to.equal(18);
		expect(parseBeePong("1700000000000", 1699999999000)).to.equal(null);
		expect(parseBeePong("1700000000000", 1700000000000 + 11 * 60 * 1000)).to.equal(null);
		expect(parseBeePong("irc.example.org", 1700000000018)).to.equal(null);
		expect(parseBeePong(undefined, 1)).to.equal(null);
	});

	it("applies user mode changes", function () {
		const modes = new Set<string>();
		applyBeeModes(modes, "+iwx");
		applyBeeModes(modes, "-w+Z");
		applyBeeModes(modes, 5);
		applyBeeModes(modes, "+\r\n");
		expect([...modes].sort().join("")).to.equal("Zix");
	});

	it("follows our account, modes and lag and sends them to the browser", function () {
		const irc: any = new EventEmitter();
		irc.user = {nick: "Tester"};
		irc.network = {server: "irc.example.org"};
		irc.pinged = 0;
		irc.ping = () => irc.pinged++;

		const network: any = {uuid: "n1", tls: true, irc};
		const emitted: any[] = [];
		const client: any = {emit: (event: string, data: any) => emitted.push({event, data})};
		(netInfoEvents as any).call(client, irc, network);

		irc.emit("registered", {nick: "Tester"});
		expect(irc.pinged).to.equal(1);

		irc.emit("mode", {target: "Tester", raw_modes: "+iw"});
		irc.emit("mode", {target: "#bees", raw_modes: "+o"});
		irc.emit("account", {nick: "Someone", account: "someone"});
		irc.emit("account", {nick: "tester", account: "tester"});
		irc.emit("pong", {message: String(Date.now() - 5)});

		const info = getBeeNetInfo(network);
		expect(info.server).to.equal("irc.example.org");
		expect(info.tls).to.equal(true);
		expect(info.account).to.equal("tester");
		expect(info.modes).to.equal("iw");
		expect(info.lag).to.be.within(0, 1000);

		const last = emitted[emitted.length - 1];
		expect(last.event).to.equal("bee:netinfo");
		expect(last.data.network).to.equal("n1");

		irc.emit("user info", {nick: "Tester", raw_modes: "+x"});
		expect(getBeeNetInfo(network).modes).to.equal("x");

		irc.emit("account", {nick: "Tester", account: false});
		expect(getBeeNetInfo(network).account).to.equal(null);

		irc.emit("socket close");
		expect(getBeeNetInfo(network)).to.deep.equal({
			server: "irc.example.org",
			tls: true,
			lag: null,
			account: null,
			modes: "",
			webpush: null,
		});
	});
});
