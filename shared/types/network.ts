import {SharedChan} from "./chan";

export type SharedPrefixObject = {
	symbol: string;
	mode: string;
};

export type SharedNetworkChan = SharedChan & {
	totalMessages: number;
};

export type SharedPrefix = {
	prefix: SharedPrefixObject[];
	modeToSymbol: {[mode: string]: string};
	symbols: string[];
};

export type SharedServerOptions = {
	CHANTYPES: string[];
	PREFIX: SharedPrefix;
	NETWORK: string;
};

export type SharedNetworkStatus = {
	connected: boolean;
	secure: boolean;
	// the message-tags cap is enabled (BeeRoom reply and react need it)
	messageTags?: boolean;
};

// BeeRoom shell: what the network header and the "me" footer show
export type SharedBeeNetInfo = {
	server: string; // server name from the welcome line, "" until connected
	tls: boolean;
	lag: number | null; // milliseconds, from our last PING
	account: string | null; // services account we are identified to
	modes: string; // our user modes, like "iwx"
	// the server's VAPID key when it offers phone notifications (draft/webpush)
	webpush?: string | null;
};

export type SharedNetwork = {
	uuid: string;
	name: string;
	nick: string;
	serverOptions: SharedServerOptions;
	status: SharedNetworkStatus;
	channels: SharedNetworkChan[];
	bee?: SharedBeeNetInfo;
};
